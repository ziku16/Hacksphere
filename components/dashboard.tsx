"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Download, LifeBuoy, RefreshCw } from "lucide-react";
import { activeOperationsApi, ApiClientError, isMockAdapterEnabled } from "@/lib/api";
import { mockOperationsApi } from "@/lib/api/mock-adapter";
import type { ProcessMessageResponse } from "@/lib/api/types";
import { CommandCenter } from "./reliefops/command-center";
import { ConflictsDecisions } from "./reliefops/conflicts-decisions";
import { MessageIntelligence } from "./reliefops/message-intelligence";
import { LoadingState, EmptyState, ErrorState, Panel, StatusPill } from "./reliefops/primitives";
import { ReliefPlan } from "./reliefops/relief-plan";
import { MobileMenuButton, Sidebar } from "./reliefops/sidebar";
import { SystemHealth } from "./reliefops/system-health";
import { TraceViewer } from "./reliefops/trace-viewer";
import type { ViewKey, WorkspaceData } from "./reliefops/types";

type LoadState = { status: "loading" | "error" | "empty" | "success"; data?: WorkspaceData; error?: string };

const pageMeta: Record<ViewKey, { eyebrow: string; title: string; detail: string }> = {
  command: { eyebrow: "Operations Command Center", title: "Operational picture", detail: "A concise view of readiness, warnings and the evidence driving the current plan." },
  messages: { eyebrow: "Message Intelligence", title: "Incoming evidence", detail: "Inspect original field messages, extracted facts and incremental updates." },
  plan: { eyebrow: "Five-Day Relief Plan", title: "Resource plan", detail: "Detailed allocations for shelter, food, transport, medical, budget and shifts." },
  decisions: { eyebrow: "Conflicts & Decisions", title: "Evidence review", detail: "See how conflicting information is resolved or rejected." },
  trace: { eyebrow: "AI Execution Trace", title: "Model execution", detail: "Inspect provider-reported calls, inputs, outputs and token usage." },
  health: { eyebrow: "System Health", title: "Backend status", detail: "Monitor the health response that powers this command center." },
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return error instanceof Error ? error.message : "Check the backend URL and try again.";
}

