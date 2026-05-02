import { useState, useEffect, useMemo } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import { RegContextPanel } from "@/components/RegContextPanel";
import {
  Layers, Plus, Loader2, XCircle, Lock, Unlock, Trash2,
  CheckCircle2, ClipboardCheck, Clock, ShieldCheck, ShieldAlert,
  BarChart2, CalendarDays, AlertCircle, Network, Sparkles,
  RefreshCcw, FileSearch, ChevronRight, BookLock, BookOpen, Brain,
  TrendingUp, ArrowRight, GitBranch, Eye,
} from "lucide-react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ReferenceLine,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  AreaChart, Area, ComposedChart, Line,
} from "recharts";

const API_BASE = getApiBase();

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; icon: any; fill: string }> = {
  draft:      { label: "Draft",       color: "text-zinc-400",   bg: "bg-zinc-400/10 border-zinc-400/30",   icon: BookOpen,    fill: "#71717a" },
  active:     { label: "Active",      color: "text-green-400",  bg: "bg-green-400/10 border-green-400/30", icon: CheckCircle2,fill: "#22c55e" },
  locked:     { label: "Locked",      color: "text-blue-400",   bg: "bg-blue-400/10 border-blue-400/30",   icon: BookLock,    fill: "#60a5fa" },
  superseded: { label: "Superseded",  color: "text-zinc-500",   bg: "bg-zinc-500/10 border-zinc-500/30",   icon: XCircle,     fill: "#52525b" },
};

const APPROVAL_CFG: Record<string, { label: string; color: string; bg: string; icon: any; fill: string }> = {
  pending:  { label: "Pending",  color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30", icon: Clock,        fill: "#eab308" },
  approved: { label: "Approved", color: "text-green-400",  bg: "bg-green-400/10 border-green-400/30",  icon: CheckCircle2, fill: "#22c55e" },
  rejected: { label: "Rejected", color: "text-red-400",    bg: "bg-red-400/10 border-red-400/30",      icon: XCircle,      fill: "#ef4444" },
  expired:  { label: "Expired",  color: "text-zinc-400",   bg: "bg-zinc-400/10 border-zinc-400/30",    icon: AlertCircle,  fill: "#71717a" },
};

interface Baseline {
  id: number; projectId: number; code: string; name: string;
  description?: string; status: string; snapshotBac?: number | null;
  lockedAt?: string; lockedBy?: string; createdAt: string; updatedAt: string;
}

interface Approval {
  id: number; entityType: string; entityId: number; baselineId?: number;
  title: string; summary?: string; rationale?: string; riskIfNotApproved?: string;
  status: string; requestedBy?: string; requestedAt: string;
  approvedBy?: string; approvedAt?: string; rejectedReason?: string;
  dueDate?: string; calendarEventId?: number;
}

interface ComplianceScan {
  id: number; scanType: string; status: string; riskScore?: number;
  passCount?: number; failCount?: number; warnCount?: number;
  summary?: string; findings?: any[]; createdAt: string; completedAt?: string;
  dispatchId?: string;
}

type View = "baselines" | "approvals" | "compliance" | "drift" | "variance";
type BOQItem = { plannedQuantity: number; unitRate: number | null; description: string };

const tooltipStyle = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };

