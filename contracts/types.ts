/**
 * Shared contracts for ReliefOps AI
 * These types are shared between backend and frontend
 */

// ============================================
// Core Message Types
// ============================================

export interface RawMessage {
  id: string;
  source: string;
  date: string;
  content: string;
  language: 'english' | 'roman_urdu' | 'mixed';
  receivedAt: string;
}

export interface ParsedMessage {
  id: string;
  source: string;
  date: string;
  content: string;
  language: 'english' | 'roman_urdu' | 'mixed';
  receivedAt: string;
  extractedFacts: ExtractedFact[];
  isRejected: boolean;
  rejectionReason?: string;
  modelCallId?: string;
}

// ============================================
// Extracted Facts
// ============================================

export type FactType =
  | 'camp_info'
  | 'family_count'
  | 'ration_info'
  | 'supplier_price'
  | 'transport_info'
  | 'road_status'
  | 'medical_info'
  | 'budget_info'
  | 'volunteer_info'
  | 'operation_dates'
  | 'constraint'
  | 'irrelevant';

export interface ExtractedFact {
  id: string;
  type: FactType;
  source: string;
  date: string;
  confidence: number;
  data: Record<string, unknown>;
  rawText: string;
  replacesFactId?: string;
  isStale: boolean;
  isConflicting: boolean;
  conflictReason?: string;
}

// ============================================
// Model Call Trace
// ============================================

export type AreaTag = 'reading' | 'shelter' | 'food' | 'transport' | 'medical' | 'budget' | 'shifts';

export interface ModelCallTrace {
  callNumber: number;
  modelName: string;
  areaTag: AreaTag;
  input: string;
  output: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  status: 'success' | 'error' | 'timeout';
  durationMs: number;
  timestamp: string;
  errorMessage?: string;
}

export interface TraceSummary {
  calls: ModelCallTrace[];
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  byArea: Record<AreaTag, { calls: number; tokens: number }>;
}

// ============================================
// Planning Types
// ============================================

export interface Camp {
  id: string;
  name: string;
  capacity: number;
  currentOccupancy: number;
  womenChildrenCapacity: number;
  womenChildrenOccupancy: number;
  accessibleBy: ('truck' | 'pickup' | 'van')[];
}

export interface ShelterPlan {
  camps: Camp[];
  totalCapacity: number;
  totalOccupancy: number;
  totalWomenChildrenCapacity: number;
  totalWomenChildrenOccupancy: number;
  familiesNeedingShelter: number;
  beddingKitsNeeded: number;
  beddingKitCost: number;
  totalBeddingCost: number;
  constraints: string[];
}

export interface FoodPlan {
  familyCount: number;
  rationKgPerFamilyPerDay: number;
  days: number;
  totalRationKg: number;
  pricePerKg: number;
  totalFoodCost: number;
  supplierName: string;
  supplierPriceDate: string;
  dailyRequirementKg: number;
  deliverySchedule: DeliverySchedule[];
  constraints: string[];
}

export interface DeliverySchedule {
  day: number;
  date: string;
  rationKg: number;
  truckTrips: number;
  pickupTrips: number;
  vanTrips: number;
}

export interface Vehicle {
  id: string;
  type: 'truck' | 'pickup' | 'van';
  capacityKg: number;
  costPerTrip: number;
  hasGenerator: boolean;
  hasColdBox: boolean;
  accessibleCamps: string[];
}

export interface TransportPlan {
  vehicles: Vehicle[];
  roadClosures: RoadClosure[];
  dailyTrips: DailyTripPlan[];
  totalCost: number;
  constraints: string[];
}

export interface RoadClosure {
  location: string;
  description: string;
  affectedVehicleTypes: ('truck' | 'pickup' | 'van')[];
  source: string;
  date: string;
}

export interface DailyTripPlan {
  day: number;
  date: string;
  foodTrips: VehicleTrip[];
  medicalTrips: VehicleTrip[];
  shelterTrips: VehicleTrip[];
}

export interface VehicleTrip {
  vehicleId: string;
  vehicleType: 'truck' | 'pickup' | 'van';
  from: string;
  to: string;
  cargoType: 'food' | 'medical' | 'shelter';
  cargoWeightKg: number;
  cost: number;
}

export interface MedicalPlan {
  totalPeople: number;
  medicinePackCostPerPerson: number;
  totalMedicineCost: number;
  doctors: DoctorAvailability[];
  coldChainRequirements: ColdChainRequirement[];
  vaccineInsulinNeeds: number;
  dailySchedule: MedicalDailySchedule[];
  constraints: string[];
}

export interface DoctorAvailability {
  name: string;
  availableUntil: string; // e.g., "18:00"
  camps: string[];
  specialties: string[];
}

