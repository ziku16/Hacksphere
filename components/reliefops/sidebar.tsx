"use client";

import { BrainCircuit, Building2, ChevronRight, FileWarning, LayoutDashboard, LifeBuoy, Menu, MessageSquareText, PanelLeftClose, PanelLeftOpen, Settings2, ShieldCheck, type LucideIcon } from "lucide-react";
import type { ViewKey } from "./types";

const items: { key: ViewKey; label: string; short: string; icon: LucideIcon }[] = [
  { key: "command", label: "Operations Command Center", short: "Command", icon: LayoutDashboard },
  { key: "messages", label: "Message Intelligence", short: "Messages", icon: MessageSquareText },
  { key: "plan", label: "Five-Day Relief Plan", short: "Relief plan", icon: Building2 },
  { key: "decisions", label: "Conflicts & Decisions", short: "Decisions", icon: FileWarning },
  { key: "trace", label: "AI Execution Trace", short: "Trace", icon: BrainCircuit },
  { key: "health", label: "System Health", short: "Health", icon: ShieldCheck },
];

export function Sidebar({ activeView, collapsed, mobileOpen, onNavigate, onToggle, onCloseMobile }: { activeView: ViewKey; collapsed: boolean; mobileOpen: boolean; onNavigate: (view: ViewKey) => void; onToggle: () => void; onCloseMobile: () => void }) {
  return <>
    <div className={`${mobileOpen ? "fixed inset-0 z-20 bg-black/60 lg:hidden" : "hidden"}`} onClick={onCloseMobile} />
    <aside className={`${mobileOpen ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-30 flex w-[272px] flex-col border-r border-line bg-navy-900 text-slate-300 transition-transform duration-200 lg:translate-x-0 ${collapsed ? "lg:w-[82px]" : "lg:w-[272px]"}`}>
      <div className={`flex h-[78px] items-center border-b border-line ${collapsed ? "justify-center px-3" : "justify-between px-5"}`}><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-amber-500 text-navy-950 shadow-lg shadow-amber-950/30"><LifeBuoy size={19} strokeWidth={2.4} /></div>{!collapsed && <div><div className="text-[14px] font-bold tracking-[-.02em] text-ink">ReliefOps <span className="text-amber-400">AI</span></div><div className="mt-0.5 text-[10px] uppercase tracking-[.16em] text-muted">Command center</div></div>}</div>{!collapsed && <button onClick={onToggle} aria-label="Collapse sidebar" className="rounded-md p-1.5 text-muted hover:bg-white/[.06] hover:text-ink"><PanelLeftClose size={17} /></button>}</div>
      {collapsed && <button onClick={onToggle} aria-label="Expand sidebar" className="mx-auto mt-4 rounded-md p-1.5 text-muted hover:bg-white/[.06] hover:text-ink"><PanelLeftOpen size={17} /></button>}
      <nav className={`space-y-1 px-3 pt-7 ${collapsed ? "lg:px-2" : ""}`} aria-label="Primary navigation">{!collapsed && <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-muted">Workspace</div>}{items.map((item) => { const Icon = item.icon; const active = activeView === item.key; return <button key={item.key} onClick={() => { onNavigate(item.key); onCloseMobile(); }} aria-current={active ? "page" : undefined} title={collapsed ? item.label : undefined} className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${active ? "border border-amber-400/20 bg-amber-400/10 text-amber-300" : "text-muted hover:bg-white/[.05] hover:text-ink"} ${collapsed ? "justify-center px-0" : ""}`}><Icon size={17} strokeWidth={active ? 2.2 : 1.8} /><span className={collapsed ? "sr-only" : "text-[12px] font-medium"}>{collapsed ? item.short : item.label}</span>{active && !collapsed && <ChevronRight size={14} className="ml-auto" />}</button>; })}</nav>
      <div className={`mt-auto border-t border-line p-3 ${collapsed ? "lg:px-2" : ""}`}>{!collapsed && <div className="mb-3 rounded-lg border border-line bg-surface p-3"><div className="flex items-start gap-2.5"><div className="mt-0.5 rounded-md bg-emerald-400/10 p-1.5 text-emerald-300"><ShieldCheck size={14} /></div><div><div className="text-[11px] font-semibold text-ink">Evidence-first workflow</div><div className="mt-1 text-[10px] leading-4 text-muted">Every decision stays linked to its source.</div></div></div></div>}<button onClick={() => { onNavigate("health"); onCloseMobile(); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[12px] text-muted hover:bg-white/[.05] hover:text-ink ${collapsed ? "justify-center px-0" : ""}`} title={collapsed ? "System health" : undefined}><Settings2 size={17} /><span className={collapsed ? "sr-only" : ""}>System health</span></button><div className={`mt-2 flex items-center gap-3 border-t border-line pt-3 ${collapsed ? "justify-center" : "px-3"}`}><div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e4d4b9] text-[11px] font-bold text-navy-950">AR</div>{!collapsed && <div className="min-w-0"><div className="truncate text-[12px] font-semibold text-ink">Amina Rahman</div><div className="truncate text-[10px] text-muted">Operations lead</div></div>}</div></div>
    </aside>
  </>;
}

export function MobileMenuButton({ onClick }: { onClick: () => void }) { return <button onClick={onClick} aria-label="Open navigation" className="rounded-md p-1.5 text-muted hover:bg-surface2 hover:text-ink lg:hidden"><Menu size={20} /></button>; }
