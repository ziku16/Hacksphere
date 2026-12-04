import { z } from 'zod';
import type {
  RawMessage,
  ExtractedFact,
  ModelCallTrace,
  TraceSummary,
  AreaTag,
  ProcessMessageRequest,
} from './types';

// Zod Schemas for Validation

export const RawMessageSchema = z.object({
  id: z.string(),
  source: z.string(),
  date: z.string(),
  content: z.string(),
  language: z.enum(['english', 'roman_urdu', 'mixed']),
  receivedAt: z.string(),
});

export const ExtractedFactSchema = z.object({
  id: z.string(),
  type: z.enum([
    'camp_info',
    'family_count',
    'ration_info',
    'supplier_price',
    'transport_info',
    'road_status',
    'medical_info',
    'budget_info',
    'volunteer_info',
    'operation_dates',
    'constraint',
    'irrelevant',
  ]),
  source: z.string(),
  date: z.string(),
  confidence: z.number().min(0).max(1),
  data: z.record(z.unknown()),
  rawText: z.string(),
  replacesFactId: z.string().optional(),
  isStale: z.boolean(),
  isConflicting: z.boolean(),
  conflictReason: z.string().optional(),
});

export const ModelCallTraceSchema = z.object({
  callNumber: z.number(),
  modelName: z.string(),
  areaTag: z.enum(['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts']),
  input: z.string(),
  output: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  status: z.enum(['success', 'error', 'timeout']),
  durationMs: z.number(),
  timestamp: z.string(),
  errorMessage: z.string().optional(),
});

export const TraceSummarySchema = z.object({
  calls: z.array(ModelCallTraceSchema),
  totalInputTokens: z.number(),
  totalOutputTokens: z.number(),
  totalTokens: z.number(),
  byArea: z.record(
    z.enum(['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts']),
    z.object({ calls: z.number(), tokens: z.number() })
  ),
});

export const AreaTagSchema = z.enum(['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts']);

// API Schemas
export const RunOperationsRequestSchema = z.object({
  file: z.object({
    name: z.string().min(1),
    type: z.string(),
    size: z.number().int().nonnegative(),
  }),
});

export const ProcessMessageRequestSchema = z.object({
  message: z.object({
    source: z.string().min(1),
    date: z.string().min(1),
    content: z.string().min(1),
  }),
});

// Type exports from Zod
export type RawMessageZod = z.infer<typeof RawMessageSchema>;
export type ExtractedFactZod = z.infer<typeof ExtractedFactSchema>;
export type ModelCallTraceZod = z.infer<typeof ModelCallTraceSchema>;
export type TraceSummaryZod = z.infer<typeof TraceSummarySchema>;
export type AreaTagZod = z.infer<typeof AreaTagSchema>;
export type RunOperationsRequestZod = z.infer<typeof RunOperationsRequestSchema>;
export type ProcessMessageRequestZod = z.infer<typeof ProcessMessageRequestSchema>;
