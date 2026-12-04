/**
 * Frontend view of the current backend contract.
 * Keep this file aligned with contracts/types.ts until the contract is
 * published as a shared package. No response normalization happens here.
 */

export type AreaTag = "reading" | "shelter" | "food" | "transport" | "medical" | "budget" | "shifts";
export type MessageLanguage = "english" | "roman_urdu" | "mixed";

export interface IncomingMessage {
  id: string;
  source: string;
  date: string;
  content: string;
  language: MessageLanguage;
  receivedAt: string;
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

export interface AIExecutionTrace {
  callNumber: number;
  modelName: string;
  areaTag: AreaTag;
  input: string;
  output: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  status: "success" | "error" | "timeout";
  durationMs: number;
  timestamp: string;
  errorMessage?: string;
}

export interface TraceSummary {
  calls: AIExecutionTrace[];
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  byArea: Record<AreaTag, { calls: number; tokens: number }>;
}

export interface Camp {
  id: string;
  name: string;
  capacity: number;
  currentOccupancy: number;
  womenChildrenCapacity: number;
  womenChildrenOccupancy: number;
  accessibleBy: ("truck" | "pickup" | "van")[];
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

export interface DeliverySchedule {
  day: number;
  date: string;
  rationKg: number;
  truckTrips: number;
  pickupTrips: number;
  vanTrips: number;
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

export interface Vehicle {
  id: string;
  type: "truck" | "pickup" | "van";
  capacityKg: number;
  costPerTrip: number;
  hasGenerator: boolean;
  hasColdBox: boolean;
  accessibleCamps: string[];
}

export interface RoadClosure {
  location: string;
  description: string;
  affectedVehicleTypes: ("truck" | "pickup" | "van")[];
  source: string;
  date: string;
}

export interface VehicleTrip {
  vehicleId: string;
  vehicleType: "truck" | "pickup" | "van";
  from: string;
  to: string;
  cargoType: "food" | "medical" | "shelter";
  cargoWeightKg: number;
  cost: number;
}

export interface DailyTripPlan {
  day: number;
  date: string;
  foodTrips: VehicleTrip[];
  medicalTrips: VehicleTrip[];
  shelterTrips: VehicleTrip[];
}

export interface TransportPlan {
  vehicles: Vehicle[];
  roadClosures: RoadClosure[];
  dailyTrips: DailyTripPlan[];
  totalCost: number;
  constraints: string[];
}

export interface DoctorAvailability {
  name: string;
  availableUntil: string;
  camps: string[];
  specialties: string[];
}

export interface ColdChainRequirement {
  item: string;
  quantity: number;
  requiresGenerator: boolean;
  requiresColdBox: boolean;
  transportVehicleType: "van";
}

export interface DoctorShift {
  doctorName: string;
  campId: string;
  startTime: string;
  endTime: string;
}

export interface MedicalDailySchedule {
  day: number;
  date: string;
  doctorShifts: DoctorShift[];
  medicineDeliveries: VehicleTrip[];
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

export interface ReleaseSchedule {
  date: string;
  amount: number;
  description: string;
}

export interface BudgetPool {
  id: string;
  name: string;
  purpose: "food" | "medical" | "shelter_transport";
  totalAmount: number;
  releasedAmount: number;
  releaseSchedule: ReleaseSchedule[];
  spentAmount: number;
  remainingAmount: number;
  source: string;
  date: string;
}

export interface BudgetAllocation {
  poolId: string;
  area: "food" | "medical" | "shelter" | "transport";
  amount: number;
  description: string;
}

export interface BudgetPlan {
  pools: BudgetPool[];
  allocations: BudgetAllocation[];
  totalAvailable: number;
  totalAllocated: number;
  remaining: number;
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

export interface VolunteerShiftPlan {
  totalVolunteers: number;
  maxHoursPerDay: number;
  camps: CampShiftRequirement[];
  shifts: ShiftSchedule[];
  doctorCoverage: DoctorShiftCoverage[];
  constraints: string[];
}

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

export interface RunOperationsRequest {
  messageFilePath: string;
}

export interface ProcessMessageRequest {
  message: { source: string; date: string; content: string };
}

export interface RunOperationsResponse {
  success: boolean;
  planId: string;
  plan: OperationalPlan;
  trace: TraceSummary;
  message: string;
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
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  version: string;
  uptime: number;
}

export interface ExportResponse {
  success: boolean;
  data: { plan: OperationalPlan; trace: TraceSummary; rejections: RejectedMessage[] };
  filename: string;
  message: string;
}
