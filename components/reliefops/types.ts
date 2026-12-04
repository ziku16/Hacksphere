import type { MockDecision, MockMessageDetail } from "@/lib/api/mock-adapter";
import type { HealthResponse, IncomingMessage, OperationalPlan, RejectedMessage, TraceSummary } from "@/lib/api/types";

export type ViewKey = "command" | "messages" | "plan" | "decisions" | "trace" | "health";

export interface WorkspaceData {
  plan: OperationalPlan;
  trace: TraceSummary | null;
  rejections: RejectedMessage[];
  health: HealthResponse | null;
  messages: IncomingMessage[];
  messageDetails: MockMessageDetail[];
  decisions: MockDecision[];
  traceError?: string;
  rejectionError?: string;
  healthError?: string;
}

export interface UpdateResult {
  response: import("@/lib/api/types").ProcessMessageResponse;
  durationMs: number;
}
