import type { RawMessage, ExtractedFact, OperationalPlan, AreaTag, ModelCallTrace, TraceSummary, RejectedMessage } from '../contracts';
import { parseMessageFile } from './messageParser';
import { FactExtractor } from './factExtractor';
import { ConflictResolver } from './conflictResolver';
import { planShelter } from '../planning/shelterPlanner';
import { planFood } from '../planning/foodPlanner';
import { planTransport } from '../planning/transportPlanner';
import { planMedical } from '../planning/medicalPlanner';
import { planBudget } from '../planning/budgetPlanner';
import { planShifts } from '../planning/shiftsPlanner';
import {
  createOperation,
  insertMessage,
  insertFact,
  savePlan,
  getLatestPlan,
  getLatestOperation,
  insertRejectedMessage,
  buildTraceSummary,
  getMessages,
} from '../db/database';

function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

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
      await insertMessage(this.operationId, msg);
    }

    // Extract facts from all messages (using AI for reading)
    let allFacts: ExtractedFact[] = [];
    for (const message of messages) {
      const facts = await this.factExtractor.extractFacts(message, this.operationId);
      allFacts.push(...facts);
    }

    // Resolve conflicts
    const resolvedFacts = await this.conflictResolver.processFacts(allFacts);
    await this.recordRejectedFacts(resolvedFacts, messages);

    // Generate plan
    const plan = await this.generatePlan(resolvedFacts, messages.map(m => m.id));

    // Save plan
    await savePlan(this.operationId, plan);

    // Build trace
    const trace = await buildTraceSummary(this.operationId);

    return { plan, trace };
  }

  /**
   * Process a new message and update the plan
   */
  async processNewMessage(message: { source: string; date: string; content: string }): Promise<{ plan: OperationalPlan; trace: TraceSummary; updatedAreas: AreaTag[]; modelCallsUsed: number }> {
    const now = new Date().toISOString();
    const callsBefore = (await buildTraceSummary(this.operationId)).calls.length;
    const currentPlan = await getLatestPlan(this.operationId);
    if (!currentPlan) throw new Error('No existing plan found');

    const existingMessages = await getMessages(this.operationId);
    const duplicate = existingMessages.find(existing =>
      existing.source === message.source &&
      existing.date === message.date &&
      existing.content.trim() === message.content.trim(),
    );
    if (duplicate) {
      const trace = await buildTraceSummary(this.operationId);
      return { plan: currentPlan, trace, updatedAreas: [], modelCallsUsed: 0 };
    }

    // Create raw message
    const rawMessage: RawMessage = {
      id: uuidv4(),
      source: message.source,
      date: message.date,
      content: message.content,
      language: this.detectLanguage(message.content),
      receivedAt: now,
    };

    await insertMessage(this.operationId, rawMessage);

    // Extract facts
    const facts = await this.factExtractor.extractFacts(rawMessage, this.operationId);

    // Resolve conflicts
    const resolvedFacts = await this.conflictResolver.processFacts(facts);

    // Check for rejections
    await this.recordRejectedFacts(resolvedFacts, [rawMessage]);

    // Determine which areas need updating
    const affectedAreas = this.determineUpdatedAreas(resolvedFacts.filter(f => !f.isConflicting && !f.isStale));
    const allFacts = await this.getAllFacts();
    const newPlan = await this.generatePlan(allFacts, currentPlan.messageIds.concat(rawMessage.id), currentPlan, affectedAreas);

    // Save updated plan
    await savePlan(this.operationId, newPlan);

    // Build trace
    const trace = await buildTraceSummary(this.operationId);

    // Count model calls for this update
    const modelCallsUsed = Math.max(0, trace.calls.length - callsBefore);
    if (modelCallsUsed > 5) throw new Error(`Incremental update exceeded five model calls: ${modelCallsUsed}`);

    return { plan: newPlan, trace, updatedAreas: affectedAreas, modelCallsUsed };
  }

  /**
   * Generate complete operational plan from facts
   */
  private async generatePlan(
    facts: ExtractedFact[],
    messageIds: string[],
    previousPlan?: OperationalPlan,
    affectedAreas?: AreaTag[],
  ): Promise<OperationalPlan> {
    const areas = new Set<AreaTag>(affectedAreas || ['shelter', 'food', 'transport', 'medical', 'budget', 'shifts']);
    // Plan each area (deterministic - no AI calls)
    const shelterPlan = previousPlan && !areas.has('shelter') ? previousPlan.shelter : planShelter(facts);
    const foodPlan = previousPlan && !areas.has('food') ? previousPlan.food : planFood(facts, shelterPlan.familiesNeedingShelter);
    const medicalPlan = previousPlan && !areas.has('medical') ? previousPlan.medical : planMedical(facts, shelterPlan.totalOccupancy);
    const transportPlan = previousPlan && !areas.has('transport') ? previousPlan.transport : planTransport(facts, foodPlan, medicalPlan, shelterPlan.camps.map(camp => camp.name));
    const budgetPlan = previousPlan && !areas.has('budget') ? previousPlan.budget : planBudget(facts, foodPlan.totalFoodCost, medicalPlan.totalMedicineCost, shelterPlan.totalBeddingCost, transportPlan.totalCost);
    const shiftsPlan = previousPlan && !areas.has('shifts') ? previousPlan.shifts : planShifts(facts, shelterPlan.camps);

    const trace = await buildTraceSummary(this.operationId);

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
    const { getFactsByType } = await import('../db/database.js');
    const grouped = await getFactsByType(this.operationId);
    return Object.values(grouped).flat() as ExtractedFact[];
  }

  private async getRejectedMessages(): Promise<RejectedMessage[]> {
    const { getRejectedMessages } = await import('../db/database.js');
    return getRejectedMessages(this.operationId);
  }

  private async recordRejectedFacts(facts: ExtractedFact[], messages: RawMessage[]): Promise<void> {
    const messagesById = new Map(messages.map(message => [message.id, message]));
    for (const fact of facts.filter(item => item.isConflicting || item.isStale)) {
      const message = messagesById.get(fact.messageId || '');
      if (!message) continue;
      await insertRejectedMessage(this.operationId, {
        messageId: message.id,
        source: message.source,
        date: message.date,
        content: message.content,
        reason: fact.conflictReason || 'Conflicting or stale information',
        rejectedAt: message.receivedAt,
      });
    }
  }

  private determineUpdatedAreas(facts: ExtractedFact[]): AreaTag[] {
    const areas = new Set<AreaTag>();
    for (const fact of facts) {
      switch (fact.type) {
        case 'camp_info':
        case 'family_count':
          areas.add('shelter');
          break;
        case 'ration_info':
        case 'supplier_price':
          areas.add('food');
          break;
        case 'operation_dates':
          areas.add('food');
          areas.add('medical');
          areas.add('shifts');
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
          areas.add('shelter');
          areas.add('food');
          areas.add('medical');
          break;
        case 'volunteer_info':
          areas.add('shifts');
          break;
      }
    }
    return this.expandAreaDependencies(Array.from(areas));
  }

  private expandAreaDependencies(directAreas: AreaTag[]): AreaTag[] {
    const areas = new Set(directAreas);
    if (areas.has('shelter')) ['food', 'medical', 'transport', 'budget', 'shifts'].forEach(area => areas.add(area as AreaTag));
    if (areas.has('food')) ['transport', 'budget'].forEach(area => areas.add(area as AreaTag));
    if (areas.has('medical')) ['transport', 'budget', 'shifts'].forEach(area => areas.add(area as AreaTag));
    if (areas.has('transport')) areas.add('budget');
    return Array.from(areas);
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
  const existing = await getLatestOperation();
  if (existing) {
    return existing.id;
  }
  const id = uuidv4();
  await createOperation(id, messageFilePath);
  return id;
}

/** Create a fresh operation for an explicit initial-plan run. */
export async function createNewOperation(messageFilePath: string): Promise<string> {
  const id = uuidv4();
  await createOperation(id, messageFilePath);
  return id;
}
