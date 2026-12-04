/**
 * Mock AI Provider for testing without API key
 * Returns pre-defined fact extractions based on message content
 */

import type { AreaTag, ModelCallTrace } from '../contracts';
import { getNextModelCallNumber, insertModelCall } from '../db/database';

interface MockResponse {
  facts: any[];
}

const MOCK_RESPONSES: Record<string, MockResponse> = {
  'District Relief Office': {
    facts: [
      { type: 'camp_info', confidence: 0.95, data: { name: 'Govt Girls School', capacity: 250 }, rawText: 'Govt Girls School holds 250 people' },
      { type: 'camp_info', confidence: 0.95, data: { name: 'Community Hall', capacity: 200 }, rawText: 'Community Hall holds 200' },
      { type: 'camp_info', confidence: 0.95, data: { name: 'BHU grounds', capacity: 150 }, rawText: 'BHU grounds hold 150' },
      { type: 'family_count', confidence: 0.9, data: { count: 96, peoplePerFamily: 5 }, rawText: 'Official count so far: 96 families, about 5 people per family' },
      { type: 'constraint', confidence: 0.9, data: { rule: 'women_children_separate', percentage: 70 }, rawText: 'Each camp must keep a separate section for women and children, who are about 70% of those displaced' },
    ],
  },
  'NGO Director': {
    facts: [
      { type: 'operation_dates', confidence: 0.95, data: { startDate: '2026-11-20', endDate: '2026-11-24', days: 5 }, rawText: 'The operation runs 5 days, 20 to 24 Nov' },
      { type: 'ration_info', confidence: 0.95, data: { kgPerFamilyPerDay: 3 }, rawText: 'A family ration is 3 kg per day' },
      { type: 'constraint', confidence: 0.95, data: { rule: 'higher_family_count_wins' }, rawText: 'Where two family counts disagree, plan on the higher one' },
      { type: 'constraint', confidence: 0.95, data: { rule: 'no_cross_pool_transfers' }, rawText: 'Money must not move between donor funds' },
    ],
  },
  'Noor Welfare Trust': {
    facts: [
      { type: 'budget_info', confidence: 0.95, data: { purpose: 'food', totalAmount: 900000, releasedAmount: 500000, releaseSchedule: [{ date: '2026-11-20', amount: 500000 }, { date: '2026-11-24', amount: 400000 }] }, rawText: 'We commit Rs 900,000 for food only. Rs 500,000 will be released on 20 Nov and Rs 400,000 on 24 Nov' },
    ],
  },
  'Finance': {
    facts: [
      { type: 'budget_info', confidence: 0.95, data: { purpose: 'medical', totalAmount: 300000, releasedAmount: 300000 }, rawText: 'Medical fund Rs 300,000, medical use only' },
      { type: 'budget_info', confidence: 0.95, data: { purpose: 'shelter_transport', totalAmount: 450000, releasedAmount: 450000 }, rawText: 'Shelter and transport fund Rs 450,000, for those two only' },
      { type: 'ration_info', confidence: 0.9, data: { beddingKitCost: 2500 }, rawText: 'Bedding kit Rs 2,500 per family' },
      { type: 'medical_info', confidence: 0.9, data: { medicinePackCost: 350 }, rawText: 'Medicine pack Rs 350 per person' },
    ],
  },
  'Ration supplier': {
    facts: [
      { type: 'supplier_price', confidence: 0.8, data: { pricePerKg: 220, currency: 'PKR' }, rawText: 'Ration pack Rs 220 per kg' },
      { type: 'supplier_price', confidence: 0.95, data: { pricePerKg: 260, currency: 'PKR', deliveryFree: true, replacesOld: true }, rawText: 'Salam! Ration ka naya rate Rs 260 per kg hai. Delivery free hai. Purana rate khatam.' },
    ],
  },
  'Transport coordinator': {
    facts: [
      { type: 'transport_info', confidence: 0.95, data: { vehicles: [
        { type: 'truck', capacityKg: 1000, costPerTrip: 18000, count: 2 },
        { type: 'pickup', capacityKg: 600, costPerTrip: 8000, count: 1 },
        { type: 'van', capacityKg: 300, costPerTrip: 10000, count: 1, hasGenerator: true, hasColdBox: true },
      ]}, rawText: 'Fleet: two trucks carrying 1,000 kg each at Rs 18,000 per trip; one 4x4 pickup carrying 600 kg at Rs 8,000 per trip; one van with generator and cold box carrying 300 kg at Rs 10,000 per trip' },
    ],
  },
  'Driver': {
    facts: [
      { type: 'road_status', confidence: 0.95, data: { location: 'Dhok Bridge', status: 'closed', reason: 'flooding', affectedVehicleTypes: ['truck'], accessibleByPickupOnly: ['BHU grounds'] }, rawText: 'Bhai, Dhok Bridge ke baad wali sarak band hai, pani bohat hai. BHU grounds sirf pickup se pohanch sakte hain. Trucks bridge ke is paar tak hi jayenge.' },
    ],
  },
  'Medical volunteer': {
    facts: [
      { type: 'medical_info', confidence: 0.95, data: { doctor: 'Dr Sana', availableUntil: '18:00', camps: ['All camps'] }, rawText: 'Dr Sana can be at the camps only until 6 pm each day' },
      { type: 'medical_info', confidence: 0.95, data: { coldChainRequired: true, items: ['vaccines', 'insulin'], requiresGenerator: true, requiresColdBox: true }, rawText: 'Vaccines and insulin must stay in a cold box with power for the whole trip' },
    ],
  },
  'Volunteer coordinator': {
    facts: [
      { type: 'volunteer_info', confidence: 0.95, data: { totalVolunteers: 24, maxHoursPerDay: 8, shiftsPerDay: 2, hoursPerShift: 6, volunteersPerShift: 4, operatingHours: { start: '08:00', end: '20:00' } }, rawText: '24 volunteers confirmed. Nobody works more than 8 hours a day. Camps run 8 am to 8 pm in two 6-hour shifts, and each camp needs at least 4 volunteers per shift' },
    ],
  },
  'Village contact': {
    facts: [
      { type: 'family_count', confidence: 0.9, data: { count: 112, source: 'village_contact', verified: true }, rawText: 'Dhok gaon se 112 families camps mein aa chuki hain. Sarkari list mein 96 hain, lekin maine khud ginti ki hai.' },
    ],
  },
  'TV news crew': {
    facts: [
      { type: 'irrelevant', confidence: 0.99, data: { reason: 'media request not operational' }, rawText: 'Can we film inside the School camp tomorrow for a story?' },
    ],
  },
};

/**
 * Mock AI Provider class
 */
export class MockAIProvider {
  async generate(area: AreaTag, prompt: string, operationId: string): Promise<{ output: string; usage: { inputTokens: number; outputTokens: number } }> {
    const start = Date.now();

    // Extract source from prompt (simplified)
    let matchedSource = 'Unknown';
    for (const source of Object.keys(MOCK_RESPONSES)) {
      if (prompt.includes(source)) {
        matchedSource = source;
        break;
      }
    }

    // Default response
    const response = MOCK_RESPONSES[matchedSource] || { facts: [] };
    const output = JSON.stringify(response.facts, null, 2);

    // The mock has no provider usage metadata. Keep token counts at zero
    // instead of presenting an estimate as real Gemini usage.
    const inputTokens = 0;
    const outputTokens = 0;

    const callNumber = await getNextModelCallNumber(operationId);
    const trace: ModelCallTrace = {
      callNumber,
      modelName: 'mock-model',
      areaTag: area,
      input: prompt,
      output,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      status: 'success',
      durationMs: Date.now() - start,
      timestamp: new Date().toISOString(),
    };
    await insertModelCall(operationId, trace);

    return { output, usage: { inputTokens, outputTokens } };
  }

}
