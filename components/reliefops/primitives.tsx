import type { ReactNode } from "react";
import { AlertTriangle, CircleHelp, LoaderCircle, type LucideIcon } from "lucide-react";

export type Tone = "healthy" | "pending" | "warning" | "critical" | "updated" | "neutral";

const toneClasses: Record<Tone, string> = {
  healthy: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
  pending: "border-sky-400/20 bg-sky-400/10 text-sky-300",
  warning: "border-amber-400/20 bg-amber-400/10 text-amber-300",
  critical: "border-red-400/20 bg-red-400/10 text-red-300",
  updated: "border-blue-400/20 bg-blue-400/10 text-blue-300",
  neutral: "border-slate-500/20 bg-slate-500/10 text-slate-300",
};

export function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.08em] ${toneClasses[tone]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{children}</span>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-surface shadow-panel ${className}`}>{children}</section>;
}

export function SectionHeading({ eyebrow, title, detail, action }: { eyebrow?: string; title: string; detail?: string; action?: ReactNode }) {
  return <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4"><div>{eyebrow && <div className="mb-1 text-[10px] font-semibold uppercase tracking-[.16em] text-amber-400">{eyebrow}</div>}<h2 className="text-[15px] font-bold tracking-[-.02em] text-ink">{title}</h2>{detail && <p className="mt-1 text-[11px] leading-4 text-muted">{detail}</p>}</div>{action}</div>;
}

export function EmptyState({ title, detail, icon: Icon = CircleHelp }: { title: string; detail: string; icon?: LucideIcon }) {
  return <div className="flex min-h-[180px] flex-col items-center justify-center px-6 text-center"><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface2 text-muted"><Icon size={17} /></div><div className="mt-3 text-[12px] font-semibold text-ink">{title}</div><p className="mt-1 max-w-sm text-[11px] leading-4 text-muted">{detail}</p></div>;
}

export function ErrorState({ message }: { message: string }) {
  return <div className="flex min-h-[180px] flex-col items-center justify-center px-6 text-center"><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-400/20 bg-red-400/10 text-red-300"><AlertTriangle size={17} /></div><div className="mt-3 text-[12px] font-semibold text-ink">Unable to load this section</div><p className="mt-1 max-w-sm text-[11px] leading-4 text-muted">{message}</p></div>;
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return <div className="animate-pulse divide-y divide-line">{Array.from({ length: rows }).map((_, index) => <div className="flex items-center gap-3 px-5 py-4" key={index}><div className="h-8 w-8 rounded-lg bg-surface2" /><div className="flex-1"><div className="h-2.5 w-2/5 rounded bg-surface2" /><div className="mt-2 h-2 w-3/5 rounded bg-surface2" /></div><div className="h-2 w-10 rounded bg-surface2" /></div>)}</div>;
}

export function MetricTile({ label, value, detail, icon: Icon, tone = "updated" }: { label: string; value: string; detail: string; icon: LucideIcon; tone?: Tone }) {
  return <div className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-amber-400/30"><div className="flex items-start justify-between"><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface2 text-amber-300"><Icon size={16} /></div><StatusPill tone={tone}>Live</StatusPill></div><div className="mt-5 text-[10px] font-semibold uppercase tracking-[.12em] text-muted">{label}</div><div className="mt-1 font-mono text-[26px] font-bold tracking-[-.05em] text-ink">{value}</div><div className="mt-1 text-[11px] text-muted">{detail}</div></div>;
}

export function InlineLoader() { return <LoaderCircle size={14} className="animate-spin text-amber-400" />; }
export function formatNumber(value: number): string { return new Intl.NumberFormat("en-US").format(value); }
export function formatCurrency(value: number): string { return `PKR ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value)}`; }
export function formatTime(value: string): string { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
export function formatDate(value: string): string { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString([], { month: "short", day: "numeric" }); }
export function percent(numerator: number, denominator: number): number | null { if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null; return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100))); }
