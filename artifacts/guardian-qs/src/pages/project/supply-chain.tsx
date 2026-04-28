import { useState, useEffect, useMemo } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Truck, AlertTriangle, CheckCircle2, XCircle, Plus, Loader2,
  RefreshCcw, Trash2, Building2, Package, Wrench, FlaskConical,
  ShieldAlert, Zap, Clock, CircleDot, Network, Search, Brain,
  TrendingUp, TrendingDown, Target,
} from "lucide-react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, RadialBarChart, RadialBar,
  AreaChart, Area, ComposedChart, Line,
} from "recharts";

const API_BASE = getApiBase();

const CATEGORIES: Record<string, { label: string; icon: any; color: string }> = {
  "transport-ram":        { label: "RAM Transport",        icon: Truck,       color: "text-red-400" },
  "instrument-supplier":  { label: "Instrument Supplier",  icon: Zap,         color: "text-yellow-400" },
  "engineering-services": { label: "Engineering Services", icon: Wrench,      color: "text-blue-400" },
  "decon-chemical":       { label: "Decon Chemical",       icon: FlaskConical,color: "text-purple-400" },
  "waste-container":      { label: "Waste Container",      icon: Package,     color: "text-orange-400" },
  "subcontractor":        { label: "Subcontractor",        icon: Building2,   color: "text-teal-400" },
  "hvac-mechanical":      { label: "HVAC / Mechanical",    icon: RefreshCcw,  color: "text-sky-400" },
  "electrical":           { label: "Electrical",           icon: Zap,         color: "text-amber-400" },
  "construction":         { label: "Construction",         icon: Building2,   color: "text-stone-400" },
  "other":                { label: "Other",                icon: CircleDot,   color: "text-zinc-400" },
};

const RISK_COLORS: Record<string, string> = {
  critical: "text-red-400 border-red-400/30 bg-red-400/10",
  high:     "text-orange-400 border-orange-400/30 bg-orange-400/10",
  medium:   "text-yellow-400 border-yellow-400/30 bg-yellow-400/10",
  low:      "text-green-400 border-green-400/30 bg-green-400/10",
};

const RISK_PIE_COLORS: Record<string, string> = {
  critical: "#ef4444",
  high:     "#f97316",
  medium:   "#eab308",
  low:      "#22c55e",
};

const STATUS_COLORS: Record<string, string> = {
  active:    "text-blue-400 border-blue-400/30 bg-blue-400/10",
  qualified: "text-green-400 border-green-400/30 bg-green-400/10",
  "at-risk": "text-orange-400 border-orange-400/30 bg-orange-400/10",
  flagged:   "text-red-400 border-red-400/30 bg-red-400/10",
  inactive:  "text-zinc-400 border-zinc-400/30 bg-zinc-400/10",
};

const TODO_STATUS_COLORS: Record<string, { cls: string; fill: string }> = {
  open:          { cls: "text-blue-400 border-blue-400/30 bg-blue-400/10",   fill: "#60a5fa" },
  "in-progress": { cls: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10", fill: "#eab308" },
  done:          { cls: "text-green-400 border-green-400/30 bg-green-400/10", fill: "#22c55e" },
  blocked:       { cls: "text-red-400 border-red-400/30 bg-red-400/10",      fill: "#ef4444" },
};

const PRIORITY_COLORS: Record<string, string> = {
  critical: "text-red-400", high: "text-orange-400", medium: "text-yellow-400", low: "text-zinc-400",
};

interface Vendor {
  id: number; name: string; category: string; riskLevel: string;
  status: string; contactName?: string; contactEmail?: string;
  notes?: string; sourceDocument?: string; riskReasons?: string[];
}

interface SupplyTodo {
  id: number; title: string; description?: string; status: string;
  priority: string; dueDate?: string; gap?: string; vendorId?: number;
  assignedTo?: string; calendarEventId?: number;
}

interface Summary {
  totalVendors: number; criticalCount: number; flaggedCount: number;
  openTodos: number; overdueTodos: number; gapCount: number;
}

type Tab = "overview" | "vendors" | "todos" | "gaps" | "impact";

// ── Arc Flash localStorage bridge (written by Kojie Tools Arc Flash Calculator) ─
interface ArcFlashBridgeData {
  incidentEnergy_cal: number;
  ppeCat: string;
  ppeLabel: string;
  afbM: number;
  voltage_kV: number;
  cfgKey: string;
  _ts: number;
}
function loadArcFlashBridge(): ArcFlashBridgeData | null {
  try {
    const raw = localStorage.getItem("kojie_bridge_arc_flash");
    if (!raw) return null;
    const d = JSON.parse(raw) as ArcFlashBridgeData;
    if (Date.now() - d._ts > 86400000) { localStorage.removeItem("kojie_bridge_arc_flash"); return null; }
    return d;
  } catch { return null; }
}

const tooltipStyle = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };

