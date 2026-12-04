"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcessMessageRequestSchema = exports.RunOperationsRequestSchema = exports.AreaTagSchema = exports.TraceSummarySchema = exports.ModelCallTraceSchema = exports.ExtractedFactSchema = exports.RawMessageSchema = void 0;
const zod_1 = require("zod");
// Zod Schemas for Validation
exports.RawMessageSchema = zod_1.z.object({
    id: zod_1.z.string(),
    source: zod_1.z.string(),
    date: zod_1.z.string(),
    content: zod_1.z.string(),
    language: zod_1.z.enum(['english', 'roman_urdu', 'mixed']),
    receivedAt: zod_1.z.string(),
});
exports.ExtractedFactSchema = zod_1.z.object({
    id: zod_1.z.string(),
    type: zod_1.z.enum([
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
    source: zod_1.z.string(),
    date: zod_1.z.string(),
    confidence: zod_1.z.number().min(0).max(1),
    data: zod_1.z.record(zod_1.z.unknown()),
    rawText: zod_1.z.string(),
    replacesFactId: zod_1.z.string().optional(),
    isStale: zod_1.z.boolean(),
    isConflicting: zod_1.z.boolean(),
    conflictReason: zod_1.z.string().optional(),
});
exports.ModelCallTraceSchema = zod_1.z.object({
    callNumber: zod_1.z.number(),
    modelName: zod_1.z.string(),
    areaTag: zod_1.z.enum(['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts']),
    input: zod_1.z.string(),
    output: zod_1.z.string(),
    inputTokens: zod_1.z.number(),
    outputTokens: zod_1.z.number(),
    totalTokens: zod_1.z.number(),
    status: zod_1.z.enum(['success', 'error', 'timeout']),
    durationMs: zod_1.z.number(),
    timestamp: zod_1.z.string(),
    errorMessage: zod_1.z.string().optional(),
});
exports.TraceSummarySchema = zod_1.z.object({
    calls: zod_1.z.array(exports.ModelCallTraceSchema),
    totalInputTokens: zod_1.z.number(),
    totalOutputTokens: zod_1.z.number(),
    totalTokens: zod_1.z.number(),
    byArea: zod_1.z.record(zod_1.z.enum(['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts']), zod_1.z.object({ calls: zod_1.z.number(), tokens: zod_1.z.number() })),
});
exports.AreaTagSchema = zod_1.z.enum(['reading', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts']);
// API Schemas
exports.RunOperationsRequestSchema = zod_1.z.object({
    messageFilePath: zod_1.z.string(),
});
exports.ProcessMessageRequestSchema = zod_1.z.object({
    message: zod_1.z.object({
        source: zod_1.z.string(),
        date: zod_1.z.string(),
        content: zod_1.z.string(),
    }),
});
//# sourceMappingURL=schemas.js.map