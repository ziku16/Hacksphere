import type { RawMessage, ExtractedFact, OperationalPlan, AreaTag, ModelCallTrace, TraceSummary, RejectedMessage } from '@contracts/types';
import { parseMessageFile } from './messageParser';
import { FactExtractor } from './factExtractor';
import { ConflictResolver } from './conflictResolver';
import { planShelter } from '../planning/shelterPlanner';
import { planFood } from '../planning/foodPlanner';
import { planTransport } from '../planning/transportPlanner';
import { planMedical } from '../planning/medicalPlanner';
import { planBudget } from '../planning/budgetPlanner';
import { planShifts } from '../planning/shiftsPlanner';
import { v4 as uuidv4 } from 'crypto';
import {
  createOperation,
  updateOperationTimestamp,
  insertMessage,
  insertFact,
  savePlan,
  getLatestPlan,
  getLatestOperation,
  insertRejectedMessage,
  buildTraceSummary,
} from '../db/database';

/**
 * Main Orchestrator - coordinates the entire planning pipeline
 */
export class ReliefOpsOrchestrator {
  private operationId: string;
  private factExtractor: FactExtractor;
  private conflictResolver: ConflictResolver;

  constructor(operationId: string) {
    this.operationId = operationId;
    this.factExtractor = new FactExtractor();
    this.conflictResolver = new ConflictResolver(operationId);
  }

  /**
   * Run initial planning from a message file
   */
  async runInitialPlan(messageFilePath: string): Promise<{ plan: OperationalPlan; trace: TraceSummary }> {
    // Parse messages from file
    const messages = parseMessageFile(messageFilePath);
    console.log(`Parsed ${messages.length} messages from file`);

    // Store messages
    for (const msg of messages) {
      insertMessage(this.operationId, msg);
    }

    // Extract facts from all messages (using AI for reading)
    let allFacts: ExtractedFact[] = [];
    for (const message of messages) {
      const facts = await this.factExtractor.extractFacts(message, this.operationId);
      allFacts.push(...facts);
    }

    // Resolve conflicts
    const resolvedFacts = await this.conflictResolver.processFacts(allFacts);

    // Generate plan
    const plan = await this.generatePlan(resolvedFacts, messages.map(m => m.id));

    // Save plan
    savePlan(this.operationId, plan);

    // Build trace
    const trace = buildTraceSummary(this.operationId);

    return { plan, trace };
  }

  /**
   * Process a new message and update the plan
   */
  async processNewMessage(message: { source: string; date: string; content: string }): Promise<{ plan: OperationalPlan; trace: TraceSummary; updatedAreas: AreaTag[]; modelCallsUsed: number }> {
    const now = new Date().toISOString();

    // Create raw message
    const rawMessage: RawMessage = {
      id: uuidv4(),
      source: message.source,
      date: message.date,
      content: message.content,
      language: this.detectLanguage(message.content),
      receivedAt: now,
    };

    insertMessage(this.operationId, rawMessage);

    // Extract facts
    const facts = await this.factExtractor.extractFacts(rawMessage, this.operationId);

    // Resolve conflicts
    const resolvedFacts = await this.conflictResolver.processFacts(facts);

    // Check for rejections
    const rejectedFacts = resolvedFacts.filter(f => f.isConflicting || f.isStale);
    for (const fact of rejectedFacts) {
      const rejection: RejectedMessage = {
        messageId: rawMessage.id,
        source: rawMessage.source,
        date: rawMessage.date,
        content: rawMessage.content,
        reason: fact.conflictReason || 'Conflicting or stale information',
        rejectedAt: now,
        modelCallId: `call-${this.getCurrentCallNumber()}`,
      };
      insertRejectedMessage(this.operationId, rejection);
    }

    // Determine which areas need updating
    const updatedAreas = this.determineUpdatedAreas(resolvedFacts);

    // Get current plan
    const currentPlan = getLatestPlan(this.operationId);
    if (!currentPlan) {
      throw new Error('No existing plan found');
    }

    // Re-run planning with all facts (simplified: re-run all for now)
    const allFacts = await this.getAllFacts();
    const newPlan = await this.generatePlan(allFacts, currentPlan.messageIds.concat(rawMessage.id));

    // Save updated plan
    savePlan(this.operationId, newPlan);

    // Build trace
    const trace = buildTraceSummary(this.operationId);

    // Count model calls for this update
    const modelCallsUsed = this.countRecentModelCalls();

    return { plan: newPlan, trace, updatedAreas, modelCallsUsed };
  }

