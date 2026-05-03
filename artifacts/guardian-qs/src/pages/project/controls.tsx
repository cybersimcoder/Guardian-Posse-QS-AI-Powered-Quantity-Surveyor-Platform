import { useState, useMemo, useEffect } from "react";
import { useRoute, Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  TrendingUp, TrendingDown, Minus, Plus, Trash2, Edit2, X, CheckCircle2,
  Clock, AlertTriangle, BarChart3, DollarSign, Calendar, Brain,
  FileText, AlertCircle, Loader2, Info, Zap, Shield, Target, TrendingUp as Up,
  ShieldAlert, FileSearch,
} from "lucide-react";
import { RegContextPanel } from "@/components/RegContextPanel";
import Section5059ScreeningModal from "@/components/Section5059ScreeningModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine, BarChart, Bar, ComposedChart,
  Area, AreaChart, PieChart, Pie, Cell, LabelList,
} from "recharts";

const API_BASE = getApiBase();

const fmt$ = (v: number | null | undefined) =>
  v == null ? "—" : "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const fmtPct = (v: number | null | undefined) =>
  v == null ? "—" : v.toFixed(1) + "%";
const fmtIdx = (v: number | null | undefined) =>
  v == null ? "—" : v.toFixed(3);

function spiCpiColor(v: number | null) {
  if (v == null) return "text-muted-foreground";
  if (v >= 1.0) return "text-green-400";
  if (v >= 0.85) return "text-yellow-400";
  return "text-red-400";
}
function spiCpiBg(v: number | null) {
  if (v == null) return "bg-muted/10 border-muted/20";
  if (v >= 1.0) return "bg-green-500/5 border-green-500/20";
  if (v >= 0.85) return "bg-yellow-500/5 border-yellow-500/20";
  return "bg-red-500/5 border-red-500/20";
}

const CHANGE_STATUSES = ["pending", "approved", "rejected", "on-hold"] as const;
type ChangeStatus = typeof CHANGE_STATUSES[number];
const STATUS_META: Record<ChangeStatus, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
  pending:   { label: "Pending",   cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",  icon: Clock },
  approved:  { label: "Approved",  cls: "bg-green-500/10 text-green-400 border-green-500/20",    icon: CheckCircle2 },
  rejected:  { label: "Rejected",  cls: "bg-red-500/10 text-red-400 border-red-500/20",          icon: X },
  "on-hold": { label: "On Hold",   cls: "bg-blue-500/10 text-blue-400 border-blue-500/20",       icon: AlertCircle },
};

const CHANGE_PIE_COLORS: Record<ChangeStatus, string> = {
  approved:  "#22c55e",
  pending:   "#eab308",
  rejected:  "#ef4444",
  "on-hold": "#60a5fa",
};

type BoqItem  = { id: number; plannedQuantity: number; unitRate: number | null; completionPct: number; description: string };
type Snapshot = { id: number; periodLabel: string; periodDate: string; plannedPct: number; earnedPct: number; actualCost: number; notes: string };
type ChangeItem = {
  id: number; changeRef: string; title: string; description: string; requestedBy: string;
  status: string; costImpact: number | null; scheduleImpactDays: number | null;
  dateSubmitted: string; dateDecided: string | null; notes: string;
  designBasisImpact?: string;
  licensingImpact?: string;
  safetyClassification?: string;
  screeningStatus?: string;
  screeningAnswers?: any;
  cdGateBreached?: boolean;
};

type CdGateStatus = {
  bac: number;
  approvedCostDelta: number;
  approvedScheduleDelta: number;
  costThreshold: number;
  scheduleThreshold: number;
  costBreached: boolean;
  scheduleBreached: boolean;
  breached: boolean;
  pendingRebaselineApprovalId: number | null;
};