export default function Dashboard() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [activeView, setActiveView] = useState<ViewKey>("command");
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const loadWorkspace = useCallback(async () => {
    setLoadState((previous) => previous.status === "success" ? previous : { status: "loading" });
    const [planResult, traceResult, rejectionResult, healthResult] = await Promise.allSettled([
      activeOperationsApi.getCurrentPlan(), activeOperationsApi.getTrace(), activeOperationsApi.getRejections(), activeOperationsApi.getHealth(),
    ]);
    setHealthStatus(
      healthResult.status === "fulfilled"
        ? healthResult.value.status
        : null
    );

    if (planResult.status === "rejected") { setLoadState({ status: "error", error: errorMessage(planResult.reason) }); return; }
    if (!planResult.value.plan) { setLoadState({ status: "empty" }); return; }
    const mockData = isMockAdapterEnabled() ? await Promise.all([mockOperationsApi.getIncomingMessages(), mockOperationsApi.getMessageDetails(), mockOperationsApi.getDecisions()]) : [[], [], []];
    setLoadState({ status: "success", data: {
      plan: planResult.value.plan,
      trace: traceResult.status === "fulfilled" ? traceResult.value.trace : null,
      rejections: rejectionResult.status === "fulfilled" ? rejectionResult.value.rejections : [],
      health: healthResult.status === "fulfilled" ? healthResult.value : null,
      messages: mockData[0],
      messageDetails: mockData[1],
      decisions: mockData[2],
      traceError: traceResult.status === "rejected" ? errorMessage(traceResult.reason) : undefined,
      rejectionError: rejectionResult.status === "rejected" ? errorMessage(rejectionResult.reason) : undefined,
      healthError: healthResult.status === "rejected" ? errorMessage(healthResult.reason) : undefined,
    } });
  }, []);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);

  async function handleExport() {
    setNotice("");
    try {
      const result = await activeOperationsApi.getExport();
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = result.filename; link.click(); URL.revokeObjectURL(url); setNotice("Plan export downloaded.");
    } catch (error) { setNotice(errorMessage(error)); }
  }

  function applyMessageUpdate(response: ProcessMessageResponse, durationMs: number) {
    setLoadState((previous) => previous.data ? { ...previous, data: { ...previous.data, plan: response.plan, trace: response.trace } } : previous);
    setNotice(`${response.message} ${response.modelCallsUsed} model calls used · client request ${durationMs} ms.`);
  }

  const meta = pageMeta[activeView];
  const page =
    loadState.status === "loading"
      ? <div className="grid gap-5 lg:grid-cols-[1.3fr_.7fr]"><Panel><LoadingState rows={7} /></Panel><Panel><LoadingState rows={4} /></Panel></div>
      : loadState.status === "error"
        ? <Panel><ErrorState message={loadState.error ?? "The current operation could not be loaded."} /></Panel>
        : activeView === "messages"
          ? <MessageIntelligence messages={loadState.data?.messages ?? []} details={loadState.data?.messageDetails ?? []} onNavigate={setActiveView} onRefresh={loadWorkspace} onMessageProcessed={applyMessageUpdate} />
          : activeView === "decisions"
            ? <ConflictsDecisions decisions={loadState.data?.decisions ?? []} rejections={loadState.data?.rejections ?? []} error={loadState.data?.rejectionError} />
            : activeView === "trace"
              ? <TraceViewer trace={loadState.data?.trace ?? null} error={loadState.data?.traceError} />
              : activeView === "health"
                ? <SystemHealth health={loadState.data?.health ?? null} error={loadState.data?.healthError} />
                : loadState.status === "empty"
                  ? <Panel><EmptyState icon={LifeBuoy} title="No operational plan yet" detail="Run an initial TXT operation or process a new message to create the first five-day plan." /></Panel>
                  : loadState.data
                    ? activeView === "command"
                      ? <CommandCenter plan={loadState.data.plan} onNavigate={setActiveView} />
                      : <ReliefPlan plan={loadState.data.plan} />
                    : null;

  return <div className="min-h-screen bg-mist text-ink"><Sidebar activeView={activeView} collapsed={collapsed} mobileOpen={mobileOpen} onNavigate={setActiveView} onToggle={() => setCollapsed(!collapsed)} onCloseMobile={() => setMobileOpen(false)} /><main className={`min-h-screen transition-[margin] duration-200 ${collapsed ? "lg:ml-[82px]" : "lg:ml-[272px]"}`}><header className="sticky top-0 z-10 flex min-h-[78px] items-center justify-between border-b border-line bg-navy-900/95 px-5 backdrop-blur lg:px-8"><div className="flex items-center gap-3"><MobileMenuButton onClick={() => setMobileOpen(true)} /><div><div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.15em] text-amber-400"><span>Operation</span><span className="h-1 w-1 rounded-full bg-amber-400" /><span>Phase 04</span></div><h1 className="mt-1 text-[17px] font-bold tracking-[-.03em] text-ink">Sindh flood response</h1></div></div><div className="flex items-center gap-2"><button onClick={() => void loadWorkspace()} aria-label="Refresh operation data" className="rounded-lg border border-line p-2 text-muted hover:bg-surface2 hover:text-ink"><RefreshCw size={16} /></button><button onClick={() => void handleExport()} className="hidden items-center gap-2 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold text-slate-300 hover:bg-surface2 hover:text-ink sm:flex"><Download size={14} /> Export</button><div className="relative"><button onClick={() => setNotificationOpen(!notificationOpen)} aria-label="Notifications" className="relative rounded-lg border border-line p-2 text-muted hover:bg-surface2 hover:text-ink"><Bell size={16} /><span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 ring-2 ring-navy-900" /></button>{notificationOpen && <div className="absolute right-0 top-11 z-20 w-72 rounded-lg border border-line bg-surface p-4 shadow-xl"><div className="text-[12px] font-bold text-ink">Command center notifications</div><p className="mt-2 text-[11px] leading-4 text-muted">Warnings and status updates are derived from the active plan response.</p></div>}</div><div className="hidden h-8 w-px bg-line sm:block" /><div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e4d4b9] text-[11px] font-bold text-navy-950">AR</div></div></header><div className="mx-auto max-w-[1600px] px-5 py-7 lg:px-8 lg:py-8"><div className="mb-7 flex flex-col justify-between gap-4 xl:flex-row xl:items-end"><div><div className="mb-2 text-[10px] font-bold uppercase tracking-[.16em] text-amber-400">{meta.eyebrow}</div><h2 className="text-[27px] font-bold tracking-[-.05em] text-ink">{meta.title}</h2><p className="mt-1 max-w-2xl text-[13px] text-muted">{meta.detail}</p></div><div className="flex flex-wrap items-center gap-2 text-[10px] text-muted"><StatusPill tone={healthStatus === "healthy" ? "healthy" : healthStatus === "degraded" ? "warning" : healthStatus ? "critical" : "neutral"}>{loadState.status === "loading" ? "Connecting" : healthStatus ?? "Unavailable"}</StatusPill><span className="hidden h-1 w-1 rounded-full bg-line sm:block" />{isMockAdapterEnabled() ? <StatusPill tone="warning">Development mock</StatusPill> : <span>Backend-connected mode</span>}</div></div>{notice && <div className="mb-5 rounded-lg border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-[11px] text-amber-200">{notice}</div>}{page}<footer className="mt-8 flex flex-col justify-between gap-2 border-t border-line pt-5 text-[10px] text-muted sm:flex-row"><span>ReliefOps AI · Evidence-first humanitarian operations</span><span>All displayed operational values come from the active plan response or development mock adapter.</span></footer></div></main></div>;
}
