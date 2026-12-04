import { afterAll, describe, expect, it } from 'vitest';
import { mkdtemp, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { createNewOperation, ReliefOpsOrchestrator } from '../services/orchestrator';
import { closeDatabase, getFacts, getMessages } from '../db/database';

describe('sample pack and incremental processing', () => {
  afterAll(async () => { await closeDatabase(); });

  it('validates the supplied sample pack and keeps mock usage explicit', async () => {
    const operationId = await createNewOperation(join(process.cwd(), 'data/sample_messages.txt'));
    const orchestrator = new ReliefOpsOrchestrator(operationId);
    const result = await orchestrator.runInitialPlan(join(process.cwd(), 'data/sample_messages.txt'));

    expect(result.plan.shelter.familiesNeedingShelter).toBe(112);
    expect(result.plan.food.totalRationKg).toBe(1680);
    expect(result.plan.transport.vehicles).toHaveLength(4);
    expect(result.plan.medical.doctors[0]?.name).toBe('Dr Sana');
    expect(result.plan.budget.pools).toHaveLength(3);
    expect(result.plan.shifts.totalVolunteers).toBe(24);
    const supplierFacts = await getFacts(operationId, 'supplier_price');
    expect(supplierFacts.some(fact => fact.data.pricePerKg === 260 && fact.source.includes('Ration supplier'))).toBe(true);
    expect(supplierFacts.every(fact => fact.messageId && fact.rawText)).toBe(true);
    expect(result.plan.rejectedMessages).toHaveLength(1);
    expect(result.plan.rejectedMessages[0].source).toContain('TV news crew');
    expect(result.plan.rejectedMessages[0].reason).toContain('operational fact');
    expect(result.trace.calls).toHaveLength(12);
    expect(result.trace.calls.map(call => call.callNumber)).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
    expect(result.trace.calls.every(call => call.modelName === 'mock-model')).toBe(true);
    expect(result.trace.calls.every(call => call.totalTokens === 0)).toBe(true);
  });

  it('updates only affected dependencies, stays under five calls, and deduplicates messages', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'reliefops-incremental-'));
    const filePath = join(directory, 'messages.txt');
    await writeFile(filePath, [
      'From: District Relief Office, email',
      'Date: 2027-01-01',
      'Message: North Camp holds 100 people. Official count so far: 10 families, about 4 people per family.',
      '',
      'From: NGO Director, email',
      'Date: 2027-01-01',
      'Message: The operation runs 2 days, 1 to 2 Jan. A family ration is 2 kg per day.',
    ].join('\n'));

    const operationId = await createNewOperation(filePath);
    const orchestrator = new ReliefOpsOrchestrator(operationId);
    const initial = await orchestrator.runInitialPlan(filePath);
    const beforeShelter = JSON.stringify(initial.plan.shelter);
    const update = await orchestrator.processNewMessage({ source: 'Ration supplier, email', date: '2027-01-02', content: 'New rate is Rs 12 per kg.' });

    expect(update.modelCallsUsed).toBe(1);
    expect(update.modelCallsUsed).toBeLessThanOrEqual(5);
    expect(update.updatedAreas).toContain('food');
    expect(update.updatedAreas).toContain('transport');
    expect(update.updatedAreas).not.toContain('shelter');
    expect(JSON.stringify(update.plan.shelter)).toBe(beforeShelter);

    const messageCount = (await getMessages(operationId)).length;
    const duplicate = await orchestrator.processNewMessage({ source: 'Ration supplier, email', date: '2027-01-02', content: 'New rate is Rs 12 per kg.' });
    expect(duplicate.modelCallsUsed).toBe(0);
    expect((await getMessages(operationId)).length).toBe(messageCount);
    expect((await getFacts(operationId)).length).toBeGreaterThan(0);
    expect(duplicate.updatedAreas).toEqual([]);
  });
});
