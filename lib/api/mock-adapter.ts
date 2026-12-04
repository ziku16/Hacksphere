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

export interface MockMessageDetail {
  message: IncomingMessage;
  processingStatus: "validated" | "needs_review";
  extractedFacts: Array<{
    id: string;
    label: string;
    value: string;
    confidence: number;
    evidence: string;
    isConflicting: boolean;
  }>;
}

export interface MockDecision {
  id: string;
  title: string;
  area: string;
  sourceMessageIds: string[];
  sourceSummary: string;
  selectedValue: string;
  rule: string;
  supersededValue: string;
  status: "resolved" | "open";
}

const mockTrace: TraceSummary = {
  calls: [
    { callNumber: 1, modelName: "mock-model", areaTag: "reading", input: "Summarize incoming district messages.", output: "Extracted operational facts for the current plan.", inputTokens: 1420, outputTokens: 388, totalTokens: 1808, status: "success", durationMs: 1820, timestamp: "2026-12-04T09:36:00Z" },
    { callNumber: 2, modelName: "mock-model", areaTag: "shelter", input: "Validate camp capacities against family counts.", output: "Camp capacities validated; one requires review.", inputTokens: 610, outputTokens: 172, totalTokens: 782, status: "success", durationMs: 940, timestamp: "2026-12-04T09:37:12Z" },
    { callNumber: 3, modelName: "mock-model", areaTag: "food", input: "Calculate five-day ration requirements.", output: "Ration coverage calculated from the active supplier allocation.", inputTokens: 522, outputTokens: 164, totalTokens: 686, status: "success", durationMs: 814, timestamp: "2026-12-04T09:38:01Z" },
    { callNumber: 4, modelName: "mock-model", areaTag: "transport", input: "Reconcile route constraints and vehicle availability.", output: "Routes reconciled; one road restriction is being monitored.", inputTokens: 728, outputTokens: 202, totalTokens: 930, status: "success", durationMs: 1120, timestamp: "2026-12-04T09:39:45Z" },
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

const mockMessageDetails: MockMessageDetail[] = [
  {
    message: mockMessages[0],
    processingStatus: "needs_review",
    extractedFacts: [
      { id: "fact-001", label: "Road crossing", value: "Sujawal road crossing", confidence: 0.98, evidence: "Water level rising at Sujawal road crossing.", isConflicting: false },
      { id: "fact-002", label: "Additional boats", value: "2 boats requested", confidence: 0.94, evidence: "Requesting 2 additional boats.", isConflicting: true },
    ],
  },
  {
    message: mockMessages[1],
    processingStatus: "validated",
    extractedFacts: [
      { id: "fact-003", label: "Shelter occupancy", value: "86% in block B", confidence: 0.96, evidence: "Shelter block B is at 86% capacity.", isConflicting: false },
      { id: "fact-004", label: "Food stocks", value: "Within target", confidence: 0.88, evidence: "Food stocks remain within target.", isConflicting: false },
    ],
  },
  {
    message: mockMessages[2],
    processingStatus: "needs_review",
    extractedFacts: [
      { id: "fact-005", label: "Vehicle", value: "PK-07-442", confidence: 0.99, evidence: "Vehicle PK-07-442 delayed at Tando Bago checkpoint.", isConflicting: false },
      { id: "fact-006", label: "Delay", value: "Approximately 45 minutes", confidence: 0.91, evidence: "Delayed ... by approximately 45 minutes.", isConflicting: true },
    ],
  },
];

const mockDecisions: MockDecision[] = [
  { id: "decision-001", title: "Family count conflict", area: "Shelter", sourceMessageIds: ["msg-001", "msg-002"], sourceSummary: "District Control Room reported 96 families; Camp Lead reported 112 families for the same block.", selectedValue: "112 families", rule: "Use the higher family count when counts disagree.", supersededValue: "96 families", status: "resolved" },
  { id: "decision-002", title: "Route accessibility uncertain", area: "Transport", sourceMessageIds: ["msg-003"], sourceSummary: "Logistics Partner reported intermittent access at Tando Bago checkpoint.", selectedValue: "Monitor truck route", rule: "Keep route active when access is delayed but not confirmed closed.", supersededValue: "Route treated as clear", status: "open" },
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
  async getMessageDetails(): Promise<MockMessageDetail[]> { return mockMessageDetails; },
  async getDecisions(): Promise<MockDecision[]> { return mockDecisions; },
};

export function isMockAdapterEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_USE_MOCKS === "true";
}
