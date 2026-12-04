import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import { randomUUID } from 'crypto';
import { dirname, join, resolve } from 'path';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import type {
  RawMessage,
  ExtractedFact,
  ModelCallTrace,
  TraceSummary,
  OperationalPlan,
  RejectedMessage,
  AreaTag
} from '../contracts';

const configuredDatabasePath = process.env.DATABASE_PATH?.trim();
const DB_PATH = configuredDatabasePath
  ? resolve(process.cwd(), configuredDatabasePath)
  : join(process.cwd(), 'data', 'reliefops.db');
const DB_DIR = dirname(DB_PATH);
const SCHEMA_PATHS = [
  join(__dirname, 'schema.sql'),
  join(process.cwd(), 'src', 'db', 'schema.sql'),
];

if (!existsSync(DB_DIR)) {
  mkdirSync(DB_DIR, { recursive: true });
}

let db: Database | null = null;

export async function getDatabase(): Promise<Database> {
  if (!db) {
    db = await open({
      filename: DB_PATH,
      driver: sqlite3.Database,
    });
    const schemaPath = SCHEMA_PATHS.find(path => existsSync(path));
    if (!schemaPath) throw new Error('SQLite schema file not found');
    const schema = readFileSync(schemaPath, 'utf-8');
    await db.exec(schema);
    await db.exec('PRAGMA journal_mode = WAL;');
  }
  return db;
}

export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.close();
    db = null;
  }
}

// ============================================
// Operations
// ============================================

export async function createOperation(id: string, messageFilePath?: string): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  await database.run(`UPDATE operations SET status = 'completed', updated_at = ? WHERE status = 'active'`, now);
  await database.run(`
    INSERT INTO operations (id, created_at, updated_at, message_file_path)
    VALUES (?, ?, ?, ?)
  `, id, now, now, messageFilePath || null);
}

export async function updateOperationTimestamp(id: string): Promise<void> {
  const database = await getDatabase();
  await database.run(`
    UPDATE operations SET updated_at = ? WHERE id = ?
  `, new Date().toISOString(), id);
}

export async function getOperation(id: string): Promise<{ id: string; created_at: string; updated_at: string } | null> {
  const database = await getDatabase();
  return await database.get(`
    SELECT id, created_at, updated_at FROM operations WHERE id = ?
  `, id) as { id: string; created_at: string; updated_at: string } | null;
}

export async function getLatestOperation(): Promise<{ id: string; created_at: string; updated_at: string } | null> {
  const database = await getDatabase();
  return await database.get(`
    SELECT id, created_at, updated_at FROM operations
    WHERE status = 'active'
    ORDER BY updated_at DESC LIMIT 1
  `) as { id: string; created_at: string; updated_at: string } | null;
}

// ============================================
// Messages
// ============================================

