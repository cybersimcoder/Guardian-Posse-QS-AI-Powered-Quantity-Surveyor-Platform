/**
 * Monthly Project Controller's Report
 *
 * Assembles EVM performance + PCO change log + 3-week look-ahead + risk register
 * into a single printable management deliverable.
 *
 * Data sources (all real DB unless noted):
 *   - /api/projects/:id                — project meta
 *   - /api/projects/:id/evm-snapshots  — EVM period data
 *   - /api/projects/:id/boq            — BOQ for BAC
 *   - /api/projects/:id/change-log     — PCO / change orders
 *   - /api/projects/:id/risks          — risk register
 *   - /api/projects/:id/issues         — issue log
 *   - localStorage gqs-lookahead-{id} — 3-week look-ahead activities
 */

import { useState, useMemo, useEffect } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  Printer, FileText, TrendingUp, TrendingDown, Minus,
  ShieldAlert, CheckCircle2, AlertTriangle, Clock, DollarSign,
  CalendarDays, Activity, ArrowLeft, BarChart2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RegContextPanel } from "@/components/RegContextPanel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useLocation } from "wouter";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface Project { id: number; name: string; address?: string; clientName?: string; status?: string; overallCompletion?: number; }
interface Snapshot { id: number; periodLabel: string; periodDate: string; plannedPct: number; earnedPct: number; actualCost: number; }
interface BOQItem  { plannedQuantity: number; unitRate: number | null; trade?: string | null; completionPct?: number; description?: string; }
interface ChangeItem { id: number; changeRef: string; title: string; status: string; costImpact: number | null; scheduleImpactDays: number | null; dateSubmitted: string; requestedBy: string; }
interface Risk { id: number; title: string; probability: number; impact: number; status: string; category: string; costImpact?: number; scheduleImpact?: number; mitigation?: string; }
interface Issue { id: number; issueRef: string; title: string; severity: string; status: string; owner: string; dueDate: string; category: string; }
type ActivityStatus = "not-started" | "in-progress" | "complete" | "at-risk";
interface Activity { id: string; title: string; responsible: string; plannedStart: string; plannedEnd: string; actualPct: number; status: ActivityStatus; }

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmt$ = (n: number) => {
  const abs = Math.abs(n); const s = n < 0 ? "−$" : "+$";
  if (abs >= 1_000_000) return `${s}${(abs/1e6).toFixed(2)}M`;
  if (abs >= 1_000)     return `${s}${(abs/1e3).toFixed(0)}K`;
  return `${s}${abs.toFixed(0)}`;
};
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const fmtPct  = (n: number) => `${n.toFixed(1)}%`;
const score   = (r: { probability: number; impact: number }) => r.probability * r.impact;

function ragClass(val: number, greenGte: number, yellowGte: number) {
  if (val >= greenGte)  return { text: "#22c55e", bg: "#14532d22", border: "#22c55e44" };
  if (val >= yellowGte) return { text: "#eab308", bg: "#713f1222", border: "#eab30844" };
  return                       { text: "#ef4444", bg: "#7f1d1d22", border: "#ef444444" };
}

function loadLookAhead(projectId: string): Activity[] {
  try { return JSON.parse(localStorage.getItem(`gqs-lookahead-${projectId}`) ?? "[]"); }
  catch { return []; }
}

function mondayOf(d: Date) {
  const day = d.getDay(); const diff = (day === 0 ? -6 : 1 - day);
  const m = new Date(d); m.setDate(d.getDate() + diff); m.setHours(0,0,0,0); return m;
}

const STATUS_COLORS: Record<ActivityStatus, string> = {
  "not-started": "#71717a", "in-progress": "#3b82f6", "complete": "#22c55e", "at-risk": "#ef4444",
};

// ── Print styles ──────────────────────────────────────────────────────────────

