import type {
  CurrentPlanResponse,
  ExportResponse,
  HealthResponse,
  IncomingMessage,
  ProcessMessageRequest,
  ProcessMessageResponse,
  RejectedMessage,
  RejectionsResponse,
  RunOperationsRequest,
  RunOperationsResponse,
  TraceResponse,
  TraceSummary,
  OperationalPlan,
} from "./types";

const mockTrace: TraceSummary = {
  calls: [
    { callNumber: 1, modelName: "claude-3-5-sonnet", areaTag: "reading", input: "Summarize 8 incoming district messages.", output: "Extracted 23 operational facts across 5 districts.", inputTokens: 1420, outputTokens: 388, totalTokens: 1808, status: "success", durationMs: 1820, timestamp: "2026-12-04T09:36:00Z" },
    { callNumber: 2, modelName: "gpt-4o-mini", areaTag: "shelter", input: "Validate camp capacities against family counts.", output: "14 camps validated; Keti Bandar requires review.", inputTokens: 610, outputTokens: 172, totalTokens: 782, status: "success", durationMs: 940, timestamp: "2026-12-04T09:37:12Z" },
    { callNumber: 3, modelName: "gpt-4o-mini", areaTag: "food", input: "Calculate five-day ration requirements.", output: "92% coverage within current supplier allocation.", inputTokens: 522, outputTokens: 164, totalTokens: 686, status: "success", durationMs: 814, timestamp: "2026-12-04T09:38:01Z" },
    { callNumber: 4, modelName: "claude-3-5-sonnet", areaTag: "transport", input: "Reconcile route constraints and vehicle availability.", output: "8 routes active; one road closure is being monitored.", inputTokens: 728, outputTokens: 202, totalTokens: 930, status: "success", durationMs: 1120, timestamp: "2026-12-04T09:39:45Z" },
  ],
  totalInputTokens: 3280,
  totalOutputTokens: 926,
  totalTokens: 4206,
  byArea: { reading: { calls: 1, tokens: 1808 }, shelter: { calls: 1, tokens: 782 }, food: { calls: 1, tokens: 686 }, transport: { calls: 1, tokens: 930 }, medical: { calls: 0, tokens: 0 }, budget: { calls: 0, tokens: 0 }, shifts: { calls: 0, tokens: 0 } },
};

const mockPlan: OperationalPlan = {
  id: "mock-plan-phase-04",
  createdAt: "2026-12-04T09:30:00Z",
  updatedAt: "2026-12-04T09:42:00Z",
  messageIds: ["msg-001", "msg-002", "msg-003"],
  shelter: { camps: [{ id: "camp-kb", name: "Keti Bandar Camp", capacity: 1200, currentOccupancy: 1032, womenChildrenCapacity: 700, womenChildrenOccupancy: 594, accessibleBy: ["pickup", "van"] }], totalCapacity: 16000, totalOccupancy: 13920, totalWomenChildrenCapacity: 9300, totalWomenChildrenOccupancy: 7900, familiesNeedingShelter: 18420, beddingKitsNeeded: 9800, beddingKitCost: 1250, totalBeddingCost: 12250000, constraints: ["Keti Bandar capacity requires review"] },
  food: { familyCount: 18420, rationKgPerFamilyPerDay: 1.5, days: 5, totalRationKg: 138150, pricePerKg: 245, totalFoodCost: 33846750, supplierName: "Sindh Relief Foods", supplierPriceDate: "2026-12-03", dailyRequirementKg: 27630, deliverySchedule: [], constraints: [] },
  transport: { vehicles: [], roadClosures: [{ location: "Tando Bago checkpoint", description: "Intermittent access delay", affectedVehicleTypes: ["truck"], source: "Logistics Partner", date: "2026-12-04" }], dailyTrips: [], totalCost: 4800000, constraints: [] },
  medical: { totalPeople: 96180, medicinePackCostPerPerson: 85, totalMedicineCost: 8175300, doctors: [], coldChainRequirements: [], vaccineInsulinNeeds: 0, dailySchedule: [], constraints: [] },
  budget: { pools: [], allocations: [], totalAvailable: 7800000, totalAllocated: 4789200, remaining: 3010800, constraints: [] },
  shifts: { totalVolunteers: 126, maxHoursPerDay: 8, camps: [], shifts: [], doctorCoverage: [], constraints: [] },
  trace: mockTrace,
  rejectedMessages: [],
};

const mockMessages: IncomingMessage[] = [
  { id: "msg-001", source: "District Control Room", date: "2026-12-04", content: "Water level rising at Sujawal road crossing. Requesting 2 additional boats.", language: "english", receivedAt: "2026-12-04T09:28:00Z" },
  { id: "msg-002", source: "Camp Lead / Keti Bandar", date: "2026-12-04", content: "Shelter block B is at 86% capacity. Food stocks remain within target.", language: "english", receivedAt: "2026-12-04T09:04:00Z" },
  { id: "msg-003", source: "Logistics Partner", date: "2026-12-04", content: "Vehicle PK-07-442 delayed at Tando Bago checkpoint by approximately 45 minutes.", language: "english", receivedAt: "2026-12-04T08:42:00Z" },
];

export const mockOperationsApi = {
  async runOperations(_body: RunOperationsRequest): Promise<RunOperationsResponse> { return { success: true, planId: mockPlan.id, plan: mockPlan, trace: mockTrace, message: "Mock operation completed." }; },
  async processMessage(_body: ProcessMessageRequest): Promise<ProcessMessageResponse> { return { success: true, planId: mockPlan.id, plan: mockPlan, trace: mockTrace, updatedAreas: ["shelter", "transport"], modelCallsUsed: mockTrace.calls.length, message: "Mock message processed." }; },
  async getCurrentPlan(): Promise<CurrentPlanResponse> { return { success: true, plan: mockPlan, message: "Mock current plan." }; },
  async getTrace(): Promise<TraceResponse> { return { success: true, trace: mockTrace, message: "Mock trace." }; },
  async getRejections(): Promise<RejectionsResponse> { return { success: true, rejections: mockPlan.rejectedMessages, message: "Mock rejections." }; },
  async getHealth(): Promise<HealthResponse> { return { success: true, status: "healthy", timestamp: "2026-12-04T09:42:00Z", version: "mock", uptime: 3600 }; },
  async getExport(): Promise<ExportResponse> { return { success: true, data: { plan: mockPlan, trace: mockTrace, rejections: mockPlan.rejectedMessages }, filename: "reliefops-mock-plan.json", message: "Mock export." }; },
  async getIncomingMessages(): Promise<IncomingMessage[]> { return mockMessages; },
};

export function isMockAdapterEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_USE_MOCKS === "true";
}
