import { useState, useRef } from "react";
import { useRoute, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  Printer, ArrowLeft, Download, RefreshCw, AlertTriangle, ShieldAlert,
  CheckCircle2, TrendingUp, TrendingDown, Minus, BarChart3, DollarSign,
  Clock, Calendar, FileWarning, ChevronRight, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

type RiskStatus = "open" | "mitigating" | "closed" | "accepted";
type IssueSeverity = "low" | "medium" | "high" | "critical";
type IssueStatus = "open" | "investigating" | "action_required" | "resolved" | "closed";

interface Risk {
  id: string;
  title: string;
  category: string;
  description: string;
  probability: number;
  impact: number;
  residualProbability?: number | null;
  residualImpact?: number | null;
  costImpact?: number | null;
  scheduleImpact?: number | null;
  actions?: Array<{ text: string; done: boolean; owner: string; dueDate: string }>;
  owner: string;
  reviewDate: string;
  status: RiskStatus;
  trend: "improving" | "stable" | "worsening";
  mitigation: string;
  createdAt: string;
}

interface Issue {
  id: number;
  issueRef: string;
  title: string;
  severity: IssueSeverity;
  status: IssueStatus;
  owner: string;
  dueDate: string;
  costImpact: number | null;
  scheduleImpact: number | null;
  category: string;
  correctiveAction: string;
}

interface EvmSnapshot {
  id: number;
  periodLabel: string;
  periodDate: string;
  plannedPct: number;
  earnedPct: number;
  actualCost: number;
}

interface Project {
  id: number;
  name: string;
  licenseeNumber?: string;
  projectNumber?: string;
  projectManager?: string;
  budget?: number;
  currency?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function rag(score: number): { label: string; cls: string; bg: string; dot: string } {
  if (score >= 16) return { label: "RED",   cls: "text-red-400",   bg: "bg-red-500/10 border-red-500/30",   dot: "bg-red-500" };
  if (score >= 9)  return { label: "AMBER", cls: "text-amber-400", bg: "bg-amber-500/10 border-amber-500/30", dot: "bg-amber-500" };
  return              { label: "GREEN", cls: "text-green-400", bg: "bg-green-500/10 border-green-500/30", dot: "bg-green-400" };
}

function fmtMoney(v?: number | null, currency = "USD") {
  if (v == null) return "—";
  const sym = currency === "GBP" ? "£" : currency === "EUR" ? "€" : "$";
  if (v >= 1_000_000) return `${sym}${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000)     return `${sym}${(v / 1_000).toFixed(1)}K`;
  return `${sym}${v.toLocaleString()}`;
}
function fmtDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function today() {
  return new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}
function isOverdue(dueDate: string, status: string) {
  if (!dueDate || status === "closed") return false;
  return new Date(dueDate) < new Date();
}
function emv(risk: Risk): number {
  const p = risk.probability / 5;
  return p * (risk.costImpact ?? 0);
}

// ── Heat map cell ──────────────────────────────────────────────────────────────
function heatCell(prob: number, imp: number, risks: Risk[], cur: Risk | null) {
  const score = prob * imp;
  const matches = risks.filter(r => r.probability === prob && r.impact === imp && r.status !== "closed");
  const isBase  = cur ? cur.probability === prob && cur.impact === imp : false;
  const bg = score >= 16 ? "bg-red-500/70" : score >= 9 ? "bg-amber-500/60" : score >= 4 ? "bg-yellow-500/50" : "bg-green-500/40";
  return (
    <div
      key={`${prob}-${imp}`}
      className={cn("flex items-center justify-center rounded text-[11px] font-bold transition-all h-10", bg, isBase && "ring-2 ring-white/60")}
      title={matches.map(r => r.title).join(", ")}
    >
      {matches.length > 0 ? matches.length : ""}
    </div>
  );
}

// ── Trend icon ─────────────────────────────────────────────────────────────────
function TrendIcon({ trend }: { trend: string }) {
  if (trend === "improving") return <TrendingDown className="w-3 h-3 text-green-400" />;
  if (trend === "worsening") return <TrendingUp className="w-3 h-3 text-red-400" />;
  return <Minus className="w-3 h-3 text-muted-foreground" />;
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function RiskReport() {
  const [, params] = useRoute("/projects/:id/risk-report");
  const projectId = params?.id;
  const printRef = useRef<HTMLDivElement>(null);

  const [preparer,  setPreparer]  = useState("Project Controller");
  const [period,    setPeriod]    = useState(() => {
    const d = new Date(); return `${d.toLocaleString("en-US", { month: "long" })} ${d.getFullYear()}`;
  });
  const [narrative, setNarrative] = useState("");

  // ── Data fetches ──────────────────────────────────────────────────────────
  const { data: project } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error();
      return r.json();
    },
    enabled: !!projectId,
  });

  const { data: risks = [], isFetching: riskLoading } = useQuery<Risk[]>({
    queryKey: ["risks", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/risks`, { headers: apiHeaders() });
      if (!r.ok) throw new Error();
      return r.json();
    },
    enabled: !!projectId,
  });

  const { data: issues = [] } = useQuery<Issue[]>({
    queryKey: ["issues", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/issues`, { headers: apiHeaders() });
      if (!r.ok) return [];
      return r.json();
    },
    enabled: !!projectId,
  });

  const { data: evmSnaps = [] } = useQuery<EvmSnapshot[]>({
    queryKey: ["evm-snapshots", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/evm-snapshots`, { headers: apiHeaders() });
      if (!r.ok) return [];
      return r.json();
    },
    enabled: !!projectId,
  });

  // ── Derived metrics ────────────────────────────────────────────────────────
  const activeRisks     = risks.filter(r => r.status !== "closed");
  const openIssues      = issues.filter(i => i.status !== "closed");
  const redRisks        = activeRisks.filter(r => r.probability * r.impact >= 16);
  const amberRisks      = activeRisks.filter(r => { const s = r.probability * r.impact; return s >= 9 && s < 16; });
  const greenRisks      = activeRisks.filter(r => r.probability * r.impact < 9);
  const totalEMV        = activeRisks.reduce((s, r) => s + emv(r), 0);
  const worseningRisks  = activeRisks.filter(r => r.trend === "worsening");
  const overdueActions  = activeRisks.flatMap(r => (r.actions ?? []).filter(a => !a.done && a.dueDate && isOverdue(a.dueDate, "open")).map(a => ({ risk: r, action: a })));
  const overdueIssues   = openIssues.filter(i => isOverdue(i.dueDate, i.status));
  const latestEvm       = evmSnaps.length > 0 ? evmSnaps[evmSnaps.length - 1] : null;
  const spi             = latestEvm ? (latestEvm.plannedPct > 0 ? latestEvm.earnedPct / latestEvm.plannedPct : null) : null;
  const topRisks        = [...activeRisks].sort((a, b) => (b.probability * b.impact) - (a.probability * a.impact)).slice(0, 10);
  const catCounts: Record<string, number> = {};
  activeRisks.forEach(r => { catCounts[r.category] = (catCounts[r.category] ?? 0) + 1; });

  // ── Print ─────────────────────────────────────────────────────────────────
  function handlePrint() {
    const style = document.createElement("style");
    style.innerHTML = `
      @media print {
        body > *:not(#risk-report-root) { display: none !important; }
        #risk-report-root { all: unset; display: block; }
        .no-print { display: none !important; }
        .print-page { page-break-after: always; }
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      }
    `;
    document.head.appendChild(style);
    window.print();
    document.head.removeChild(style);
  }

  const currency = project?.currency ?? "USD";
  const reportDate = today();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Controls — no-print in print mode */}
      <div className="no-print flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Link href={`/projects/${projectId}/risk`}>
            <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground">
              <ArrowLeft className="w-3.5 h-3.5" /> Risk Register
            </Button>
          </Link>
          <h1 className="text-xl font-semibold text-foreground">Monthly Risk Management Report</h1>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={handlePrint} className="gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Print / Export
          </Button>
        </div>
      </div>

      {/* Report metadata controls */}
      <div className="no-print bg-card border border-border/60 rounded-lg p-4">
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Report Settings</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Reporting Period</Label>
            <Input value={period} onChange={e => setPeriod(e.target.value)} className="h-8 text-sm bg-background" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Prepared By</Label>
            <Input value={preparer} onChange={e => setPreparer(e.target.value)} className="h-8 text-sm bg-background" />
          </div>
          <div className="space-y-1.5 md:col-span-1">
            <Label className="text-xs text-muted-foreground">Executive Narrative (optional)</Label>
            <Textarea value={narrative} onChange={e => setNarrative(e.target.value)} rows={1} placeholder="Key narrative for this period…" className="text-sm resize-none bg-background" />
          </div>
        </div>
      </div>

      {/* ── REPORT START ──────────────────────────────────────────────────── */}
      <div id="risk-report-root" ref={printRef} className="space-y-6">

        {/* Cover header */}
        <div className="bg-card border border-border/60 rounded-lg overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-900/40 via-emerald-800/20 to-transparent p-6 border-b border-border/40">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-mono text-emerald-400 uppercase tracking-widest mb-2">Guardian QS — Risk Management Report</div>
                <h2 className="text-2xl font-bold text-foreground">{project?.name ?? `Project ${projectId}`}</h2>
                <div className="text-muted-foreground mt-1 text-sm">{period} — Report Date: {reportDate}</div>
              </div>
              <div className="text-right text-xs text-muted-foreground space-y-1">
                {project?.projectNumber && <div>Project No: <span className="text-foreground font-mono">{project.projectNumber}</span></div>}
                {project?.licenseeNumber && <div>Licensee: <span className="text-foreground font-mono">{project.licenseeNumber}</span></div>}
                <div>Prepared by: <span className="text-foreground">{preparer}</span></div>
                <div>Guardian Posse, LLC — Guardian Posse QS</div>
              </div>
            </div>
          </div>

          {/* RAG summary strip */}
          <div className="grid grid-cols-4 divide-x divide-border/40">
            {[
              { label: "Red (High) Risks",  value: redRisks.length,   cls: redRisks.length > 0 ? "text-red-400" : "text-muted-foreground",   icon: ShieldAlert },
              { label: "Amber Risks",       value: amberRisks.length, cls: amberRisks.length > 0 ? "text-amber-400" : "text-muted-foreground", icon: AlertTriangle },
              { label: "Green Risks",       value: greenRisks.length, cls: "text-green-400",                                                    icon: CheckCircle2 },
              { label: "Total EMV Exposure",value: fmtMoney(totalEMV, currency), cls: "text-violet-400",                                        icon: DollarSign },
            ].map(({ label, value, cls, icon: Icon }) => (
              <div key={label} className="px-5 py-3 flex items-center gap-3">
                <Icon className={cn("w-5 h-5", cls)} />
                <div>
                  <div className={cn("text-xl font-bold font-mono", cls)}>{value}</div>
                  <div className="text-xs text-muted-foreground">{label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Narrative */}
        {narrative && (
          <div className="bg-card border border-border/60 rounded-lg p-5">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Executive Summary</div>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{narrative}</p>
          </div>
        )}

        {/* Heat map + Category breakdown side by side */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 5×5 Heat map */}
          <div className="bg-card border border-border/60 rounded-lg p-5">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Risk Heat Map (Active Risks)</div>
            <div className="relative">
              {/* Y-axis label */}
              <div className="absolute -left-6 top-1/2 -translate-y-1/2 -rotate-90 text-[10px] text-muted-foreground tracking-widest whitespace-nowrap">PROBABILITY</div>
              <div className="ml-4">
                {[5, 4, 3, 2, 1].map(prob => (
                  <div key={prob} className="flex items-center gap-1 mb-1">
                    <span className="text-[10px] text-muted-foreground w-6 text-right shrink-0">{prob}</span>
                    {[1, 2, 3, 4, 5].map(imp => heatCell(prob, imp, activeRisks, null))}
                  </div>
                ))}
                <div className="flex items-center gap-1 mt-1 ml-7">
                  {[1, 2, 3, 4, 5].map(imp => (
                    <div key={imp} className="flex-1 text-center text-[10px] text-muted-foreground">{imp}</div>
                  ))}
                </div>
                <div className="text-center text-[10px] text-muted-foreground mt-1 tracking-widest">IMPACT</div>
              </div>
            </div>
            {/* Legend */}
            <div className="flex gap-3 mt-4 text-[10px] text-muted-foreground">
              {[
                { cls: "bg-red-500/70", label: "High (≥16)" },
                { cls: "bg-amber-500/60", label: "Med (9–15)" },
                { cls: "bg-yellow-500/50", label: "Low (4–8)" },
                { cls: "bg-green-500/40", label: "Min (<4)" },
              ].map(({ cls, label }) => (
                <div key={label} className="flex items-center gap-1">
                  <div className={cn("w-3 h-3 rounded", cls)} />
                  {label}
                </div>
              ))}
            </div>
          </div>

          {/* Category + stats */}
          <div className="space-y-4">
            <div className="bg-card border border-border/60 rounded-lg p-5">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Risk Distribution by Category</div>
              <div className="space-y-2">
                {Object.entries(catCounts).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
                  <div key={cat} className="flex items-center gap-2">
                    <div className="w-24 text-xs text-muted-foreground capitalize">{cat}</div>
                    <div className="flex-1 bg-muted/20 rounded-full h-2">
                      <div className="bg-emerald-500/60 h-2 rounded-full" style={{ width: `${(count / Math.max(activeRisks.length, 1)) * 100}%` }} />
                    </div>
                    <div className="w-6 text-xs text-right text-muted-foreground">{count}</div>
                  </div>
                ))}
                {activeRisks.length === 0 && <div className="text-xs text-muted-foreground italic">No active risks.</div>}
              </div>
            </div>

            {/* EVM context */}
            {latestEvm && (
              <div className="bg-card border border-border/60 rounded-lg p-5">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">EVM Snapshot — {latestEvm.periodLabel}</div>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Planned %",   value: `${latestEvm.plannedPct.toFixed(1)}%`, cls: "text-blue-400" },
                    { label: "Earned %",    value: `${latestEvm.earnedPct.toFixed(1)}%`,  cls: spi != null && spi < 1 ? "text-amber-400" : "text-green-400" },
                    { label: "Actual Cost", value: fmtMoney(latestEvm.actualCost, currency), cls: "text-violet-400" },
                  ].map(({ label, value, cls }) => (
                    <div key={label} className="text-center">
                      <div className={cn("text-lg font-bold font-mono", cls)}>{value}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">{label}</div>
                    </div>
                  ))}
                </div>
                {spi != null && (
                  <div className={cn("text-xs text-center mt-2 py-1 rounded", spi < 0.95 ? "bg-red-500/10 text-red-400" : spi < 1 ? "bg-amber-500/10 text-amber-400" : "bg-green-500/10 text-green-400")}>
                    SPI {spi.toFixed(2)} — {spi >= 1 ? "Ahead of / on schedule" : spi >= 0.95 ? "Slight schedule pressure" : "Behind schedule — risk exposure elevated"}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Top Risks table */}
        <div className="bg-card border border-border/60 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Top {topRisks.length} Active Risks — Ranked by Exposure Score</span>
          </div>
          {topRisks.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-muted-foreground">No active risks recorded for this period.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40 bg-muted/10">
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium w-8">#</th>
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Risk Title</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-14">P</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-14">I</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-16">Score</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-20">RAG</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-16">Trend</th>
                    <th className="text-right px-4 py-2.5 text-muted-foreground font-medium w-24">EMV</th>
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Owner</th>
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium w-24">Review</th>
                  </tr>
                </thead>
                <tbody>
                  {topRisks.map((risk, i) => {
                    const score = risk.probability * risk.impact;
                    const r = rag(score);
                    const ev = emv(risk);
                    const hasOverdue = (risk.actions ?? []).some(a => !a.done && a.dueDate && isOverdue(a.dueDate, "open"));
                    return (
                      <tr key={risk.id} className={cn("border-b border-border/30 transition-colors hover:bg-muted/10", hasOverdue && "bg-amber-500/5")}>
                        <td className="px-4 py-2.5 text-muted-foreground">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-foreground max-w-[200px]">
                          <div className="truncate" title={risk.title}>{risk.title}</div>
                          {hasOverdue && <span className="text-[9px] text-amber-400 font-mono">ACTION OVERDUE</span>}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-muted-foreground">{risk.probability}</td>
                        <td className="px-3 py-2.5 text-center font-mono text-muted-foreground">{risk.impact}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={cn("font-bold font-mono", r.cls)}>{score}</span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold border", r.bg, r.cls)}>{r.label}</span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex justify-center"><TrendIcon trend={risk.trend} /></div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-violet-400">{ev > 0 ? fmtMoney(ev, currency) : "—"}</td>
                        <td className="px-4 py-2.5 text-muted-foreground truncate max-w-[100px]" title={risk.owner}>{risk.owner || "—"}</td>
                        <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">{fmtDate(risk.reviewDate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/10 border-t border-border/40">
                    <td colSpan={7} className="px-4 py-2.5 text-muted-foreground font-medium">Total EMV Exposure (active risks)</td>
                    <td className="px-4 py-2.5 text-right font-bold font-mono text-violet-400">{fmtMoney(totalEMV, currency)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* Overdue actions */}
        {(overdueActions.length > 0 || overdueIssues.length > 0) && (
          <div className="bg-card border border-amber-500/30 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-amber-500/20 bg-amber-500/5 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                Overdue Items — Immediate Attention Required ({overdueActions.length + overdueIssues.length})
              </span>
            </div>
            <div className="divide-y divide-border/30">
              {overdueActions.map(({ risk, action }, i) => (
                <div key={i} className="px-5 py-3 flex items-start gap-3">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-foreground">{action.text}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">Risk: {risk.title} · Owner: {action.owner || "—"} · Due: <span className="text-amber-400">{fmtDate(action.dueDate)}</span></div>
                  </div>
                </div>
              ))}
              {overdueIssues.map(issue => (
                <div key={issue.id} className="px-5 py-3 flex items-start gap-3">
                  <FileWarning className="w-3.5 h-3.5 text-red-400 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-foreground">{issue.issueRef}: {issue.title}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">Issue Log · Owner: {issue.owner || "—"} · Due: <span className="text-red-400">{fmtDate(issue.dueDate)}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Issue Log summary */}
        {issues.length > 0 && (
          <div className="bg-card border border-border/60 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-border/40 flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Issue Log Summary — {openIssues.length} Open of {issues.length} Total</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40 bg-muted/10">
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium w-20">Ref</th>
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Issue</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-20">Severity</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-28">Status</th>
                    <th className="text-right px-4 py-2.5 text-muted-foreground font-medium w-20">Cost</th>
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium w-24">Owner</th>
                    <th className="text-left px-4 py-2.5 text-muted-foreground font-medium w-24">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {issues.slice(0, 15).map(issue => {
                    const overdue = isOverdue(issue.dueDate, issue.status);
                    const sevCls = issue.severity === "critical" ? "text-red-400" : issue.severity === "high" ? "text-orange-400" : issue.severity === "medium" ? "text-yellow-400" : "text-green-400";
                    return (
                      <tr key={issue.id} className={cn("border-b border-border/30 hover:bg-muted/10", overdue && "bg-amber-500/5")}>
                        <td className="px-4 py-2 font-mono text-muted-foreground">{issue.issueRef}</td>
                        <td className="px-4 py-2 font-medium text-foreground max-w-[200px] truncate" title={issue.title}>{issue.title}</td>
                        <td className="px-3 py-2 text-center"><span className={cn("font-semibold", sevCls)}>{issue.severity.charAt(0).toUpperCase() + issue.severity.slice(1)}</span></td>
                        <td className="px-3 py-2 text-center text-muted-foreground capitalize">{issue.status.replace("_", " ")}</td>
                        <td className="px-4 py-2 text-right font-mono text-violet-400">{fmtMoney(issue.costImpact, currency)}</td>
                        <td className="px-4 py-2 text-muted-foreground truncate">{issue.owner || "—"}</td>
                        <td className={cn("px-4 py-2", overdue ? "text-amber-400 font-medium" : "text-muted-foreground")}>{fmtDate(issue.dueDate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/10 border-t border-border/40">
                    <td colSpan={4} className="px-4 py-2.5 text-muted-foreground font-medium">Total Issue Cost Impact</td>
                    <td className="px-4 py-2.5 text-right font-bold font-mono text-violet-400">
                      {fmtMoney(issues.reduce((s, i) => s + (i.costImpact ?? 0), 0), currency)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Worsening risks alert */}
        {worseningRisks.length > 0 && (
          <div className="bg-card border border-red-500/30 rounded-lg p-5">
            <div className="text-xs font-semibold text-red-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5" /> Worsening Risk Trends — {worseningRisks.length} Risk{worseningRisks.length > 1 ? "s" : ""}
            </div>
            <div className="space-y-2">
              {worseningRisks.map(risk => (
                <div key={risk.id} className="flex items-start gap-3 text-xs">
                  <TrendingUp className="w-3 h-3 text-red-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-medium text-foreground">{risk.title}</span>
                    {risk.mitigation && <span className="text-muted-foreground"> — {risk.mitigation.slice(0, 100)}{risk.mitigation.length > 100 ? "…" : ""}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Report footer */}
        <div className="bg-card border border-border/40 rounded-lg px-5 py-4 flex items-center justify-between text-[10px] text-muted-foreground">
          <div>Guardian Posse QS — Guardian Posse, LLC · Confidential — Project Controller Use Only</div>
          <div>Generated: {reportDate} · Prepared by: {preparer}</div>
        </div>
      </div>
    </div>
  );
}