const PRINT_CSS = `
  @media print {
    .no-print { display: none !important; }
    body { background: #fff !important; color: #111 !important; font-size: 11px !important; }
    .report-page { padding: 0 !important; max-width: 100% !important; }
    .report-section { page-break-inside: avoid; margin-bottom: 1.2rem !important; }
    .kpi-grid { grid-template-columns: repeat(5, 1fr) !important; }
    input, textarea { border: none !important; background: transparent !important; resize: none !important; }
    .print-border-bottom { border-bottom: 1px solid #ccc; }
  }
  .report-page { font-family: 'Inter', system-ui, sans-serif; background: var(--background); color: var(--foreground); min-height: 100vh; padding: 2rem 1.5rem; max-width: 960px; margin: 0 auto; }
  .report-header-block { border-bottom: 2px solid var(--border); padding-bottom: 1.25rem; margin-bottom: 1.75rem; }
  .report-logo { font-size: 0.6rem; letter-spacing: 0.15em; color: var(--muted-foreground); text-transform: uppercase; margin-bottom: 0.4rem; }
  .report-title-text { font-size: 1.4rem; font-weight: 800; color: var(--foreground); margin-bottom: 0.2rem; }
  .report-meta-row { font-size: 0.7rem; color: var(--muted-foreground); display: flex; gap: 1.5rem; flex-wrap: wrap; }
  .section-heading { font-size: 0.65rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #00ffc8; border-bottom: 1px solid var(--border); padding-bottom: 0.4rem; margin-bottom: 0.85rem; display: flex; justify-content: space-between; align-items: baseline; }
  .kpi-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.6rem; margin-bottom: 1rem; }
  .kpi-card { border-radius: 0.6rem; border: 1px solid; padding: 0.65rem 0.75rem; }
  .kpi-label { font-size: 0.55rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted-foreground); margin-bottom: 0.2rem; }
  .kpi-value { font-size: 1.1rem; font-weight: 900; font-family: 'JetBrains Mono', monospace; }
  .kpi-sub { font-size: 0.6rem; color: var(--muted-foreground); margin-top: 0.15rem; line-height: 1.3; }
  .data-table { width: 100%; border-collapse: collapse; font-size: 0.7rem; }
  .data-table th { text-align: left; font-size: 0.6rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted-foreground); padding: 0.4rem 0.5rem; border-bottom: 1px solid var(--border); }
  .data-table td { padding: 0.4rem 0.5rem; border-bottom: 1px solid var(--border); vertical-align: middle; }
  .data-table tr:last-child td { border-bottom: none; }
  .badge-status { display: inline-block; font-size: 0.55rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 0.15rem 0.4rem; border-radius: 0.25rem; border: 1px solid; }
  .cert-block { border: 1px solid var(--border); border-radius: 0.75rem; padding: 1rem 1.25rem; margin-top: 1.5rem; }
  .cert-title { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted-foreground); margin-bottom: 0.75rem; }
  .cert-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 1rem; }
  .cert-field { border-bottom: 1px solid var(--border); height: 1.8rem; margin-top: 0.25rem; }
  .cert-field-label { font-size: 0.6rem; color: var(--muted-foreground); text-transform: uppercase; letter-spacing: 0.08em; }
  .report-footer { font-size: 0.6rem; color: var(--muted-foreground); border-top: 1px solid var(--border); padding-top: 0.75rem; margin-top: 1.5rem; display: flex; flex-direction: column; gap: 0.2rem; }
`;

