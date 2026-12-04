import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { ConflictResolver } from '../services/conflictResolver';
import { closeDatabase, createOperation, getFacts, insertMessage } from '../db/database';
import type { ExtractedFact } from '../contracts';

const operationIds: string[] = [];

async function setup() {
  const operationId = randomUUID();
  operationIds.push(operationId);
  await createOperation(operationId);
  return operationId;
}

async function addMessage(operationId: string, source: string, date: string, content: string) {
  const id = randomUUID();
  await insertMessage(operationId, { id, source, date, content, language: 'english', receivedAt: new Date().toISOString() });
  return id;
}

function extracted(type: ExtractedFact['type'], data: Record<string, unknown>, source: string, date: string, messageId: string, rawText: string): ExtractedFact {
  return { id: randomUUID(), messageId, type, source, date, confidence: 1, data, rawText, isStale: false, isConflicting: false };
}

describe('conflict resolution and provenance', () => {
  beforeEach(() => undefined);
  afterAll(async () => { await closeDatabase(); });

  it('keeps source provenance, applies family-count rule, and records rejected facts', async () => {
    const operationId = await setup();
    const officialMessage = await addMessage(operationId, 'District Relief Office, email', '2027-01-01', 'Official family count');
    const fieldMessage = await addMessage(operationId, 'Village contact, WhatsApp', '2027-01-02', 'Field family count');
    const losingMessage = await addMessage(operationId, 'Village contact, WhatsApp', '2027-01-03', 'Lower field family count');
    const resolver = new ConflictResolver(operationId);

    await resolver.processFacts([extracted('family_count', { count: 96 }, 'District Relief Office, email', '2027-01-01', officialMessage, '96 families')]);
    const winner = await resolver.processFacts([extracted('family_count', { count: 112 }, 'Village contact, WhatsApp', '2027-01-02', fieldMessage, '112 families')]);
    const rejected = await resolver.processFacts([extracted('family_count', { count: 100 }, 'Village contact, WhatsApp', '2027-01-03', losingMessage, '100 families')]);

    expect(winner[0]).toMatchObject({ data: { count: 112 }, messageId: fieldMessage, source: 'Village contact, WhatsApp' });
    expect(rejected[0].isConflicting).toBe(true);
    expect(rejected[0].conflictReason).toContain('higher count');
    const facts = await getFacts(operationId, 'family_count');
    expect(facts.every(item => item.messageId)).toBe(true);
    expect(facts.find(item => item.data.count === 96)?.isStale).toBe(true);
  });

  it('uses effective dates and authority for updates, and rejects invalid vehicle capacity', async () => {
    const operationId = await setup();
    const firstMessage = await addMessage(operationId, 'Ration supplier, WhatsApp', '2027-01-01', 'Old price');
    const secondMessage = await addMessage(operationId, 'Ration supplier, WhatsApp', '2027-01-03', 'New price');
    const campMessage = await addMessage(operationId, 'District Relief Office, email', '2027-01-03', 'Official camp capacity');
    const informalCampMessage = await addMessage(operationId, 'Volunteer, WhatsApp', '2027-01-03', 'Informal camp capacity');
    const invalidMessage = await addMessage(operationId, 'Transport coordinator, email', '2027-01-04', 'Invalid truck');
    const resolver = new ConflictResolver(operationId);

    await resolver.processFacts([extracted('supplier_price', { pricePerKg: 10 }, 'Ration supplier, WhatsApp', '2027-01-01', firstMessage, 'old rate')]);
    const updated = await resolver.processFacts([extracted('supplier_price', { pricePerKg: 12 }, 'Ration supplier, WhatsApp', '2027-01-03', secondMessage, 'new rate')]);
    await resolver.processFacts([extracted('camp_info', { name: 'North Camp', capacity: 100 }, 'Volunteer, WhatsApp', '2027-01-03', informalCampMessage, 'capacity 100')]);
    const official = await resolver.processFacts([extracted('camp_info', { name: 'North Camp', capacity: 80 }, 'District Relief Office, email', '2027-01-03', campMessage, 'capacity 80')]);
    const invalid = await resolver.processFacts([extracted('transport_info', { vehicles: [{ type: 'truck', capacityKg: 10000 }] }, 'Transport coordinator, email', '2027-01-04', invalidMessage, 'truck capacity 10000')]);

    expect(updated[0].replacesFactId).toBeTruthy();
    expect(official[0].isConflicting).toBe(false);
    expect(invalid[0]).toMatchObject({ isConflicting: true, messageId: invalidMessage });
    expect(invalid[0].conflictReason).toContain('exceeds maximum');
  });
});
