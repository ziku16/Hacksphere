-- SQLite Schema for ReliefOps AI

-- Enable foreign keys
PRAGMA foreign_keys = ON;

-- Operations table (each run creates an operation)
CREATE TABLE IF NOT EXISTS operations (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  message_file_path TEXT
);

-- Messages table (raw messages from file or API)
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  source TEXT NOT NULL,
  date TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL,
  received_at TEXT NOT NULL,
  is_rejected INTEGER NOT NULL DEFAULT 0,
  rejection_reason TEXT,
  model_call_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE
);

-- Extracted facts from messages
CREATE TABLE IF NOT EXISTS facts (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  type TEXT NOT NULL,
  source TEXT NOT NULL,
  date TEXT NOT NULL,
  confidence REAL NOT NULL,
  data TEXT NOT NULL, -- JSON
  raw_text TEXT NOT NULL,
  replaces_fact_id TEXT,
  is_stale INTEGER NOT NULL DEFAULT 0,
  is_conflicting INTEGER NOT NULL DEFAULT 0,
  conflict_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  FOREIGN KEY (replaces_fact_id) REFERENCES facts(id)
);

-- Model call traces
CREATE TABLE IF NOT EXISTS model_calls (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  call_number INTEGER NOT NULL,
  model_name TEXT NOT NULL,
  area_tag TEXT NOT NULL,
  input_text TEXT NOT NULL,
  output_text TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  total_tokens INTEGER NOT NULL,
  status TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  timestamp TEXT NOT NULL,
  error_message TEXT,
  FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE
);

-- Operational plans (versioned)
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  shelter_plan TEXT NOT NULL, -- JSON
  food_plan TEXT NOT NULL, -- JSON
  transport_plan TEXT NOT NULL, -- JSON
  medical_plan TEXT NOT NULL, -- JSON
  budget_plan TEXT NOT NULL, -- JSON
  shifts_plan TEXT NOT NULL, -- JSON
  trace_summary TEXT NOT NULL, -- JSON
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE
);

-- Rejected messages log
CREATE TABLE IF NOT EXISTS rejected_messages (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  source TEXT NOT NULL,
  date TEXT NOT NULL,
  content TEXT NOT NULL,
  reason TEXT NOT NULL,
  rejected_at TEXT NOT NULL,
  model_call_id TEXT,
  FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_messages_operation ON messages(operation_id);
CREATE INDEX IF NOT EXISTS idx_facts_operation ON facts(operation_id);
CREATE INDEX IF NOT EXISTS idx_facts_type ON facts(type);
CREATE INDEX IF NOT EXISTS idx_facts_message ON facts(message_id);
CREATE INDEX IF NOT EXISTS idx_model_calls_operation ON model_calls(operation_id);
CREATE INDEX IF NOT EXISTS idx_plans_operation ON plans(operation_id);
CREATE INDEX IF NOT EXISTS idx_rejected_operation ON rejected_messages(operation_id);