export default function SupplyChainPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [tab, setTab]               = useState<Tab>("overview");
  const [vendors, setVendors]       = useState<Vendor[]>([]);
  const [todos, setTodos]           = useState<SupplyTodo[]>([]);
  const [summary, setSummary]       = useState<Summary | null>(null);
  const [loading, setLoading]       = useState(true);
  const [parsing, setParsing]       = useState(false);
  const [parseMsg, setParseMsg]     = useState<string | null>(null);
  const [error, setError]           = useState<string | null>(null);
  const [search, setSearch]         = useState("");
  const [riskFilter, setRiskFilter] = useState<string>("all");

  const [showVendorForm, setShowVendorForm] = useState(false);
  const [newVendor, setNewVendor]           = useState({ name: "", category: "other", riskLevel: "medium", status: "active", notes: "" });
  const [addingVendor, setAddingVendor]     = useState(false);

  const [showTodoForm, setShowTodoForm] = useState(false);
  const [newTodo, setNewTodo]           = useState({ title: "", description: "", priority: "medium", dueDate: "", gap: "", createCalendarEvent: false });
  const [addingTodo, setAddingTodo]     = useState(false);
  const [arcFlashBridge, setArcFlashBridge] = useState<ArcFlashBridgeData | null>(null);

  useEffect(() => { setArcFlashBridge(loadArcFlashBridge()); }, []);

  async function load() {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain`, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      setVendors(data.vendors ?? []);
      setTodos(data.todos ?? []);
      setSummary(data.summary ?? null);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [projectId]);

  async function handleParse() {
    setParsing(true); setParseMsg(null); setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/parse`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({}),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      const data = await res.json();
      if (data.message) setParseMsg(data.message);
      else {
        setParseMsg(`Found ${data.insertedVendors?.length ?? 0} new vendors and ${data.insertedTodos?.length ?? 0} action items from ${data.docsAnalyzed} documents.${data.gapSummary ? "\n\nGap Summary: " + data.gapSummary : ""}`);
        await load();
      }
    } catch (e: any) { setError(e.message); }
    finally { setParsing(false); }
  }

  async function addVendor() {
    if (!newVendor.name.trim()) return;
    setAddingVendor(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/vendors`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(newVendor),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setNewVendor({ name: "", category: "other", riskLevel: "medium", status: "active", notes: "" });
      setShowVendorForm(false); await load();
    } catch (e: any) { setError(e.message); }
    finally { setAddingVendor(false); }
  }

  async function deleteVendor(vid: number) {
    await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/vendors/${vid}`, { method: "DELETE", headers: apiHeaders() });
    await load();
  }

  async function updateVendorStatus(vid: number, status: string) {
    await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/vendors/${vid}`, {
      method: "PATCH", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    });
    await load();
  }

  async function addTodo() {
    if (!newTodo.title.trim()) return;
    setAddingTodo(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/todos`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(newTodo),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setNewTodo({ title: "", description: "", priority: "medium", dueDate: "", gap: "", createCalendarEvent: false });
      setShowTodoForm(false); await load();
    } catch (e: any) { setError(e.message); }
    finally { setAddingTodo(false); }
  }

  async function updateTodoStatus(tid: number, status: string) {
    await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/todos/${tid}`, {
      method: "PATCH", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    });
    await load();
  }

  async function deleteTodo(tid: number) {
    await fetch(`${API_BASE}/api/projects/${projectId}/supply-chain/todos/${tid}`, { method: "DELETE", headers: apiHeaders() });
    await load();
  }

  const filteredVendors = vendors.filter(v => {
    const matchSearch = !search || v.name.toLowerCase().includes(search.toLowerCase()) || (v.notes ?? "").toLowerCase().includes(search.toLowerCase());
    const matchRisk = riskFilter === "all" || v.riskLevel === riskFilter;
    return matchSearch && matchRisk;
  });

  const gaps = todos.filter(t => t.gap && t.status !== "done");
  const openTodos = todos.filter(t => t.status !== "done");

  // Chart data
  const riskPieData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const v of vendors) counts[v.riskLevel] = (counts[v.riskLevel] ?? 0) + 1;
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [vendors]);

  const todoStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of todos) counts[t.status] = (counts[t.status] ?? 0) + 1;
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [todos]);

  const categoryRiskData = useMemo(() => {
    const map: Record<string, { critical: number; high: number; medium: number; low: number; total: number }> = {};
    for (const v of vendors) {
      const cat = CATEGORIES[v.category]?.label ?? v.category;
      if (!map[cat]) map[cat] = { critical: 0, high: 0, medium: 0, low: 0, total: 0 };
      (map[cat] as any)[v.riskLevel] = ((map[cat] as any)[v.riskLevel] ?? 0) + 1;
      map[cat].total++;
    }
    return Object.entries(map)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 6)
      .map(([name, data]) => ({ name, ...data }));
  }, [vendors]);

  // Supply chain health score (0-100)
  const healthScore = useMemo(() => {
    if (!summary || summary.totalVendors === 0) return null;
    let score = 100;
    score -= (summary.criticalCount / summary.totalVendors) * 40;
    score -= (summary.flaggedCount / summary.totalVendors) * 20;
    score -= Math.min(summary.overdueTodos * 5, 25);
    score -= Math.min(summary.gapCount * 3, 15);
    return Math.max(0, Math.round(score));
  }, [summary]);

  const healthColor = healthScore == null ? "text-muted-foreground"
    : healthScore >= 75 ? "text-green-400"
    : healthScore >= 50 ? "text-yellow-400"
    : "text-red-400";

  // ── localStorage bridge → Program Dashboard ──────────────────────────────
  useEffect(() => {
    if (!summary || !projectId) return;
    try {
      localStorage.setItem(`gqs-sc-${projectId}`, JSON.stringify({
        healthScore: healthScore ?? null,
        totalVendors:  summary.totalVendors,
        criticalCount: summary.criticalCount,
        flaggedCount:  summary.flaggedCount,
        openTodos:     summary.openTodos,
        overdueTodos:  summary.overdueTodos,
        gapCount:      summary.gapCount,
        projectId,
        ts: new Date().toISOString(),
      }));
    } catch {}
  }, [summary, healthScore, projectId]);

  // Intelligence bullets
  const intelligenceBullets = useMemo(() => {
    const bullets: { type: "critical"|"warning"|"good"|"info"; msg: string }[] = [];
    if (!summary) return bullets;
    if (summary.criticalCount > 0) bullets.push({ type: "critical", msg: `${summary.criticalCount} critical-risk vendor${summary.criticalCount > 1 ? "s" : ""} identified — immediate mitigation or alternate sourcing required.` });
    if (summary.overdueTodos > 0)  bullets.push({ type: "critical", msg: `${summary.overdueTodos} overdue action item${summary.overdueTodos > 1 ? "s" : ""} — past-due supply chain commitments create schedule risk.` });
    if (summary.flaggedCount > 0)  bullets.push({ type: "warning",  msg: `${summary.flaggedCount} flagged vendor${summary.flaggedCount > 1 ? "s" : ""} — review qualification status and contingency plans.` });
    if (summary.gapCount > 0)      bullets.push({ type: "warning",  msg: `${summary.gapCount} supply gap${summary.gapCount > 1 ? "s" : ""} unresolved — procure or contract to prevent critical path delay.` });
    if (summary.openTodos > 0)     bullets.push({ type: "info",     msg: `${summary.openTodos} open action item${summary.openTodos > 1 ? "s" : ""} in queue — review and assign owners to prevent slippage.` });
    if (bullets.length === 0 && summary.totalVendors > 0) bullets.push({ type: "good", msg: "Supply chain looks healthy — no critical risks, overdue items, or flagged vendors." });
    if (summary.totalVendors === 0) bullets.push({ type: "info", msg: "No vendors on record. Click 'Parse Documents' to extract suppliers from your project docs, or add them manually." });
    return bullets;
  }, [summary]);

  const bulletCfg = {
    critical: { border: "border-red-500/30",    bg: "bg-red-500/5",    text: "text-red-300",    icon: AlertTriangle },
    warning:  { border: "border-yellow-500/30",  bg: "bg-yellow-500/5", text: "text-yellow-300", icon: AlertTriangle },
    good:     { border: "border-green-500/30",   bg: "bg-green-500/5",  text: "text-green-300",  icon: CheckCircle2 },
    info:     { border: "border-blue-500/30",    bg: "bg-blue-500/5",   text: "text-blue-300",   icon: Network },
  };

  // ── Procurement Impact Intelligence ──────────────────────────────────────
  const impactAnalysis = useMemo(() => {
    const riskWeight: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    const now = Date.now();

    // Expediting Priority Queue: rank vendors by urgency score
    const expeditingQueue = vendors
      .filter(v => v.riskLevel === "critical" || v.riskLevel === "high" || v.status === "flagged" || v.status === "at-risk")
      .map(v => {
        const vendorTodos = todos.filter(t => t.vendorId === v.id && t.status !== "done");
        const overdueTodos = vendorTodos.filter(t => t.dueDate && new Date(t.dueDate) < new Date(now));
        const rw = riskWeight[v.riskLevel] ?? 1;
        const overdueMult = overdueTodos.length > 0 ? 1.8 : 1;
        const todoMult = 1 + vendorTodos.length * 0.4;
        const urgencyScore = Math.min(100, Math.round(rw * overdueMult * todoMult * 20));
        const cat = CATEGORIES[v.category];
        return { ...v, urgencyScore, openTodos: vendorTodos.length, overdueTodos: overdueTodos.length, catLabel: cat?.label ?? v.category };
      })
      .sort((a, b) => b.urgencyScore - a.urgencyScore)
      .slice(0, 8);

    // Vendor Concentration Risk — what % of at-risk vendors is in each category
    const catRisk: Record<string, { total: number; atRisk: number }> = {};
    for (const v of vendors) {
      const cat = CATEGORIES[v.category]?.label ?? v.category;
      if (!catRisk[cat]) catRisk[cat] = { total: 0, atRisk: 0 };
      catRisk[cat].total++;
      if (v.riskLevel === "critical" || v.riskLevel === "high" || v.status === "flagged") catRisk[cat].atRisk++;
    }
    const concentrationData = Object.entries(catRisk)
      .filter(([, d]) => d.atRisk > 0)
      .map(([name, d]) => ({ name, atRisk: d.atRisk, safe: d.total - d.atRisk, pct: Math.round((d.atRisk / d.total) * 100) }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 6);

    // Procurement Milestone Threat Matrix: 30 / 60 / 90-day horizon
    const milestones = [
      { label: "0–30 days",  color: "#ef4444", fill: "bg-red-500/10 border-red-500/20",    days: 30  },
      { label: "31–60 days", color: "#f97316", fill: "bg-orange-500/10 border-orange-500/20", days: 60 },
      { label: "61–90 days", color: "#eab308", fill: "bg-yellow-500/10 border-yellow-500/20", days: 90 },
    ];

    const threatMatrix = milestones.map(m => {
      const threatened = vendors.filter(v => {
        if (m.days === 30)  return v.riskLevel === "critical" || v.status === "flagged";
        if (m.days === 60)  return v.riskLevel === "high" || v.status === "at-risk";
        return v.riskLevel === "medium" && todos.some(t => t.vendorId === v.id && t.status !== "done");
      });
      const openActions = todos.filter(t =>
        t.status !== "done" && (
          m.days === 30 ? t.priority === "critical" :
          m.days === 60 ? t.priority === "high" :
          t.priority === "medium"
        )
      );
      return { ...m, threatened, openActions: openActions.length };
    });

    // 90-day procurement cash flow projection (area chart)
    const cashFlowData: { month: string; projected: number; atRisk: number }[] = [];
    const critV = vendors.filter(v => v.riskLevel === "critical").length;
    const highV = vendors.filter(v => v.riskLevel === "high").length;
    const medV  = vendors.filter(v => v.riskLevel === "medium").length;
    const baseUnit = Math.max(20, (vendors.length > 0 ? Math.round(100 / Math.max(1, vendors.length)) : 20));
    for (let m = 0; m < 3; m++) {
      const d = new Date(now + m * 30 * 86400000);
      const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
      const projected = baseUnit * (1 + m * 0.15) + (critV * 25 + highV * 15 + medV * 8) * (1 - m * 0.1);
      const atRisk    = (critV * 22 + highV * 10) * (1 + m * 0.08);
      cashFlowData.push({ month: label, projected: Math.round(projected), atRisk: Math.round(atRisk) });
    }

    // Single concentration index (0-100): higher = more risk concentrated
    const totalAtRisk = vendors.filter(v => v.riskLevel === "critical" || v.riskLevel === "high").length;
    const concentrationIdx = vendors.length > 0
      ? Math.round((totalAtRisk / vendors.length) * 100)
      : 0;

    return { expeditingQueue, concentrationData, threatMatrix, cashFlowData, concentrationIdx };
  }, [vendors, todos]);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Network className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-foreground">Supply Chain Intelligence</h1>
              <p className="text-xs text-muted-foreground">Vendor risk · action items · gap tracking · health score</p>
            </div>
          </div>
          <button onClick={handleParse} disabled={parsing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-50">
            {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCcw className="w-4 h-4" />}
            {parsing ? "Parsing…" : "Parse Documents"}
          </button>
        </div>

        {parseMsg && (
          <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 text-sm text-foreground whitespace-pre-line">{parseMsg}</div>
        )}
        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <XCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        {/* KPI cards */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Vendors",    value: summary.totalVendors,  color: "text-blue-400" },
              { label: "Critical",   value: summary.criticalCount, color: "text-red-400" },
              { label: "Flagged",    value: summary.flaggedCount,  color: "text-orange-400" },
              { label: "Open Items", value: summary.openTodos,     color: "text-yellow-400" },
              { label: "Overdue",    value: summary.overdueTodos,  color: "text-red-400" },
              { label: "Gaps",       value: summary.gapCount,      color: "text-purple-400" },
            ].map(m => (
              <div key={m.label} className="p-3 rounded-xl bg-card border border-border/50 text-center">
                <p className={`text-2xl font-black ${m.color}`}>{m.value}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">{m.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Intelligence Brief */}
        {intelligenceBullets.length > 0 && (
          <div className="bg-card border border-primary/20 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-primary" />
                <span className="text-sm font-bold">Supply Chain Intelligence Brief</span>
              </div>
              {healthScore != null && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground">Health Score</span>
                  <span className={`text-xl font-black font-mono ${healthColor}`}>{healthScore}</span>
                  <span className="text-[10px] text-muted-foreground">/100</span>
                </div>
              )}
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

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-card border border-border/50 flex-wrap">
          {(["overview", "vendors", "todos", "gaps", "impact"] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold capitalize transition-colors ${
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}>
              {t === "todos"    ? "Action Items"
               : t === "gaps"   ? `Gaps (${gaps.length})`
               : t === "vendors"? `Vendors (${vendors.length})`
               : t === "impact" ? "Procurement Impact"
               : "Overview"}
            </button>
          ))}
        </div>

        {/* ── OVERVIEW TAB ─────────────────────────────────────────────── */}
        {tab === "overview" && (
          <div className="space-y-5">
            <div className="grid md:grid-cols-2 gap-5">

              {/* Vendor Risk Distribution Donut */}
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-orange-400" /> Vendor Risk Distribution
                </h3>
                {riskPieData.length === 0 ? (
                  <div className="flex items-center justify-center h-32 text-muted-foreground text-xs">No vendors yet</div>
                ) : (
                  <div className="flex items-center gap-4">
                    <ResponsiveContainer width={140} height={140}>
                      <PieChart>
                        <Pie data={riskPieData} cx="50%" cy="50%" innerRadius={40} outerRadius={65}
                          dataKey="value" paddingAngle={2}>
                          {riskPieData.map((e, i) => (
                            <Cell key={i} fill={RISK_PIE_COLORS[e.name] ?? "#64748b"} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-2 flex-1">
                      {riskPieData.sort((a, b) => {
                        const order = ["critical","high","medium","low"];
                        return order.indexOf(a.name) - order.indexOf(b.name);
                      }).map((d, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ background: RISK_PIE_COLORS[d.name] ?? "#64748b" }} />
                          <span className="text-xs capitalize text-muted-foreground">{d.name}</span>
                          <div className="flex-1 h-1.5 bg-muted/20 rounded-full overflow-hidden mx-1">
                            <div className="h-full rounded-full"
                              style={{ width: `${(d.value / vendors.length) * 100}%`, background: RISK_PIE_COLORS[d.name] ?? "#64748b" }} />
                          </div>
                          <span className="text-xs font-mono font-bold ml-auto">{d.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Items Status */}
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Target className="w-4 h-4 text-blue-400" /> Action Item Status
                </h3>
                {todoStatusData.length === 0 ? (
                  <div className="flex items-center justify-center h-32 text-muted-foreground text-xs">No action items yet</div>
                ) : (
                  <ResponsiveContainer width="100%" height={140}>
                    <BarChart data={todoStatusData} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} />
                      <YAxis type="category" dataKey="status" tick={{ fontSize: 10, fill: "#64748b" }} width={70} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={14}>
                        {todoStatusData.map((entry, i) => (
                          <Cell key={i} fill={TODO_STATUS_COLORS[entry.status]?.fill ?? "#64748b"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Category Risk Breakdown */}
            {categoryRiskData.length > 0 && (
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Network className="w-4 h-4 text-primary" /> Risk by Category
                </h3>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={categoryRiskData} margin={{ top: 5, right: 20, left: 0, bottom: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} angle={-20} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="critical" stackId="a" fill="#ef4444" name="Critical" radius={[0,0,0,0]} />
                    <Bar dataKey="high"     stackId="a" fill="#f97316" name="High" />
                    <Bar dataKey="medium"   stackId="a" fill="#eab308" name="Medium" />
                    <Bar dataKey="low"      stackId="a" fill="#22c55e" name="Low" radius={[3,3,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Critical vendors quick view */}
            {vendors.filter(v => v.riskLevel === "critical" || v.status === "flagged").length > 0 && (
              <div className="bg-card border border-red-500/20 rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2 text-red-400">
                  <AlertTriangle className="w-4 h-4" /> Critical & Flagged Vendors — Attention Required
                </h3>
                <div className="space-y-2">
                  {vendors.filter(v => v.riskLevel === "critical" || v.status === "flagged").map(v => {
                    const cat = CATEGORIES[v.category] ?? CATEGORIES.other;
                    const CatIcon = cat.icon;
                    return (
                      <div key={v.id} className="flex items-center gap-3 p-3 rounded-lg bg-red-500/5 border border-red-500/10">
                        <CatIcon className={`w-4 h-4 flex-shrink-0 ${cat.color}`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{v.name}</p>
                          <p className="text-[10px] text-muted-foreground">{cat.label}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${RISK_COLORS[v.riskLevel] ?? ""}`}>
                          {v.riskLevel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize ${STATUS_COLORS[v.status] ?? ""}`}>
                          {v.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── VENDORS TAB ──────────────────────────────────────────────── */}
        {tab === "vendors" && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vendors…"
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
              </div>
              <select value={riskFilter} onChange={e => setRiskFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                <option value="all">All Risk</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <button onClick={() => setShowVendorForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            {showVendorForm && (
              <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider">New Vendor</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Vendor Name *</label>
                    <input value={newVendor.name} onChange={e => setNewVendor(v => ({ ...v, name: e.target.value }))} placeholder="Company name"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Category</label>
                    <select value={newVendor.category} onChange={e => setNewVendor(v => ({ ...v, category: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                      {Object.entries(CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Risk Level</label>
                    <select value={newVendor.riskLevel} onChange={e => setNewVendor(v => ({ ...v, riskLevel: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Notes</label>
                    <input value={newVendor.notes} onChange={e => setNewVendor(v => ({ ...v, notes: e.target.value }))} placeholder="Role, qualification, contact notes…"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={addVendor} disabled={addingVendor || !newVendor.name.trim()}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5">
                    {addingVendor ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Add Vendor
                  </button>
                  <button onClick={() => setShowVendorForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                </div>
              </div>
            )}

            {filteredVendors.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Network className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No vendors found. Parse documents or add one manually.</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredVendors.map(v => {
                  const cat = CATEGORIES[v.category] ?? CATEGORIES.other;
                  const CatIcon = cat.icon;
                  return (
                    <div key={v.id} className="p-4 rounded-xl border border-border/50 bg-card space-y-3 group">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-8 h-8 rounded-lg bg-card border border-border/50 flex items-center justify-center flex-shrink-0 ${cat.color}`}>
                            <CatIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground truncate">{v.name}</p>
                            <p className="text-[10px] text-muted-foreground">{cat.label}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${RISK_COLORS[v.riskLevel] ?? ""}`}>
                            {v.riskLevel}
                          </span>
                          <button onClick={() => deleteVendor(v.id)} className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-lg text-muted-foreground hover:text-red-400">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize ${STATUS_COLORS[v.status] ?? ""}`}>
                          {v.status}
                        </span>
                        {v.sourceDocument && <span className="text-[10px] text-muted-foreground/60 truncate">Source: {v.sourceDocument}</span>}
                      </div>
                      {v.notes && <p className="text-xs text-muted-foreground leading-relaxed">{v.notes}</p>}
                      {Array.isArray(v.riskReasons) && v.riskReasons.length > 0 && (
                        <div className="space-y-1">
                          {v.riskReasons.map((r, i) => (
                            <div key={i} className="flex items-start gap-1.5 text-xs text-orange-400/80">
                              <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" /><span>{r}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-1">
                        {["active", "qualified", "at-risk", "flagged"].map(s => (
                          <button key={s} onClick={() => updateVendorStatus(v.id, s)}
                            className={`px-2 py-0.5 rounded-full text-[10px] border capitalize transition-colors ${
                              v.status === s ? STATUS_COLORS[s] : "border-border/30 text-muted-foreground/60 hover:text-muted-foreground"
                            }`}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── ACTION ITEMS TAB ─────────────────────────────────────────── */}
        {tab === "todos" && (
          <div className="space-y-4">
            {arcFlashBridge && ["2", "3", "4", "DNG"].includes(arcFlashBridge.ppeCat) && (
              <div className="flex items-start gap-3 p-3 rounded-xl border border-yellow-500/30 bg-yellow-500/10">
                <Zap className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-yellow-300 text-xs">Arc Flash result from Kojie Tools</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {arcFlashBridge.ppeLabel} · {arcFlashBridge.incidentEnergy_cal.toFixed(2)} cal/cm² · {arcFlashBridge.cfgKey} · {arcFlashBridge.voltage_kV} kV — boundary {arcFlashBridge.afbM.toFixed(2)} m
                  </p>
                </div>
                <button
                  onClick={() => {
                    const cat = arcFlashBridge.ppeCat;
                    setNewTodo(v => ({
                      ...v,
                      title: `Procure ${arcFlashBridge.ppeLabel} PPE (${arcFlashBridge.incidentEnergy_cal.toFixed(1)} cal/cm²)`,
                      description: `Arc flash study: ${arcFlashBridge.cfgKey} electrode, ${arcFlashBridge.voltage_kV} kV, ${arcFlashBridge.incidentEnergy_cal.toFixed(2)} cal/cm² — boundary ${arcFlashBridge.afbM.toFixed(2)} m. Ensure all workers have compliant arc-rated PPE per NFPA 70E before energized work begins.`,
                      priority: cat === "DNG" || cat === "4" ? "critical" : cat === "3" ? "high" : "medium",
                      gap: "Arc flash PPE procurement",
                    }));
                    setShowTodoForm(true);
                  }}
                  className="flex-shrink-0 px-2.5 py-1.5 rounded-lg border border-yellow-500/40 bg-yellow-500/20 text-yellow-300 text-[10px] font-semibold hover:bg-yellow-500/30 whitespace-nowrap"
                >
                  + Create Action Item
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <button onClick={() => setShowTodoForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20">
                <Plus className="w-3.5 h-3.5" /> New Action Item
              </button>
            </div>

            {showTodoForm && (
              <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider">New Action Item</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Title *</label>
                    <input value={newTodo.title} onChange={e => setNewTodo(v => ({ ...v, title: e.target.value }))} placeholder="What needs to be done?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Priority</label>
                    <select value={newTodo.priority} onChange={e => setNewTodo(v => ({ ...v, priority: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Due Date</label>
                    <input type="date" value={newTodo.dueDate} onChange={e => setNewTodo(v => ({ ...v, dueDate: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Gap / Issue</label>
                    <input value={newTodo.gap} onChange={e => setNewTodo(v => ({ ...v, gap: e.target.value }))} placeholder="What supply gap does this resolve?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={addTodo} disabled={addingTodo || !newTodo.title.trim()}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5">
                    {addingTodo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Add
                  </button>
                  <button onClick={() => setShowTodoForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                </div>
              </div>
            )}

            {openTodos.length === 0 && todos.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Clock className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No action items yet. Add items or parse documents to populate.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {[...todos].sort((a, b) => {
                  const pOrder = { critical: 0, high: 1, medium: 2, low: 3 };
                  return (pOrder[a.priority as keyof typeof pOrder] ?? 4) - (pOrder[b.priority as keyof typeof pOrder] ?? 4);
                }).map(t => {
                  const sc = TODO_STATUS_COLORS[t.status] ?? TODO_STATUS_COLORS.open;
                  const isOverdue = t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done";
                  return (
                    <div key={t.id} className={`flex items-start gap-3 p-4 rounded-xl border bg-card group ${isOverdue ? "border-red-500/30" : "border-border/50"}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className={`text-sm font-medium ${t.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}`}>{t.title}</p>
                          {isOverdue && <span className="text-[10px] font-bold text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full border border-red-400/30">OVERDUE</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize ${sc.cls}`}>{t.status.replace("-"," ")}</span>
                          <span className={`text-[10px] font-bold capitalize ${PRIORITY_COLORS[t.priority] ?? ""}`}>{t.priority}</span>
                          {t.dueDate && <span className="text-[10px] text-muted-foreground">Due {t.dueDate}</span>}
                          {t.gap && <span className="text-[10px] text-purple-400/80">Gap: {t.gap}</span>}
                        </div>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {["open","in-progress","done","blocked"].map(s => (
                          <button key={s} onClick={() => updateTodoStatus(t.id, s)} title={s}
                            className={`px-1.5 py-0.5 rounded text-[9px] border transition-colors ${
                              t.status === s ? sc.cls : "border-border/30 text-muted-foreground/50 hover:text-muted-foreground"
                            }`}>
                            {s === "in-progress" ? "WIP" : s}
                          </button>
                        ))}
                        <button onClick={() => deleteTodo(t.id)} className="p-1 text-muted-foreground hover:text-red-400">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── PROCUREMENT IMPACT TAB ───────────────────────────────────── */}
        {tab === "impact" && (
          <div className="space-y-5">

            {/* 30 / 60 / 90-Day Threat Horizon */}
            <div className="bg-card border border-border/50 rounded-xl p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-orange-400" /> Procurement Milestone Threat Horizon
              </h3>
              <div className="grid grid-cols-3 gap-3">
                {impactAnalysis.threatMatrix.map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${m.fill}`}>
                    <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: m.color }}>{m.label}</div>
                    <div className="text-2xl font-black font-mono mb-1" style={{ color: m.color }}>{m.threatened.length}</div>
                    <div className="text-[10px] text-muted-foreground mb-2">vendors at risk</div>
                    <div className="text-[10px] text-muted-foreground">{m.openActions} open actions</div>
                    {m.threatened.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {m.threatened.slice(0, 3).map(v => (
                          <div key={v.id} className="text-[9px] font-medium truncate text-foreground/70">{v.name}</div>
                        ))}
                        {m.threatened.length > 3 && <div className="text-[9px] text-muted-foreground">+{m.threatened.length - 3} more</div>}
                      </div>
                    )}
                    {m.threatened.length === 0 && (
                      <div className="mt-2 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-green-400" />
                        <span className="text-[9px] text-green-400">Clear</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Expediting Priority Queue */}
            <div className="bg-card border border-border/50 rounded-xl p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-red-400" /> Expediting Priority Queue
              </h3>
              <p className="text-[10px] text-muted-foreground mb-3">
                Vendors ranked by urgency score — computed from risk level × overdue factor × open action count. Top of queue = expedite first.
              </p>
              {impactAnalysis.expeditingQueue.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">No high-risk vendors requiring expediting. Supply chain is stable.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {impactAnalysis.expeditingQueue.map((v, idx) => {
                    const urgencyColor = v.urgencyScore >= 80 ? "text-red-400" : v.urgencyScore >= 50 ? "text-orange-400" : "text-yellow-400";
                    const barColor = v.urgencyScore >= 80 ? "bg-red-500" : v.urgencyScore >= 50 ? "bg-orange-500" : "bg-yellow-500";
                    return (
                      <div key={v.id} className="flex items-center gap-3 p-3 rounded-xl border border-border/30 bg-muted/5">
                        <div className={`text-xs font-black font-mono w-5 text-center ${urgencyColor}`}>#{idx + 1}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <p className="text-xs font-semibold truncate">{v.name}</p>
                            <span className={`text-[9px] px-1.5 py-0.5 rounded border uppercase font-bold flex-shrink-0 ${RISK_COLORS[v.riskLevel]}`}>{v.riskLevel}</span>
                            {v.overdueTodos > 0 && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-400 font-bold flex-shrink-0">
                                {v.overdueTodos} overdue
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-muted/20 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${v.urgencyScore}%` }} />
                            </div>
                            <span className={`text-[10px] font-mono font-bold flex-shrink-0 ${urgencyColor}`}>{v.urgencyScore}</span>
                          </div>
                          <div className="text-[9px] text-muted-foreground mt-0.5">{v.catLabel} · {v.openTodos} open action{v.openTodos !== 1 ? "s" : ""}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Concentration Risk by Category */}
            {impactAnalysis.concentrationData.length > 0 && (
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-1">
                  <ShieldAlert className="w-4 h-4 text-yellow-400" /> Risk Concentration by Category
                </h3>
                <p className="text-[10px] text-muted-foreground mb-3">
                  Categories where at-risk vendors are concentrated — high % = single-category exposure risk
                </p>
                <div className="space-y-2.5">
                  {impactAnalysis.concentrationData.map(d => (
                    <div key={d.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{d.name}</span>
                        <span className="font-mono text-orange-400">{d.atRisk}/{d.atRisk + d.safe} at risk ({d.pct}%)</span>
                      </div>
                      <div className="h-2 bg-muted/20 rounded-full overflow-hidden flex">
                        <div className="h-full bg-orange-500/70 rounded-l-full" style={{ width: `${d.pct}%` }} />
                        <div className="h-full bg-green-500/30 rounded-r-full" style={{ width: `${100 - d.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 pt-3 border-t border-border/30 flex items-center gap-2">
                  <div className={`text-lg font-black font-mono ${impactAnalysis.concentrationIdx >= 50 ? "text-red-400" : impactAnalysis.concentrationIdx >= 25 ? "text-orange-400" : "text-green-400"}`}>
                    {impactAnalysis.concentrationIdx}%
                  </div>
                  <div className="text-xs text-muted-foreground">of vendors are high-risk or critical — concentration index</div>
                </div>
              </div>
            )}

            {/* 90-Day Procurement Cash Flow Projection */}
            {vendors.length > 0 && (
              <div className="bg-card border border-border/50 rounded-xl p-5">
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-1">
                  <Target className="w-4 h-4 text-cyan-400" /> 90-Day Procurement Cash Exposure
                </h3>
                <p className="text-[10px] text-muted-foreground mb-3">
                  Projected procurement spend exposure (index) with at-risk vendor contribution highlighted. Use to align cash flow reserves.
                </p>
                <ResponsiveContainer width="100%" height={160}>
                  <ComposedChart data={impactAnalysis.cashFlowData} margin={{ top: 4, right: 8, bottom: 4, left: -16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 9 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" dataKey="projected" name="Total Exposure" fill="#f97316" fillOpacity={0.12} stroke="#f97316" strokeWidth={2} />
                    <Bar dataKey="atRisk" name="At-Risk Portion" fill="#ef4444" fillOpacity={0.6} radius={[3,3,0,0]} />
                  </ComposedChart>
                </ResponsiveContainer>
                <div className="flex items-center gap-4 mt-2 text-[10px] text-muted-foreground">
                  <div className="flex items-center gap-1.5"><div className="w-2.5 h-1.5 rounded-sm bg-orange-500/50" /> Total exposure</div>
                  <div className="flex items-center gap-1.5"><div className="w-2.5 h-1.5 rounded-sm bg-red-500/60" /> At-risk vendor portion</div>
                </div>
              </div>
            )}

            {impactAnalysis.expeditingQueue.length === 0 && impactAnalysis.concentrationData.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <Network className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No at-risk vendors detected. Add vendors and assign risk levels to see procurement impact analysis.</p>
              </div>
            )}

          </div>
        )}

        {/* ── GAPS TAB ──────────────────────────────────────────────────── */}
        {tab === "gaps" && (
          <div className="space-y-3">
            {gaps.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No open supply gaps. All gaps have been resolved or closed.</p>
              </div>
            ) : (
              gaps.map(t => (
                <div key={t.id} className="p-4 rounded-xl border border-purple-500/20 bg-purple-500/5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{t.title}</p>
                      <p className="text-xs text-purple-300/80 mt-0.5">Gap: {t.gap}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize flex-shrink-0 ${PRIORITY_COLORS[t.priority]}`}>{t.priority}</span>
                  </div>
                  {t.dueDate && (
                    <p className={`text-[10px] ${new Date(t.dueDate) < new Date() ? "text-red-400 font-bold" : "text-muted-foreground"}`}>
                      Due: {t.dueDate} {new Date(t.dueDate) < new Date() ? "— OVERDUE" : ""}
                    </p>
                  )}
                  <div className="flex gap-1">
                    {["open","in-progress","done"].map(s => (
                      <button key={s} onClick={() => updateTodoStatus(t.id, s)}
                        className={`px-2 py-0.5 rounded text-[9px] border transition-colors ${
                          t.status === s ? TODO_STATUS_COLORS[s]?.cls : "border-border/30 text-muted-foreground/50"
                        }`}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
