import type { ExtractedFact } from '@contracts/types';
import { insertFact, markFactStale, markFactConflicting, getFactsByType, getDatabase } from '../db/database';
import { v4 as uuidv4 } from 'crypto';

/**
 * Conflict Resolution Engine
 * Handles:
 * 1. Outdated information (newer message replaces older)
 * 2. Conflicting numbers (higher priority source wins, or higher count for families)
 * 3. Explicit updates (message says "new rate", "old rate ended")
 * 4. Irrelevant messages
 * 4. Plausible but incorrect claims (validated against constraints)
 */
export class ConflictResolver {
  private operationId: string;

  constructor(operationId: string) {
    this.operationId = operationId;
  }

  /**
   * Process new facts and resolve conflicts with existing facts
   */
  async processFacts(newFacts: ExtractedFact[]): Promise<ExtractedFact[]> {
    const resolvedFacts: ExtractedFact[] = [];

    for (const fact of newFacts) {
      // Skip irrelevant facts
      if (fact.type === 'irrelevant') {
        resolvedFacts.push(fact);
        continue;
      }

      const existingFacts = await this.getExistingFactsOfType(fact.type);
      const resolved = await this.resolveFact(fact, existingFacts);
      resolvedFacts.push(resolved);

      // Store in database
      insertFact(this.operationId, resolved);
    }

    return resolvedFacts;
  }

  private async getExistingFactsOfType(type: string): Promise<ExtractedFact[]> {
    const grouped = await import('../db/database').then(m => m.getFactsByType(this.operationId));
    return grouped[type] || [];
  }

  private async resolveFact(newFact: ExtractedFact, existingFacts: ExtractedFact[]): Promise<ExtractedFact> {
    // Check for explicit replacement statements
    if (this.isExplicitReplacement(newFact)) {
      const replaced = this.findFactToReplace(newFact, existingFacts);
      if (replaced) {
        markFactStale(this.operationId, replaced.id, `Explicitly replaced by newer message: ${newFact.rawText}`);
        newFact.replacesFactId = replaced.id;
      }
      return newFact;
    }

    // Check for conflicts with existing facts
    for (const existing of existingFacts) {
      if (existing.isStale) continue;

      const conflict = this.detectConflict(newFact, existing);
      if (conflict) {
        const winner = this.resolveConflict(newFact, existing, conflict);
        if (winner === existing) {
          // New fact is rejected
          markFactConflicting(this.operationId, newFact.id, conflict);
          newFact.isConflicting = true;
          newFact.conflictReason = conflict;
          return newFact;
        } else {
          // Existing fact is stale
          markFactStale(this.operationId, existing.id, conflict);
          newFact.replacesFactId = existing.id;
        }
      }
    }

    return newFact;
  }

  private isExplicitReplacement(fact: ExtractedFact): boolean {
    const text = fact.rawText.toLowerCase();
    const replacementKeywords = [
      'naya rate', 'new rate', 'updated rate', 'purana rate khatam',
      'old rate ended', 'old rate finished', 'changed to', 'now is',
      'ab hai', 'ab rate', 'kal se', 'from tomorrow'
    ];
    return replacementKeywords.some(k => text.includes(k));
  }

  private findFactToReplace(newFact: ExtractedFact, existingFacts: ExtractedFact[]): ExtractedFact | null {
    // Find the most recent non-stale fact of the same type from the same or related source
    const candidates = existingFacts
      .filter(f => !f.isStale && f.type === newFact.type)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return candidates[0] || null;
  }