const DBI_CFG: Record<string, { label: string; cls: string; short: string }> = {
  none:     { label: "No DB Impact",   cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400",    short: "DB:None" },
  indirect: { label: "Indirect DB",    cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300", short: "DB:Indirect" },
  direct:   { label: "Direct DB",      cls: "border-red-500/30 bg-red-500/10 text-red-300",       short: "DB:Direct" },
  unknown:  { label: "DB Unscreened",  cls: "border-border bg-muted/20 text-muted-foreground",    short: "DB:?" },
};
const LIC_CFG: Record<string, { label: string; cls: string }> = {
  none:                 { label: "No License Impact",        cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400" },
  "tech-spec":          { label: "Tech Spec Impact",         cls: "border-orange-500/30 bg-orange-500/10 text-orange-300" },
  "license-amendment":  { label: "License Amendment Req'd",  cls: "border-red-500/30 bg-red-500/10 text-red-300" },
  unknown:              { label: "License Unassessed",       cls: "border-border bg-muted/20 text-muted-foreground" },
};
const SAFETY_CFG: Record<string, { label: string; cls: string }> = {
  "non-safety":          { label: "Non-Safety",          cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400" },
  "augmented":           { label: "Augmented Quality",   cls: "border-blue-500/30 bg-blue-500/10 text-blue-300" },
  "safety-related":      { label: "Safety-Related",      cls: "border-orange-500/30 bg-orange-500/10 text-orange-300" },
  "safety-significant":  { label: "Safety-Significant",  cls: "border-red-500/30 bg-red-500/10 text-red-300" },
  unknown:               { label: "Unclassified",        cls: "border-border bg-muted/20 text-muted-foreground" },
};
const SCREEN_CFG: Record<string, { label: string; cls: string }> = {
  "not-required":               { label: "50.59: N/R",            cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400" },
  "required":                   { label: "50.59: Required",       cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300" },
  "in-progress":                { label: "50.59: In Progress",    cls: "border-blue-500/30 bg-blue-500/10 text-blue-300" },
  "screened-out":               { label: "50.59: Screened Out",   cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300" },
  "proceed-under-50.59":        { label: "Proceed Under 50.59",   cls: "border-green-500/30 bg-green-500/10 text-green-300" },
  "requires-license-amendment": { label: "License Amendment Req'd", cls: "border-red-500/30 bg-red-500/10 text-red-300" },
};

const EMPTY_SNAP = { periodLabel: "", periodDate: new Date().toISOString().slice(0, 10), plannedPct: "", earnedPct: "", actualCost: "", notes: "" };
const EMPTY_CHANGE = {
  changeRef: "", title: "", description: "", requestedBy: "", status: "pending",
  costImpact: "", scheduleImpactDays: "",
  dateSubmitted: new Date().toISOString().slice(0, 10), dateDecided: "", notes: "",
  designBasisImpact: "unknown", licensingImpact: "unknown", safetyClassification: "unknown",
};

type BriefAction = "changes" | "regs" | "addSnap" | "logChange";
type BriefBullet = { type: "critical"|"warning"|"good"|"info"; msg: string; cta?: string; action?: BriefAction };

function IntelligenceBrief({ spi, cpi, tcpi, eac, bac, vac, ev, ac, pv, snaps, changes, pendingCostImpact, approvedCostImpact, onAction }: {
  spi: number|null; cpi: number|null; tcpi: number|null; eac: number|null; bac: number;
  vac: number|null; ev: number; ac: number|null; pv: number|null; snaps: Snapshot[]; changes: ChangeItem[];
  pendingCostImpact: number; approvedCostImpact: number;
  onAction: (a: BriefAction) => void;
}) {
  const bullets: BriefBullet[] = [];

  if (bac === 0) {
    bullets.push({ type: "info", msg: "Add BOQ line items with unit rates to populate the EVM budget (BAC) and unlock all intelligence." });
  } else {
    // Death march detection — dual breach is a categorically different condition requiring escalation
    if (cpi != null && spi != null && cpi < 0.85 && spi < 0.85) {
      bullets.push({ type: "critical", msg: `Dual performance failure: CPI ${cpi.toFixed(3)} and SPI ${spi.toFixed(3)} are simultaneously below the 0.85 critical threshold. This triggers a mandatory written recovery plan and briefing to the DOE Acquisition Executive within 30 days per 413.3B §14(d). FAR 34.203 notification to contracting officer is also required.`, cta: "View Compliance", action: "regs" });
    }
    if (cpi != null) {
      if (cpi < 0.80) bullets.push({ type: "critical", msg: `CPI ${cpi.toFixed(3)}: Severe cost overrun. EAC projects ${fmt$(eac)} against BAC ${fmt$(bac)} — a ${fmt$(vac ? -vac : null)} overrun. Immediate corrective action required.`, cta: "Log Recovery CO", action: "logChange" });
      else if (cpi < 0.95) bullets.push({ type: "warning", msg: `CPI ${cpi.toFixed(3)}: Cost trending over plan. Review unit rates and productivity assumptions.`, cta: "Review Changes", action: "changes" });
      else bullets.push({ type: "good", msg: `CPI ${cpi.toFixed(3)}: Cost performance healthy — under or on budget.` });
    }
    if (spi != null) {
      if (spi < 0.80) bullets.push({ type: "critical", msg: `SPI ${spi.toFixed(3)}: Schedule critically behind. Earned value is ${fmtPct(snaps[snaps.length-1]?.earnedPct)} vs planned ${fmtPct(snaps[snaps.length-1]?.plannedPct)}.`, cta: "Add Snapshot", action: "addSnap" });
      else if (spi < 0.95) bullets.push({ type: "warning", msg: `SPI ${spi.toFixed(3)}: Schedule lagging. Consider crashing or resource reallocation.`, cta: "Add Snapshot", action: "addSnap" });
      else bullets.push({ type: "good", msg: `SPI ${spi.toFixed(3)}: Schedule on or ahead of plan.` });
    }
    if (tcpi != null) {
      if (tcpi > 1.20) bullets.push({ type: "critical", msg: `TCPI ${tcpi.toFixed(3)}: Remaining work must be performed ${((tcpi-1)*100).toFixed(0)}% more efficiently than planned. Recovery plan essential.`, cta: "View Compliance", action: "regs" });
      else if (tcpi > 1.05) bullets.push({ type: "warning", msg: `TCPI ${tcpi.toFixed(3)}: Moderate recovery required — achievable with focused productivity improvement.`, cta: "View Compliance", action: "regs" });
      else bullets.push({ type: "good", msg: `TCPI ${tcpi.toFixed(3)}: Remaining work within achievable performance range to meet BAC.` });
    }
  }

  const pending = changes.filter(c => c.status === "pending");
  if (pending.length > 0) bullets.push({ type: "warning", msg: `${pending.length} change order${pending.length > 1 ? "s" : ""} pending — ${fmt$(pendingCostImpact)} unresolved cost exposure. Decisions needed.`, cta: "Review Changes", action: "changes" });
  if (approvedCostImpact > 0) bullets.push({ type: "info", msg: `Approved scope growth: +${fmt$(approvedCostImpact)} above original contract. Confirm BAC has been updated.`, cta: "View Changes", action: "changes" });
  if (snaps.length === 0) bullets.push({ type: "info", msg: "No period snapshots yet. Add your first reporting period to enable trend analysis and EAC forecasting.", cta: "Add Snapshot", action: "addSnap" });
  else if (snaps.length < 3) bullets.push({ type: "info", msg: `${snaps.length} period${snaps.length > 1 ? "s" : ""} captured — trend charts become actionable at 3+ periods.`, cta: "Add Snapshot", action: "addSnap" });

  if (bullets.length === 0) return null;

  const cfg = {
    critical: { border: "border-red-500/30",    bg: "bg-red-500/5",    text: "text-red-300",    btn: "border-red-500/30 text-red-300 hover:bg-red-500/10",   icon: AlertTriangle },
    warning:  { border: "border-yellow-500/30",  bg: "bg-yellow-500/5", text: "text-yellow-300", btn: "border-yellow-500/30 text-yellow-300 hover:bg-yellow-500/10", icon: AlertTriangle },
    good:     { border: "border-green-500/30",   bg: "bg-green-500/5",  text: "text-green-300",  btn: "border-green-500/30 text-green-300 hover:bg-green-500/10",  icon: CheckCircle2 },
    info:     { border: "border-blue-500/30",    bg: "bg-blue-500/5",   text: "text-blue-300",   btn: "border-blue-500/30 text-blue-300 hover:bg-blue-500/10",    icon: Info },
  };

  return (
    <div className="bg-card border border-primary/20 rounded-xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Brain className="w-4 h-4 text-primary" />
        <span className="text-sm font-bold tracking-wide">Intelligence Brief</span>
        <span className="text-[10px] font-mono text-muted-foreground/60 ml-1">auto-generated from EVM data</span>
      </div>
      <div className="space-y-2">
        {bullets.map((b, i) => {
          const c = cfg[b.type];
          const Icon = c.icon;
          return (
            <div key={i} className={cn("flex items-start gap-3 p-3 rounded-lg border", c.border, c.bg)}>
              <Icon className={cn("w-3.5 h-3.5 mt-0.5 flex-shrink-0", c.text)} />
              <p className={cn("text-xs leading-relaxed flex-1", c.text)}>{b.msg}</p>
              {b.cta && b.action && (
                <button
                  onClick={() => onAction(b.action!)}
                  className={cn("flex-shrink-0 text-[10px] font-mono font-bold px-2 py-1 rounded border transition-colors whitespace-nowrap", c.btn)}
                >
                  {b.cta} →
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ProjectControls() {
  const [, params] = useRoute("/projects/:id/controls");
  const projectId  = Number(params?.id ?? 0);
  const qc = useQueryClient();
  const { toast } = useToast();

  const [snapForm, setSnapForm]         = useState({ ...EMPTY_SNAP });
  const [showSnapForm, setShowSnapForm] = useState(false);
  const [changeForm, setChangeForm]     = useState<typeof EMPTY_CHANGE>({ ...EMPTY_CHANGE });
  const [editingChange, setEditingChange] = useState<ChangeItem | null>(null);
  const [showChangeForm, setShowChangeForm] = useState(false);
  const [activeTab, setActiveTab] = useState<"evm" | "trends" | "changes" | "regs">("evm");
  const [changeFilter, setChangeFilter] = useState<ChangeStatus | "all">("all");
  const [cdOverrides, setCdOverrides] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(`gqs-cd-${projectId}`) ?? "{}"); }
    catch { return {}; }
  });
  const [dfpCoverage, setDfpCoverage] = useState<{ coverageRatio: number; coveragePct: number; netAtCompletion: number; facilityName: string; completionYear: string } | null>(() => {
    try { return JSON.parse(localStorage.getItem("gqs-dfp-coverage") ?? "null"); } catch { return null; }
  });
  useEffect(() => {
    const refresh = () => {
      try { setDfpCoverage(JSON.parse(localStorage.getItem("gqs-dfp-coverage") ?? "null")); } catch { /* ignore */ }
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const markCdComplete = (cd: string) => {
    const next = { ...cdOverrides, [cd]: "complete" };
    setCdOverrides(next);
    localStorage.setItem(`gqs-cd-${projectId}`, JSON.stringify(next));
  };

  const boqQ = useQuery<BoqItem[]>({
    queryKey: ["boq", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/boq`, { headers: apiHeaders() });
      return r.json();
    },
  });
  const snapQ = useQuery<Snapshot[]>({
    queryKey: ["evm-snaps", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/evm-snapshots`, { headers: apiHeaders() });
      return r.json();
    },
  });
  const [screeningChange, setScreeningChange] = useState<ChangeItem | null>(null);

  const cdGateQ = useQuery<CdGateStatus>({
    queryKey: ["cd-gate-status", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/change-log/cd-gate-status`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("cd-gate fetch failed");
      return r.json();
    },
    staleTime: 15_000,
  });
  const changeQ = useQuery<ChangeItem[]>({
    queryKey: ["change-log", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/change-log`, { headers: apiHeaders() });
      return r.json();
    },
  });

  const boq = boqQ.data ?? [];
  const snaps = snapQ.data ?? [];
  const changes = changeQ.data ?? [];

  const bac = useMemo(() =>
    boq.reduce((s, b) => s + b.plannedQuantity * (b.unitRate ?? 0), 0), [boq]);
  const ev = useMemo(() =>
    boq.reduce((s, b) => s + (b.completionPct / 100) * b.plannedQuantity * (b.unitRate ?? 0), 0), [boq]);

  const latest = snaps[snaps.length - 1];
  const pv   = latest && bac > 0 ? (latest.plannedPct / 100) * bac : null;
  const ac   = latest?.actualCost ?? null;
  const spi  = pv && pv > 0 ? ev / pv : null;
  const cpi  = ac && ac > 0 ? ev / ac : null;
  const sv   = pv != null ? ev - pv : null;
  const cv   = ac != null ? ev - ac : null;
  // Method 1 — CPI-based (pessimistic when CPI < 1: assumes remaining work at current efficiency)
  const eac  = cpi && cpi > 0 ? bac / cpi : null;
  // Method 2 — SPI×CPI composite (BCWS re-schedule-weighted; most common DOE / FAR basis)
  const eacM2 = (spi && cpi && spi > 0 && cpi > 0 && ac != null)
    ? ac + (bac - ev) / (spi * cpi) : null;
  // Method 3 — Remaining at plan rate (optimistic: sunk cost is lost, rest at BAC rate)
  const eacM3 = ac != null ? ac + (bac - ev) : null;

  const etc  = eac != null && ac != null ? eac - ac : null;
  const vac  = eac != null ? bac - eac : null;
  const tcpi = (bac > 0 && ac != null && ev != null)
    ? (bac - ev) / (bac - ac) : null;

  // ── Cost Burn Rate ── avg actual cost incurred per snapshot period
  const burnRate = useMemo(() => {
    if (snaps.length < 2) return null;
    const sorted = [...snaps].sort((a, b) => new Date(a.periodDate).getTime() - new Date(b.periodDate).getTime());
    const diffs = sorted.slice(1).map((s, i) => s.actualCost - sorted[i].actualCost).filter(d => d > 0);
    if (diffs.length === 0) return null;
    return Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length);
  }, [snaps]);

  const approvedCostImpact = changes
    .filter(c => c.status === "approved" && c.costImpact != null)
    .reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const pendingCostImpact = changes
    .filter(c => c.status === "pending" && c.costImpact != null)
    .reduce((s, c) => s + (c.costImpact ?? 0), 0);

  // ── Change Scope Growth Ratio — DOE 413.3B materiality test (>10% significant; >20% requires reauthorization)
  const totalChangeExposure = approvedCostImpact + pendingCostImpact;
  const changeGrowthPct = bac > 0 ? (totalChangeExposure / bac) * 100 : null;

  // ── Sorted snapshots for period-delta computation ──
  const sortedSnaps = useMemo(() =>
    [...snaps].sort((a, b) => new Date(a.periodDate).getTime() - new Date(b.periodDate).getTime())
  , [snaps]);

  // S-Curve data with EAC forecast projection
  const chartData = snaps.map(s => ({
    label: s.periodLabel,
    PV: bac > 0 ? Number(((s.plannedPct / 100) * bac).toFixed(0)) : 0,
    EV: bac > 0 ? Number(((s.earnedPct  / 100) * bac).toFixed(0)) : 0,
    AC: Number(s.actualCost.toFixed(0)),
  }));

  // Add EAC forecast point if not yet 100% complete
  const forecastChartData = useMemo(() => {
    if (!eac || !bac || snaps.length === 0) return chartData;
    const lastEV = snaps[snaps.length - 1]?.earnedPct ?? 0;
    if (lastEV >= 99) return chartData;
    return [
      ...chartData,
      { label: "Forecast→100%", PV: bac, EV: bac, AC: null as unknown as number, Forecast: Math.round(eac) },
    ];
  }, [chartData, eac, bac, snaps]);

  // CPI/SPI trend per period
  const performanceTrend = useMemo(() => snaps.map(s => {
    const spv = bac > 0 ? (s.plannedPct / 100) * bac : 0;
    const sev = bac > 0 ? (s.earnedPct  / 100) * bac : 0;
    const sspi = spv > 0 ? Number((sev / spv).toFixed(3)) : null;
    const scpi = s.actualCost > 0 ? Number((sev / s.actualCost).toFixed(3)) : null;
    return { label: s.periodLabel, SPI: sspi, CPI: scpi };
  }), [snaps, bac]);

  // ── Performance Trajectory — slope of CPI/SPI over last 3 periods (+ = improving, − = declining)
  const perfTraj = useMemo(() => {
    if (performanceTrend.length < 2) return null;
    const recent = performanceTrend.slice(-Math.min(3, performanceTrend.length));
    const slope = (vals: (number | null)[]) => {
      const valid = vals.filter(v => v != null) as number[];
      if (valid.length < 2) return 0;
      return valid[valid.length - 1] - valid[0];
    };
    return {
      spi: slope(recent.map(p => p.SPI)),
      cpi: slope(recent.map(p => p.CPI)),
    };
  }, [performanceTrend]);

  // EV vs AC area chart for cost divergence view
  const divergenceData = useMemo(() => snaps.map(s => ({
    label: s.periodLabel,
    EV: bac > 0 ? Number(((s.earnedPct / 100) * bac).toFixed(0)) : 0,
    AC: Number(s.actualCost.toFixed(0)),
    Gap: bac > 0 ? Math.max(0, Number(s.actualCost.toFixed(0)) - Number(((s.earnedPct / 100) * bac).toFixed(0))) : 0,
  })), [snaps, bac]);

  // Change distribution for pie chart
  const changePieData = useMemo(() => {
    const byStatus: Record<string, number> = {};
    for (const c of changes) {
      byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    }
    return Object.entries(byStatus).map(([status, count]) => ({ name: status, value: count }));
  }, [changes]);

  // Cumulative approved change cost over time
  const changeCostData = useMemo(() => {
    const sorted = [...changes]
      .filter(c => c.costImpact != null && c.dateSubmitted)
      .sort((a, b) => a.dateSubmitted.localeCompare(b.dateSubmitted));
    let cum = 0;
    return sorted.map(c => {
      cum += c.costImpact ?? 0;
      return { label: c.changeRef, cumCost: Math.round(cum), impact: c.costImpact ?? 0, status: c.status };
    });
  }, [changes]);

  // ── Earned Schedule (ES) Analytics ── ANSI EIA-748 / DOE 413.3B Appendix B
  const earnedSchedule = useMemo(() => {
    if (snaps.length < 2 || !bac || !ev) return null;
    const sorted = [...snaps].sort((a, b) => new Date(a.periodDate).getTime() - new Date(b.periodDate).getTime());
    const AT = sorted.length;
    const evPct = (ev / bac) * 100;
    let es = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
      const p0 = sorted[i].plannedPct, p1 = sorted[i + 1].plannedPct;
      if (p0 <= evPct && p1 >= evPct && p1 !== p0) {
        es = (i + 1) + (evPct - p0) / (p1 - p0);
        break;
      }
    }
    if (es === 0) {
      es = sorted[sorted.length - 1].plannedPct <= evPct ? sorted.length : evPct / Math.max(sorted[0].plannedPct, 1);
    }
    const spiT = AT > 0 ? es / AT : null;
    const pd = sorted.length;
    const tspiT = (pd - AT) !== 0 ? (pd - es) / (pd - AT) : null;
    // SPI(t) based completion: project start + planned duration / SPI(t) = projected end
    const startDate = sorted[0]?.periodDate ? new Date(sorted[0].periodDate) : null;
    let projectedEnd: string | null = null;
    if (startDate && spiT && spiT > 0) {
      const spanMs = sorted[sorted.length - 1] ? new Date(sorted[sorted.length - 1].periodDate).getTime() - startDate.getTime() : 0;
      const projEnd = new Date(startDate.getTime() + spanMs / spiT);
      projectedEnd = projEnd.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    }
    return {
      AT, es: Math.round(es * 10) / 10, spiT: spiT ? Math.round(spiT * 1000) / 1000 : null,
      tspiT: tspiT ? Math.round(tspiT * 1000) / 1000 : null, pd, projectedEnd,
      esData: sorted.map((s, i) => {
        const ipct = (i + 1 <= Math.floor(es) || i === Math.floor(es)) ? Math.min(evPct, s.plannedPct) : s.plannedPct;
        return { label: s.periodLabel, Planned: Number(s.plannedPct.toFixed(1)), Earned: Number(s.earnedPct.toFixed(1)), EarnedSchedule: i < Math.ceil(es) ? Number(ipct.toFixed(1)) : null };
      }),
    };
  }, [snaps, bac, ev]);

  // ── Change Impact Matrix (cost vs schedule bubbles) ──
  const impactMatrix = useMemo(() => changes
    .filter(c => c.costImpact != null || c.scheduleImpactDays != null)
    .map(c => ({
      id: c.id, ref: c.changeRef, title: c.title, status: c.status,
      cost: c.costImpact ?? 0,
      days: c.scheduleImpactDays ?? 0,
      regFlag: Math.abs(c.costImpact ?? 0) > (bac * 0.05) || Math.abs(c.scheduleImpactDays ?? 0) > 30,
    }))
  , [changes, bac]);

  const addSnapMut = useMutation({
    mutationFn: async (body: object) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/evm-snapshots`, {
        method: "POST", headers: apiHeaders(), body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["evm-snaps", projectId] });
      setSnapForm({ ...EMPTY_SNAP });
      setShowSnapForm(false);
      toast({ title: "Snapshot saved" });
    },
    onError: () => toast({ title: "Error saving snapshot", variant: "destructive" }),
  });

  const deleteSnapMut = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/evm-snapshots/${id}`, { method: "DELETE", headers: apiHeaders() });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["evm-snaps", projectId] });
      toast({ title: "Snapshot removed" });
    },
  });

  const upsertChangeMut = useMutation({
    mutationFn: async ({ id, body }: { id?: number; body: object }) => {
      const url = id
        ? `${API_BASE}/api/projects/${projectId}/change-log/${id}`
        : `${API_BASE}/api/projects/${projectId}/change-log`;
      const r = await fetch(url, {
        method: id ? "PATCH" : "POST",
        headers: apiHeaders(),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["change-log", projectId] });
      setShowChangeForm(false);
      setEditingChange(null);
      setChangeForm({ ...EMPTY_CHANGE });
      toast({ title: editingChange ? "Change updated" : "Change logged" });
    },
    onError: () => toast({ title: "Error saving change", variant: "destructive" }),
  });

  const deleteChangeMut = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/change-log/${id}`, { method: "DELETE", headers: apiHeaders() });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["change-log", projectId] });
      toast({ title: "Change removed" });
    },
  });

  const openEditChange = (c: ChangeItem) => {
    setEditingChange(c);
    setChangeForm({
      designBasisImpact: c.designBasisImpact ?? "unknown",
      licensingImpact: c.licensingImpact ?? "unknown",
      safetyClassification: c.safetyClassification ?? "unknown",
      changeRef: c.changeRef, title: c.title, description: c.description,
      requestedBy: c.requestedBy, status: c.status,
      costImpact: c.costImpact != null ? String(c.costImpact) : "",
      scheduleImpactDays: c.scheduleImpactDays != null ? String(c.scheduleImpactDays) : "",
      dateSubmitted: c.dateSubmitted, dateDecided: c.dateDecided ?? "", notes: c.notes,
    });
    setShowChangeForm(true);
  };

  const submitSnap = () => {
    if (!snapForm.periodLabel || !snapForm.periodDate) return;
    addSnapMut.mutate({
      periodLabel: snapForm.periodLabel, periodDate: snapForm.periodDate,
      plannedPct: Number(snapForm.plannedPct) || 0,
      earnedPct: Number(snapForm.earnedPct) || 0,
      actualCost: Number(snapForm.actualCost) || 0,
      notes: snapForm.notes,
    });
  };

  const submitChange = () => {
    if (!changeForm.changeRef || !changeForm.title || !changeForm.dateSubmitted) return;
    upsertChangeMut.mutate({
      id: editingChange?.id,
      body: {
        changeRef: changeForm.changeRef, title: changeForm.title,
        description: changeForm.description, requestedBy: changeForm.requestedBy,
        status: changeForm.status,
        costImpact: changeForm.costImpact !== "" ? Number(changeForm.costImpact) : null,
        scheduleImpactDays: changeForm.scheduleImpactDays !== "" ? Number(changeForm.scheduleImpactDays) : null,
        dateSubmitted: changeForm.dateSubmitted,
        dateDecided: changeForm.dateDecided || null,
        notes: changeForm.notes,
        designBasisImpact: changeForm.designBasisImpact,
        licensingImpact: changeForm.licensingImpact,
        safetyClassification: changeForm.safetyClassification,
      },
    });
  };

  const kpis = [
    { label: "BAC", value: fmt$(bac || null), desc: "Budget at Completion", icon: DollarSign, cls: "text-primary" },
    { label: "EV",  value: fmt$(ev  || null), desc: "Earned Value (BCWP)",  icon: TrendingUp, cls: "text-teal-400" },
    { label: "PV",  value: fmt$(pv),          desc: "Planned Value (BCWS)", icon: BarChart3,  cls: "text-blue-400" },
    { label: "AC",  value: fmt$(ac),          desc: "Actual Cost (ACWP)",   icon: DollarSign, cls: "text-violet-400" },
  ];

  const trajStr = (s: number) => Math.abs(s) < 0.005 ? "→ Stable" : s > 0 ? "↑ Improving" : "↓ Declining";
  const trajCls = (s: number) => Math.abs(s) < 0.005 ? "" : s > 0 ? "text-green-400" : "text-red-400";

  type EvmIndex = { label: string; value: number | null; formatted?: string; desc: string; note: string; traj?: string; trajCls?: string; cls?: string };
  const evmIndices: EvmIndex[] = [
    { label: "SPI",  value: spi,  desc: "Schedule Performance Index",
      note: spi != null ? (spi >= 1 ? "Ahead / On Schedule" : "Behind Schedule") : "Needs PV data",
      traj: perfTraj ? trajStr(perfTraj.spi) : undefined, trajCls: perfTraj ? trajCls(perfTraj.spi) : undefined },
    { label: "CPI",  value: cpi,  desc: "Cost Performance Index",
      note: cpi != null ? (cpi >= 1 ? "Under / On Budget" : "Over Budget") : "Needs AC data",
      traj: perfTraj ? trajStr(perfTraj.cpi) : undefined, trajCls: perfTraj ? trajCls(perfTraj.cpi) : undefined },
    { label: "EAC",  value: null, formatted: fmt$(eac), desc: "Estimate at Completion (Method 1)",
      note: eac != null ? `ETC: ${fmt$(etc)}` : "Needs CPI", cls: "text-orange-400" },
    { label: "TCPI", value: tcpi, desc: "To-Complete Perf. Index",
      note: tcpi != null ? (tcpi <= 1 ? "Achievable" : "Aggressive recovery") : "Needs data" },
  ];

  const tooltipStyle = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };

  return (
    <div className="p-6 space-y-6 max-w-6xl">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link href={`/projects/${projectId}`} className="hover:text-primary transition-colors">Project</Link>
            <span>/</span>
            <span className="text-foreground">Project Controls</span>
          </div>
          <h1 className="text-2xl font-display font-black tracking-wide">
            Project Controls <span className="text-primary">—</span> EVM & Intelligence
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Earned Value · S-Curve · Trend Analysis · Change Control · Connected Intelligence
          </p>
        </div>
        <Link href="/program" className="text-xs text-primary hover:underline flex items-center gap-1">
          <BarChart3 className="w-3 h-3" /> Program Dashboard
        </Link>
      </div>

      {/* Intelligence Brief — always visible */}
      <IntelligenceBrief
        spi={spi} cpi={cpi} tcpi={tcpi} eac={eac} bac={bac} vac={vac}
        ev={ev} ac={ac} pv={pv} snaps={snaps} changes={changes}
        pendingCostImpact={pendingCostImpact} approvedCostImpact={approvedCostImpact}
        onAction={(action) => {
          if (action === "changes")   { setActiveTab("changes"); }
          if (action === "regs")      { setActiveTab("regs"); }
          if (action === "addSnap")   { setActiveTab("evm"); setTimeout(() => setShowSnapForm(true), 50); }
          if (action === "logChange") { setActiveTab("changes"); setTimeout(() => { setEditingChange(null); setChangeForm({ ...EMPTY_CHANGE }); setShowChangeForm(true); }, 50); }
        }}
      />

      {/* 4 BAC/EV/PV/AC cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <k.icon className={cn("w-4 h-4", k.cls)} />
              <span className={cn("text-xs font-mono font-bold uppercase tracking-widest", k.cls)}>{k.label}</span>
            </div>
            <div className="text-xl font-bold font-mono">{k.value}</div>
            <div className="text-[11px] text-muted-foreground mt-1">{k.desc}</div>
          </div>
        ))}
      </div>

      {/* Performance indices */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {evmIndices.map(k => (
          <div key={k.label} className={cn("border rounded-xl p-4", k.value !== undefined ? spiCpiBg(k.value) : "bg-card border-border")}>
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground mb-1">{k.label}</div>
            <div className={cn("text-2xl font-bold font-mono", k.value !== undefined ? spiCpiColor(k.value) : (k.cls ?? "text-orange-400"))}>
              {"formatted" in k ? k.formatted : fmtIdx(k.value)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{k.desc}</div>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className={cn("text-[10px] font-mono", k.value !== undefined ? spiCpiColor(k.value) : "text-orange-400/70")}>{k.note}</span>
              {k.traj && (
                <span className={cn("text-[10px] font-mono font-bold", k.trajCls ?? "text-muted-foreground")}>{k.traj}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Burn rate supplemental metric */}
      {burnRate != null && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border/60 bg-card text-xs">
          <Zap className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <span className="text-muted-foreground">Avg cost burn rate:</span>
          <span className="font-mono font-bold text-amber-400">{fmt$(burnRate)} / period</span>
          {eac != null && ac != null && burnRate > 0 && (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span className="text-muted-foreground">Periods to EAC:</span>
              <span className="font-mono font-bold">{Math.ceil((eac - ac) / burnRate)}</span>
            </>
          )}
          <span className="text-muted-foreground/40 ml-auto font-mono text-[10px]">ANSI EIA-748 §5 — cost per reporting period</span>
        </div>
      )}

      {/* Trust Fund Adequacy Alert — appears when EAC > BAC and Funding Plan data is available */}
      {eac != null && bac > 0 && eac > bac && dfpCoverage != null && (
        <div className={cn(
          "flex items-start gap-3 rounded-xl border px-4 py-3",
          dfpCoverage.netAtCompletion >= (eac - bac)
            ? "border-yellow-500/30 bg-yellow-500/5"
            : "border-red-500/30 bg-red-500/5"
        )}>
          <AlertTriangle className={cn("w-4 h-4 mt-0.5 shrink-0", dfpCoverage.netAtCompletion >= (eac - bac) ? "text-yellow-400" : "text-red-400")} />
          <div className="flex-1 min-w-0">
            <p className={cn("text-sm font-semibold", dfpCoverage.netAtCompletion >= (eac - bac) ? "text-yellow-300" : "text-red-300")}>
              {dfpCoverage.netAtCompletion >= (eac - bac) ? "Cost Overrun — Trust Fund Surplus Covers Exposure" : "Cost Overrun — Trust Fund Surplus Insufficient"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              EAC exceeds BAC by{" "}
              <span className="font-mono font-semibold text-foreground">{fmt$(eac - bac)}</span>
              {" "}(CPI-based overrun projection). Decommissioning fund surplus at completion:{" "}
              <span className={cn("font-mono font-semibold", dfpCoverage.netAtCompletion >= 0 ? "text-green-400" : "text-red-400")}>
                {dfpCoverage.netAtCompletion >= 0 ? "+" : ""}{fmt$(dfpCoverage.netAtCompletion)}
              </span>
              {" "}— {dfpCoverage.netAtCompletion >= (eac - bac) ? "adequate" : "insufficient"} to cover the projected overrun.
            </p>
            <div className="flex items-center gap-3 mt-1.5 text-[10px] font-mono text-muted-foreground flex-wrap">
              <span>Facility: {dfpCoverage.facilityName || "—"}</span>
              <span>·</span>
              <span>Fund target year: {dfpCoverage.completionYear}</span>
              <span>·</span>
              <span>Fund coverage: {dfpCoverage.coveragePct.toFixed(0)}% of DCE</span>
              <Link href="/funding-plan" className="text-primary hover:underline ml-auto">Open Funding Plan →</Link>
            </div>
          </div>
        </div>
      )}

      {/* Variances */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: "Schedule Variance (SV)", value: sv,  desc: "EV − PV" },
          { label: "Cost Variance (CV)",      value: cv,  desc: "EV − AC" },
          { label: "Var. at Completion (VAC)", value: vac, desc: "BAC − EAC" },
        ].map(k => (
          <div key={k.label} className={cn(
            "border rounded-xl p-4",
            k.value == null ? "bg-card border-border"
              : k.value >= 0 ? "bg-green-500/5 border-green-500/20"
              : "bg-red-500/5 border-red-500/20",
          )}>
            <div className="flex items-center gap-2 mb-1">
              {k.value == null ? <Minus className="w-3.5 h-3.5 text-muted-foreground" />
                : k.value >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-green-400" />
                : <TrendingDown className="w-3.5 h-3.5 text-red-400" />}
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{k.label}</span>
            </div>
            <div className={cn("text-xl font-bold font-mono",
              k.value == null ? "text-muted-foreground"
              : k.value >= 0 ? "text-green-400"
              : "text-red-400",
            )}>
              {k.value == null ? "—" : (k.value >= 0 ? "+" : "") + fmt$(k.value)}
            </div>
            <div className="text-[11px] text-muted-foreground">{k.desc}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {([
          ["evm",     "S-Curve & Snapshots"],
          ["trends",  "Performance Trends"],
          ["changes", "Change Control"],
          ["regs",    "Reg. Compliance"],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setActiveTab(k)}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
              activeTab === k
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
            {k === "changes" && changes.filter(c => c.status === "pending").length > 0 && (
              <span className="ml-2 bg-yellow-500/20 text-yellow-400 text-[10px] font-mono px-1.5 py-0.5 rounded-full">
                {changes.filter(c => c.status === "pending").length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ─── S-CURVE TAB ───────────────────────────────────────────────── */}
      {activeTab === "evm" && (
        <div className="space-y-6">

          {/* S-Curve Chart with EAC Forecast */}
          {forecastChartData.length > 0 ? (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" /> S-Curve — PV / EV / AC with EAC Forecast
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                Dashed orange line = EAC projection at 100% complete · BAC ceiling line shown
              </p>
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={forecastChartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={v => "$" + (v/1000).toFixed(0) + "k"} />
                  <Tooltip formatter={(v: number) => fmt$(v)} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {bac > 0 && (
                    <ReferenceLine y={bac} stroke="#f97316" strokeDasharray="6 3" strokeWidth={1}
                      label={{ value: "BAC", position: "insideTopRight", fill: "#f97316", fontSize: 10 }} />
                  )}
                  <Line type="monotone" dataKey="PV" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  <Line type="monotone" dataKey="EV" stroke="#00ffc8" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  <Line type="monotone" dataKey="AC" stroke="#a78bfa" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 3" connectNulls />
                  {eac && (
                    <Line type="monotone" dataKey="Forecast" stroke="#f97316" strokeWidth={2}
                      dot={{ r: 4, fill: "#f97316" }} strokeDasharray="8 4" connectNulls name="EAC Forecast" />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-xl p-10 text-center text-muted-foreground text-sm">
              <BarChart3 className="w-10 h-10 mx-auto mb-3 opacity-20" />
              Add period snapshots below to generate the S-curve.
            </div>
          )}

          {/* EAC Three-Method Range — ANSI EIA-748 §9.5 */}
          {bac > 0 && (eac || eacM2 || eacM3) && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <Target className="w-4 h-4 text-orange-400" /> EAC Forecast Range — ANSI EIA-748 §9.5 Three-Method Analysis
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                ANSI EIA-748 requires at least two independent EAC methods. The spread between them quantifies forecast uncertainty. Method 3 is optimistic; Method 1 is pessimistic when CPI &lt; 1.
              </p>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { id: "M3", label: "Method 3 — Optimistic", val: eacM3, sub: "Remaining work at planned rate (BAC rate)", cls: "text-green-400", border: "border-green-500/20 bg-green-500/5" },
                  { id: "M2", label: "Method 2 — Composite", val: eacM2, sub: "Remaining work at SPI × CPI rate (most cited)", cls: "text-blue-400", border: "border-blue-500/20 bg-blue-500/5" },
                  { id: "M1", label: "Method 1 — Pessimistic", val: eac, sub: "All remaining work at current CPI rate", cls: "text-orange-400", border: "border-orange-500/20 bg-orange-500/5" },
                ].map(m => (
                  <div key={m.id} className={cn("p-4 rounded-xl border", m.border)}>
                    <div className="text-[9px] font-mono uppercase text-muted-foreground tracking-wider mb-1">{m.label}</div>
                    <div className={cn("text-xl font-bold font-mono", m.cls)}>{m.val != null ? fmt$(m.val) : "—"}</div>
                    <div className="text-[9px] text-muted-foreground mt-1">{m.sub}</div>
                    {m.val != null && bac > 0 && (
                      <div className={cn("text-[9px] font-mono mt-1.5", m.val > bac ? "text-red-400/70" : "text-green-400/70")}>
                        VAC: {m.val > bac ? "-" : "+"}{fmt$(Math.abs(bac - m.val))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {eac != null && eacM3 != null && (
                <div className="mt-3 px-3 py-2 rounded-lg border border-border/40 bg-muted/5 text-[10px] text-muted-foreground font-mono">
                  Forecast spread: {fmt$(Math.abs(eac - eacM3))} — range between most optimistic and pessimistic EAC.
                  {Math.abs(eac - eacM3) / bac > 0.15 && <span className="text-yellow-400 ml-1">⚠ Spread &gt; 15% of BAC — high forecast uncertainty.</span>}
                </div>
              )}
            </div>
          )}

          {/* Period Snapshot Table */}
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" /> Period Snapshots
                <span className="text-[10px] font-mono text-muted-foreground">(enter cumulative values per reporting period)</span>
              </h3>
              <Button size="sm" onClick={() => setShowSnapForm(v => !v)} variant="outline" className="border-primary/30 text-primary">
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Period
              </Button>
            </div>

            {showSnapForm && (
              <div className="bg-background/60 border border-border rounded-xl p-4 mb-4 grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Period Label</Label>
                  <Input placeholder="e.g. Week 14" value={snapForm.periodLabel} onChange={e => setSnapForm(f => ({ ...f, periodLabel: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Period End Date</Label>
                  <Input type="date" value={snapForm.periodDate} onChange={e => setSnapForm(f => ({ ...f, periodDate: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Planned % Complete (PV%)</Label>
                  <Input type="number" min={0} max={100} step={0.1} placeholder="40.0" value={snapForm.plannedPct} onChange={e => setSnapForm(f => ({ ...f, plannedPct: e.target.value }))} className="mt-1 font-mono" />
                </div>
                <div>
                  <Label className="text-xs">Earned % Complete (EV%)</Label>
                  <Input type="number" min={0} max={100} step={0.1} placeholder="37.5" value={snapForm.earnedPct} onChange={e => setSnapForm(f => ({ ...f, earnedPct: e.target.value }))} className="mt-1 font-mono" />
                </div>
                <div>
                  <Label className="text-xs">Actual Cost to Date (AC $)</Label>
                  <Input type="number" min={0} step={100} placeholder="125000" value={snapForm.actualCost} onChange={e => setSnapForm(f => ({ ...f, actualCost: e.target.value }))} className="mt-1 font-mono" />
                </div>
                <div>
                  <Label className="text-xs">Notes (optional)</Label>
                  <Input placeholder="Any variances…" value={snapForm.notes} onChange={e => setSnapForm(f => ({ ...f, notes: e.target.value }))} className="mt-1" />
                </div>
                {/* Live preview — shows computed EVM values before saving */}
                {(snapForm.plannedPct !== "" || snapForm.earnedPct !== "" || snapForm.actualCost !== "") && bac > 0 && (() => {
                  const previewPV  = (Number(snapForm.plannedPct) / 100) * bac;
                  const previewEV  = (Number(snapForm.earnedPct)  / 100) * bac;
                  const previewAC  = Number(snapForm.actualCost) || 0;
                  const previewSV  = previewEV - previewPV;
                  const previewSPI = previewPV > 0 ? previewEV / previewPV : null;
                  const previewCPI = previewAC > 0 ? previewEV / previewAC : null;
                  return (
                    <div className="col-span-full p-3 rounded-lg border border-primary/20 bg-primary/5 space-y-1">
                      <p className="text-[10px] font-mono uppercase text-primary/70 tracking-wider mb-2">Live Preview — computed from entered values</p>
                      <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                        {[
                          { label: "PV",  val: fmt$(previewPV),  cls: "text-blue-400" },
                          { label: "EV",  val: fmt$(previewEV),  cls: "text-teal-400" },
                          { label: "AC",  val: previewAC > 0 ? fmt$(previewAC) : "—", cls: "text-violet-400" },
                          { label: "SV",  val: fmt$(previewSV),  cls: previewSV >= 0 ? "text-green-400" : "text-red-400" },
                          { label: "SPI", val: previewSPI != null ? previewSPI.toFixed(3) : "—", cls: previewSPI == null ? "text-muted-foreground" : previewSPI >= 1 ? "text-green-400" : previewSPI >= 0.85 ? "text-yellow-400" : "text-red-400" },
                          { label: "CPI", val: previewCPI != null ? previewCPI.toFixed(3) : "—", cls: previewCPI == null ? "text-muted-foreground" : previewCPI >= 1 ? "text-green-400" : previewCPI >= 0.85 ? "text-yellow-400" : "text-red-400" },
                        ].map(m => (
                          <div key={m.label} className="text-center">
                            <div className="text-[9px] font-mono text-muted-foreground">{m.label}</div>
                            <div className={cn("text-xs font-mono font-bold", m.cls)}>{m.val}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <div className="col-span-full flex justify-end gap-2 pt-1">
                  <Button variant="ghost" size="sm" onClick={() => setShowSnapForm(false)}>Cancel</Button>
                  <Button size="sm" onClick={submitSnap} disabled={addSnapMut.isPending} className="bg-primary text-background">
                    {addSnapMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save Snapshot"}
                  </Button>
                </div>
              </div>
            )}

            {snaps.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No period snapshots yet. Add your first period to start tracking EVM trends.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground font-mono uppercase">
                      <th className="text-left py-2 pr-4">Period</th>
                      <th className="text-right pr-4">Date</th>
                      <th className="text-right pr-4">PV%</th>
                      <th className="text-right pr-4">EV%</th>
                      <th className="text-right pr-4">AC (Cum.)</th>
                      <th className="text-right pr-4">Δ AC</th>
                      <th className="text-right pr-4">SPI</th>
                      <th className="text-right pr-4">CPI</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {sortedSnaps.map((s, idx) => {
                      const spv = bac > 0 ? (s.plannedPct / 100) * bac : null;
                      const sev = bac > 0 ? (s.earnedPct  / 100) * bac : null;
                      const sspi = spv && spv > 0 && sev != null ? sev / spv : null;
                      const scpi = s.actualCost > 0 && sev != null ? sev / s.actualCost : null;
                      const prevAC = idx > 0 ? sortedSnaps[idx - 1].actualCost : 0;
                      const deltaAC = s.actualCost - prevAC;
                      return (
                        <tr key={s.id} className="hover:bg-muted/10">
                          <td className="py-2 pr-4 font-medium">{s.periodLabel}</td>
                          <td className="text-right pr-4 text-muted-foreground font-mono text-xs">{s.periodDate}</td>
                          <td className="text-right pr-4 font-mono">{fmtPct(s.plannedPct)}</td>
                          <td className="text-right pr-4 font-mono">{fmtPct(s.earnedPct)}</td>
                          <td className="text-right pr-4 font-mono">{fmt$(s.actualCost)}</td>
                          <td className={cn("text-right pr-4 font-mono text-xs", idx === 0 ? "text-muted-foreground/40" : deltaAC > 0 ? "text-amber-400" : "text-muted-foreground")}>
                            {idx === 0 ? "—" : (deltaAC >= 0 ? "+" : "") + fmt$(deltaAC)}
                          </td>
                          <td className={cn("text-right pr-4 font-mono font-bold", spiCpiColor(sspi))}>{fmtIdx(sspi)}</td>
                          <td className={cn("text-right pr-4 font-mono font-bold", spiCpiColor(scpi))}>{fmtIdx(scpi)}</td>
                          <td>
                            <button onClick={() => deleteSnapMut.mutate(s.id)} className="p-1 text-muted-foreground hover:text-red-400">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── PERFORMANCE TRENDS TAB ────────────────────────────────────── */}
      {activeTab === "trends" && (
        <div className="space-y-6">

          {/* CPI & SPI trend over time */}
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="font-semibold mb-1 flex items-center gap-2">
              <Target className="w-4 h-4 text-primary" /> CPI & SPI Performance Trend
            </h3>
            <p className="text-[11px] text-muted-foreground mb-4">
              Tracking whether performance is improving or deteriorating over time · green zone ≥ 1.0 · red zone &lt; 0.85
            </p>
            {performanceTrend.length < 1 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">Add period snapshots to see performance trends.</div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={performanceTrend} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <YAxis domain={[0, 1.5]} tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={v => v.toFixed(2)} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => v?.toFixed(3)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine y={1.0} stroke="#22c55e" strokeDasharray="6 3" strokeWidth={1.5}
                    label={{ value: "Target = 1.0", position: "insideTopRight", fill: "#22c55e", fontSize: 9 }} />
                  <ReferenceLine y={0.85} stroke="#ef4444" strokeDasharray="4 3" strokeWidth={1}
                    label={{ value: "Warning = 0.85", position: "insideTopRight", fill: "#ef4444", fontSize: 9 }} />
                  <Bar dataKey="SPI" fill="#60a5fa" radius={[3, 3, 0, 0]} opacity={0.8} barSize={16} />
                  <Bar dataKey="CPI" fill="#00ffc8" radius={[3, 3, 0, 0]} opacity={0.8} barSize={16} />
                  <Line type="monotone" dataKey="SPI" stroke="#60a5fa" strokeWidth={2} dot={{ r: 4 }} name="SPI trend" />
                  <Line type="monotone" dataKey="CPI" stroke="#00ffc8" strokeWidth={2} dot={{ r: 4 }} name="CPI trend" />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* EV vs AC Divergence Area Chart */}
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="font-semibold mb-1 flex items-center gap-2">
              <Zap className="w-4 h-4 text-yellow-400" /> Earned Value vs Actual Cost — Cost Divergence
            </h3>
            <p className="text-[11px] text-muted-foreground mb-4">
              The gap between EV and AC is the cost overrun/underrun. Shaded area = cost overrun region.
            </p>
            {divergenceData.length < 1 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">Add period snapshots to see cost divergence.</div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={divergenceData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={v => "$" + (v/1000).toFixed(0) + "k"} />
                  <Tooltip formatter={(v: number) => fmt$(v)} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="AC" stroke="#a78bfa" fill="#a78bfa22" strokeWidth={2} name="Actual Cost (AC)" />
                  <Area type="monotone" dataKey="EV" stroke="#00ffc8" fill="#00ffc822" strokeWidth={2} name="Earned Value (EV)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Change Cost Trajectory */}
          {changeCostData.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <Shield className="w-4 h-4 text-orange-400" /> Cumulative Change Cost Trajectory
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                Running total of cost impacts from all change orders — scope growth over time.
              </p>
              <ResponsiveContainer width="100%" height={200}>
                <ComposedChart data={changeCostData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={v => "$" + (v/1000).toFixed(0) + "k"} />
                  <Tooltip formatter={(v: number) => fmt$(v)} contentStyle={tooltipStyle} />
                  <Bar dataKey="impact" fill="#f97316" opacity={0.7} radius={[3,3,0,0]} name="Period Impact" barSize={18} />
                  <Line type="monotone" dataKey="cumCost" stroke="#fbbf24" strokeWidth={2.5} dot={{ r: 4 }} name="Cumulative" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* ─── EARNED SCHEDULE ANALYTICS ────────────────────────────────── */}
      {activeTab === "trends" && earnedSchedule && (
        <div className="space-y-5 mt-1">
          {/* ES metric cards */}
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="font-semibold mb-1 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-400" /> Earned Schedule (ES) Analytics
              <span className="ml-2 text-[9px] font-mono bg-teal-500/10 text-teal-400 border border-teal-500/20 px-2 py-0.5 rounded-full">ANSI EIA-748 · DOE 413.3B App. B</span>
            </h3>
            <p className="text-[11px] text-muted-foreground mb-4">
              Earned Schedule extends traditional EVM by measuring schedule efficiency in time rather than cost.
              SPI(t) is a leading indicator of true schedule status — it stabilizes at project end unlike SPI(cost).
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              {[
                { label: "ES", value: `${earnedSchedule.es} periods`, desc: "Earned Schedule", sub: "Time at which PV = current EV", color: earnedSchedule.spiT && earnedSchedule.spiT >= 1 ? "text-green-400" : "text-red-400" },
                { label: "AT", value: `${earnedSchedule.AT} periods`, desc: "Actual Time", sub: "Periods elapsed to date", color: "text-muted-foreground" },
                { label: "SPI(t)", value: earnedSchedule.spiT ? earnedSchedule.spiT.toFixed(3) : "—", desc: "Time-Based SPI", sub: earnedSchedule.spiT ? (earnedSchedule.spiT >= 1 ? "On/Ahead of Schedule" : earnedSchedule.spiT >= 0.85 ? "Minor Slippage" : "Significant Delay") : "—", color: earnedSchedule.spiT ? (earnedSchedule.spiT >= 1 ? "text-green-400" : earnedSchedule.spiT >= 0.85 ? "text-yellow-400" : "text-red-400") : "text-muted-foreground" },
                { label: "TSPI(t)", value: earnedSchedule.tspiT ? earnedSchedule.tspiT.toFixed(3) : "—", desc: "To-Complete SPI(t)", sub: earnedSchedule.tspiT ? (earnedSchedule.tspiT <= 1.1 ? "Recovery achievable" : earnedSchedule.tspiT <= 1.25 ? "Challenging" : "Acceleration required") : "—", color: earnedSchedule.tspiT ? (earnedSchedule.tspiT <= 1.1 ? "text-green-400" : earnedSchedule.tspiT <= 1.25 ? "text-yellow-400" : "text-red-400") : "text-muted-foreground" },
              ].map(m => (
                <div key={m.label} className="bg-muted/5 border border-border/50 rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">{m.label}</div>
                  <div className={cn("text-xl font-bold font-mono", m.color)}>{m.value}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{m.desc}</div>
                  <div className={cn("text-[9px] mt-1 font-mono", m.color)}>{m.sub}</div>
                </div>
              ))}
            </div>
            {earnedSchedule.projectedEnd && (
              <div className={cn("flex items-start gap-3 p-3 rounded-lg border text-xs",
                earnedSchedule.spiT && earnedSchedule.spiT >= 1 ? "border-green-500/20 bg-green-500/5" : "border-red-500/20 bg-red-500/5")}>
                <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">ES-derived Projected Completion: </span>
                  <span className={cn("font-mono font-bold", earnedSchedule.spiT && earnedSchedule.spiT >= 1 ? "text-green-400" : "text-red-400")}>
                    {earnedSchedule.projectedEnd}
                  </span>
                  <span className="text-muted-foreground ml-2">— Based on Schedule Completion Index method (SCI = SPI(t) × CPI). DOE Order 413.3B requires independent schedule confidence assessment at each Critical Decision gate.</span>
                </div>
              </div>
            )}
            {earnedSchedule.esData.length > 1 && (
              <div className="mt-4">
                <p className="text-[10px] text-muted-foreground mb-2">Planned % vs Earned % vs ES proxy over reporting periods</p>
                <ResponsiveContainer width="100%" height={200}>
                  <ComposedChart data={earnedSchedule.esData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} unit="%" domain={[0, 100]} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v?.toFixed(1)}%`} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="Planned" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 3" name="PV %" />
                    <Line type="monotone" dataKey="Earned" stroke="#00ffc8" strokeWidth={2} dot={{ r: 3 }} name="EV %" />
                    <Area type="monotone" dataKey="EarnedSchedule" stroke="#a78bfa" fill="#a78bfa22" strokeWidth={1.5} dot={false} name="ES Proxy %" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── CHANGE CONTROL TAB ────────────────────────────────────────── */}
      {activeTab === "changes" && (
        <div className="space-y-6">

          {/* Cross-links to upstream sources */}
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground">Raise from:</span>
            <Link href={`/projects/${projectId}/risk`}>
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-xs text-emerald-400 hover:bg-emerald-500/10 transition-colors">
                Risk Register →
              </button>
            </Link>
            <Link href={`/projects/${projectId}/issue-log`}>
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                Issue Log →
              </button>
            </Link>
            <Link href={`/projects/${projectId}/monte-carlo`}>
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                Monte Carlo →
              </button>
            </Link>
            <Link href={`/projects/${projectId}/risk-report`}>
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                Risk Report →
              </button>
            </Link>
          </div>

          {/* Change Distribution Chart + Summary Cards */}
          {changes.length > 0 && (
            <div className="grid md:grid-cols-2 gap-4">
              {/* Pie chart */}
              <div className="bg-card border border-border rounded-xl p-5">
                <h3 className="font-semibold mb-3 text-sm flex items-center gap-2">
                  <Shield className="w-4 h-4 text-primary" /> Change Status Distribution
                </h3>
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width={130} height={130}>
                    <PieChart>
                      <Pie data={changePieData} cx="50%" cy="50%" innerRadius={35} outerRadius={60}
                        dataKey="value" paddingAngle={2}>
                        {changePieData.map((entry, i) => (
                          <Cell key={i} fill={CHANGE_PIE_COLORS[entry.name as ChangeStatus] ?? "#64748b"} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-1.5">
                    {changePieData.map((d, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <div className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ background: CHANGE_PIE_COLORS[d.name as ChangeStatus] ?? "#64748b" }} />
                        <span className="capitalize text-muted-foreground">{d.name}</span>
                        <span className="font-mono font-bold ml-auto">{d.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cost impact summary */}
              <div className="bg-card border border-border rounded-xl p-5 space-y-3">
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-primary" /> Change Cost Exposure
                </h3>
                {[
                  { label: "Approved Impact", value: approvedCostImpact, pct: bac > 0 ? approvedCostImpact / bac * 100 : null, color: "text-green-400", bg: "bg-green-500/10 border-green-500/20" },
                  { label: "Pending Exposure", value: pendingCostImpact, pct: bac > 0 ? pendingCostImpact / bac * 100 : null, color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/20" },
                  { label: "Total Exposure", value: totalChangeExposure, pct: changeGrowthPct, color: "text-primary", bg: "bg-primary/5 border-primary/20" },
                ].map(r => (
                  <div key={r.label} className={cn("flex items-center justify-between p-3 rounded-lg border", r.bg)}>
                    <span className="text-xs text-muted-foreground">{r.label}</span>
                    <div className="text-right">
                      <span className={cn("font-mono font-bold text-sm", r.color)}>
                        {r.value > 0 ? "+" : ""}{fmt$(r.value)}
                      </span>
                      {r.pct != null && bac > 0 && (
                        <span className={cn("text-[10px] font-mono ml-1.5", Math.abs(r.pct) > 20 ? "text-red-400" : Math.abs(r.pct) > 10 ? "text-yellow-400" : "text-muted-foreground")}>
                          ({r.pct > 0 ? "+" : ""}{r.pct.toFixed(1)}% BAC{Math.abs(r.pct) > 20 ? " ⚠⚠" : Math.abs(r.pct) > 10 ? " ⚠" : ""})
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {changeGrowthPct != null && Math.abs(changeGrowthPct) > 10 && (
                  <div className={cn("px-3 py-2 rounded-lg border text-[10px] leading-relaxed", Math.abs(changeGrowthPct) > 20 ? "border-red-500/20 bg-red-500/5 text-red-300" : "border-yellow-500/20 bg-yellow-500/5 text-yellow-300")}>
                    {Math.abs(changeGrowthPct) > 20
                      ? `⚠⚠ Scope growth exceeds 20% of BAC (${changeGrowthPct.toFixed(1)}%). DOE Order 413.3B §14 requires Performance Measurement Baseline re-authorization.`
                      : `⚠ Scope growth exceeds 10% of BAC (${changeGrowthPct.toFixed(1)}%). Material threshold — document in project baseline review.`}
                  </div>
                )}
                {changes.filter(c => c.scheduleImpactDays != null && c.scheduleImpactDays !== 0).length > 0 && (
                  <div className="flex items-center justify-between p-3 rounded-lg border border-orange-500/20 bg-orange-500/10">
                    <span className="text-xs text-muted-foreground">Schedule Impact (approved)</span>
                    <span className="font-mono font-bold text-sm text-orange-400">
                      +{changes.filter(c => c.status === "approved").reduce((s, c) => s + (c.scheduleImpactDays ?? 0), 0)} days
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Change table */}
          <div className="bg-card border border-border rounded-xl p-5">
            {/* Change Impact Matrix */}
            {impactMatrix.length > 0 && (
              <div className="bg-card border border-border rounded-xl p-5 mb-4">
                <h3 className="font-semibold mb-1 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-yellow-400" /> Change Impact Assessment Matrix
                </h3>
                <p className="text-[11px] text-muted-foreground mb-3">
                  Each change plotted by cost impact (x) vs. schedule impact (y). Red outline = triggers regulatory review threshold (≥5% BAC or ≥30 days). Reference: DOE Order 413.3B § 14.
                </p>
                <div className="space-y-2">
                  {impactMatrix.map(c => {
                    const costPct = bac > 0 ? Math.abs(c.cost / bac) * 100 : 0;
                    const maxCostPct = Math.max(...impactMatrix.map(x => bac > 0 ? Math.abs(x.cost / bac) * 100 : 0), 1);
                    const maxDays = Math.max(...impactMatrix.map(x => Math.abs(x.days)), 1);
                    const costBar = Math.round((costPct / Math.max(maxCostPct, 0.1)) * 100);
                    const dayBar = Math.round((Math.abs(c.days) / maxDays) * 100);
                    const sm = STATUS_META[c.status as ChangeStatus] ?? STATUS_META.pending;
                    return (
                      <div key={c.id} className={cn(
                        "p-3 rounded-xl border",
                        c.regFlag ? "border-red-500/30 bg-red-500/5" : "border-border/30 bg-muted/5",
                      )}>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="font-mono text-xs font-bold text-primary">{c.ref}</span>
                          <span className="text-xs text-muted-foreground truncate flex-1">{c.title}</span>
                          <span className={cn("text-[9px] px-1.5 py-0.5 rounded border font-bold uppercase flex-shrink-0", sm.cls)}>{sm.label}</span>
                          {c.regFlag && <span className="text-[9px] px-1.5 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-400 font-bold flex-shrink-0">REG REVIEW</span>}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="text-[9px] text-muted-foreground mb-1 flex justify-between">
                              <span>Cost Impact</span>
                              <span className={cn("font-mono font-bold", c.cost > 0 ? "text-red-400" : c.cost < 0 ? "text-green-400" : "text-muted-foreground")}>{c.cost > 0 ? "+" : ""}{fmt$(c.cost)} ({costPct.toFixed(1)}% BAC)</span>
                            </div>
                            <div className="h-1.5 bg-muted/20 rounded-full overflow-hidden">
                              <div className={cn("h-full rounded-full", c.cost > 0 ? "bg-red-500/60" : c.cost < 0 ? "bg-green-500/60" : "bg-muted")} style={{ width: `${costBar}%` }} />
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-muted-foreground mb-1 flex justify-between">
                              <span>Schedule Impact</span>
                              <span className={cn("font-mono font-bold", c.days > 0 ? "text-orange-400" : c.days < 0 ? "text-green-400" : "text-muted-foreground")}>{c.days > 0 ? "+" : ""}{c.days}d</span>
                            </div>
                            <div className="h-1.5 bg-muted/20 rounded-full overflow-hidden">
                              <div className={cn("h-full rounded-full", c.days > 0 ? "bg-orange-500/60" : c.days < 0 ? "bg-green-500/60" : "bg-muted")} style={{ width: `${dayBar}%` }} />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* DOE 413.3B CD-Gate breach banner */}
            {cdGateQ.data?.breached && (
              <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-sm font-bold text-red-300">DOE O 413.3B Threshold Exceeded — Re-Baseline Required</span>
                      {cdGateQ.data.pendingRebaselineApprovalId != null && (
                        <span className="text-[9px] font-mono px-2 py-0.5 rounded-full border border-yellow-500/40 bg-yellow-500/10 text-yellow-300">
                          CCB APPROVAL #{cdGateQ.data.pendingRebaselineApprovalId} PENDING
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2 text-[11px]">
                      <div className={cn("rounded-lg border p-2", cdGateQ.data.costBreached ? "border-red-500/30 bg-red-500/5" : "border-border/40")}>
                        <div className="font-mono uppercase text-[9px] text-muted-foreground mb-1">Cumulative Cost Δ (Approved)</div>
                        <div className={cn("font-mono font-bold", cdGateQ.data.costBreached ? "text-red-300" : "text-foreground")}>
                          {cdGateQ.data.approvedCostDelta >= 0 ? "+" : ""}{fmt$(cdGateQ.data.approvedCostDelta)}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-1">
                          Threshold: {fmt$(cdGateQ.data.costThreshold)} (lesser of $5M or 5% of BAC {fmt$(cdGateQ.data.bac)})
                        </div>
                      </div>
                      <div className={cn("rounded-lg border p-2", cdGateQ.data.scheduleBreached ? "border-red-500/30 bg-red-500/5" : "border-border/40")}>
                        <div className="font-mono uppercase text-[9px] text-muted-foreground mb-1">Cumulative Schedule Δ (Approved)</div>
                        <div className={cn("font-mono font-bold", cdGateQ.data.scheduleBreached ? "text-red-300" : "text-foreground")}>
                          {cdGateQ.data.approvedScheduleDelta >= 0 ? "+" : ""}{cdGateQ.data.approvedScheduleDelta}d
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-1">Threshold: ±{cdGateQ.data.scheduleThreshold}d (6 months)</div>
                      </div>
                    </div>
                    <p className="text-[10px] text-red-200/80 mt-2 leading-relaxed">
                      Per DOE O 413.3B §14, a Performance Measurement Baseline change of this magnitude requires re-approval by the
                      DOE Acquisition Executive. A pending CCB approval has been auto-generated — review it on the
                      Baselines &amp; Approvals page before continuing execution.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Filter chips */}
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-semibold flex items-center gap-2 mr-2">
                  <FileText className="w-4 h-4 text-primary" /> Change Register
                </h3>
                {(["all", ...CHANGE_STATUSES] as const).map(f => {
                  const count = f === "all" ? changes.length : changes.filter(c => c.status === f).length;
                  const active = changeFilter === f;
                  return (
                    <button key={f} onClick={() => setChangeFilter(f)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border transition-colors",
                        active
                          ? f === "all" ? "border-primary bg-primary/20 text-primary"
                            : cn(STATUS_META[f as ChangeStatus]?.cls, "border-current")
                          : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      )}>
                      {f === "all" ? "All" : STATUS_META[f as ChangeStatus].label} {count > 0 && <span className="ml-0.5">({count})</span>}
                    </button>
                  );
                })}
              </div>
              <Button size="sm" onClick={() => { setEditingChange(null); setChangeForm({ ...EMPTY_CHANGE }); setShowChangeForm(true); }}
                variant="outline" className="border-primary/30 text-primary">
                <Plus className="w-3.5 h-3.5 mr-1" /> Log Change
              </Button>
            </div>
            {changes.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No change orders logged yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground font-mono uppercase">
                      <th className="text-left py-2 pr-3">Ref</th>
                      <th className="text-left pr-3">Title</th>
                      <th className="text-left pr-3">Status</th>
                      <th className="text-right pr-3">Cost</th>
                      <th className="text-right pr-3">Days</th>
                      <th className="text-right pr-3">Submitted</th>
                      <th className="text-left pr-3 text-[10px]">DB / Lic / 50.59</th>
                      <th className="w-32 text-right pr-1 text-[10px]">CCB / Screen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {changes
                      .filter(c => changeFilter === "all" || c.status === changeFilter)
                      .map(c => {
                      const sm = STATUS_META[c.status as ChangeStatus] ?? STATUS_META.pending;
                      const StatusIcon = sm.icon;
                      const today = new Date().toISOString().slice(0, 10);
                      const quickDecide = (newStatus: ChangeStatus) =>
                        upsertChangeMut.mutate({ id: c.id, body: { ...c, status: newStatus, dateDecided: today } });
                      return (
                        <tr key={c.id} className="hover:bg-muted/10">
                          <td className="py-2 pr-3 font-mono font-bold text-primary text-xs">{c.changeRef}</td>
                          <td className="pr-3">
                            <p className="font-medium leading-tight">{c.title}</p>
                            {c.requestedBy && <p className="text-[10px] text-muted-foreground">{c.requestedBy}</p>}
                          </td>
                          <td className="pr-3">
                            <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 w-fit", sm.cls)}>
                              <StatusIcon className="w-3 h-3" />{sm.label}
                            </span>
                          </td>
                          <td className={cn("text-right pr-3 font-mono text-xs", c.costImpact != null && c.costImpact > 0 ? "text-red-400" : c.costImpact != null && c.costImpact < 0 ? "text-green-400" : "text-muted-foreground")}>
                            {c.costImpact != null ? (c.costImpact >= 0 ? "+" : "") + fmt$(c.costImpact) : "—"}
                          </td>
                          <td className={cn("text-right pr-3 font-mono text-xs", c.scheduleImpactDays != null && c.scheduleImpactDays > 0 ? "text-yellow-400" : "text-muted-foreground")}>
                            {c.scheduleImpactDays != null ? (c.scheduleImpactDays > 0 ? "+" : "") + c.scheduleImpactDays + "d" : "—"}
                          </td>
                          <td className="text-right pr-3 text-muted-foreground font-mono text-[10px]">{c.dateSubmitted}</td>
                          <td className="pr-3">
                            <div className="flex flex-wrap gap-1">
                              {(() => {
                                const dbi = DBI_CFG[c.designBasisImpact ?? "unknown"];
                                return <span title={dbi.label} className={cn("text-[8px] px-1.5 py-0.5 rounded border font-mono font-bold", dbi.cls)}>{dbi.short}</span>;
                              })()}
                              {c.licensingImpact && c.licensingImpact !== "unknown" && c.licensingImpact !== "none" && (() => {
                                const lc = LIC_CFG[c.licensingImpact];
                                return <span title={lc.label} className={cn("text-[8px] px-1.5 py-0.5 rounded border font-mono font-bold", lc.cls)}>LIC</span>;
                              })()}
                              {c.safetyClassification && c.safetyClassification !== "unknown" && c.safetyClassification !== "non-safety" && (() => {
                                const sc = SAFETY_CFG[c.safetyClassification];
                                return <span title={sc.label} className={cn("text-[8px] px-1.5 py-0.5 rounded border font-mono font-bold", sc.cls)}>SR</span>;
                              })()}
                              {c.screeningStatus && c.screeningStatus !== "not-required" && (() => {
                                const sc = SCREEN_CFG[c.screeningStatus] ?? SCREEN_CFG["required"];
                                return <span title={sc.label} className={cn("text-[8px] px-1.5 py-0.5 rounded border font-mono font-bold", sc.cls)}>{sc.label}</span>;
                              })()}
                            </div>
                          </td>
                          <td>
                            <div className="flex gap-1 justify-end">
                              {(c.designBasisImpact === "direct" || c.designBasisImpact === "indirect") && (
                                <button
                                  title="10 CFR 50.59 Screening"
                                  onClick={() => setScreeningChange(c)}
                                  className={cn(
                                    "px-1.5 py-0.5 rounded text-[9px] font-bold border transition-colors flex items-center gap-0.5",
                                    c.screeningStatus === "requires-license-amendment"
                                      ? "border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25"
                                      : c.screeningStatus === "proceed-under-50.59" || c.screeningStatus === "screened-out"
                                      ? "border-green-500/40 bg-green-500/15 text-green-300 hover:bg-green-500/25"
                                      : "border-yellow-500/40 bg-yellow-500/15 text-yellow-300 hover:bg-yellow-500/25",
                                  )}
                                >
                                  <FileSearch className="w-2.5 h-2.5" />50.59
                                </button>
                              )}
                              {c.status === "pending" && (
                                <>
                                  <button title="Approve" onClick={() => quickDecide("approved")}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-bold border border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors">
                                    ✓
                                  </button>
                                  <button title="Reject" onClick={() => quickDecide("rejected")}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-bold border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">
                                    ✗
                                  </button>
                                  <button title="On Hold" onClick={() => quickDecide("on-hold")}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-bold border border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors">
                                    ⏸
                                  </button>
                                </>
                              )}
                              <button onClick={() => openEditChange(c)} className="p-1 text-muted-foreground hover:text-primary">
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => deleteChangeMut.mutate(c.id)} className="p-1 text-muted-foreground hover:text-red-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {changeFilter !== "all" && changes.filter(c => c.status === changeFilter).length === 0 && (
                  <div className="text-center py-6 text-muted-foreground text-xs font-mono">
                    No {STATUS_META[changeFilter as ChangeStatus]?.label.toLowerCase()} change orders.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── REGULATORY COMPLIANCE TAB ─────────────────────────────────── */}
      {activeTab === "regs" && (() => {
        const cpiWarn  = cpi  != null && cpi  < 0.85;
        const spiWarn  = spi  != null && spi  < 0.85;
        const tcpiHigh = tcpi != null && tcpi > 1.15;
        const vacNeg   = vac  != null && vac  < 0;
        const pendingCnt = changes.filter(c => c.status === "pending").length;
        const highImpact = impactMatrix.filter(c => c.regFlag);

        const cdGates = [
          { cd: "CD-0", name: "Approve Mission Need",          status: cdOverrides["CD-0"] ?? "complete", note: "Mission need documented per DOE Order 413.3B §4. No further action unless project scope changes." },
          { cd: "CD-1", name: "Approve Alternative Selection", status: cdOverrides["CD-1"] ?? "complete", note: "Cost range and alternative selection approved. Conceptual design underway." },
          { cd: "CD-2", name: "Approve Performance Baseline",  status: cdOverrides["CD-2"] ?? ((cpiWarn || spiWarn || vacNeg) ? "at-risk" : "active"), note: (cpiWarn || spiWarn) ? "Current CPI/SPI below 0.85 threshold — written recovery plan required within 30 days per DOE 413.3B §14(d)." : vacNeg ? "VAC is negative — Performance Measurement Baseline review recommended." : "Performance baseline active. Maintain monthly EVMS reporting per ANSI EIA-748." },
          { cd: "CD-3", name: "Approve Start of Construction", status: cdOverrides["CD-3"] ?? "pending",  note: "Pre-start checklist: safety analysis, environmental permits, OSHA PSM, NRC notification if applicable." },
          { cd: "CD-4", name: "Approve Project Completion",    status: cdOverrides["CD-4"] ?? "pending",  note: "Final: material disposal certifications, license termination (10 CFR 50.82), site release criteria met." },
        ];

        const evmChecklist = [
          { group: "Organization",    checks: ["Work Breakdown Structure (WBS) defined", "OBS / RAM current", "Control accounts established"],  ok: bac > 0 },
          { group: "Planning",        checks: ["Work authorizations issued", "Planning packages schedule-integrated", "Undistributed Budget < 2% BAC"], ok: bac > 0 && snaps.length > 0 },
          { group: "Accounting",      checks: ["Actual costs collected by WBS element", "Subcontract costs accrued (FAR 52.234-4)", "Material actuals reconciled monthly"], ok: snaps.some(s => s.actualCost > 0) },
          { group: "Analysis",        checks: ["CPI, SPI, VAC analyzed each period", "Management reserve documented", "EAC and TCPI computed"],  ok: cpi != null && spi != null && tcpi != null },
          { group: "Revisions",       checks: ["Baseline change log maintained", "OTB authorization obtained if needed", "Cumulative BCR log current"], ok: changes.length > 0 },
        ];

        const nrcReqs = [
          { ref: "10 CFR 50.82",   title: "License Termination Plan",                 trigger: "At final shutdown", flag: false,   note: "Submit PSDAR within 2 years of permanent shutdown. Annual updates required." },
          { ref: "10 CFR 50.75(f)", title: "Financial Assurance Status Report",       trigger: "Annual (Mar 31)",   flag: false,   note: "Report decommissioning trust fund status each year." },
          { ref: "10 CFR 835",      title: "Occupational Radiation Protection",       trigger: "Continuous",        flag: false,   note: "ALARA program, dose records, contamination surveys per §835.401." },
          { ref: "RCRA §3008(h)",   title: "Hazardous Waste Schedule Notification",   trigger: "≥30-day schedule slip", flag: highImpact.some(c => c.days > 30), note: highImpact.some(c => c.days > 30) ? "⚠ Approved change exceeds 30-day threshold — notify state/EPA regulatory authority." : "No schedule deviations triggering notification." },
          { ref: "DOE O 430.1C",    title: "Real Property Asset Disposition",         trigger: "On cost/scope change", flag: highImpact.some(c => c.cost > 0 && c.regFlag), note: highImpact.some(c => c.cost > 0 && c.regFlag) ? "⚠ High-impact change may affect real property disposition documentation." : "Scope and disposition plan unchanged." },
          { ref: "FAR 34.203",      title: "EVMS Recovery Plan / Contracting Officer Notification", trigger: "TCPI > 1.15",  flag: tcpiHigh, note: tcpiHigh ? "⚠ TCPI > 1.15 — notify contracting officer. Recovery plan must be submitted." : "TCPI within acceptable range." },
        ];

        const statusCls = (s: string) =>
          s === "complete"  ? "bg-green-500/10 text-green-400 border-green-500/20"
          : s === "active"  ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
          : s === "at-risk" ? "bg-red-500/10 text-red-400 border-red-500/20"
          : "bg-muted/10 text-muted-foreground border-border";

        const anyFlag = cpiWarn || spiWarn || tcpiHigh || nrcReqs.some(n => n.flag);

        return (
          <div className="space-y-6">

            {/* Banner */}
            <div className={cn("p-4 rounded-xl border", anyFlag ? "border-red-500/30 bg-red-500/5" : "border-green-500/30 bg-green-500/5")}>
              <div className="flex items-center gap-2 mb-2">
                {anyFlag ? <AlertTriangle className="w-4 h-4 text-red-400" /> : <CheckCircle2 className="w-4 h-4 text-green-400" />}
                <span className={cn("text-sm font-bold", anyFlag ? "text-red-300" : "text-green-300")}>
                  {anyFlag ? "Regulatory Action Items Detected — Review Required" : "EVM Performance Within All Regulatory Thresholds"}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-[10px]">
                {[
                  { label: "CPI",  val: cpi,  thresh: 0.85, rev: false },
                  { label: "SPI",  val: spi,  thresh: 0.85, rev: false },
                  { label: "TCPI", val: tcpi, thresh: 1.15, rev: true  },
                ].map(m => (
                  <div key={m.label} className={cn("px-2 py-1 rounded border font-mono",
                    m.val == null ? "border-border text-muted-foreground"
                    : (m.rev ? m.val > m.thresh : m.val < m.thresh)
                      ? "border-red-500/30 bg-red-500/10 text-red-400"
                      : "border-green-500/30 bg-green-500/10 text-green-400"
                  )}>
                    {m.label}: {m.val != null ? m.val.toFixed(3) : "—"}
                    {m.val != null && (m.rev ? m.val > m.thresh : m.val < m.thresh) && " ⚠"}
                  </div>
                ))}
                {pendingCnt > 0 && (
                  <div className="px-2 py-1 rounded border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 font-mono">
                    {pendingCnt} pending changes — CCB action required
                  </div>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground mt-2 leading-relaxed">
                DOE Order 413.3B §14(d) — CPI or SPI &lt; 0.85 requires written recovery plan and briefing to DOE Acquisition Executive within 30 days.
                FAR 34.203 — TCPI &gt; 1.15 requires contracting officer notification. RCRA §3008(h) — schedule slips ≥ 30 days may require regulatory notification.
              </p>
            </div>

            {/* DOE Critical Decision Gates */}
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" /> DOE Order 413.3B — Critical Decision Gates
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                Five mandatory milestone gates for all DOE Capital Asset Projects. Each CD requires formal DOE Acquisition Executive approval.
                Nuclear D&D projects ≥ $10M must complete all five CDs before project close.
              </p>
              <div className="space-y-2.5">
                {cdGates.map(g => (
                  <div key={g.cd} className="flex items-start gap-4 p-3 rounded-xl border border-border/30 bg-muted/5">
                    <div className="flex flex-col items-center gap-1 flex-shrink-0 w-16 text-center">
                      <span className="text-xs font-mono font-bold text-primary">{g.cd}</span>
                      <span className={cn("text-[9px] px-2 py-0.5 rounded-full border font-bold uppercase", statusCls(g.status))}>{g.status === "at-risk" ? "at risk" : g.status}</span>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{g.name}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{g.note}</p>
                    </div>
                    {g.status !== "complete" && (
                      <button
                        onClick={() => markCdComplete(g.cd)}
                        className="flex-shrink-0 self-center text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border border-green-500/30 bg-green-500/5 text-green-400 hover:bg-green-500/15 transition-colors whitespace-nowrap"
                      >
                        ✓ Mark Complete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ANSI EIA-748 Checklist */}
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" /> ANSI EIA-748 EVMS Compliance — 5 Process Groups
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                Status auto-derived from data present in this project. Required for all DOE projects ≥ $20M. Surveillance by DCAA/DCMA for federal contracts.
              </p>
              <div className="space-y-3">
                {evmChecklist.map(g => (
                  <div key={g.group} className={cn("p-3 rounded-xl border", g.ok ? "border-green-500/20 bg-green-500/5" : "border-yellow-500/20 bg-yellow-500/5")}>
                    <div className="flex items-center gap-2 mb-2">
                      {g.ok ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0" />}
                      <span className={cn("text-xs font-bold", g.ok ? "text-green-300" : "text-yellow-300")}>{g.group} Process Group</span>
                      <span className={cn("ml-auto text-[9px] font-mono", g.ok ? "text-green-400" : "text-yellow-400")}>{g.ok ? "Satisfied" : "Incomplete"}</span>
                    </div>
                    <div className="grid md:grid-cols-3 gap-1">
                      {g.checks.map(ch => (
                        <div key={ch} className="flex items-start gap-1.5 text-[10px] text-muted-foreground">
                          <div className={cn("w-1.5 h-1.5 rounded-full mt-1 flex-shrink-0", g.ok ? "bg-green-500/60" : "bg-yellow-500/40")} />
                          {ch}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* NRC / RCRA / FAR Notification Table */}
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-orange-400" /> NRC / RCRA / FAR Notification Requirements
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                Auto-evaluated against current project performance data. Items with ⚠ require immediate review.
              </p>
              <div className="space-y-2">
                {nrcReqs.map(n => (
                  <div key={n.ref} className={cn("p-3 rounded-xl border", n.flag ? "border-orange-500/30 bg-orange-500/5" : "border-border/30 bg-muted/5")}>
                    <div className="flex items-start gap-3">
                      {n.flag ? <AlertTriangle className="w-3.5 h-3.5 text-orange-400 flex-shrink-0 mt-0.5" /> : <CheckCircle2 className="w-3.5 h-3.5 text-green-400/60 flex-shrink-0 mt-0.5" />}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-primary">{n.ref}</span>
                          <span className="text-xs font-semibold">{n.title}</span>
                          <span className="text-[9px] text-muted-foreground ml-auto flex-shrink-0">Trigger: {n.trigger}</span>
                        </div>
                        <p className={cn("text-[10px] mt-0.5 leading-relaxed", n.flag ? "text-orange-300" : "text-muted-foreground")}>{n.note}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        );
      })()}

      {/* Change Form Dialog */}
      <Dialog open={showChangeForm} onOpenChange={setShowChangeForm}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingChange ? "Edit Change Order" : "Log Change Order"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            <div>
              <Label className="text-xs">Change Ref *</Label>
              <Input placeholder="CO-001" value={changeForm.changeRef} onChange={e => setChangeForm(f => ({ ...f, changeRef: e.target.value }))} className="mt-1 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Status</Label>
              <Select value={changeForm.status} onValueChange={v => setChangeForm(f => ({ ...f, status: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CHANGE_STATUSES.map(s => <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Title *</Label>
              <Input placeholder="Brief description of change" value={changeForm.title} onChange={e => setChangeForm(f => ({ ...f, title: e.target.value }))} className="mt-1" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} value={changeForm.description} onChange={e => setChangeForm(f => ({ ...f, description: e.target.value }))} className="mt-1 resize-none" />
            </div>

            {/* Configuration-management classification — NQA-1 / 50.59 */}
            <div className="col-span-2 rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
              <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold">CM Classification (NQA-1 Req.3 / 10 CFR 50.59)</p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-[10px]">Design Basis Impact</Label>
                  <Select value={changeForm.designBasisImpact} onValueChange={v => setChangeForm(f => ({ ...f, designBasisImpact: v }))}>
                    <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unknown">Unknown / TBD</SelectItem>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="indirect">Indirect</SelectItem>
                      <SelectItem value="direct">Direct</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px]">Licensing Impact</Label>
                  <Select value={changeForm.licensingImpact} onValueChange={v => setChangeForm(f => ({ ...f, licensingImpact: v }))}>
                    <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unknown">Unknown / TBD</SelectItem>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="tech-spec">Tech Spec Change</SelectItem>
                      <SelectItem value="license-amendment">License Amendment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px]">Safety Class</Label>
                  <Select value={changeForm.safetyClassification} onValueChange={v => setChangeForm(f => ({ ...f, safetyClassification: v }))}>
                    <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unknown">Unclassified</SelectItem>
                      <SelectItem value="non-safety">Non-Safety</SelectItem>
                      <SelectItem value="augmented">Augmented Quality</SelectItem>
                      <SelectItem value="safety-related">Safety-Related</SelectItem>
                      <SelectItem value="safety-significant">Safety-Significant</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground italic">
                If Design Basis Impact is <span className="font-bold text-yellow-300">Direct</span> or <span className="font-bold text-yellow-300">Indirect</span>,
                a 10 CFR 50.59 screening will be required. Open the screening from the Change Register row after saving.
              </p>
            </div>

            <div>
              <Label className="text-xs">Cost Impact ($)</Label>
              <Input type="number" placeholder="+15000 or -5000" value={changeForm.costImpact} onChange={e => setChangeForm(f => ({ ...f, costImpact: e.target.value }))} className="mt-1 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Schedule Impact (days)</Label>
              <Input type="number" placeholder="+5 or -2" value={changeForm.scheduleImpactDays} onChange={e => setChangeForm(f => ({ ...f, scheduleImpactDays: e.target.value }))} className="mt-1 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Requested By</Label>
              <Input value={changeForm.requestedBy} onChange={e => setChangeForm(f => ({ ...f, requestedBy: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Date Submitted *</Label>
              <Input type="date" value={changeForm.dateSubmitted} onChange={e => setChangeForm(f => ({ ...f, dateSubmitted: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Date Decided</Label>
              <Input type="date" value={changeForm.dateDecided} onChange={e => setChangeForm(f => ({ ...f, dateDecided: e.target.value }))} className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowChangeForm(false)}>Cancel</Button>
            <Button onClick={submitChange} disabled={upsertChangeMut.isPending} className="bg-primary text-background">
              {upsertChangeMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : editingChange ? "Update" : "Log Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 10 CFR 50.59 Screening Modal */}
      {screeningChange && (
        <Section5059ScreeningModal
          open={!!screeningChange}
          onClose={() => setScreeningChange(null)}
          projectId={projectId}
          changeId={screeningChange.id}
          changeRef={screeningChange.changeRef}
          changeTitle={screeningChange.title}
          initialAnswers={screeningChange.screeningAnswers ?? null}
          initialStatus={screeningChange.screeningStatus as any}
        />
      )}

      <RegContextPanel pageContext="controls" title="DOE PC/PM Regulatory Context" />
    </div>
  );
}
