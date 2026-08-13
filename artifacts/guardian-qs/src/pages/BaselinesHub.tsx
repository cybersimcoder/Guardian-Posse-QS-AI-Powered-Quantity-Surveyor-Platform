/**
 * BaselinesHub.tsx — Cross-Project Baseline Registry
 * Route: /baselines
 *
 * The project controller's single view of ALL baselines across ALL projects.
 * Create, lock, track, and navigate baselines without leaving this page.
 * Deep-links to project-level baseline management and the Baseline Compare tool.
 */

import { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Layers, Plus, Loader2, Lock, Trash2, CheckCircle2,
  Clock, AlertCircle, XCircle, BookLock, BookOpen,
  GitBranch, ArrowRightLeft, ChevronRight, Brain,
  ShieldAlert, TrendingUp, RefreshCcw, Search, Filter,
  Building2, Calendar, Hash, BarChart2, ArrowRight,
  FolderOpen, GitCompare, Star,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, PieChart, Pie, Legend,
} from "recharts";

const API_BASE = getApiBase();

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; icon: any; fill: string; dot: string }> = {
  draft:      { label: "Draft",       color: "text-zinc-400",   bg: "bg-zinc-400/10 border-zinc-400/30",   icon: BookOpen,     fill: "#71717a", dot: "bg-zinc-400" },
  active:     { label: "Active",      color: "text-green-400",  bg: "bg-green-400/10 border-green-400/30", icon: CheckCircle2, fill: "#22c55e", dot: "bg-green-400" },
  locked:     { label: "Locked",      color: "text-blue-400",   bg: "bg-blue-400/10 border-blue-400/30",   icon: BookLock,     fill: "#60a5fa", dot: "bg-blue-400" },
  superseded: { label: "Superseded",  color: "text-zinc-500",   bg: "bg-zinc-500/10 border-zinc-500/30",   icon: XCircle,      fill: "#52525b", dot: "bg-zinc-500" },
};

interface Project { id: number; name: string; projectType?: string; status?: string; }
interface Baseline {
  id: number; projectId: number; code: string; name: string;
  description?: string; status: string; snapshotBac?: number | null;
  lockedAt?: string; lockedBy?: string; createdAt: string; updatedAt: string;
}
interface Approval {
  id: number; entityType: string; entityId: number; baselineId?: number;
  title: string; status: string; dueDate?: string; requestedAt: string;
}

const TT = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const ageLabel = (s: string) => {
  const d = Math.floor((Date.now() - new Date(s).getTime()) / 86400000);
  return d === 0 ? "today" : d === 1 ? "yesterday" : `${d}d ago`;
};

