import Database from 'better-sqlite3';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import schema from './schema.sql' with { type: 'text' };
import type {
  RawMessage,
  ExtractedFact,
  ModelCallTrace,
  TraceSummary,
  OperationalPlan,
  RejectedMessage,
  AreaTag
} from '@contracts/types';

const DB_DIR = join(process.cwd(), 'data');
const DB_PATH = join(DB_DIR, 'reliefops.db');

if (!existsSync(DB_DIR)) {
  mkdirSync(DB_DIR, { recursive: true });
}

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.exec(schema);
    db.pragma('journal_mode = WAL');
  }
  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

// ============================================
// Operations
// ============================================

export function createOperation(id: string, messageFilePath?: string): void {
  const database = getDatabase();
  const now = new Date().toISOString();
  database.prepare(`
    INSERT INTO operations (id, created_at, updated_at, message_file_path)
    VALUES (?, ?, ?, ?)
  `).run(id, now, now, messageFilePath || null);
}

export function updateOperationTimestamp(id: string): void {
  const database = getDatabase();
  database.prepare(`
    UPDATE operations SET updated_at = ? WHERE id = ?
  `).run(new Date().toISOString(), id);
}

export function getOperation(id: string): { id: string; created_at: string; updated_at: string } | null {
  const database = getDatabase();
  return database.prepare(`
    SELECT id, created_at, updated_at FROM operations WHERE id = ?
  `).get(id) as { id: string; created_at: string; updated_at: string } | null;
}

export function getLatestOperation(): { id: string; created_at: string; updated_at: string } | null {
  const database = getDatabase();
  return database.prepare(`
    SELECT id, created_at, updated_at FROM operations
    WHERE status = 'active'
    ORDER BY updated_at DESC LIMIT 1
  `).get() as { id: string; created_at: string; updated_at: string } | null;
}

// ============================================
// Messages
// ============================================