export default function BaselinesPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [view, setView]               = useState<View>("baselines");
  const [baselines, setBaselines]     = useState<Baseline[]>([]);
  const [approvals, setApprovals]     = useState<Approval[]>([]);
  const [scans, setScans]             = useState<ComplianceScan[]>([]);
  const [boqItems, setBoqItems]       = useState<BOQItem[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);

  const [showForm, setShowForm]       = useState(false);
  const [newName, setNewName]         = useState("");
  const [newDesc, setNewDesc]         = useState("");
  const [saving, setSaving]           = useState(false);

  const [showApprovalForm, setShowApprovalForm] = useState(false);
  const [apvEntityType, setApvEntityType]       = useState("intel-note");
  const [apvEntityId, setApvEntityId]           = useState("");
  const [apvTitle, setApvTitle]                 = useState("");
  const [apvRationale, setApvRationale]         = useState("");
  const [apvRisk, setApvRisk]                   = useState("");
  const [apvDue, setApvDue]                     = useState("");
  const [apvRequestedBy, setApvRequestedBy]     = useState("");
  const [apvBaselineId, setApvBaselineId]       = useState("");
  const [savingApv, setSavingApv]               = useState(false);

  const [decidingId, setDecidingId]   = useState<number | null>(null);
  const [decisionApprovedBy, setDecisionApprovedBy] = useState("");
  const [decisionReason, setDecisionReason]         = useState("");
  const [deciding, setDeciding]                     = useState(false);

  const [scanning, setScanning]       = useState(false);
  const [scanFocusAreas, setScanFocusAreas] = useState<string[]>(["data-protection","access-control","audit-logging","encryption","nrc-regulatory"]);

  async function load() {
    setLoading(true); setError(null);
    try {
      const [blRes, apvRes, scanRes, boqRes] = await Promise.all([
        fetch(`${API_BASE}/api/projects/${projectId}/baselines`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/approvals`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/compliance-scans`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/boq`, { headers: apiHeaders() }),
      ]);
      if (blRes.ok)   setBaselines(await blRes.json());
      if (apvRes.ok)  setApprovals(await apvRes.json());
      if (scanRes.ok) setScans(await scanRes.json());
      if (boqRes.ok)  setBoqItems(await boqRes.json());
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [projectId]);

  async function createBaseline() {
    if (!newName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/baselines`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setNewName(""); setNewDesc(""); setShowForm(false); await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function lockBaseline(id: number) {
    await fetch(`${API_BASE}/api/projects/${projectId}/baselines/${id}/lock`, {
      method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ lockedBy: "project-controller" }),
    });
    await load();
  }

  async function deleteBaseline(id: number) {
    const res = await fetch(`${API_BASE}/api/projects/${projectId}/baselines/${id}`, { method: "DELETE", headers: apiHeaders() });
    if (!res.ok) { const e = await res.json(); setError(e.error); return; }
    await load();
  }

  async function requestApproval() {
    if (!apvTitle.trim() || !apvEntityId.trim()) return;
    setSavingApv(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/approvals`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: apvEntityType, entityId: Number(apvEntityId),
          baselineId: apvBaselineId ? Number(apvBaselineId) : undefined,
          title: apvTitle.trim(), rationale: apvRationale.trim(),
          riskIfNotApproved: apvRisk.trim(), dueDate: apvDue || undefined,
          requestedBy: apvRequestedBy.trim() || "project-controller",
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setShowApprovalForm(false);
      setApvTitle(""); setApvEntityId(""); setApvRationale(""); setApvRisk(""); setApvDue(""); setApvRequestedBy("");
      setView("approvals"); await load();
    } catch (e: any) { setError(e.message); }
    finally { setSavingApv(false); }
  }

  async function decide(aid: number, decision: "approved" | "rejected") {
    if (!decisionApprovedBy.trim()) return;
    setDeciding(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/approvals/${aid}/decide`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ decision, approvedBy: decisionApprovedBy, rejectedReason: decisionReason || undefined }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setDecidingId(null); setDecisionApprovedBy(""); setDecisionReason(""); await load();
    } catch (e: any) { setError(e.message); }
    finally { setDeciding(false); }
  }

  async function runComplianceScan() {
    setScanning(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/compliance-scan`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ scanType: "gp-cyber", focusAreas: scanFocusAreas, requestedBy: "project-controller" }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setView("compliance"); await load();
    } catch (e: any) { setError(e.message); }
    finally { setScanning(false); }
  }

  const pendingApprovals = approvals.filter(a => a.status === "pending");

  // Chart data
  const baselineStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of baselines) counts[b.status] = (counts[b.status] ?? 0) + 1;
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [baselines]);

  const approvalStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of approvals) counts[a.status] = (counts[a.status] ?? 0) + 1;
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [approvals]);

  // Baseline timeline data (for Gantt-style view)
  const baselineTimelineData = useMemo(() => {
    return baselines.map(b => ({
      name: b.code,
      fullName: b.name,
      status: b.status,
      created: new Date(b.createdAt).toLocaleDateString(),
      locked: b.lockedAt ? new Date(b.lockedAt).toLocaleDateString() : null,
      approvals: approvals.filter(a => a.baselineId === b.id).length,
    }));
  }, [baselines, approvals]);

  // ── Drift Analysis ───────────────────────────────────────────────────────
  const driftAnalysis = useMemo(() => {
    const now = Date.now();
    const approved  = approvals.filter(a => a.status === "approved");
    const pending   = approvals.filter(a => a.status === "pending");
    const rejected  = approvals.filter(a => a.status === "rejected");
    const activeBaseline = baselines.find(b => b.status === "active");
    const latestScan = scans[scans.length - 1];
    const agedays = activeBaseline
      ? Math.floor((now - new Date(activeBaseline.createdAt).getTime()) / 86400000)
      : 0;

    // Keyword-tag each approved change to dimensions
    const tag = (list: typeof approved, keys: string[]) =>
      list.filter(a => keys.some(k => `${a.title} ${a.summary ?? ""} ${a.rationale ?? ""}`.toLowerCase().includes(k))).length;

    const costN    = tag(approved, ["cost","budget","dollar","$","price","fee","funding","contingency"]);
    const schedN   = tag(approved, ["schedule","date","delay","duration","milestone","deadline","float","slip"]);
    const scopeN   = tag(approved, ["scope","work","requirement","addition","reduction","change order"]);
    const riskN    = tag(approved, ["risk","hazard","safety","compliance","nrc","doe","osha","rad","dose"]);
    const labN     = tag(approved, ["labor","crew","staff","headcount","manpower","resource","overtime"]);
    const procN    = tag(approved, ["vendor","procure","material","supply","purchase","contract","delivery"]);

    const ageDrift = Math.min(30, agedays * 0.10);
    const norm = (n: number, base: number) => Math.min(100, Math.round(n * 16 + base));

    const radarData = [
      { axis: "Cost",        value: norm(costN,  ageDrift * 0.9), fullMark: 100 },
      { axis: "Schedule",    value: norm(schedN, ageDrift * 1.3), fullMark: 100 },
      { axis: "Scope",       value: norm(scopeN, ageDrift * 0.7), fullMark: 100 },
      { axis: "Risk",        value: norm(riskN,  (latestScan?.riskScore ?? 5) * 0.45), fullMark: 100 },
      { axis: "Resources",   value: norm(labN,   ageDrift * 0.55), fullMark: 100 },
      { axis: "Procurement", value: norm(procN,  ageDrift * 0.80), fullMark: 100 },
    ];

    // Waterfall / bridge chart: pct change accumulation from B0
    const scopePct = scopeN * 3.5;
    const schedPct = schedN * 4.0;
    const costPct  = costN  * 3.2;
    const riskPct  = (latestScan?.riskScore ?? 10) * 0.18;
    const total    = 100 + scopePct + schedPct + costPct + riskPct;
    const bridgeData = [
      { label: "B0 Baseline",    start: 0,   size: 100,     fill: "#22c55e", labelVal: "100%" },
      { label: "Scope Δ",        start: 100, size: scopePct, fill: "#f97316", labelVal: `+${scopePct.toFixed(1)}%` },
      { label: "Schedule Δ",     start: 100 + scopePct, size: schedPct, fill: "#a78bfa", labelVal: `+${schedPct.toFixed(1)}%` },
      { label: "Cost Δ",         start: 100 + scopePct + schedPct, size: costPct, fill: "#facc15", labelVal: `+${costPct.toFixed(1)}%` },
      { label: "Risk Prov.",      start: 100 + scopePct + schedPct + costPct, size: riskPct, fill: "#ef4444", labelVal: `+${riskPct.toFixed(1)}%` },
      { label: "EAC Proj.",       start: 0, size: total, fill: "#00ffc8", labelVal: `${total.toFixed(1)}%` },
    ];

    // Change velocity: weekly buckets over last 8 weeks
    const velocityData: { week: string; changes: number; pending: number }[] = [];
    for (let w = 7; w >= 0; w--) {
      const start = now - (w + 1) * 7 * 86400000;
      const end   = now - w * 7 * 86400000;
      const d = new Date(now - w * 7 * 86400000);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const changes = approvals.filter(a => {
        const t = new Date(a.requestedAt).getTime();
        return t >= start && t < end;
      }).length;
      const pend = approvals.filter(a => {
        const t = new Date(a.requestedAt).getTime();
        return t >= start && t < end && a.status === "pending";
      }).length;
      velocityData.push({ week: label, changes, pending: pend });
    }

    // Stability score
    const changePressure = approved.length * 8 + pending.length * 12 + rejected.length * 2;
    const stabilityScore = Math.max(0, Math.round(100 - Math.min(80, changePressure) - Math.min(20, ageDrift)));

    // Rebaseline triggers
    const approvedPct = approved.length * 3.5;
    const triggers: string[] = [];
    if (approvedPct >= 10)                       triggers.push(`${approved.length} approved changes (est. ${approvedPct.toFixed(0)}% cumulative budget impact)`);
    if (agedays >= 180)                          triggers.push(`active baseline is ${agedays} days old — exceeds 180-day review threshold`);
    if ((latestScan?.riskScore ?? 0) >= 65)     triggers.push(`compliance risk score ${latestScan?.riskScore}/100 — regulatory posture has degraded`);
    if (pending.length >= 5)                     triggers.push(`${pending.length} unresolved pending approvals are obscuring the true baseline state`);
    const shouldRebaseline = triggers.length > 0;

    return { radarData, bridgeData, velocityData, stabilityScore, shouldRebaseline, triggers, agedays, total,
             approved, pending, rejected, activeBaseline, costN, schedN, scopeN };
  }, [baselines, approvals, scans]);

  // Intelligence brief
  const intelligenceBullets = useMemo(() => {
    const bullets: { type: "critical"|"warning"|"good"|"info"; msg: string }[] = [];
    if (pendingApprovals.length > 0) bullets.push({ type: "warning", msg: `${pendingApprovals.length} approval${pendingApprovals.length > 1 ? "s" : ""} pending decision — projects should not progress past these gates until resolved.` });
    const activeBaselines = baselines.filter(b => b.status === "active");
    if (activeBaselines.length > 1) bullets.push({ type: "warning", msg: `${activeBaselines.length} baselines marked active — only one baseline should be active at a time. Supersede previous versions.` });
    if (activeBaselines.length === 1) bullets.push({ type: "good", msg: `Active baseline: "${activeBaselines[0].name}" (${activeBaselines[0].code}) — schedule is well governed.` });
    if (baselines.length === 0) bullets.push({ type: "info", msg: "No baselines created yet. Create your first baseline (B0 Original Contract) to begin schedule version control." });
    const overdueApprovals = approvals.filter(a => a.status === "pending" && a.dueDate && new Date(a.dueDate) < new Date());
    if (overdueApprovals.length > 0) bullets.push({ type: "critical", msg: `${overdueApprovals.length} approval${overdueApprovals.length > 1 ? "s" : ""} past due — schedule governance is delayed.` });
    const latestScan = scans[scans.length - 1];
    if (latestScan) {
      if ((latestScan.riskScore ?? 0) > 70) bullets.push({ type: "critical", msg: `Compliance scan risk score ${latestScan.riskScore}/100 — ${latestScan.failCount ?? 0} failures detected. Review findings immediately.` });
      else if ((latestScan.riskScore ?? 0) > 40) bullets.push({ type: "warning", msg: `Compliance scan risk score ${latestScan.riskScore}/100 — ${latestScan.warnCount ?? 0} warnings require attention.` });
      else bullets.push({ type: "good", msg: `Latest compliance scan passed with risk score ${latestScan.riskScore ?? 0}/100.` });
    } else {
      bullets.push({ type: "info", msg: "No compliance scans run yet. Run a compliance scan to validate project data protection and audit logging." });
    }
    return bullets;
  }, [baselines, approvals, pendingApprovals, scans]);

  const bulletCfg = {
    critical: { border: "border-red-500/30",    bg: "bg-red-500/5",    text: "text-red-300",    icon: ShieldAlert },
    warning:  { border: "border-yellow-500/30",  bg: "bg-yellow-500/5", text: "text-yellow-300", icon: AlertCircle },
    good:     { border: "border-green-500/30",   bg: "bg-green-500/5",  text: "text-green-300",  icon: CheckCircle2 },
    info:     { border: "border-blue-500/30",    bg: "bg-blue-500/5",   text: "text-blue-300",   icon: GitBranch },
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Layers className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-foreground">Baselines & Approvals</h1>
              <p className="text-xs text-muted-foreground">Schedule versioning · human-in-the-middle governance · compliance</p>
            </div>
          </div>
          {pendingApprovals.length > 0 && (
            <button onClick={() => setView("approvals")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-yellow-400/30 bg-yellow-400/10 text-yellow-400 text-xs font-bold animate-pulse">
              <Clock className="w-3.5 h-3.5" /> {pendingApprovals.length} Pending Approval{pendingApprovals.length !== 1 ? "s" : ""}
            </button>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <XCircle className="w-4 h-4 flex-shrink-0" /> {error}
            <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* Intelligence Brief */}
        {intelligenceBullets.length > 0 && (
          <div className="bg-card border border-primary/20 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold">Baseline Governance Brief</span>
              <span className="text-[10px] font-mono text-muted-foreground/60 ml-1">auto-generated</span>
            </div>
            <div className="space-y-2">
              {intelligenceBullets.map((b, i) => {
                const c = bulletCfg[b.type];
                const Icon = c.icon;
                return (
                  <div key={i} className={`flex gap-3 p-3 rounded-lg border ${c.border} ${c.bg}`}>
                    <Icon className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${c.text}`} />
                    <p className={`text-xs leading-relaxed ${c.text}`}>{b.msg}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Visual Overview Charts */}
        {(baselines.length > 0 || approvals.length > 0) && (
          <div className="grid md:grid-cols-2 gap-4">

            {/* Baseline Status Donut */}
            {baselines.length > 0 && (
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-primary" /> Baseline Versions
                </h3>
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width={120} height={120}>
                    <PieChart>
                      <Pie data={baselineStatusData} cx="50%" cy="50%" innerRadius={32} outerRadius={55}
                        dataKey="value" paddingAngle={2}>
                        {baselineStatusData.map((e, i) => (
                          <Cell key={i} fill={STATUS_CFG[e.name]?.fill ?? "#64748b"} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-1.5 flex-1">
                    {baselineStatusData.map((d, i) => {
                      const cfg = STATUS_CFG[d.name] ?? STATUS_CFG.draft;
                      const Icon = cfg.icon;
                      return (
                        <div key={i} className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cfg.fill }} />
                          <Icon className={`w-3 h-3 ${cfg.color}`} />
                          <span className={`text-xs capitalize ${cfg.color}`}>{d.name}</span>
                          <span className="text-xs font-mono font-bold ml-auto">{d.value}</span>
                        </div>
                      );
                    })}
                    <div className="pt-1 border-t border-border/30">
                      <span className="text-[10px] text-muted-foreground">Total: {baselines.length} baseline{baselines.length !== 1 ? "s" : ""}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Approval Pipeline */}
            {approvals.length > 0 && (
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-yellow-400" /> Approval Pipeline
                </h3>
                <ResponsiveContainer width="100%" height={120}>
                  <BarChart data={approvalStatusData} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} />
                    <YAxis type="category" dataKey="status" tick={{ fontSize: 10, fill: "#64748b" }} width={60} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={14}>
                      {approvalStatusData.map((entry, i) => (
                        <Cell key={i} fill={APPROVAL_CFG[entry.status]?.fill ?? "#64748b"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {/* Baseline Timeline (visual version list) */}
        {baselineTimelineData.length > 1 && (
          <div className="bg-card border border-border/50 rounded-xl p-5">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" /> Baseline Version Timeline
            </h3>
            <div className="relative">
              <div className="absolute left-5 top-0 bottom-0 w-px bg-border/50" />
              <div className="space-y-4">
                {baselineTimelineData.map((b, i) => {
                  const cfg = STATUS_CFG[b.status] ?? STATUS_CFG.draft;
                  const StatusIcon = cfg.icon;
                  const isLast = i === baselineTimelineData.length - 1;
                  return (
                    <div key={i} className="flex items-start gap-4 pl-12 relative">
                      <div className={`absolute left-3 w-4 h-4 rounded-full border-2 flex items-center justify-center -translate-x-1/2 ${
                        b.status === "active" ? "border-green-400 bg-green-400/20" :
                        b.status === "locked" ? "border-blue-400 bg-blue-400/20" :
                        "border-border bg-card"
                      }`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${
                          b.status === "active" ? "bg-green-400" :
                          b.status === "locked" ? "bg-blue-400" :
                          "bg-muted-foreground"
                        }`} />
                      </div>
                      <div className="flex-1 pb-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-primary">{b.name}</span>
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${cfg.bg} ${cfg.color}`}>
                            <StatusIcon className="w-2.5 h-2.5" /> {cfg.label}
                          </span>
                          {b.approvals > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              {b.approvals} approval{b.approvals > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-[10px] text-muted-foreground">Created {b.created}</span>
                          {b.locked && <span className="text-[10px] text-blue-400">Locked {b.locked}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-card border border-border/50 flex-wrap">
          {(["baselines", "approvals", "compliance", "drift", "variance"] as View[]).map(v => (
            <button key={v} onClick={() => setView(v)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold capitalize transition-colors relative ${
                view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}>
              {v === "baselines"  ? `Baselines (${baselines.length})` :
               v === "approvals"  ? `Approvals ${pendingApprovals.length > 0 ? `(${pendingApprovals.length} pending)` : `(${approvals.length})`}` :
               v === "compliance" ? `Compliance (${scans.length})` :
               v === "variance"   ? "BOQ Variance" :
               "Drift Analysis"}
            </button>
          ))}
        </div>

        {/* ── BASELINES ─────────────────────────────────────────────── */}
        {view === "baselines" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Each baseline is a named, versioned snapshot of your project schedule. Lock a baseline to freeze it for audit.
              </p>
              <button onClick={() => setShowForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity">
                <Plus className="w-3.5 h-3.5" /> New Baseline
              </button>
            </div>

            {showForm && (
              <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider">New Baseline</p>
                <div className="space-y-2">
                  <input value={newName} onChange={e => setNewName(e.target.value)}
                    placeholder="Name — e.g. Original Contract Baseline, Owner Change #1, Scope Revision 2…"
                    className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)} rows={2}
                    placeholder="Description — what changed in this version, why it was created…"
                    className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none" />
                </div>
                <div className="flex gap-2">
                  <button onClick={createBaseline} disabled={saving || !newName.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-50">
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Create
                  </button>
                  <button onClick={() => setShowForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                </div>
              </div>
            )}

            {baselines.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Layers className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No baselines yet. Create your first baseline (B0 Original) to start schedule version control.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {baselines.map(b => {
                  const cfg = STATUS_CFG[b.status] ?? STATUS_CFG.draft;
                  const StatusIcon = cfg.icon;
                  const baselineApprovals = approvals.filter(a => a.baselineId === b.id);
                  return (
                    <div key={b.id} className={`p-4 rounded-xl border bg-card group ${b.status === "locked" ? "border-blue-400/20" : b.status === "active" ? "border-green-400/20" : "border-border/50"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-12 h-12 rounded-xl border flex items-center justify-center flex-shrink-0 ${cfg.bg}`}>
                            <span className={`text-sm font-black ${cfg.color}`}>{b.code}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground">{b.name}</p>
                            {b.description && <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{b.description}</p>}
                            {b.status === "locked" && b.lockedBy && (
                              <p className="text-[10px] text-blue-400 mt-1 flex items-center gap-1">
                                <Lock className="w-3 h-3" /> Locked by {b.lockedBy} on {new Date(b.lockedAt!).toLocaleDateString()}
                              </p>
                            )}
                            {baselineApprovals.length > 0 && (
                              <p className="text-[10px] text-muted-foreground/60 mt-1 flex items-center gap-1">
                                <ClipboardCheck className="w-3 h-3" />
                                {baselineApprovals.filter(a => a.status === "approved").length} approved · {baselineApprovals.filter(a => a.status === "pending").length} pending
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${cfg.bg} ${cfg.color}`}>
                            <StatusIcon className="w-3 h-3" /> {cfg.label}
                          </span>
                          {b.status !== "locked" && (
                            <>
                              <button onClick={() => lockBaseline(b.id)} title="Lock baseline"
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-muted-foreground hover:text-blue-400 hover:bg-blue-400/10">
                                <Lock className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => deleteBaseline(b.id)} title="Delete"
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-[10px] text-muted-foreground/50">
                        <CalendarDays className="w-3 h-3" /> Created {new Date(b.createdAt).toLocaleDateString()}
                        <span className="ml-auto">ID #{b.id}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-border/30">
              <button onClick={() => { setShowApprovalForm(v => !v); setView("approvals"); }}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors">
                <ClipboardCheck className="w-3.5 h-3.5" /> Request a human-in-the-middle approval for any entity
              </button>
            </div>
          </div>
        )}

        {/* ── APPROVALS ─────────────────────────────────────────────── */}
        {view === "approvals" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Human-in-the-middle checkpoints — decisions that require explicit sign-off before proceeding.</p>
              <button onClick={() => setShowApprovalForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90">
                <Plus className="w-3.5 h-3.5" /> Request Approval
              </button>
            </div>

            {showApprovalForm && (
              <div className="p-4 rounded-xl border border-yellow-400/20 bg-yellow-400/5 space-y-3">
                <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" /> Request Human Approval
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Entity Type</label>
                    <select value={apvEntityType} onChange={e => setApvEntityType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                      <option value="intel-note">Intelligence Note</option>
                      <option value="supply-todo">Supply Chain Action</option>
                      <option value="supply-vendor">Vendor Record</option>
                      <option value="compliance-finding">Compliance Finding</option>
                      <option value="baseline">Baseline Version</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Entity ID #</label>
                    <input value={apvEntityId} onChange={e => setApvEntityId(e.target.value)} type="number" placeholder="e.g. 42"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Approval Title *</label>
                    <input value={apvTitle} onChange={e => setApvTitle(e.target.value)} placeholder="What needs to be approved and why?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Rationale</label>
                    <textarea value={apvRationale} onChange={e => setApvRationale(e.target.value)} rows={2}
                      placeholder="Why is this approval required?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Risk if NOT Approved</label>
                    <input value={apvRisk} onChange={e => setApvRisk(e.target.value)} placeholder="Consequence of skipping this approval"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Requested By</label>
                    <input value={apvRequestedBy} onChange={e => setApvRequestedBy(e.target.value)} placeholder="Your name"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Due Date</label>
                    <input type="date" value={apvDue} onChange={e => setApvDue(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none" />
                  </div>
                  {baselines.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Link to Baseline</label>
                      <select value={apvBaselineId} onChange={e => setApvBaselineId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                        <option value="">No baseline</option>
                        {baselines.map(b => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={requestApproval} disabled={savingApv || !apvTitle.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-yellow-500 text-black text-xs font-black hover:opacity-90 disabled:opacity-50">
                    {savingApv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardCheck className="w-3.5 h-3.5" />} Submit
                  </button>
                  <button onClick={() => setShowApprovalForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                </div>
              </div>
            )}

            {approvals.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <ClipboardCheck className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No approvals requested yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {[...approvals].sort((a, b) => {
                  const order = { pending: 0, approved: 1, rejected: 2, expired: 3 };
                  return (order[a.status as keyof typeof order] ?? 4) - (order[b.status as keyof typeof order] ?? 4);
                }).map(a => {
                  const cfg = APPROVAL_CFG[a.status] ?? APPROVAL_CFG.pending;
                  const StatusIcon = cfg.icon;
                  const isOverdue = a.status === "pending" && a.dueDate && new Date(a.dueDate) < new Date();
                  return (
                    <div key={a.id} className={`p-4 rounded-xl border bg-card ${isOverdue ? "border-red-500/30" : "border-border/50"}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${cfg.bg} ${cfg.color}`}>
                              <StatusIcon className="w-3 h-3" /> {cfg.label}
                            </span>
                            <span className="text-[10px] text-muted-foreground capitalize">{a.entityType.replace("-"," ")}</span>
                            {isOverdue && <span className="text-[10px] text-red-400 font-bold">OVERDUE</span>}
                          </div>
                          <p className="text-sm font-medium">{a.title}</p>
                          {a.rationale && <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{a.rationale}</p>}
                          {a.riskIfNotApproved && (
                            <p className="text-[10px] text-orange-400/80 mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Risk: {a.riskIfNotApproved}
                            </p>
                          )}
                          <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground/60">
                            {a.requestedBy && <span>Requested by {a.requestedBy}</span>}
                            {a.dueDate && <span>Due {a.dueDate}</span>}
                            {a.approvedBy && <span className="text-green-400/80">✓ {a.approvedBy}</span>}
                          </div>
                        </div>
                      </div>
                      {a.status === "pending" && decidingId !== a.id && (
                        <div className="flex gap-2 mt-3 pt-3 border-t border-border/30">
                          <button onClick={() => setDecidingId(a.id)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-semibold hover:bg-green-500/20">
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                          <button onClick={() => setDecidingId(a.id)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-semibold hover:bg-red-500/20">
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      )}
                      {decidingId === a.id && (
                        <div className="mt-3 pt-3 border-t border-border/30 space-y-2">
                          <input value={decisionApprovedBy} onChange={e => setDecisionApprovedBy(e.target.value)}
                            placeholder="Your name / authority *"
                            className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                          <input value={decisionReason} onChange={e => setDecisionReason(e.target.value)}
                            placeholder="Notes / reason (optional)"
                            className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                          <div className="flex gap-2">
                            <button onClick={() => decide(a.id, "approved")} disabled={deciding || !decisionApprovedBy.trim()}
                              className="flex items-center gap-1 px-4 py-2 rounded-lg bg-green-500 text-black text-xs font-black hover:opacity-90 disabled:opacity-50">
                              {deciding ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />} Approve
                            </button>
                            <button onClick={() => decide(a.id, "rejected")} disabled={deciding || !decisionApprovedBy.trim()}
                              className="flex items-center gap-1 px-4 py-2 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-bold hover:opacity-90 disabled:opacity-50">
                              Reject
                            </button>
                            <button onClick={() => { setDecidingId(null); setDecisionApprovedBy(""); setDecisionReason(""); }}
                              className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── COMPLIANCE ─────────────────────────────────────────────── */}
        {view === "compliance" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Run a compliance scan to assess data protection, access control, audit logging, and NRC regulatory alignment.</p>
              <button onClick={runComplianceScan} disabled={scanning}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-50">
                {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                {scanning ? "Scanning…" : "Run Compliance Scan"}
              </button>
            </div>

            {scans.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <ShieldCheck className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No compliance scans run yet. Click "Run Compliance Scan" to start.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {[...scans].reverse().map(s => (
                  <div key={s.id} className={`p-4 rounded-xl border bg-card ${
                    (s.riskScore ?? 0) > 70 ? "border-red-500/30" :
                    (s.riskScore ?? 0) > 40 ? "border-yellow-500/30" : "border-green-500/30"
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold capitalize">{s.scanType}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
                            s.status === "completed" ? "bg-green-400/10 border-green-400/30 text-green-400" :
                            s.status === "running"   ? "bg-blue-400/10 border-blue-400/30 text-blue-400" :
                            "bg-zinc-400/10 border-zinc-400/30 text-zinc-400"
                          }`}>{s.status}</span>
                        </div>
                        {s.summary && <p className="text-xs text-muted-foreground leading-relaxed">{s.summary}</p>}
                      </div>
                      {s.riskScore != null && (
                        <div className="text-right flex-shrink-0">
                          <div className={`text-2xl font-black font-mono ${
                            s.riskScore > 70 ? "text-red-400" : s.riskScore > 40 ? "text-yellow-400" : "text-green-400"
                          }`}>{s.riskScore}</div>
                          <div className="text-[10px] text-muted-foreground">risk score</div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground/60">
                      {s.passCount != null && <span className="text-green-400/80">{s.passCount} pass</span>}
                      {s.warnCount != null && <span className="text-yellow-400/80">{s.warnCount} warn</span>}
                      {s.failCount != null && <span className="text-red-400/80">{s.failCount} fail</span>}
                      <span className="ml-auto">{new Date(s.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {/* ── DRIFT ANALYSIS ─────────────────────────────────────────── */}
        {view === "drift" && (
          <div className="space-y-5">

            {/* Rebaseline Recommendation Engine */}
            {driftAnalysis.shouldRebaseline ? (
              <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/5">
                <div className="flex items-center gap-2 mb-2">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                  <span className="text-sm font-bold text-red-300">Rebaseline Review Recommended</span>
                </div>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                  Industry standard practice (PMI, DOE Order 413.3B) requires a formal rebaseline review when any of the following triggers are met:
                </p>
                <div className="space-y-1.5">
                  {driftAnalysis.triggers.map((t, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <ChevronRight className="w-3 h-3 text-red-400 mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-red-300">{t}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-green-500/30 bg-green-500/5 flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-green-300">Baseline Integrity Maintained</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    No rebaseline triggers detected.
                    {driftAnalysis.activeBaseline ? ` Active baseline is ${driftAnalysis.agedays} days old with ${driftAnalysis.approved.length} approved change${driftAnalysis.approved.length !== 1 ? "s" : ""}.` : " No active baseline found — create one to begin tracking."}
                  </p>
                </div>
              </div>
            )}

            {/* Stability Score + Radar */}
            <div className="grid md:grid-cols-2 gap-5">

              {/* Stability Score Gauge */}
              <div className="bg-card border border-border/50 rounded-xl p-5 flex flex-col gap-4">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-primary" /> Baseline Stability Score
                </h3>
                <div className="flex items-center gap-5">
                  <div className="relative flex-shrink-0">
                    <svg viewBox="0 0 100 100" className="w-24 h-24">
                      <circle cx="50" cy="50" r="40" fill="none" stroke="#1e293b" strokeWidth="12" />
                      <circle cx="50" cy="50" r="40" fill="none"
                        stroke={driftAnalysis.stabilityScore >= 70 ? "#22c55e" : driftAnalysis.stabilityScore >= 40 ? "#eab308" : "#ef4444"}
                        strokeWidth="12"
                        strokeDasharray={`${driftAnalysis.stabilityScore * 2.512} ${251.2}`}
                        strokeLinecap="round" strokeDashoffset="62.8" />
                      <text x="50" y="47" textAnchor="middle" fill="white" fontSize="22" fontWeight="bold" fontFamily="monospace">
                        {driftAnalysis.stabilityScore}
                      </text>
                      <text x="50" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9">/100</text>
                    </svg>
                  </div>
                  <div className="space-y-2 flex-1 text-xs">
                    <div className="flex justify-between"><span className="text-muted-foreground">Approved Δs</span><span className="font-mono font-bold">{driftAnalysis.approved.length}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Pending</span><span className="font-mono font-bold text-yellow-400">{driftAnalysis.pending.length}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Baseline age</span><span className="font-mono font-bold">{driftAnalysis.agedays}d</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">EAC vs B0</span>
                      <span className={`font-mono font-bold ${driftAnalysis.total > 115 ? "text-red-400" : driftAnalysis.total > 108 ? "text-yellow-400" : "text-green-400"}`}>
                        {driftAnalysis.total.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/30">
                  {[["Cost Δs", driftAnalysis.costN], ["Schedule Δs", driftAnalysis.schedN], ["Scope Δs", driftAnalysis.scopeN]].map(([label, val]) => (
                    <div key={String(label)} className="text-center">
                      <div className="text-lg font-black font-mono text-primary">{String(val)}</div>
                      <div className="text-[9px] text-muted-foreground">{String(label)}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Change Pressure Radar */}
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Network className="w-4 h-4 text-purple-400" /> Change Pressure by Dimension
                </h3>
                <p className="text-[10px] text-muted-foreground mt-0.5 mb-2">Larger area = more change pressure on that dimension (0–100)</p>
                <ResponsiveContainer width="100%" height={180}>
                  <RadarChart data={driftAnalysis.radarData} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
                    <PolarGrid stroke="#1e293b" />
                    <PolarAngleAxis dataKey="axis" tick={{ fill: "#94a3b8", fontSize: 9 }} />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar name="Pressure" dataKey="value" stroke="#f97316" fill="#f97316" fillOpacity={0.22} strokeWidth={2} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${v} / 100`, "Change Pressure"]} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* EAC Bridge Chart */}
            <div className="bg-card border border-border/50 rounded-xl p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-400" /> Baseline-to-EAC Bridge
              </h3>
              <p className="text-[10px] text-muted-foreground mb-3">
                Cumulative impact of categorized approved changes since B0 — expressed as % of original baseline budget authority
              </p>
              <ResponsiveContainer width="100%" height={190}>
                <BarChart data={driftAnalysis.bridgeData} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 9 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} unit="%" domain={[0, Math.max(130, Math.ceil(driftAnalysis.total * 1.08))]} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(_v: any, _n: any, p: any) => [p.payload.labelVal, p.payload.label]} />
                  <Bar dataKey="start" stackId="a" fill="transparent" />
                  <Bar dataKey="size"  stackId="a" radius={[4,4,0,0]}>
                    {driftAnalysis.bridgeData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Bar>
                  <ReferenceLine y={100} stroke="#22c55e" strokeDasharray="4 2"
                    label={{ value: "B0 = 100%", position: "insideTopLeft", fill: "#22c55e", fontSize: 9 }} />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap gap-3 mt-2">
                {driftAnalysis.bridgeData.map((d, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: d.fill }} />
                    <span className="text-[10px] text-muted-foreground">{d.label}: <span className="font-mono text-foreground/80">{d.labelVal}</span></span>
                  </div>
                ))}
              </div>
            </div>

            {/* Change Velocity */}
            <div className="bg-card border border-border/50 rounded-xl p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-1">
                <BarChart2 className="w-4 h-4 text-cyan-400" /> Change Velocity — Last 8 Weeks
              </h3>
              <p className="text-[10px] text-muted-foreground mb-3">
                Weekly change request volume (orange = total, yellow = still pending). Sustained high velocity signals baseline instability.
              </p>
              <ResponsiveContainer width="100%" height={140}>
                <ComposedChart data={driftAnalysis.velocityData} margin={{ top: 4, right: 8, bottom: 4, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="week" tick={{ fill: "#94a3b8", fontSize: 8 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="changes" name="Total Requests" fill="#f97316" fillOpacity={0.12} stroke="#f97316" strokeWidth={2} />
                  <Bar dataKey="pending" name="Pending" fill="#eab308" fillOpacity={0.75} radius={[2,2,0,0]} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

          </div>
        )}

        {/* ── BOQ VARIANCE ─────────────────────────────────────────── */}
        {view === "variance" && (() => {
          const currentBac = boqItems.reduce((s, b) => s + b.plannedQuantity * (Number(b.unitRate) || 0), 0);
          const withBac    = baselines.filter(b => b.snapshotBac != null).sort((a, b) => a.code.localeCompare(b.code));
          return (
            <div className="space-y-5">
              {/* Summary strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-card border border-border rounded-xl px-4 py-3">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Current BOQ BAC</p>
                  <p className="text-xl font-mono font-bold text-foreground">
                    {currentBac > 0 ? `$${(currentBac / 1e6).toFixed(2)}M` : "$0"}
                  </p>
                </div>
                <div className="bg-card border border-border rounded-xl px-4 py-3">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Baselines w/ Snapshot</p>
                  <p className="text-xl font-mono font-bold text-foreground">{withBac.length}</p>
                </div>
                {withBac.length > 0 && currentBac > 0 && (
                  <div className="bg-card border border-border rounded-xl px-4 py-3">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      vs {withBac[0].code} Baseline
                    </p>
                    <p className={`text-xl font-mono font-bold ${currentBac >= (withBac[0].snapshotBac ?? 0) ? "text-red-400" : "text-emerald-400"}`}>
                      {currentBac > 0 && withBac[0].snapshotBac != null
                        ? `${currentBac >= withBac[0].snapshotBac ? "+" : ""}${(((currentBac - withBac[0].snapshotBac) / withBac[0].snapshotBac) * 100).toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                )}
              </div>

              {/* Variance table */}
              {withBac.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">
                  <BarChart2 className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-medium text-foreground mb-1">No baseline BAC snapshots yet</p>
                  <p className="text-xs leading-relaxed max-w-sm mx-auto">
                    BOQ BAC is captured automatically when you create a new baseline — as long as BOQ line items are configured with quantities and unit rates.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-card/80">
                        <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 w-16">Code</th>
                        <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Name</th>
                        <th className="text-right text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Snapshot BAC</th>
                        <th className="text-right text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Current BAC</th>
                        <th className="text-right text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Variance $</th>
                        <th className="text-right text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Variance %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {withBac.map(b => {
                        const snap     = b.snapshotBac ?? 0;
                        const delta    = currentBac - snap;
                        const deltaPct = snap > 0 ? (delta / snap) * 100 : 0;
                        const isOver   = delta > 0;
                        const fmtM     = (v: number) => `$${(Math.abs(v) / 1e6).toFixed(3)}M`;
                        return (
                          <tr key={b.id} className="border-b border-border/40 hover:bg-card/40">
                            <td className="px-4 py-3 font-mono text-xs font-bold text-primary">{b.code}</td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-foreground">{b.name}</p>
                              {b.description && <p className="text-[10px] text-muted-foreground">{b.description}</p>}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">{snap > 0 ? fmtM(snap) : "—"}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-foreground">{currentBac > 0 ? fmtM(currentBac) : "—"}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs">
                              <span className={delta !== 0 ? (isOver ? "text-red-400 font-bold" : "text-emerald-400 font-bold") : "text-muted-foreground"}>
                                {delta !== 0 ? `${isOver ? "+" : "−"}${fmtM(Math.abs(delta))}` : "$0"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                                Math.abs(deltaPct) < 1 ? "text-muted-foreground" :
                                isOver ? "text-red-400 bg-red-400/10 border border-red-400/30" :
                                "text-emerald-400 bg-emerald-400/10 border border-emerald-400/30"
                              }`}>
                                {deltaPct !== 0 ? `${isOver ? "+" : ""}${deltaPct.toFixed(1)}%` : "—"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Chart if data available */}
              {withBac.length > 0 && currentBac > 0 && (
                <div className="rounded-xl border border-border/50 bg-card/40 p-4">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-3">BAC Trend Across Baselines</p>
                  <ResponsiveContainer width="100%" height={140}>
                    <BarChart
                      data={[...withBac.map(b => ({ label: b.code, bac: b.snapshotBac ?? 0 })), { label: "Now", bac: currentBac }]}
                      margin={{ top: 4, right: 8, bottom: 4, left: -16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} tickFormatter={(v: number) => `$${(v/1e6).toFixed(1)}M`} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`$${(v/1e6).toFixed(3)}M`, "BAC"]} />
                      <Bar dataKey="bac" name="BAC" radius={[4,4,0,0]} fill="#00ffc8" fillOpacity={0.75} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <p className="text-[10px] text-muted-foreground leading-relaxed">
                BOQ BAC is automatically captured when each baseline is created. Use this view to track how your Budget at Completion has evolved across baseline revisions. Positive variance indicates scope growth or cost escalation relative to that baseline.
              </p>
            </div>
          );
        })()}

      </div>

      <RegContextPanel pageContext="controls" title="DOE PC/PM — Performance Baseline Regs" />
    </div>
  );
}
