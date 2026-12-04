import { apiRequest } from "./client";
import type {
  CurrentPlanResponse,
  ExportResponse,
  ProcessMessageRequest,
  ProcessMessageResponse,
  RejectionsResponse,
  RunOperationsRequest,
  RunOperationsResponse,
  TraceResponse,
  HealthResponse,
} from "./types";

export const operationsApi = {
  runOperations: (body: RunOperationsRequest) => apiRequest<RunOperationsResponse>("/api/operations/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  processMessage: (body: ProcessMessageRequest) => apiRequest<ProcessMessageResponse>("/api/operations/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  getCurrentPlan: () => apiRequest<CurrentPlanResponse>("/api/operations/current"),
  getTrace: () => apiRequest<TraceResponse>("/api/operations/trace"),
  getRejections: () => apiRequest<RejectionsResponse>("/api/operations/rejections"),
  getHealth: () => apiRequest<HealthResponse>("/api/operations/health"),
  getExport: () => apiRequest<ExportResponse>("/api/operations/export"),
};

export type OperationsApi = typeof operationsApi;
