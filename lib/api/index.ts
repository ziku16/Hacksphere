import { isMockAdapterEnabled, mockOperationsApi } from "./mock-adapter";
import { operationsApi } from "./operations";

export const activeOperationsApi = isMockAdapterEnabled() ? mockOperationsApi : operationsApi;

export { isMockAdapterEnabled } from "./mock-adapter";
export { ApiClientError, getApiUrl } from "./client";
export type {
  AIExecutionTrace,
  AreaTag,
  CurrentPlanResponse,
  ExportResponse,
  HealthResponse,
  IncomingMessage,
  OperationalPlan,
  ProcessMessageRequest,
  ProcessMessageResponse,
  RejectedMessage,
  RejectionsResponse,
  RunOperationsRequest,
  RunOperationsResponse,
  TraceResponse,
  TraceSummary,
} from "./types";