  private detectConflict(newFact: ExtractedFact, existingFact: ExtractedFact): string | null {
    const newData = newFact.data as Record<string, any>;
    const existingData = existingFact.data as Record<string, any>;

    // Family count conflicts: higher count wins (per NGO Director rule)
    if (newFact.type === 'family_count' && existingFact.type === 'family_count') {
      const newCount = newData.count ?? newData.families ?? 0;
      const existingCount = existingData.count ?? existingData.families ?? 0;
      if (newCount !== existingCount) {
        return `Family count conflict: ${newCount} vs ${existingCount} (higher count wins per NGO rule)`;
      }
    }

    // Supplier price conflicts: newer date wins
    if (newFact.type === 'supplier_price' && existingFact.type === 'supplier_price') {
      const newPrice = newData.pricePerKg ?? 0;
      const existingPrice = existingData.pricePerKg ?? 0;
      if (newPrice !== existingPrice) {
        const newDate = new Date(newFact.date).getTime();
        const existingDate = new Date(existingFact.date).getTime();
        if (newDate > existingDate) {
          return `Supplier price updated: ${newPrice} (newer) vs ${existingPrice} (older)`;
        } else {
          return `Supplier price conflict: ${newPrice} (older) vs ${existingPrice} (newer)`;
        }
      }
    }

    // Camp info conflicts
    if (newFact.type === 'camp_info' && existingFact.type === 'camp_info') {
      const newName = newData.name;
      const existingName = existingData.name;
      if (newName === existingName) {
        const newCap = newData.capacity ?? 0;
        const existingCap = existingData.capacity ?? 0;
        if (newCap !== existingCap) {
          return `Camp capacity conflict for ${newName}: ${newCap} vs ${existingCap}`;
        }
      }
    }

    // Transport info conflicts
    if (newFact.type === 'transport_info' && existingFact.type === 'transport_info') {
      // Check vehicle specs
      return null; // Allow multiple vehicle entries
    }

    // Budget conflicts - check for cross-pool transfers
    if (newFact.type === 'budget_info' && existingFact.type === 'budget_info') {
      // Multiple budget pools are allowed
      return null;
    }

    return null;
  }

  private resolveConflict(newFact: ExtractedFact, existingFact: ExtractedFact, conflictReason: string): ExtractedFact {
    // Priority rules:
    // 1. Newer date wins for prices, rates
    // 2. Higher count wins for family counts (NGO Director rule)
    // 3. Explicit replacement statements win
    // 4. Official sources (District Office, Finance) win over informal (WhatsApp)

    const newDate = new Date(newFact.date).getTime();
    const existingDate = new Date(existingFact.date).getTime();

    // Family count: higher wins
    if (newFact.type === 'family_count') {
      const newCount = (newFact.data as any).count ?? (newFact.data as any).families ?? 0;
      const existingCount = (existingFact.data as any).count ?? (existingFact.data as any).families ?? 0;
      return newCount >= existingCount ? newFact : existingFact;
    }

    // Supplier price: newer date wins
    if (newFact.type === 'supplier_price') {
      return newDate >= existingDate ? newFact : existingFact;
    }

    // Road status: newer wins (conditions change)
    if (newFact.type === 'road_status') {
      return newDate >= existingDate ? newFact : existingFact;
    }

    // Medical/doctor availability: newer wins
    if (newFact.type === 'medical_info') {
      return newDate >= existingDate ? newFact : existingFact;
    }

    // Volunteer info: newer wins
    if (newFact.type === 'volunteer_info') {
      return newDate >= existingDate ? newFact : existingFact;
    }

    // Default: newer date wins
    return newDate >= existingDate ? newFact : existingFact;
  }

  /**
   * Validate a fact against hard constraints
   * Returns null if valid, or rejection reason if invalid
   */
  validateAgainstConstraints(fact: ExtractedFact, currentPlan?: any): string | null {
    const data = fact.data as Record<string, any>;

    // Constraint: One truck cannot carry 10,000 kg (capacity 1,000 kg)
    if (fact.type === 'transport_info' && data.capacityKg && data.capacityKg > 1000 && data.vehicleType === 'truck') {
      return `Truck capacity ${data.capacityKg}kg exceeds maximum 1,000kg`;
    }

    // Constraint: Family ration is 3kg/day per NGO Director
    if (fact.type === 'ration_info' && data.kgPerFamilyPerDay && data.kgPerFamilyPerDay !== 3) {
      return `Ration ${data.kgPerFamilyPerDay}kg/day conflicts with NGO Director rule: 3kg/day`;
    }

    // Constraint: No cross-pool budget transfers
    if (fact.type === 'budget_info' && data.transferBetweenPools) {
      return 'Budget transfer between donor pools is prohibited';
    }

    // Constraint: Max 8 hours per volunteer per day
    if (fact.type === 'volunteer_info' && data.maxHoursPerDay && data.maxHoursPerDay > 8) {
      return `Volunteer hours ${data.maxHoursPerDay} exceeds maximum 8 hours/day`;
    }

    // Add more constraint validations as needed

    return null;
  }
}