export default function BaselinesHub() {
  const [, navigate] = useLocation();

  const [projects, setProjects]   = useState<Project[]>([]);
  const [baselines, setBaselines] = useState<Baseline[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQ, setSearchQ]         = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterProject, setFilterProject] = useState<string>("all");
  const [expandedProjects, setExpandedProjects] = useState<Set<number>>(new Set());

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [newProjectId, setNewProjectId] = useState("");
  const [newName, setNewName]         = useState("");
  const [newDesc, setNewDesc]         = useState("");
  const [saving, setSaving]           = useState(false);

  // Baseline selection for compare
  const [selectedForCompare, setSelectedForCompare] = useState<number[]>([]);

  async function loadAll(quiet = false) {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const projRes = await fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() });
      const projs: Project[] = projRes.ok ? await projRes.json() : [];
      setProjects(projs);

      // Load baselines and approvals for each project in parallel
      const [blResults, apvResults] = await Promise.all([
        Promise.all(projs.map(p =>
          fetch(`${API_BASE}/api/projects/${p.id}/baselines`, { headers: apiHeaders() })
            .then(r => r.ok ? r.json() : [])
            .then((bl: Baseline[]) => bl)
            .catch(() => [] as Baseline[])
        )),
        Promise.all(projs.map(p =>
          fetch(`${API_BASE}/api/projects/${p.id}/approvals`, { headers: apiHeaders() })
            .then(r => r.ok ? r.json() : [])
            .then((ap: Approval[]) => ap)
            .catch(() => [] as Approval[])
        )),
      ]);

      const allBaselines = blResults.flat();
      const allApprovals = apvResults.flat();
      setBaselines(allBaselines);
      setApprovals(allApprovals);

      // Auto-expand projects that have baselines
      const withBaselines = new Set(allBaselines.map(b => b.projectId));
      setExpandedProjects(withBaselines);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  async function createBaseline() {
    if (!newName.trim() || !newProjectId) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${newProjectId}/baselines`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Failed to create baseline"); }
      setNewName(""); setNewDesc(""); setNewProjectId(""); setShowCreate(false);
      await loadAll(true);
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function lockBaseline(projectId: number, baselineId: number) {
    await fetch(`${API_BASE}/api/projects/${projectId}/baselines/${baselineId}/lock`, {
      method: "POST",
      headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ lockedBy: "project-controller" }),
    });
    await loadAll(true);
  }

  async function deleteBaseline(projectId: number, baselineId: number) {
    const res = await fetch(`${API_BASE}/api/projects/${projectId}/baselines/${baselineId}`, {
      method: "DELETE", headers: apiHeaders(),
    });
    if (!res.ok) { const e = await res.json(); setError(e.error); return; }
    await loadAll(true);
  }

  // ── Derived state ─────────────────────────────────────────────────────────

  const pendingApprovals = approvals.filter(a => a.status === "pending");
  const overdueApprovals = approvals.filter(a => a.status === "pending" && a.dueDate && new Date(a.dueDate) < new Date());

  const filteredBaselines = useMemo(() => baselines.filter(b => {
    const proj = projects.find(p => p.id === b.projectId);
    const matchQ = !searchQ || b.name.toLowerCase().includes(searchQ.toLowerCase()) ||
      b.code.toLowerCase().includes(searchQ.toLowerCase()) ||
      proj?.name.toLowerCase().includes(searchQ.toLowerCase());
    const matchStatus = filterStatus === "all" || b.status === filterStatus;
    const matchProject = filterProject === "all" || String(b.projectId) === filterProject;
    return matchQ && matchStatus && matchProject;
  }), [baselines, searchQ, filterStatus, filterProject, projects]);

  const projectsWithBaselines = useMemo(() => projects.filter(p =>
    filteredBaselines.some(b => b.projectId === p.id)
  ), [projects, filteredBaselines]);

  const kpis = useMemo(() => ({
    total:     baselines.length,
    active:    baselines.filter(b => b.status === "active").length,
    locked:    baselines.filter(b => b.status === "locked").length,
    draft:     baselines.filter(b => b.status === "draft").length,
    pending:   pendingApprovals.length,
    overdue:   overdueApprovals.length,
    projects:  new Set(baselines.map(b => b.projectId)).size,
  }), [baselines, pendingApprovals, overdueApprovals]);

  const statusChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of baselines) counts[b.status] = (counts[b.status] ?? 0) + 1;
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [baselines]);

  const activityData = useMemo(() => {
    // Count baselines created per week over last 8 weeks
    const weeks: { week: string; count: number }[] = [];
    const now = Date.now();
    for (let w = 7; w >= 0; w--) {
      const start = now - (w + 1) * 7 * 86400000;
      const end   = now - w * 7 * 86400000;
      const d = new Date(now - w * 7 * 86400000);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      weeks.push({
        week: label,
        count: baselines.filter(b => {
          const t = new Date(b.createdAt).getTime();
          return t >= start && t < end;
        }).length,
      });
    }
    return weeks;
  }, [baselines]);

  // Intelligence brief
  const briefBullets = useMemo(() => {
    const bullets: { type: "critical"|"warning"|"good"|"info"; msg: string }[] = [];
    if (overdueApprovals.length > 0)
      bullets.push({ type: "critical", msg: `${overdueApprovals.length} approval${overdueApprovals.length > 1 ? "s" : ""} are past due — schedule governance is stalled. Open the project to resolve.` });
    if (pendingApprovals.length > 0)
      bullets.push({ type: "warning", msg: `${pendingApprovals.length} pending approval${pendingApprovals.length > 1 ? "s" : ""} across all projects — these are open change control gates that have not been decided.` });
    const multiActive = projects.filter(p => baselines.filter(b => b.projectId === p.id && b.status === "active").length > 1);
    if (multiActive.length > 0)
      bullets.push({ type: "warning", msg: `${multiActive.length} project${multiActive.length > 1 ? "s have" : " has"} multiple active baselines (${multiActive.map(p => p.name).join(", ")}) — only one baseline should be active per project at a time.` });
    if (kpis.draft > 0)
      bullets.push({ type: "info", msg: `${kpis.draft} baseline${kpis.draft > 1 ? "s" : ""} in draft state — review and promote to active or lock when schedule is approved.` });
    if (baselines.length === 0)
      bullets.push({ type: "info", msg: "No baselines created yet across any project. Create your first baseline (B0 Original Contract) to begin schedule version control." });
    else if (kpis.active === 0 && baselines.length > 0)
      bullets.push({ type: "warning", msg: "No baselines are currently active — projects cannot measure variance against their target. Promote a draft or unlock a baseline to active." });
    else if (kpis.active > 0 && overdueApprovals.length === 0 && pendingApprovals.length === 0 && multiActive.length === 0)
      bullets.push({ type: "good", msg: `All ${kpis.projects} project${kpis.projects !== 1 ? "s" : ""} with baselines are in healthy governance posture — ${kpis.active} active, ${kpis.locked} locked, no overdue approvals.` });
    return bullets;
  }, [baselines, pendingApprovals, overdueApprovals, projects, kpis]);

  const bulletCfg = {
    critical: { border: "border-red-500/30",    bg: "bg-red-500/5",    text: "text-red-300",    icon: ShieldAlert },
    warning:  { border: "border-yellow-500/30",  bg: "bg-yellow-500/5", text: "text-yellow-300", icon: AlertCircle },
    good:     { border: "border-green-500/30",   bg: "bg-green-500/5",  text: "text-green-300",  icon: CheckCircle2 },
    info:     { border: "border-blue-500/30",    bg: "bg-blue-500/5",   text: "text-blue-300",   icon: GitBranch },
  };

  const toggleProjectExpand = (id: number) => {
    setExpandedProjects(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const toggleCompareSelect = (id: number) => {
    setSelectedForCompare(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 2) return [prev[1], id]; // keep only last 2
      return [...prev, id];
    });
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3 text-muted-foreground">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
      <span className="text-sm">Loading baselines across all projects…</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Layers className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold">Baseline Registry</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Cross-project schedule versioning · change control · compliance governance
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => loadAll(true)}
              disabled={refreshing}
              className="p-2 rounded-lg border border-border/50 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
              title="Refresh"
            >
              <RefreshCcw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <Link href="/baseline-compare">
              <a className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-orange-400/30 bg-orange-400/5 text-orange-400 text-xs font-bold hover:bg-orange-400/10 transition-colors">
                <ArrowRightLeft className="w-3.5 h-3.5" /> Compare Baselines
              </a>
            </Link>
            <button
              onClick={() => setShowCreate(v => !v)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" /> New Baseline
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <XCircle className="w-4 h-4 flex-shrink-0" /> {error}
            <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* Create form */}
        {showCreate && (
          <div className="p-5 rounded-xl border border-primary/20 bg-primary/5 space-y-4">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold text-primary">Create New Baseline</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Project *</label>
                <select
                  value={newProjectId}
                  onChange={e => setNewProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground focus:outline-none focus:border-primary/50"
                >
                  <option value="">— select project —</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Baseline Name *</label>
                <input
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="e.g. B0 Original Contract, B1 Owner Change #1, Scope Revision 2…"
                  className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Description</label>
                <textarea
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  rows={2}
                  placeholder="What changed in this version, what triggered this baseline, and who approved it…"
                  className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={createBaseline}
                disabled={saving || !newName.trim() || !newProjectId}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Create Baseline
              </button>
              <button onClick={() => setShowCreate(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              The first baseline is automatically coded B0 (Original Contract). Subsequent baselines are auto-coded B1, B2, etc. and snapshot the current BOQ BAC at creation.
            </p>
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {[
            { label: "Total Baselines",   value: kpis.total,    color: "text-primary",        sub: "across all projects" },
            { label: "Active",            value: kpis.active,   color: "text-green-400",       sub: "current schedules" },
            { label: "Locked",            value: kpis.locked,   color: "text-blue-400",        sub: "frozen for audit" },
            { label: "Draft",             value: kpis.draft,    color: "text-zinc-400",        sub: "not yet approved" },
            { label: "Pending Approvals", value: kpis.pending,  color: kpis.pending > 0 ? "text-yellow-400" : "text-zinc-500", sub: "open change gates" },
            { label: "Overdue",           value: kpis.overdue,  color: kpis.overdue > 0 ? "text-red-400" : "text-zinc-500",   sub: "past due date" },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border/50 rounded-xl p-3 text-center">
              <div className={`text-2xl font-black font-mono ${k.color}`}>{k.value}</div>
              <div className="text-[9px] font-mono text-muted-foreground/70 mt-0.5 leading-tight uppercase tracking-wide">{k.label}</div>
            </div>
          ))}
        </div>

        {/* Charts row */}
        {baselines.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Status breakdown */}
            <div className="bg-card border border-border/50 rounded-xl p-5">
              <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5">
                <BarChart2 className="w-3.5 h-3.5 text-primary" /> Status Distribution
              </h3>
              <div className="flex items-center gap-4">
                <ResponsiveContainer width={100} height={100}>
                  <PieChart>
                    <Pie data={statusChartData} cx="50%" cy="50%" innerRadius={28} outerRadius={46}
                      dataKey="value" paddingAngle={2}>
                      {statusChartData.map((e, i) => (
                        <Cell key={i} fill={STATUS_CFG[e.name]?.fill ?? "#64748b"} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TT} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 flex-1">
                  {statusChartData.map((d, i) => {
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
                </div>
              </div>
            </div>

            {/* Baseline activity by week */}
            <div className="bg-card border border-border/50 rounded-xl p-5">
              <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-primary" /> Baseline Creation — Last 8 Weeks
              </h3>
              <ResponsiveContainer width="100%" height={100}>
                <BarChart data={activityData} margin={{ left: -20, right: 4, top: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="week" tick={{ fontSize: 8, fill: "#64748b" }} interval={1} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} allowDecimals={false} />
                  <Tooltip contentStyle={TT} />
                  <Bar dataKey="count" name="Baselines created" fill="#3b82f6" radius={[3, 3, 0, 0]} barSize={10} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Intelligence Brief */}
        {briefBullets.length > 0 && (
          <div className="bg-card border border-primary/20 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold">Baseline Governance Intelligence</span>
              <span className="text-[10px] font-mono text-muted-foreground/60 ml-1">cross-project · auto-generated</span>
            </div>
            <div className="space-y-2">
              {briefBullets.map((b, i) => {
                const c = bulletCfg[b.type]; const Icon = c.icon;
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

        {/* Compare selected CTA */}
        {selectedForCompare.length === 2 && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-orange-400/30 bg-orange-400/5">
            <GitCompare className="w-5 h-5 text-orange-400 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-bold text-orange-300">2 baselines selected for comparison</p>
              <p className="text-[10px] text-muted-foreground">
                {baselines.find(b => b.id === selectedForCompare[0])?.name} →{" "}
                {baselines.find(b => b.id === selectedForCompare[1])?.name}
              </p>
            </div>
            <button
              onClick={() => setSelectedForCompare([])}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
            <Link href="/baseline-compare">
              <a className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition-colors">
                <ArrowRightLeft className="w-3.5 h-3.5" /> Compare Now
              </a>
            </Link>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-40">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQ}
              onChange={e => setSearchQ(e.target.value)}
              placeholder="Search baselines or projects…"
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50"
            />
          </div>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="locked">Locked</option>
            <option value="superseded">Superseded</option>
          </select>
          <select
            value={filterProject}
            onChange={e => setFilterProject(e.target.value)}
            className="px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none"
          >
            <option value="all">All Projects</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          {(searchQ || filterStatus !== "all" || filterProject !== "all") && (
            <button
              onClick={() => { setSearchQ(""); setFilterStatus("all"); setFilterProject("all"); }}
              className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-muted-foreground border border-border/50 hover:text-foreground"
            >
              <XCircle className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        {/* Project baseline registry */}
        {baselines.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground bg-card border border-border/50 rounded-xl">
            <Layers className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <p className="text-sm font-medium">No baselines created yet</p>
            <p className="text-xs mt-1 max-w-sm mx-auto">
              Create your first baseline (B0 Original Contract) for any project to begin schedule version control, change tracking, and compliance receipts.
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="mt-4 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 mx-auto"
            >
              <Plus className="w-3.5 h-3.5" /> Create First Baseline
            </button>
          </div>
        ) : projectsWithBaselines.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm bg-card border border-border/50 rounded-xl">
            No baselines match the current filters.
          </div>
        ) : (
          <div className="space-y-3">
            {projectsWithBaselines.map(project => {
              const projectBaselines = filteredBaselines.filter(b => b.projectId === project.id);
              const projectApprovals = approvals.filter(a =>
                projectBaselines.some(b => b.id === a.baselineId) || a.entityType === "baseline"
              );
              const expanded = expandedProjects.has(project.id);
              const activeB = projectBaselines.find(b => b.status === "active");
              const pendingCount = projectApprovals.filter(a => a.status === "pending").length;

              return (
                <div key={project.id} className="bg-card border border-border/50 rounded-xl overflow-hidden">
                  {/* Project header */}
                  <div className="flex items-center hover:bg-white/3 transition-colors px-5 py-4 gap-3">
                    <button
                      className="flex items-center gap-3 text-left flex-1 min-w-0"
                      onClick={() => toggleProjectExpand(project.id)}
                    >
                      <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                        <Building2 className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold">{project.name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {projectBaselines.length} baseline{projectBaselines.length !== 1 ? "s" : ""}
                          </span>
                          {pendingCount > 0 && (
                            <span className="flex items-center gap-1 text-[10px] font-bold text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 px-1.5 py-0.5 rounded-full">
                              <Clock className="w-2.5 h-2.5" /> {pendingCount} pending
                            </span>
                          )}
                          {activeB && (
                            <span className="flex items-center gap-1 text-[10px] font-mono text-green-400">
                              <div className="w-1.5 h-1.5 rounded-full bg-green-400" />
                              Active: {activeB.code}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Link href={`/projects/${project.id}/baselines`}>
                        <a className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] text-muted-foreground border border-border/50 hover:text-primary hover:border-primary/30 transition-colors">
                          <FolderOpen className="w-3 h-3" /> Manage
                        </a>
                      </Link>
                      <button onClick={() => toggleProjectExpand(project.id)}>
                        <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`} />
                      </button>
                    </div>
                  </div>

                  {/* Baseline version tree */}
                  {expanded && (
                    <div className="border-t border-border/30">
                      {/* Version timeline */}
                      <div className="px-5 py-3 relative">
                        <div className="absolute left-[2.6rem] top-0 bottom-0 w-px bg-border/40" />
                        <div className="space-y-2">
                          {projectBaselines.map((b, idx) => {
                            const cfg = STATUS_CFG[b.status] ?? STATUS_CFG.draft;
                            const StatusIcon = cfg.icon;
                            const bApprovals = approvals.filter(a => a.baselineId === b.id);
                            const isSelectedForCompare = selectedForCompare.includes(b.id);
                            return (
                              <div key={b.id} className="flex items-start gap-4 pl-8 relative group">
                                {/* Timeline dot */}
                                <div className={`absolute left-5 w-4 h-4 rounded-full border-2 flex items-center justify-center -translate-x-1/2 mt-0.5 ${
                                  b.status === "active" ? "border-green-400 bg-green-400/20" :
                                  b.status === "locked" ? "border-blue-400 bg-blue-400/20" :
                                  b.status === "superseded" ? "border-zinc-600 bg-zinc-600/20" :
                                  "border-border bg-card"
                                }`}>
                                  <div className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                                </div>

                                <div className="flex-1 pb-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-mono font-black text-primary">{b.code}</span>
                                    <span className="text-xs font-semibold">{b.name}</span>
                                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${cfg.bg} ${cfg.color}`}>
                                      <StatusIcon className="w-2.5 h-2.5" /> {cfg.label}
                                    </span>
                                    {bApprovals.length > 0 && (
                                      <span className="text-[10px] text-muted-foreground">
                                        {bApprovals.filter(a => a.status === "approved").length} approved ·{" "}
                                        {bApprovals.filter(a => a.status === "pending").length} pending
                                      </span>
                                    )}
                                  </div>
                                  {b.description && (
                                    <p className="text-[10px] text-muted-foreground/70 mt-0.5 leading-relaxed">{b.description}</p>
                                  )}
                                  <div className="flex items-center gap-3 mt-0.5">
                                    <span className="text-[10px] text-muted-foreground/50 flex items-center gap-1">
                                      <Calendar className="w-2.5 h-2.5" /> Created {fmtDate(b.createdAt)} · {ageLabel(b.createdAt)}
                                    </span>
                                    {b.lockedAt && (
                                      <span className="text-[10px] text-blue-400/70 flex items-center gap-1">
                                        <Lock className="w-2.5 h-2.5" /> Locked {fmtDate(b.lockedAt)}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-1.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => toggleCompareSelect(b.id)}
                                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] border transition-colors ${
                                      isSelectedForCompare
                                        ? "bg-orange-400/20 border-orange-400/40 text-orange-400"
                                        : "border-border/50 text-muted-foreground hover:border-orange-400/30 hover:text-orange-400"
                                    }`}
                                    title="Select for comparison"
                                  >
                                    <ArrowRightLeft className="w-2.5 h-2.5" />
                                    {isSelectedForCompare ? "Selected" : "Compare"}
                                  </button>
                                  {b.status !== "locked" && (
                                    <>
                                      <button
                                        onClick={() => lockBaseline(project.id, b.id)}
                                        title="Lock baseline"
                                        className="p-1.5 rounded-lg border border-border/50 text-muted-foreground hover:text-blue-400 hover:border-blue-400/30 transition-colors"
                                      >
                                        <Lock className="w-3 h-3" />
                                      </button>
                                      <button
                                        onClick={() => deleteBaseline(project.id, b.id)}
                                        title="Delete draft baseline"
                                        className="p-1.5 rounded-lg border border-border/50 text-muted-foreground hover:text-red-400 hover:border-red-400/30 transition-colors"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Project footer actions */}
                      <div className="px-5 py-3 border-t border-border/20 flex items-center gap-3 bg-background/30">
                        <Link href={`/projects/${project.id}/baselines`}>
                          <a className="flex items-center gap-1.5 text-xs text-primary hover:opacity-80 transition-opacity">
                            <Layers className="w-3.5 h-3.5" /> Manage approvals & compliance scans
                          </a>
                        </Link>
                        <span className="text-border/50">·</span>
                        <Link href={`/projects/${project.id}/baseline-compare`}>
                          <a className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-orange-400 transition-colors">
                            <ArrowRightLeft className="w-3.5 h-3.5" /> Project-level compare
                          </a>
                        </Link>
                        <span className="text-border/50">·</span>
                        <Link href={`/projects/${project.id}/controls`}>
                          <a className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
                            <BarChart2 className="w-3.5 h-3.5" /> EVM dashboard
                          </a>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Best-practice guide */}
        <div className="bg-card border border-border/50 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-primary" />
            <span className="text-sm font-bold">Baseline Governance — Project Controller Reference</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              { title: "B0 — Original Contract Baseline", desc: "Created at contract award. Reflects the signed scope, schedule, and budget. Should be locked immediately and never modified. All variance is measured against B0." },
              { title: "B1+ — Owner Change Baselines", desc: "Created when an approved Change Order modifies scope, schedule, or budget. Each change baseline is approved, locked, and linked to the formal change document (CO number)." },
              { title: "Rebaseline Triggers (DOE 413.3B)", desc: "A formal rebaseline is required when: cumulative changes exceed 10% of contract value, baseline is >180 days old, or compliance risk score exceeds 65/100. The Drift Analysis tab tracks these triggers." },
              { title: "Locking Protocol", desc: "Lock a baseline once it is approved to freeze it for audit. Locked baselines cannot be modified — only superseded by a new baseline version. NRC and DOE auditors require locked baselines as evidence." },
            ].map(({ title, desc }) => (
              <div key={title} className="space-y-1">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-primary flex-shrink-0" /> {title}
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed pl-5">{desc}</p>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