export async function insertMessage(
  operationId: string,
  message: RawMessage & { isRejected?: boolean; rejectionReason?: string; modelCallId?: string }
): Promise<void> {
  const database = await getDatabase();
  await database.run(`
    INSERT INTO messages (id, operation_id, source, date, content, language, received_at, is_rejected, rejection_reason, model_call_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, message.id, operationId, message.source, message.date, message.content, message.language, message.receivedAt, message.isRejected ? 1 : 0, message.rejectionReason || null, message.modelCallId || null);
}

export async function getMessages(operationId: string): Promise<RawMessage[]> {
  const database = await getDatabase();
  return await database.all(`
    SELECT id, source, date, content, language, received_at as receivedAt
    FROM messages WHERE operation_id = ? ORDER BY date, received_at
  `, operationId) as RawMessage[];
}

export async function getAllMessagesWithRejections(operationId: string): Promise<(RawMessage & { isRejected: boolean; rejectionReason: string | null })[]> {
  const database = await getDatabase();
  return await database.all(`
    SELECT id, source, date, content, language, received_at as receivedAt, is_rejected as isRejected, rejection_reason as rejectionReason
    FROM messages WHERE operation_id = ? ORDER BY date, received_at
  `, operationId) as (RawMessage & { isRejected: boolean; rejectionReason: string | null })[];
}

// ============================================
// Facts
// ============================================

export async function insertFact(
  operationId: string,
  fact: ExtractedFact
): Promise<void> {
  const database = await getDatabase();
  await database.run(`
    INSERT INTO facts (id, operation_id, message_id, type, source, date, confidence, data, raw_text, replaces_fact_id, is_stale, is_conflicting, conflict_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, fact.id, operationId, fact.messageId || fact.id, fact.type, fact.source, fact.date, fact.confidence, JSON.stringify(fact.data), fact.rawText, fact.replacesFactId || null, fact.isStale ? 1 : 0, fact.isConflicting ? 1 : 0, fact.conflictReason || null);
}

interface FactRow {
  id: string;
  operation_id: string;
  message_id: string;
  type: ExtractedFact['type'];
  source: string;
  date: string;
  confidence: number;
  data: string | Record<string, unknown>;
  raw_text: string;
  replaces_fact_id: string | null;
  is_stale: number | boolean;
  is_conflicting: number | boolean;
  conflict_reason: string | null;
}

function hydrateFact(row: FactRow): ExtractedFact {
  let data: Record<string, unknown> = {};
  if (typeof row.data === 'string') {
    try {
      data = JSON.parse(row.data) as Record<string, unknown>;
    } catch {
      data = {};
    }
  } else if (row.data && typeof row.data === 'object') {
    data = row.data;
  }

  return {
    id: row.id,
    messageId: row.message_id,
    type: row.type,
    source: row.source,
    date: row.date,
    confidence: row.confidence,
    data,
    rawText: row.raw_text,
    replacesFactId: row.replaces_fact_id || undefined,
    isStale: Boolean(row.is_stale),
    isConflicting: Boolean(row.is_conflicting),
    conflictReason: row.conflict_reason || undefined,
  };
}

export async function getFacts(operationId: string, type?: string): Promise<ExtractedFact[]> {
  const database = await getDatabase();
  let rows: FactRow[];
  if (type) {
    rows = await database.all(`
      SELECT * FROM facts WHERE operation_id = ? AND type = ? ORDER BY date, created_at
    `, operationId, type) as FactRow[];
  } else {
    rows = await database.all(`
      SELECT * FROM facts WHERE operation_id = ? ORDER BY date, created_at
    `, operationId) as FactRow[];
  }
  return rows.map(hydrateFact);
}

export async function getFactsByType(operationId: string): Promise<Record<string, ExtractedFact[]>> {
  const facts = await getFacts(operationId);

  const grouped: Record<string, ExtractedFact[]> = {};
  for (const fact of facts) {
    if (!grouped[fact.type]) grouped[fact.type] = [];
    grouped[fact.type].push(fact);
  }
  return grouped;
}

export async function markFactStale(operationId: string, factId: string, reason: string): Promise<void> {
  const database = await getDatabase();
  await database.run(`
    UPDATE facts SET is_stale = 1, conflict_reason = ? WHERE id = ? AND operation_id = ?
  `, reason, factId, operationId);
}

export async function markFactConflicting(operationId: string, factId: string, reason: string): Promise<void> {
  const database = await getDatabase();
  await database.run(`
    UPDATE facts SET is_conflicting = 1, conflict_reason = ? WHERE id = ? AND operation_id = ?
  `, reason, factId, operationId);
}

// ============================================
// Model Calls
// ============================================

export async function insertModelCall(operationId: string, trace: ModelCallTrace): Promise<void> {
  const database = await getDatabase();
  await database.run(`
    INSERT INTO model_calls (id, operation_id, call_number, model_name, area_tag, input_text, output_text, input_tokens, output_tokens, total_tokens, status, duration_ms, timestamp, error_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, `call-${randomUUID()}`, operationId, trace.callNumber, trace.modelName, trace.areaTag, trace.input, trace.output, trace.inputTokens, trace.outputTokens, trace.totalTokens, trace.status, trace.durationMs, trace.timestamp, trace.errorMessage || null);
}

export async function getNextModelCallNumber(operationId: string): Promise<number> {
  const database = await getDatabase();
  const row = await database.get(`
    SELECT MAX(call_number) as maxCall FROM model_calls WHERE operation_id = ?
  `, operationId) as { maxCall: number | null } | undefined;
  return (row?.maxCall ?? 0) + 1;
}

export async function getModelCalls(operationId: string): Promise<ModelCallTrace[]> {
  const database = await getDatabase();
  return await database.all(`
    SELECT call_number as callNumber, model_name as modelName, area_tag as areaTag, input_text as input, output_text as output,
           input_tokens as inputTokens, output_tokens as outputTokens, total_tokens as totalTokens,
           status, duration_ms as durationMs, timestamp, error_message as errorMessage
    FROM model_calls WHERE operation_id = ? ORDER BY call_number
  `, operationId) as ModelCallTrace[];
}

// ============================================
// Plans
// ============================================

export async function savePlan(operationId: string, plan: OperationalPlan): Promise<void> {
  const database = await getDatabase();
  await database.exec('BEGIN IMMEDIATE TRANSACTION;');
  try {
    const existing = await database.get(`
      SELECT MAX(version) as maxVersion FROM plans WHERE operation_id = ?
    `, operationId) as { maxVersion: number } | null;

    const version = (existing?.maxVersion || 0) + 1;

    await database.run(`
      INSERT INTO plans (id, operation_id, version, shelter_plan, food_plan, transport_plan, medical_plan, budget_plan, shifts_plan, trace_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, plan.id, operationId, version, JSON.stringify(plan.shelter), JSON.stringify(plan.food), JSON.stringify(plan.transport), JSON.stringify(plan.medical), JSON.stringify(plan.budget), JSON.stringify(plan.shifts), JSON.stringify(plan.trace));
    await database.run('UPDATE operations SET updated_at = ? WHERE id = ?', plan.updatedAt, operationId);
    await database.exec('COMMIT;');
  } catch (error) {
    await database.exec('ROLLBACK;').catch(() => undefined);
    throw error;
  }
}

export async function getLatestPlan(operationId: string): Promise<OperationalPlan | null> {
  const database = await getDatabase();
  const row = await database.get(`
    SELECT * FROM plans WHERE operation_id = ? ORDER BY version DESC LIMIT 1
  `, operationId) as {
    id: string;
    shelter_plan: string;
    food_plan: string;
    transport_plan: string;
    medical_plan: string;
    budget_plan: string;
    shifts_plan: string;
    trace_summary: string;
    created_at: string;
  } | null;

  if (!row) return null;

  const messages = await getMessages(operationId);
  const trace = JSON.parse(row.trace_summary) as TraceSummary;
  const rejectedMessages = await getRejectedMessages(operationId);

  return {
    id: row.id,
    createdAt: row.created_at || trace.calls[0]?.timestamp || new Date().toISOString(),
    updatedAt: trace.calls.at(-1)?.timestamp || row.created_at || new Date().toISOString(),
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

export async function getPlanHistory(operationId: string): Promise<{ version: number; createdAt: string }[]> {
  const database = await getDatabase();
  return await database.all(`
    SELECT version, created_at as createdAt FROM plans WHERE operation_id = ? ORDER BY version
  `, operationId) as { version: number; createdAt: string }[];
}

// ============================================
// Rejected Messages
// ============================================

export async function insertRejectedMessage(operationId: string, rejection: RejectedMessage): Promise<void> {
  const database = await getDatabase();
  const rejectionId = `${rejection.messageId}-rejection-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await database.run(`
    INSERT INTO rejected_messages (id, operation_id, message_id, source, date, content, reason, rejected_at, model_call_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, rejectionId, operationId, rejection.messageId, rejection.source, rejection.date, rejection.content, rejection.reason, rejection.rejectedAt, rejection.modelCallId || null);
}

export async function getRejectedMessages(operationId: string): Promise<RejectedMessage[]> {
  const database = await getDatabase();
  return await database.all(`
    SELECT message_id as messageId, source, date, content, reason, rejected_at as rejectedAt, model_call_id as modelCallId
    FROM rejected_messages WHERE operation_id = ? ORDER BY rejected_at
  `, operationId) as RejectedMessage[];
}

// ============================================
// Trace Summary
// ============================================

export async function buildTraceSummary(operationId: string): Promise<TraceSummary> {
  const calls = await getModelCalls(operationId);
  const totalInputTokens = calls.reduce((sum, c) => sum + c.inputTokens, 0);
  const totalOutputTokens = calls.reduce((sum, c) => sum + c.outputTokens, 0);
  const totalTokens = calls.reduce((sum, c) => sum + c.totalTokens, 0);

  const areaTags: AreaTag[] = ['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts'];
  const byArea: Record<AreaTag, { calls: number; tokens: number }> = {
    reading: { calls: 0, tokens: 0 },
    shelter: { calls: 0, tokens: 0 },
    food: { calls: 0, tokens: 0 },
    transport: { calls: 0, tokens: 0 },
    medical: { calls: 0, tokens: 0 },
    budget: { calls: 0, tokens: 0 },
    shifts: { calls: 0, tokens: 0 },
  };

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