export function insertMessage(
  operationId: string,
  message: RawMessage & { isRejected?: boolean; rejectionReason?: string; modelCallId?: string }
): void {
  const database = getDatabase();
  database.prepare(`
    INSERT INTO messages (id, operation_id, source, date, content, language, received_at, is_rejected, rejection_reason, model_call_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    message.id,
    operationId,
    message.source,
    message.date,
    message.content,
    message.language,
    message.receivedAt,
    message.isRejected ? 1 : 0,
    message.rejectionReason || null,
    message.modelCallId || null
  );
}

export function getMessages(operationId: string): RawMessage[] {
  const database = getDatabase();
  return database.prepare(`
    SELECT id, source, date, content, language, received_at as receivedAt
    FROM messages WHERE operation_id = ? ORDER BY date, received_at
  `).all(operationId) as RawMessage[];
}

export function getAllMessagesWithRejections(operationId: string): (RawMessage & { isRejected: boolean; rejectionReason: string | null })[] {
  const database = getDatabase();
  return database.prepare(`
    SELECT id, source, date, content, language, received_at as receivedAt, is_rejected as isRejected, rejection_reason as rejectionReason
    FROM messages WHERE operation_id = ? ORDER BY date, received_at
  `).all(operationId) as (RawMessage & { isRejected: boolean; rejectionReason: string | null })[];
}

// ============================================
// Facts
// ============================================

export function insertFact(
  operationId: string,
  fact: ExtractedFact
): void {
  const database = getDatabase();
  database.prepare(`
    INSERT INTO facts (id, operation_id, message_id, type, source, date, confidence, data, raw_text, replaces_fact_id, is_stale, is_conflicting, conflict_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    fact.id,
    operationId,
    fact.id, // Using fact.id as message_id reference for simplicity
    fact.type,
    fact.source,
    fact.date,
    fact.confidence,
    JSON.stringify(fact.data),
    fact.rawText,
    fact.replacesFactId || null,
    fact.isStale ? 1 : 0,
    fact.isConflicting ? 1 : 0,
    fact.conflictReason || null
  );
}

export function getFacts(operationId: string, type?: string): ExtractedFact[] {
  const database = getDatabase();
  if (type) {
    return database.prepare(`
      SELECT * FROM facts WHERE operation_id = ? AND type = ? ORDER BY date, created_at
    `).all(operationId, type) as ExtractedFact[];
  }
  return database.prepare(`
    SELECT * FROM facts WHERE operation_id = ? ORDER BY date, created_at
  `).all(operationId) as ExtractedFact[];
}

export function getFactsByType(operationId: string): Record<string, ExtractedFact[]> {
  const database = getDatabase();
  const facts = database.prepare(`
    SELECT * FROM facts WHERE operation_id = ? ORDER BY date, created_at
  `).all(operationId) as ExtractedFact[];

  const grouped: Record<string, ExtractedFact[]> = {};
  for (const fact of facts) {
    if (!grouped[fact.type]) grouped[fact.type] = [];
    grouped[fact.type].push(fact);
  }
  return grouped;
}

export function markFactStale(operationId: string, factId: string, reason: string): void {
  const database = getDatabase();
  database.prepare(`
    UPDATE facts SET is_stale = 1, conflict_reason = ? WHERE id = ? AND operation_id = ?
  `).run(reason, factId, operationId);
}

export function markFactConflicting(operationId: string, factId: string, reason: string): void {
  const database = getDatabase();
  database.prepare(`
    UPDATE facts SET is_conflicting = 1, conflict_reason = ? WHERE id = ? AND operation_id = ?
  `).run(reason, factId, operationId);
}

// ============================================
// Model Calls
// ============================================

export function insertModelCall(operationId: string, trace: ModelCallTrace): void {
  const database = getDatabase();
  database.prepare(`
    INSERT INTO model_calls (id, operation_id, call_number, model_name, area_tag, input_text, output_text, input_tokens, output_tokens, total_tokens, status, duration_ms, timestamp, error_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `call-${trace.callNumber}-${Date.now()}`,
    operationId,
    trace.callNumber,
    trace.modelName,
    trace.areaTag,
    trace.input,
    trace.output,
    trace.inputTokens,
    trace.outputTokens,
    trace.totalTokens,
    trace.status,
    trace.durationMs,
    trace.timestamp,
    trace.errorMessage || null
  );
}

export function getModelCalls(operationId: string): ModelCallTrace[] {
  const database = getDatabase();
  return database.prepare(`
    SELECT call_number as callNumber, model_name as modelName, area_tag as areaTag, input_text as input, output_text as output,
           input_tokens as inputTokens, output_tokens as outputTokens, total_tokens as totalTokens,
           status, duration_ms as durationMs, timestamp, error_message as errorMessage
    FROM model_calls WHERE operation_id = ? ORDER BY call_number
  `).all(operationId) as ModelCallTrace[];
}

// ============================================
// Plans
// ============================================

export function savePlan(operationId: string, plan: OperationalPlan): void {
  const database = getDatabase();
  const existing = database.prepare(`
    SELECT MAX(version) as maxVersion FROM plans WHERE operation_id = ?
  `).get(operationId) as { maxVersion: number } | null;

  const version = (existing?.maxVersion || 0) + 1;

  database.prepare(`
    INSERT INTO plans (id, operation_id, version, shelter_plan, food_plan, transport_plan, medical_plan, budget_plan, shifts_plan, trace_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    plan.id,
    operationId,
    version,
    JSON.stringify(plan.shelter),
    JSON.stringify(plan.food),
    JSON.stringify(plan.transport),
    JSON.stringify(plan.medical),
    JSON.stringify(plan.budget),
    JSON.stringify(plan.shifts),
    JSON.stringify(plan.trace)
  );
}

export function getLatestPlan(operationId: string): OperationalPlan | null {
  const database = getDatabase();
  const row = database.prepare(`
    SELECT * FROM plans WHERE operation_id = ? ORDER BY version DESC LIMIT 1
  `).get(operationId) as {
    id: string;
    shelter_plan: string;
    food_plan: string;
    transport_plan: string;
    medical_plan: string;
    budget_plan: string;
    shifts_plan: string;
    trace_summary: string;
  } | null;

  if (!row) return null;

  const messages = getMessages(operationId);
  const trace = JSON.parse(row.trace_summary) as TraceSummary;
  const rejectedMessages = getRejectedMessages(operationId);

  return {
    id: row.id,
    createdAt: trace.calls[0]?.timestamp || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messageIds: messages.map(m => m.id),
    shelter: JSON.parse(row.shelter_plan),
    food: JSON.parse(row.food_plan),
    transport: JSON.parse(row.transport_plan),
    medical: JSON.parse(row.medical_plan),
    budget: JSON.parse(row.budget_plan),
    shifts: JSON.parse(row.shifts_plan),
    trace,
    rejectedMessages,
  };
}

export function getPlanHistory(operationId: string): { version: number; createdAt: string }[] {
  const database = getDatabase();
  return database.prepare(`
    SELECT version, created_at as createdAt FROM plans WHERE operation_id = ? ORDER BY version
  `).all(operationId) as { version: number; createdAt: string }[];
}

// ============================================
// Rejected Messages
// ============================================

export function insertRejectedMessage(operationId: string, rejection: RejectedMessage): void {
  const database = getDatabase();
  database.prepare(`
    INSERT INTO rejected_messages (id, operation_id, message_id, source, date, content, reason, rejected_at, model_call_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    rejection.messageId,
    operationId,
    rejection.messageId,
    rejection.source,
    rejection.date,
    rejection.content,
    rejection.reason,
    rejection.rejectedAt,
    rejection.modelCallId || null
  );
}

export function getRejectedMessages(operationId: string): RejectedMessage[] {
  const database = getDatabase();
  return database.prepare(`
    SELECT message_id as messageId, source, date, content, reason, rejected_at as rejectedAt, model_call_id as modelCallId
    FROM rejected_messages WHERE operation_id = ? ORDER BY rejected_at
  `).all(operationId) as RejectedMessage[];
}

// ============================================
// Trace Summary
// ============================================

export function buildTraceSummary(operationId: string): TraceSummary {
  const calls = getModelCalls(operationId);
  const totalInputTokens = calls.reduce((sum, c) => sum + c.inputTokens, 0);
  const totalOutputTokens = calls.reduce((sum, c) => sum + c.outputTokens, 0);
  const totalTokens = calls.reduce((sum, c) => sum + c.totalTokens, 0);

  const areaTags: AreaTag[] = ['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts'];
  const byArea: Record<AreaTag, { calls: number; tokens: number }> = {} as Record<AreaTag, { calls: number; tokens: number }>;

  for (const tag of areaTags) {
    const areaCalls = calls.filter(c => c.areaTag === tag);
    byArea[tag] = {
      calls: areaCalls.length,
      tokens: areaCalls.reduce((sum, c) => sum + c.totalTokens, 0),
    };
  }

  return {
    calls,
    totalInputTokens,
    totalOutputTokens,
    totalTokens,
    byArea,
  };
}