  /**
   * Generate complete operational plan from facts
   */
  private async generatePlan(facts: ExtractedFact[], messageIds: string[]): Promise<OperationalPlan> {
    // Plan each area (deterministic - no AI calls)
    const shelterPlan = planShelter(facts);
    const foodPlan = planFood(facts, shelterPlan.familiesNeedingShelter);
    const medicalPlan = planMedical(facts, shelterPlan.totalOccupancy);
    const transportPlan = planTransport(facts, foodPlan, medicalPlan);
    const budgetPlan = planBudget(facts, foodPlan.totalFoodCost, medicalPlan.totalMedicineCost, shelterPlan.totalBeddingCost, transportPlan.totalCost);
    const shiftsPlan = planShifts(facts, shelterPlan.camps);

    const trace = buildTraceSummary(this.operationId);

    // Collect rejected messages
    const rejectedMessages = await this.getRejectedMessages();

    return {
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messageIds,
      shelter: shelterPlan,
      food: foodPlan,
      transport: transportPlan,
      medical: medicalPlan,
      budget: budgetPlan,
      shifts: shiftsPlan,
      trace,
      rejectedMessages,
    };
  }

  private async getAllFacts(): Promise<ExtractedFact[]> {
    const { getFactsByType } = await import('../db/database');
    const grouped = getFactsByType(this.operationId);
    return Object.values(grouped).flat();
  }

  private async getRejectedMessages(): Promise<RejectedMessage[]> {
    const { getRejectedMessages } = await import('../db/database');
    return getRejectedMessages(this.operationId);
  }

  private determineUpdatedAreas(facts: ExtractedFact[]): AreaTag[] {
    const areas = new Set<AreaTag>();
    for (const fact of facts) {
      switch (fact.type) {
        case 'camp_info':
        case 'family_count':
        case 'budget_info':
          areas.add('shelter');
          break;
        case 'ration_info':
        case 'supplier_price':
        case 'operation_dates':
          areas.add('food');
          break;
        case 'transport_info':
        case 'road_status':
          areas.add('transport');
          break;
        case 'medical_info':
          areas.add('medical');
          break;
        case 'budget_info':
          areas.add('budget');
          break;
        case 'volunteer_info':
          areas.add('shifts');
          break;
      }
    }
    return Array.from(areas);
  }

  private getCurrentCallNumber(): number {
    const { getDatabase } = require('../db/database');
    const db = getDatabase();
    const row = db.prepare(`SELECT MAX(call_number) as maxCall FROM model_calls WHERE operation_id = ?`).get(this.operationId) as { maxCall: number | null };
    return (row?.maxCall ?? 0) + 1;
  }

  private countRecentModelCalls(): number {
    const { getDatabase } = require('../db/database');
    const db = getDatabase();
    // Simplified: count all calls for this operation
    const row = db.prepare(`SELECT COUNT(*) as count FROM model_calls WHERE operation_id = ?`).get(this.operationId) as { count: number };
    return row?.count ?? 0;
  }

  private detectLanguage(text: string): 'english' | 'roman_urdu' | 'mixed' {
    const romanUrduWords = ['hai', 'ka', 'ke', 'ki', 'se', 'mein', 'aur', 'ya', 'nahin', 'nahi', 'kya', 'kab', 'kaise', 'kitna', 'rate', 'rs', 'bhai', 'salam', 'kal', 'aaj', 'par', 'ko', 'lekin', 'magar', 'to', 'ab', 'naya', 'purana', 'khatam', 'ho', 'gaya', 'tha', 'thi', 'the', 'bhi', 'sirf', 'bas', 'itna', 'utna', 'gaon', 'camp', 'families', 'aayi', 'aaye', 'chuki', 'chuka', 'ginti', 'sarkari', 'list', 'bridge', 'sarak', 'band', 'pani', 'bohat', 'trucks', 'pickup', 'van', 'generator', 'cold', 'box', 'vaccines', 'insulin', 'must', 'stay', 'power', 'whole', 'trip', 'dr', 'sana', 'camps', 'until', 'pm', 'each', 'day', 'volunteers', 'confirmed', 'nobody', 'works', 'more', 'than', 'hours', 'am', 'shifts', 'needs', 'at', 'least', 'per', 'shift', 'filming', 'inside', 'school', 'camp', 'tomorrow', 'story', 'can', 'we', 'film', 'for', 'a'];
    const words = text.toLowerCase().split(/\s+/);
    let urduCount = 0, englishCount = 0;
    for (const word of words) {
      if (romanUrduWords.includes(word)) urduCount++;
      else if (/^[a-z]+$/.test(word)) englishCount++;
    }
    if (urduCount > englishCount && urduCount > 2) return 'roman_urdu';
    if (urduCount > 0 && englishCount > 0) return 'mixed';
    return 'english';
  }
}

/**
 * Factory function to create or get existing operation
 */
export async function getOrCreateOperation(messageFilePath?: string): Promise<string> {
  const existing = getLatestOperation();
  if (existing) {
    return existing.id;
  }
  const id = uuidv4();
  createOperation(id, messageFilePath);
  return id;
}