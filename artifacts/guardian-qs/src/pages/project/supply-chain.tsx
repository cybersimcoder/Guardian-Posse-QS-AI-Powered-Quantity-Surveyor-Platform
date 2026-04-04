import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Truck, AlertTriangle, CheckCircle2, XCircle, Plus, Loader2,
  RefreshCcw, Trash2, CalendarPlus, ChevronDown, ChevronUp,
  Building2, Package, Wrench, FlaskConical, ShieldAlert, Zap,
  ExternalLink, Clock, CircleDot, ClipboardList, Network, Search,
} from "lucide-react";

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

const STATUS_COLORS: Record<string, string> = {
  active:    "text-blue-400 border-blue-400/30 bg-blue-400/10",
  qualified: "text-green-400 border-green-400/30 bg-green-400/10",
  "at-risk": "text-orange-400 border-orange-400/30 bg-orange-400/10",
  flagged:   "text-red-400 border-red-400/30 bg-red-400/10",
  inactive:  "text-zinc-400 border-zinc-400/30 bg-zinc-400/10",
};

const TODO_STATUS_COLORS: Record<string, string> = {
  open:        "text-blue-400 border-blue-400/30 bg-blue-400/10",
  "in-progress": "text-yellow-400 border-yellow-400/30 bg-yellow-400/10",
  done:        "text-green-400 border-green-400/30 bg-green-400/10",
  blocked:     "text-red-400 border-red-400/30 bg-red-400/10",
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

type Tab = "vendors" | "todos" | "gaps";

export default function SupplyChainPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [tab, setTab]               = useState<Tab>("vendors");
  const [vendors, setVendors]       = useState<Vendor[]>([]);
  const [todos, setTodos]           = useState<SupplyTodo[]>([]);
  const [summary, setSummary]       = useState<Summary | null>(null);
  const [loading, setLoading]       = useState(true);
  const [parsing, setParsing]       = useState(false);
  const [parseMsg, setParseMsg]     = useState<string | null>(null);
  const [error, setError]           = useState<string | null>(null);
  const [search, setSearch]         = useState("");
  const [riskFilter, setRiskFilter] = useState<string>("all");

  // New vendor form
  const [showVendorForm, setShowVendorForm] = useState(false);
  const [newVendor, setNewVendor]           = useState({ name: "", category: "other", riskLevel: "medium", status: "active", notes: "" });
  const [addingVendor, setAddingVendor]     = useState(false);

  // New todo form
  const [showTodoForm, setShowTodoForm] = useState(false);
  const [newTodo, setNewTodo]           = useState({ title: "", description: "", priority: "medium", dueDate: "", gap: "", createCalendarEvent: false });
  const [addingTodo, setAddingTodo]     = useState(false);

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
      if (data.message) { setParseMsg(data.message); }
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
      setShowVendorForm(false);
      await load();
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
      setShowTodoForm(false);
      await load();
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
              <p className="text-xs text-muted-foreground">Vendor risk · action items · gap tracking · calendar integration</p>
            </div>
          </div>
          <button
            onClick={handleParse}
            disabled={parsing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCcw className="w-4 h-4" />}
            {parsing ? "Parsing…" : "Parse Documents"}
          </button>
        </div>

        {/* Parse result */}
        {parseMsg && (
          <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 text-sm text-foreground whitespace-pre-line">
            {parseMsg}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <XCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        {/* Metric cards */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Vendors",   value: summary.totalVendors,  color: "text-blue-400" },
              { label: "Critical",  value: summary.criticalCount, color: "text-red-400" },
              { label: "Flagged",   value: summary.flaggedCount,  color: "text-orange-400" },
              { label: "Open Items",value: summary.openTodos,     color: "text-yellow-400" },
              { label: "Overdue",   value: summary.overdueTodos,  color: "text-red-400" },
              { label: "Gaps",      value: summary.gapCount,      color: "text-purple-400" },
            ].map(m => (
              <div key={m.label} className="p-3 rounded-xl bg-card border border-border/50 text-center">
                <p className={`text-2xl font-black ${m.color}`}>{m.value}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">{m.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-card border border-border/50">
          {(["vendors", "todos", "gaps"] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold capitalize transition-colors ${
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "todos" ? "Action Items" : t === "gaps" ? `Gaps (${gaps.length})` : `Vendors (${vendors.length})`}
            </button>
          ))}
        </div>

        {/* ── VENDORS TAB ──────────────────────────────────────────────── */}
        {tab === "vendors" && (
          <div className="space-y-4">
            {/* Search + filter */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <input
                  value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Search vendors…"
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50"
                />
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

            {/* Add vendor form */}
            {showVendorForm && (
              <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider">New Vendor</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Vendor Name *</label>
                    <input value={newVendor.name} onChange={e => setNewVendor(v => ({ ...v, name: e.target.value }))}
                      placeholder="Company name"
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
                    <input value={newVendor.notes} onChange={e => setNewVendor(v => ({ ...v, notes: e.target.value }))}
                      placeholder="Role, qualification status, contact notes…"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={addVendor} disabled={addingVendor || !newVendor.name.trim()}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5">
                    {addingVendor ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Add Vendor
                  </button>
                  <button onClick={() => setShowVendorForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                </div>
              </div>
            )}

            {/* Vendor cards */}
            {filteredVendors.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Network className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No vendors found. Click "Parse Documents" to extract vendors from your project documents, or add one manually.</p>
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
                        {v.sourceDocument && (
                          <span className="text-[10px] text-muted-foreground/60 truncate">
                            Source: {v.sourceDocument}
                          </span>
                        )}
                      </div>

                      {v.notes && <p className="text-xs text-muted-foreground leading-relaxed">{v.notes}</p>}

                      {Array.isArray(v.riskReasons) && v.riskReasons.length > 0 && (
                        <div className="space-y-1">
                          {v.riskReasons.map((r, i) => (
                            <div key={i} className="flex items-start gap-1.5 text-xs text-orange-400/80">
                              <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                              <span>{r}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Quick status change */}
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
            <div className="flex justify-end">
              <button onClick={() => setShowTodoForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors">
                <Plus className="w-3.5 h-3.5" /> New Action Item
              </button>
            </div>

            {showTodoForm && (
              <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider">New Action Item</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Title *</label>
                    <input value={newTodo.title} onChange={e => setNewTodo(v => ({ ...v, title: e.target.value }))}
                      placeholder="What needs to be done?"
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
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Regulatory Gap / Risk</label>
                    <input value={newTodo.gap} onChange={e => setNewTodo(v => ({ ...v, gap: e.target.value }))}
                      placeholder="What gap or risk does this address?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Description</label>
                    <textarea value={newTodo.description} onChange={e => setNewTodo(v => ({ ...v, description: e.target.value }))}
                      rows={2} placeholder="Additional details…"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none" />
                  </div>
                  <div className="col-span-2 flex items-center gap-2">
                    <input type="checkbox" id="calEv" checked={newTodo.createCalendarEvent} onChange={e => setNewTodo(v => ({ ...v, createCalendarEvent: e.target.checked }))}
                      className="w-4 h-4 accent-primary" />
                    <label htmlFor="calEv" className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <CalendarPlus className="w-3.5 h-3.5 text-primary" /> Also add to Project Calendar
                    </label>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={addTodo} disabled={addingTodo || !newTodo.title.trim()}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5">
                    {addingTodo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Create
                  </button>
                  <button onClick={() => setShowTodoForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                </div>
              </div>
            )}

            {openTodos.length === 0 && todos.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No action items yet. Parse documents to auto-generate items, or create one manually.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {todos.map(t => {
                  const isOverdue = t.dueDate && t.status !== "done" && new Date(t.dueDate) < new Date();
                  return (
                    <div key={t.id} className={`p-4 rounded-xl border bg-card space-y-2 ${t.status === "done" ? "border-border/30 opacity-60" : "border-border/50"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <button onClick={() => updateTodoStatus(t.id, t.status === "done" ? "open" : "done")}
                            className="mt-0.5 flex-shrink-0">
                            {t.status === "done"
                              ? <CheckCircle2 className="w-4 h-4 text-green-400" />
                              : <CircleDot className="w-4 h-4 text-muted-foreground hover:text-primary transition-colors" />
                            }
                          </button>
                          <div className="min-w-0">
                            <p className={`text-sm font-semibold ${t.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}`}>{t.title}</p>
                            {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border capitalize ${RISK_COLORS[t.priority] ?? ""}`}>{t.priority}</span>
                          <button onClick={() => deleteTodo(t.id)} className="p-1 rounded text-muted-foreground hover:text-red-400 transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-wrap">
                        <span className={`flex items-center gap-1 text-[10px] border px-1.5 py-0.5 rounded capitalize ${TODO_STATUS_COLORS[t.status] ?? ""}`}>
                          {t.status}
                        </span>
                        {t.dueDate && (
                          <span className={`flex items-center gap-1 text-[10px] ${isOverdue ? "text-red-400" : "text-muted-foreground"}`}>
                            <Clock className="w-3 h-3" />
                            {isOverdue ? "Overdue: " : "Due: "}{t.dueDate}
                          </span>
                        )}
                        {t.calendarEventId && (
                          <span className="flex items-center gap-1 text-[10px] text-primary">
                            <CalendarPlus className="w-3 h-3" /> On Calendar
                          </span>
                        )}
                      </div>

                      {t.gap && (
                        <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-orange-500/5 border border-orange-500/20">
                          <ShieldAlert className="w-3.5 h-3.5 text-orange-400 mt-0.5 flex-shrink-0" />
                          <p className="text-[11px] text-orange-300/80">{t.gap}</p>
                        </div>
                      )}

                      {/* Status quick-change */}
                      {t.status !== "done" && (
                        <div className="flex gap-1">
                          {["open", "in-progress", "blocked"].map(s => (
                            <button key={s} onClick={() => updateTodoStatus(t.id, s)}
                              className={`px-2 py-0.5 rounded-full text-[10px] border capitalize transition-colors ${
                                t.status === s ? TODO_STATUS_COLORS[s] : "border-border/30 text-muted-foreground/60 hover:text-muted-foreground"
                              }`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── GAPS TAB ─────────────────────────────────────────────────── */}
        {tab === "gaps" && (
          <div className="space-y-3">
            {gaps.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-3 opacity-20 text-green-400" />
                <p className="text-sm">No open gaps identified. All action items with regulatory gaps are resolved.</p>
              </div>
            ) : (
              gaps.map(t => (
                <div key={t.id} className="p-4 rounded-xl border border-orange-500/20 bg-orange-500/5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-foreground">{t.title}</p>
                      {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
                    </div>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border capitalize flex-shrink-0 ${RISK_COLORS[t.priority] ?? ""}`}>{t.priority}</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-orange-400 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-orange-300/90 leading-relaxed">{t.gap}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {t.dueDate && (
                      <span className={`flex items-center gap-1 text-[10px] ${new Date(t.dueDate) < new Date() ? "text-red-400" : "text-muted-foreground"}`}>
                        <Clock className="w-3 h-3" /> Due: {t.dueDate}
                      </span>
                    )}
                    <button onClick={() => updateTodoStatus(t.id, "done")}
                      className="ml-auto flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-semibold text-green-400 border border-green-400/30 hover:bg-green-400/10 transition-colors">
                      <CheckCircle2 className="w-3 h-3" /> Mark Resolved
                    </button>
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