export interface ColdChainRequirement {
  item: string;
  quantity: number;
  requiresGenerator: boolean;
  requiresColdBox: boolean;
  transportVehicleType: 'van';
}

export interface MedicalDailySchedule {
  day: number;
  date: string;
  doctorShifts: DoctorShift[];
  medicineDeliveries: VehicleTrip[];
}

export interface DoctorShift {
  doctorName: string;
  campId: string;
  startTime: string;
  endTime: string;
}

export interface BudgetPlan {
  pools: BudgetPool[];
  allocations: BudgetAllocation[];
  totalAvailable: number;
  totalAllocated: number;
  remaining: number;
  constraints: string[];
}

export interface BudgetPool {
  id: string;
  name: string;
  purpose: 'food' | 'medical' | 'shelter_transport';
  totalAmount: number;
  releasedAmount: number;
  releaseSchedule: ReleaseSchedule[];
  spentAmount: number;
  remainingAmount: number;
  source: string;
  date: string;
}

export interface ReleaseSchedule {
  date: string;
  amount: number;
  description: string;
}

export interface BudgetAllocation {
  poolId: string;
  area: 'food' | 'medical' | 'shelter' | 'transport';
  amount: number;
  description: string;
}

export interface VolunteerShiftPlan {
  totalVolunteers: number;
  maxHoursPerDay: number;
  camps: CampShiftRequirement[];
  shifts: ShiftSchedule[];
  doctorCoverage: DoctorShiftCoverage[];
  constraints: string[];
}

export interface CampShiftRequirement {
  campId: string;
  campName: string;
  volunteersPerShift: number;
  shiftsPerDay: number;
  hoursPerShift: number;
  operatingHours: { start: string; end: string };
}

export interface ShiftSchedule {
  day: number;
  date: string;
  campId: string;
  shiftNumber: number;
  startTime: string;
  endTime: string;
  assignedVolunteers: number;
  requiredVolunteers: number;
}

export interface DoctorShiftCoverage {
  day: number;
  date: string;
  doctorName: string;
  campId: string;
  startTime: string;
  endTime: string;
}

// ============================================
// Operational Plan (Complete)
// ============================================

export interface OperationalPlan {
  id: string;
  createdAt: string;
  updatedAt: string;
  messageIds: string[];
  shelter: ShelterPlan;
  food: FoodPlan;
  transport: TransportPlan;
  medical: MedicalPlan;
  budget: BudgetPlan;
  shifts: VolunteerShiftPlan;
  trace: TraceSummary;
  rejectedMessages: RejectedMessage[];
}

export interface RejectedMessage {
  messageId: string;
  source: string;
  date: string;
  content: string;
  reason: string;
  rejectedAt: string;
  modelCallId?: string;
}

// ============================================
// API Request/Response Types
// ============================================

export interface RunOperationsRequest {
  messageFilePath: string;
}

export interface RunOperationsResponse {
  success: boolean;
  planId: string;
  plan: OperationalPlan;
  trace: TraceSummary;
  message: string;
}

export interface ProcessMessageRequest {
  message: {
    source: string;
    date: string;
    content: string;
  };
}

export interface ProcessMessageResponse {
  success: boolean;
  planId: string;
  plan: OperationalPlan;
  trace: TraceSummary;
  updatedAreas: AreaTag[];
  modelCallsUsed: number;
  message: string;
}

export interface CurrentPlanResponse {
  success: boolean;
  plan: OperationalPlan | null;
  message: string;
}

export interface TraceResponse {
  success: boolean;
  trace: TraceSummary;
  message: string;
}

export interface RejectionsResponse {
  success: boolean;
  rejections: RejectedMessage[];
  message: string;
}

export interface HealthResponse {
  success: boolean;
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  uptime: number;
}

export interface ExportResponse {
  success: boolean;
  data: {
    plan: OperationalPlan;
    trace: TraceSummary;
    rejections: RejectedMessage[];
  };
  filename: string;
  message: string;
}

// ============================================
// Zod Schemas for Validation
// ============================================

import { z } from 'zod';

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
  messageFilePath: z.string(),
});

export const ProcessMessageRequestSchema = z.object({
  message: z.object({
    source: z.string(),
    date: z.string(),
    content: z.string(),
  }),
});

export type RunOperationsRequest = z.infer<typeof RunOperationsRequestSchema>;
export type ProcessMessageRequest = z.infer<typeof ProcessMessageRequestSchema>;
export type RawMessage = z.infer<typeof RawMessageSchema>;
export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;
export type ModelCallTrace = z.infer<typeof ModelCallTraceSchema>;
export type TraceSummary = z.infer<typeof TraceSummarySchema>;
export type AreaTag = z.infer<typeof AreaTagSchema>;