// ── PCO status badge ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, { color: string; bg: string; border: string }> = {
    pending:  { color: "#eab308", bg: "#71320022", border: "#eab30844" },
    approved: { color: "#22c55e", bg: "#14532d22", border: "#22c55e44" },
    rejected: { color: "#71717a", bg: "#27272a22", border: "#71717a44" },
    open:     { color: "#eab308", bg: "#71320022", border: "#eab30844" },
    closed:   { color: "#71717a", bg: "#27272a22", border: "#71717a44" },
    high:     { color: "#ef4444", bg: "#7f1d1d22", border: "#ef444444" },
    critical: { color: "#ef4444", bg: "#7f1d1d22", border: "#ef444444" },
    medium:   { color: "#eab308", bg: "#71320022", border: "#eab30844" },
    low:      { color: "#22c55e", bg: "#14532d22", border: "#22c55e44" },
  };
  const c = cfg[status] ?? { color: "#71717a", bg: "#27272a22", border: "#71717a44" };
  return (
    <span className="badge-status" style={{ color: c.color, background: c.bg, borderColor: c.border }}>
      {status}
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function MonthlyReport() {
  const [, params] = useRoute("/projects/:id/monthly-report");
  const [, setLocation] = useLocation();
  const id = params?.id ?? "";

  const today = new Date();
  const defaultPeriod = today.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const [reportPeriod, setReportPeriod] = useState(defaultPeriod);
  const [preparedBy,   setPreparedBy]   = useState("");
  const [narrative,    setNarrative]    = useState("");

  // ── Format 5 — DOE G 413.3-10A Variance Narrative state (persisted by project+period) ──
  const [f5Driver, setF5Driver] = useState("");
  const [f5Impact, setF5Impact] = useState("");
  const [f5Action, setF5Action] = useState("");
  const f5Key = `gqs-format5-${id}-${reportPeriod}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(f5Key) ?? "{}");
      setF5Driver(saved.driver ?? "");
      setF5Impact(saved.impact ?? "");
      setF5Action(saved.action ?? "");
    } catch { /* corrupt JSON — ignore */ }
  }, [f5Key]);
  useEffect(() => {
    try {
      localStorage.setItem(f5Key, JSON.stringify({ driver: f5Driver, impact: f5Impact, action: f5Action }));
    } catch { /* quota exceeded — ignore */ }
  }, [f5Key, f5Driver, f5Impact, f5Action]);

  // ── Queries ─────────────────────────────────────────────────────────────────

  const { data: project } = useQuery<Project>({
    queryKey: ["project", id],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!id,
  });

  const { data: snaps = [] } = useQuery<Snapshot[]>({
    queryKey: ["evm-snaps", id],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}/evm-snapshots`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!id,
  });

  const { data: boqItems = [] } = useQuery<BOQItem[]>({
    queryKey: ["boq", id],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}/boq`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!id,
  });

  const { data: changes = [] } = useQuery<ChangeItem[]>({
    queryKey: ["change-log", id],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}/change-log`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!id,
  });

  const { data: risks = [] } = useQuery<Risk[]>({
    queryKey: ["risks", id],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}/risks`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!id,
  });

  const { data: issues = [] } = useQuery<Issue[]>({
    queryKey: ["issues", id],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}/issues`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!id,
  });

  // ── Derived EVM ─────────────────────────────────────────────────────────────

  const bac = useMemo(() => boqItems.reduce((s, b) => s + b.plannedQuantity * (b.unitRate ?? 0), 0), [boqItems]);
  const sortedSnaps = useMemo(() => [...snaps].sort((a, b) => a.periodDate.localeCompare(b.periodDate)), [snaps]);
  const latest = sortedSnaps[sortedSnaps.length - 1] ?? null;

  const ev  = latest && bac > 0 ? (latest.earnedPct / 100) * bac : null;
  const pv  = latest && bac > 0 ? (latest.plannedPct / 100) * bac : null;
  const ac  = latest?.actualCost ?? null;
  const cv  = ev != null && ac != null ? ev - ac : null;
  const sv  = ev != null && pv != null ? ev - pv : null;
  const cvPct = cv != null && ev != null && ev > 0 ? (cv / ev) * 100 : null;
  const svPct = sv != null && pv != null && pv > 0 ? (sv / pv) * 100 : null;
  const spi = pv && pv > 0 && ev != null ? ev / pv : null;
  const cpi = ac && ac > 0 && ev != null ? ev / ac : null;
  const eac = cpi && cpi > 0 ? bac / cpi : null;
  const etc = eac != null && ac != null ? eac - ac : null;
  const vac = eac != null ? bac - eac : null;
  const tcpi = ev != null && ac != null && bac > 0 ? (bac - ev) / (bac - ac) : null;

  // Format 5 trigger — DOE G 413.3-10A standard threshold ≥ 10% variance requires written narrative
  const f5Required = (cvPct != null && Math.abs(cvPct) >= 10) || (svPct != null && Math.abs(svPct) >= 10);

  // ── Format 1 — Per-trade WBS rollup (trade field as proxy WBS element; per-trade EV apportioned from BOQ completionPct) ──
  const tradeRollup = useMemo(() => {
    if (boqItems.length === 0 || bac <= 0) return [];
    const map = new Map<string, { trade: string; bac: number; earned: number; itemCount: number }>();
    for (const b of boqItems) {
      const t = (b.trade && b.trade.trim()) || "Unassigned";
      const itemBac = b.plannedQuantity * (b.unitRate ?? 0);
      const itemEarned = itemBac * ((b.completionPct ?? 0) / 100);
      const cur = map.get(t) ?? { trade: t, bac: 0, earned: 0, itemCount: 0 };
      cur.bac += itemBac;
      cur.earned += itemEarned;
      cur.itemCount += 1;
      map.set(t, cur);
    }
    // Per-trade BCWS apportioned by trade BAC share × project plannedPct (no per-trade schedule available);
    // per-trade ACWP apportioned by trade earned share × project ACWP (no per-trade actuals captured).
    return Array.from(map.values()).map(t => {
      const tPV = pv != null ? pv * (t.bac / bac) : null;
      const tAC = ac != null && ev != null && ev > 0 ? ac * (t.earned / ev) : null;
      const tCV = tAC != null ? t.earned - tAC : null;
      const tSV = tPV != null ? t.earned - tPV : null;
      const tCPI = tAC != null && tAC > 0 ? t.earned / tAC : null;
      const tSPI = tPV != null && tPV > 0 ? t.earned / tPV : null;
      return { ...t, pv: tPV, ev: t.earned, ac: tAC, cv: tCV, sv: tSV, cpi: tCPI, spi: tSPI };
    }).sort((a, b) => b.bac - a.bac);
  }, [boqItems, bac, pv, ac, ev]);

  // ── PCO summary ──────────────────────────────────────────────────────────────

  const pendingPCOs  = changes.filter(c => c.status === "pending");
  const approvedPCOs = changes.filter(c => c.status === "approved");
  const approvedCost = approvedPCOs.reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const pendingCost  = pendingPCOs.reduce((s,  c) => s + (c.costImpact ?? 0), 0);
  const pendingDays  = pendingPCOs.reduce((s,  c) => s + (c.scheduleImpactDays ?? 0), 0);

  // ── Risk summary ─────────────────────────────────────────────────────────────

  const openRisks = risks.filter(r => r.status !== "closed").sort((a, b) => score(b) - score(a)).slice(0, 5);

  // ── Issues summary ───────────────────────────────────────────────────────────

  const openIssues = issues.filter(i => i.status !== "closed" && i.status !== "resolved");

  // ── Look-ahead ───────────────────────────────────────────────────────────────

  const allActivities = useMemo(() => loadLookAhead(id), [id]);
  const weeks = useMemo(() => {
    const now = new Date();
    return [0, 1, 2].map(offset => {
      const start = mondayOf(now);
      start.setDate(start.getDate() + offset * 7);
      const end = new Date(start); end.setDate(start.getDate() + 6);
      return { start, end, label: offset === 0 ? "This Week" : offset === 1 ? "Next Week" : "Week 3" };
    });
  }, []);

  const weekActivities = useMemo(() => {
    return weeks.map(w => ({
      ...w,
      activities: allActivities.filter(a => {
        const s = new Date(a.plannedStart);
        return s >= w.start && s <= w.end;
      }),
    }));
  }, [weeks, allActivities]);

  // ── Completion + risk for KPI strip ─────────────────────────────────────────

  const completion = project?.overallCompletion ?? 0;
  const worstRiskScore = openRisks.length > 0 ? score(openRisks[0]) : 0;
  const highRisks = risks.filter(r => score(r) >= 15 && r.status !== "closed").length;

  const reportDate = today.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  // ── KPI data ─────────────────────────────────────────────────────────────────

  const kpis = [
    {
      label: "Schedule Index",
      value: spi != null ? spi.toFixed(2) : "—",
      sub: spi != null ? (spi >= 1.05 ? "Ahead" : spi >= 0.90 ? "On track" : "Behind") + ` · ${latest?.periodLabel}` : "No EVM data",
      ...ragClass(spi ?? 0.9, 1.0, 0.9),
      icon: spi == null ? Minus : spi >= 1.0 ? TrendingUp : TrendingDown,
    },
    {
      label: "Cost Index",
      value: cpi != null ? cpi.toFixed(2) : "—",
      sub: cpi != null ? (cpi >= 1.05 ? "Under budget" : cpi >= 0.90 ? "Near target" : "Over budget") + ` · ${latest?.periodLabel}` : "No EVM data",
      ...ragClass(cpi ?? 0.9, 1.0, 0.9),
      icon: cpi == null ? Minus : cpi >= 1.0 ? TrendingUp : TrendingDown,
    },
    {
      label: "Completion",
      value: `${completion}%`,
      sub: "Overall work complete",
      ...ragClass(completion, 80, 40),
      icon: completion >= 80 ? CheckCircle2 : Activity,
    },
    {
      label: "Risk Level",
      value: worstRiskScore >= 15 ? "HIGH" : worstRiskScore >= 5 ? "MED" : openRisks.length > 0 ? "LOW" : "—",
      sub: `${highRisks} high · ${openRisks.length} open`,
      ...ragClass(worstRiskScore <= 4 ? 1 : worstRiskScore <= 12 ? 0.9 : 0, 1.0, 0.9),
      icon: ShieldAlert,
    },
    {
      label: "PCO Exposure",
      value: pendingPCOs.length > 0 ? fmt$(pendingCost) : "—",
      sub: `${pendingPCOs.length} pending · ${approvedPCOs.length} approved`,
      ...ragClass(pendingCost > 0 ? 0 : 1, 1.0, 0.5),
      icon: DollarSign,
    },
  ];

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{PRINT_CSS}</style>

      <div className="report-page">

        {/* ── Toolbar — hidden on print ── */}
        <div className="no-print flex items-center justify-between gap-4 mb-6 p-4 rounded-xl border border-border bg-card/60">
          <div className="flex items-center gap-3">
            <button onClick={() => setLocation(`/projects/${id}`)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to project
            </button>
            <div className="w-px h-4 bg-border" />
            <FileText className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Monthly PM Report</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider whitespace-nowrap">Reporting Period</Label>
              <Input value={reportPeriod} onChange={e => setReportPeriod(e.target.value)}
                className="h-7 w-36 text-xs bg-background/60" placeholder="April 2026" />
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider whitespace-nowrap">Prepared by</Label>
              <Input value={preparedBy} onChange={e => setPreparedBy(e.target.value)}
                className="h-7 w-36 text-xs bg-background/60" placeholder="Your name" />
            </div>
            <Button size="sm" onClick={() => window.print()} className="h-7 text-xs gap-1.5">
              <Printer className="w-3 h-3" /> Print / Export PDF
            </Button>
          </div>
        </div>

        {/* ── Report Header ── */}
        <div className="report-header-block report-section">
          <div className="report-logo">Verified AI Systems · Guardian QS · Guardian Posse, LLC · Collins Federal Services · Monthly Project Controller's Report</div>
          <div className="report-title-text">{project?.name ?? "Project"}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted-foreground)", fontWeight: 600, marginBottom: "0.4rem" }}>
            Monthly Performance Report — {reportPeriod}
          </div>
          <div className="report-meta-row">
            <span>Client: <strong>{project?.clientName ?? "—"}</strong></span>
            <span>Location: <strong>{project?.address ?? "—"}</strong></span>
            <span>Status: <strong>{(project?.status ?? "active").replace("_", " ").toUpperCase()}</strong></span>
            <span>Date: <strong>{reportDate}</strong></span>
            {preparedBy && <span>Prepared by: <strong>{preparedBy}</strong></span>}
          </div>
        </div>

        {/* ── Executive KPI Strip ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">Executive KPIs <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>For upper management · {reportPeriod}</span></div>
          <div className="kpi-grid">
            {kpis.map(kpi => {
              const KIcon = kpi.icon;
              return (
                <div key={kpi.label} className="kpi-card" style={{ background: kpi.bg, borderColor: kpi.border }}>
                  <div className="kpi-label">{kpi.label}</div>
                  <div className="kpi-value" style={{ color: kpi.text }}>{kpi.value}</div>
                  <div className="kpi-sub">{kpi.sub}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Executive Narrative ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">Executive Narrative</div>
          <Textarea
            value={narrative}
            onChange={e => setNarrative(e.target.value)}
            placeholder="Enter your executive summary, period highlights, key decisions, and looking-ahead commentary here. This field prints as part of the report."
            className="text-sm bg-transparent border-border/40 resize-none min-h-[80px] leading-relaxed"
            style={{ fontSize: "0.78rem" }}
          />
        </div>

        {/* ── EVM Performance ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">
            EVM Performance
            <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
              ANSI/PMI 99-001-2021 · EIA-748 · BAC: {bac > 0 ? `$${(bac/1e3).toFixed(0)}K` : "BOQ not configured"}
            </span>
          </div>

          {/* Derived metrics row */}
          {latest && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.5rem", marginBottom: "0.85rem" }}>
              {[
                { label: "EAC",  value: eac  != null ? `$${(eac/1e3).toFixed(0)}K`  : "—", note: "Estimate at Completion (CPI-based)" },
                { label: "ETC",  value: etc  != null ? `$${(etc/1e3).toFixed(0)}K`  : "—", note: "Estimate to Complete" },
                { label: "VAC",  value: vac  != null ? fmt$(vac) : "—",                     note: "Variance at Completion" },
                { label: "TCPI", value: tcpi != null ? tcpi.toFixed(2) : "—",               note: "To-Complete Performance Index" },
              ].map(m => (
                <div key={m.label} style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem", padding: "0.5rem 0.65rem" }}>
                  <div style={{ fontSize: "0.55rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--muted-foreground)" }}>{m.label}</div>
                  <div style={{ fontSize: "0.95rem", fontWeight: 800, fontFamily: "monospace", color: "var(--foreground)", margin: "0.15rem 0" }}>{m.value}</div>
                  <div style={{ fontSize: "0.6rem", color: "var(--muted-foreground)" }}>{m.note}</div>
                </div>
              ))}
            </div>
          )}

          {/* Snapshot history table */}
          {sortedSnaps.length > 0 ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Period</th><th>Date</th><th>Planned %</th><th>Earned %</th><th>Actual Cost</th><th>SPI</th><th>CPI</th>
                </tr>
              </thead>
              <tbody>
                {sortedSnaps.slice(-8).map((s, i) => {
                  const sEV = bac > 0 ? (s.earnedPct / 100) * bac : null;
                  const sPV = bac > 0 ? (s.plannedPct / 100) * bac : null;
                  const sSPI = sPV && sPV > 0 && sEV != null ? sEV / sPV : null;
                  const sCPI = s.actualCost > 0 && sEV != null ? sEV / s.actualCost : null;
                  const isLatest = i === sortedSnaps.slice(-8).length - 1;
                  return (
                    <tr key={s.id} style={isLatest ? { fontWeight: 700, background: "var(--card)" } : {}}>
                      <td style={{ fontFamily: "monospace", fontSize: "0.68rem" }}>{s.periodLabel}{isLatest ? " ◂" : ""}</td>
                      <td>{fmtDate(s.periodDate)}</td>
                      <td>{fmtPct(s.plannedPct)}</td>
                      <td>{fmtPct(s.earnedPct)}</td>
                      <td style={{ fontFamily: "monospace" }}>${(s.actualCost/1e3).toFixed(0)}K</td>
                      <td style={{ fontFamily: "monospace", color: sSPI != null ? (sSPI >= 1 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                        {sSPI != null ? sSPI.toFixed(2) : "—"}
                      </td>
                      <td style={{ fontFamily: "monospace", color: sCPI != null ? (sCPI >= 1 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                        {sCPI != null ? sCPI.toFixed(2) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>No EVM snapshots logged. Use the "Log EVM Period" button on the project overview to add data.</p>
          )}
        </div>

        {/* ── Format 1 — Performance Measurement Summary (per-WBS) ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">
            Format 1 — Performance Measurement Summary
            <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
              DOE G 413.3-10A Format 1 · per-WBS BCWS / BCWP / ACWP / CV / SV / CPI / SPI · {tradeRollup.length} trade element{tradeRollup.length === 1 ? "" : "s"}
            </span>
          </div>

          {latest && bac > 0 ? (
            <>
              <table className="data-table" style={{ fontSize: "0.65rem" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>WBS Element</th>
                    <th style={{ textAlign: "right" }}>BAC</th>
                    <th style={{ textAlign: "right" }}>BCWS (PV)</th>
                    <th style={{ textAlign: "right" }}>BCWP (EV)</th>
                    <th style={{ textAlign: "right" }}>ACWP (AC)</th>
                    <th style={{ textAlign: "right" }}>CV</th>
                    <th style={{ textAlign: "right" }}>SV</th>
                    <th style={{ textAlign: "right" }}>CPI</th>
                    <th style={{ textAlign: "right" }}>SPI</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Top-level project (top WBS) row */}
                  <tr style={{ fontWeight: 700, background: "var(--card)" }}>
                    <td style={{ fontFamily: "monospace" }}>1.0 · {project?.name ?? "Project"} (Top WBS)</td>
                    <td style={{ fontFamily: "monospace", textAlign: "right" }}>${(bac/1e3).toFixed(0)}K</td>
                    <td style={{ fontFamily: "monospace", textAlign: "right" }}>{pv != null ? `$${(pv/1e3).toFixed(0)}K` : "—"}</td>
                    <td style={{ fontFamily: "monospace", textAlign: "right" }}>{ev != null ? `$${(ev/1e3).toFixed(0)}K` : "—"}</td>
                    <td style={{ fontFamily: "monospace", textAlign: "right" }}>{ac != null ? `$${(ac/1e3).toFixed(0)}K` : "—"}</td>
                    <td style={{ fontFamily: "monospace", textAlign: "right", color: cv != null ? (cv >= 0 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                      {cv != null ? `${cv >= 0 ? "+" : "−"}$${(Math.abs(cv)/1e3).toFixed(0)}K` : "—"}
                    </td>
                    <td style={{ fontFamily: "monospace", textAlign: "right", color: sv != null ? (sv >= 0 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                      {sv != null ? `${sv >= 0 ? "+" : "−"}$${(Math.abs(sv)/1e3).toFixed(0)}K` : "—"}
                    </td>
                    <td style={{ fontFamily: "monospace", textAlign: "right", color: cpi != null ? (cpi >= 1 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                      {cpi != null ? cpi.toFixed(2) : "—"}
                    </td>
                    <td style={{ fontFamily: "monospace", textAlign: "right", color: spi != null ? (spi >= 1 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                      {spi != null ? spi.toFixed(2) : "—"}
                    </td>
                  </tr>
                  {/* Per-trade rollup rows (trade as proxy WBS element) */}
                  {tradeRollup.map((t, i) => (
                    <tr key={t.trade}>
                      <td style={{ fontFamily: "monospace", paddingLeft: "1rem" }}>1.{i + 1} · {t.trade} <span style={{ color: "var(--muted-foreground)", fontSize: "0.6rem" }}>({t.itemCount} item{t.itemCount === 1 ? "" : "s"})</span></td>
                      <td style={{ fontFamily: "monospace", textAlign: "right" }}>${(t.bac/1e3).toFixed(0)}K</td>
                      <td style={{ fontFamily: "monospace", textAlign: "right" }}>{t.pv != null ? `$${(t.pv/1e3).toFixed(0)}K` : "—"}</td>
                      <td style={{ fontFamily: "monospace", textAlign: "right" }}>{t.ev != null ? `$${(t.ev/1e3).toFixed(0)}K` : "—"}</td>
                      <td style={{ fontFamily: "monospace", textAlign: "right" }}>{t.ac != null ? `$${(t.ac/1e3).toFixed(0)}K` : "—"}</td>
                      <td style={{ fontFamily: "monospace", textAlign: "right", color: t.cv != null ? (t.cv >= 0 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                        {t.cv != null ? `${t.cv >= 0 ? "+" : "−"}$${(Math.abs(t.cv)/1e3).toFixed(0)}K` : "—"}
                      </td>
                      <td style={{ fontFamily: "monospace", textAlign: "right", color: t.sv != null ? (t.sv >= 0 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                        {t.sv != null ? `${t.sv >= 0 ? "+" : "−"}$${(Math.abs(t.sv)/1e3).toFixed(0)}K` : "—"}
                      </td>
                      <td style={{ fontFamily: "monospace", textAlign: "right", color: t.cpi != null ? (t.cpi >= 1 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                        {t.cpi != null ? t.cpi.toFixed(2) : "—"}
                      </td>
                      <td style={{ fontFamily: "monospace", textAlign: "right", color: t.spi != null ? (t.spi >= 1 ? "#22c55e" : "#ef4444") : "var(--muted-foreground)" }}>
                        {t.spi != null ? t.spi.toFixed(2) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ fontSize: "0.55rem", color: "var(--muted-foreground)", marginTop: "0.4rem", lineHeight: 1.5 }}>
                Per-trade BCWP derived from BOQ <code>completionPct</code> per item. BCWS apportioned by trade BAC share × project planned %; ACWP apportioned by trade earned share × project actual cost (per-trade schedule and per-trade actuals not separately captured at this maturity level — top WBS row reflects measured project actuals). Format 1 layout per DOE G 413.3-10A §5.3.
              </p>
            </>
          ) : (
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>Format 1 requires at least one EVM snapshot and a configured BOQ (BAC &gt; 0).</p>
          )}
        </div>

        {/* ── Format 5 — Variance Narrative & Corrective Action ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">
            Format 5 — Variance Analysis &amp; Corrective Action
            <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
              DOE G 413.3-10A Format 5 · narrative required when |CV%| or |SV%| ≥ 10% · CV%: {cvPct != null ? cvPct.toFixed(1) + "%" : "—"} · SV%: {svPct != null ? svPct.toFixed(1) + "%" : "—"}
            </span>
          </div>

          {latest ? (
            <>
              {f5Required ? (
                <div style={{ background: "rgba(239, 68, 68, 0.08)", border: "1px solid #ef4444", borderRadius: "0.5rem", padding: "0.55rem 0.75rem", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <AlertTriangle className="w-3.5 h-3.5" style={{ color: "#ef4444", flexShrink: 0 }} />
                  <span style={{ fontSize: "0.7rem", fontWeight: 600, color: "#ef4444" }}>
                    Variance threshold exceeded — DOE G 413.3-10A Format 5 written variance narrative required for this period.
                  </span>
                </div>
              ) : (
                <div style={{ background: "rgba(34, 197, 94, 0.06)", border: "1px solid rgba(34, 197, 94, 0.4)", borderRadius: "0.5rem", padding: "0.5rem 0.75rem", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "#22c55e", flexShrink: 0 }} />
                  <span style={{ fontSize: "0.7rem", color: "#22c55e" }}>
                    Variance within ±10% threshold — formal narrative not required this period (optional commentary may still be entered below).
                  </span>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem" }}>
                <div>
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Variance Driver (root cause)</Label>
                  <Textarea
                    value={f5Driver}
                    onChange={e => setF5Driver(e.target.value)}
                    placeholder="What caused the cost or schedule variance this period? (e.g., productivity loss in concrete pours, scope addition via PCO-014, vendor delivery slip on transformer T-301)"
                    className="text-sm bg-transparent border-border/40 resize-none min-h-[100px] leading-relaxed mt-1"
                    style={{ fontSize: "0.72rem" }}
                  />
                </div>
                <div>
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Schedule / Cost Impact</Label>
                  <Textarea
                    value={f5Impact}
                    onChange={e => setF5Impact(e.target.value)}
                    placeholder="Quantified impact on EAC, completion date, or downstream activities. (e.g., +14 calendar days to CD-4; EAC increase $185K; pushes commissioning into Q2)"
                    className="text-sm bg-transparent border-border/40 resize-none min-h-[100px] leading-relaxed mt-1"
                    style={{ fontSize: "0.72rem" }}
                  />
                </div>
                <div>
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Corrective / Recovery Action</Label>
                  <Textarea
                    value={f5Action}
                    onChange={e => setF5Action(e.target.value)}
                    placeholder="What action will recover the variance? Owner, due date, expected outcome. (e.g., Add second pour crew week of 5/12; re-baseline if recovery not demonstrated within 2 periods)"
                    className="text-sm bg-transparent border-border/40 resize-none min-h-[100px] leading-relaxed mt-1"
                    style={{ fontSize: "0.72rem" }}
                  />
                </div>
              </div>
              <p style={{ fontSize: "0.55rem", color: "var(--muted-foreground)", marginTop: "0.4rem", lineHeight: 1.5 }}>
                Narrative auto-saved to local browser storage keyed by project + reporting period. Threshold per DOE G 413.3-10A standard practice: ≥ 10% cumulative cost or schedule variance triggers written explanation, impact assessment, and corrective action plan in the monthly EVMS report.
              </p>
            </>
          ) : (
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>Format 5 requires at least one EVM snapshot to compute variance percentages.</p>
          )}
        </div>

        {/* ── Change Order Status ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">
            Change Order Status (PCO Log)
            <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
              {changes.length} total · {pendingPCOs.length} pending · Approved Δ: {approvedCost !== 0 ? fmt$(approvedCost) : "$0"} · Pending exposure: {pendingCost !== 0 ? fmt$(pendingCost) : "$0"}
            </span>
          </div>

          {changes.length > 0 ? (
            <table className="data-table">
              <thead>
                <tr><th>Ref</th><th>Title</th><th>Requested By</th><th>Status</th><th>Cost Δ</th><th>Sched Δ</th><th>Date</th></tr>
              </thead>
              <tbody>
                {[...changes].sort((a, b) => {
                  const order: Record<string, number> = { pending: 0, approved: 1, rejected: 2 };
                  return (order[a.status] ?? 3) - (order[b.status] ?? 3);
                }).map(c => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: "monospace", fontSize: "0.65rem", fontWeight: 700 }}>{c.changeRef}</td>
                    <td>{c.title}</td>
                    <td style={{ color: "var(--muted-foreground)" }}>{c.requestedBy || "—"}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td style={{ fontFamily: "monospace", color: (c.costImpact ?? 0) > 0 ? "#ef4444" : (c.costImpact ?? 0) < 0 ? "#22c55e" : "var(--muted-foreground)" }}>
                      {c.costImpact != null ? fmt$(c.costImpact) : "—"}
                    </td>
                    <td style={{ fontFamily: "monospace", color: (c.scheduleImpactDays ?? 0) > 0 ? "#f97316" : "var(--muted-foreground)" }}>
                      {c.scheduleImpactDays != null ? `${c.scheduleImpactDays > 0 ? "+" : ""}${c.scheduleImpactDays}d` : "—"}
                    </td>
                    <td style={{ color: "var(--muted-foreground)", fontSize: "0.65rem" }}>{fmtDate(c.dateSubmitted)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>No change orders logged for this project.</p>
          )}
          {pendingDays > 0 && (
            <p style={{ fontSize: "0.65rem", color: "#f97316", marginTop: "0.4rem" }}>
              ⚠ {pendingDays} calendar days of schedule impact pending decision.
            </p>
          )}
        </div>

        {/* ── 3-Week Look-Ahead ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">
            3-Week Look-Ahead
            <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
              {allActivities.length} activities planned · Week of {mondayOf(new Date()).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
          </div>

          {allActivities.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem" }}>
              {weekActivities.map(w => (
                <div key={w.label}>
                  <div style={{ fontSize: "0.6rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--muted-foreground)", marginBottom: "0.4rem", borderBottom: "1px solid var(--border)", paddingBottom: "0.3rem" }}>
                    {w.label} · {w.start.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </div>
                  {w.activities.length === 0 ? (
                    <p style={{ fontSize: "0.65rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>Nothing planned</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                      {w.activities.map(a => (
                        <div key={a.id} style={{ borderLeft: `3px solid ${STATUS_COLORS[a.status]}`, paddingLeft: "0.5rem" }}>
                          <div style={{ fontSize: "0.68rem", fontWeight: 600, color: "var(--foreground)" }}>{a.title}</div>
                          {a.responsible && <div style={{ fontSize: "0.6rem", color: "var(--muted-foreground)" }}>{a.responsible} · {a.actualPct}%</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>No look-ahead activities logged. Use the Look-Ahead panel on the project overview to add activities.</p>
          )}
        </div>

        {/* ── Risk Register Summary ── */}
        <div className="report-section" style={{ marginBottom: "1.5rem" }}>
          <div className="section-heading">
            Risk Register — Top Risks
            <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
              10 CFR 50 Appendix B · {risks.filter(r => r.status !== "closed").length} open · {highRisks} high (score ≥ 15)
            </span>
          </div>

          {openRisks.length > 0 ? (
            <table className="data-table">
              <thead>
                <tr><th>#</th><th>Risk</th><th>Category</th><th>P×I Score</th><th>Cost Δ</th><th>Sched Δ</th><th>Status</th></tr>
              </thead>
              <tbody>
                {openRisks.map((r, i) => {
                  const s = score(r);
                  const scoreColor = s >= 15 ? "#ef4444" : s >= 8 ? "#eab308" : "#22c55e";
                  return (
                    <tr key={r.id}>
                      <td style={{ fontFamily: "monospace", color: "var(--muted-foreground)" }}>{i+1}</td>
                      <td>{r.title}</td>
                      <td style={{ textTransform: "capitalize", color: "var(--muted-foreground)", fontSize: "0.65rem" }}>{r.category}</td>
                      <td style={{ fontFamily: "monospace", fontWeight: 700, color: scoreColor }}>{s}</td>
                      <td style={{ fontFamily: "monospace", color: "#f97316", fontSize: "0.65rem" }}>
                        {r.costImpact ? `$${(r.costImpact/1e3).toFixed(0)}K` : "—"}
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.65rem" }}>
                        {r.scheduleImpact ? `${r.scheduleImpact}d` : "—"}
                      </td>
                      <td><StatusBadge status={r.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", fontStyle: "italic" }}>No open risks. Log risks in the Risk Register.</p>
          )}
        </div>

        {/* ── Open Issues / Actions ── */}
        {openIssues.length > 0 && (
          <div className="report-section" style={{ marginBottom: "1.5rem" }}>
            <div className="section-heading">
              Open Issues &amp; Action Items
              <span style={{ fontSize: "0.55rem", fontWeight: 400, color: "var(--muted-foreground)", letterSpacing: 0 }}>
                {openIssues.length} open
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr><th>Ref</th><th>Title</th><th>Category</th><th>Severity</th><th>Owner</th><th>Due</th><th>Status</th></tr>
              </thead>
              <tbody>
                {openIssues.slice(0, 10).map(iss => (
                  <tr key={iss.id}>
                    <td style={{ fontFamily: "monospace", fontSize: "0.65rem", fontWeight: 700 }}>{iss.issueRef}</td>
                    <td>{iss.title}</td>
                    <td style={{ textTransform: "capitalize", color: "var(--muted-foreground)", fontSize: "0.65rem" }}>{iss.category}</td>
                    <td><StatusBadge status={iss.severity} /></td>
                    <td style={{ color: "var(--muted-foreground)" }}>{iss.owner || "—"}</td>
                    <td style={{ color: iss.dueDate && new Date(iss.dueDate) < new Date() ? "#ef4444" : "var(--muted-foreground)", fontSize: "0.65rem" }}>
                      {iss.dueDate ? fmtDate(iss.dueDate) : "—"}
                    </td>
                    <td><StatusBadge status={iss.status.replace("_", " ")} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Certification Block ── */}
        <div className="cert-block report-section">
          <div className="cert-title">Report Certification &amp; Review Sign-Off</div>
          <p style={{ fontSize: "0.68rem", color: "var(--muted-foreground)", marginBottom: "1rem", lineHeight: 1.6 }}>
            I certify that the information presented in this Monthly Project Controller's Report is accurate to the best of my knowledge,
            derived from field data, project management systems, and earned value records as of the reporting date shown above. All
            performance indices are computed in accordance with EIA-748 and ANSI/PMI 99-001-2021.
          </p>
          <div className="cert-grid">
            {[
              ["Prepared by (print)", ""], ["Signature", ""], ["Title / Role", ""],
              ["Reviewed by (print)", ""], ["Reviewer Signature", ""], ["Date", reportDate],
            ].map(([label, val]) => (
              <div key={label}>
                <div className="cert-field-label">{label}</div>
                <div className="cert-field" style={{ display: "flex", alignItems: "flex-end", paddingBottom: "0.2rem" }}>
                  <span style={{ fontSize: "0.7rem" }}>{val}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="report-footer">
          <span>Kojie.works powered by Guardian Posse · Collins Federal Services · Guardian Posse, LLC</span>
          <span>Generated: {reportDate} · Project ID: {id} · Guardian QS Platform</span>
        </div>

        <RegContextPanel pageContext="report" title="DOE PC/PM — Monthly Project Report Regs" />
      </div>
    </>
  );
}
