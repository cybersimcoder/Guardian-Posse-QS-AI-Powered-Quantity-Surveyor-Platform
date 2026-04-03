import { useState, useMemo } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Plus, X, TrendingUp, TrendingDown, Minus,
  ShieldAlert, CheckCircle2, Clock, ChevronDown, ChevronUp,
  BarChart3, Edit2, Trash2, Filter, ArrowUpDown, Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type ProbabilityLevel = 1 | 2 | 3 | 4 | 5;
type ImpactLevel = 1 | 2 | 3 | 4 | 5;

interface Risk {
  id: string;
  title: string;
  category: "schedule" | "cost" | "safety" | "regulatory" | "technical" | "environmental" | "resource";
  description: string;
  probability: ProbabilityLevel;
  impact: ImpactLevel;
  owner: string;
  reviewDate: string;
  status: "open" | "mitigating" | "closed" | "accepted";
  trend: "improving" | "stable" | "worsening";
  mitigation: string;
  createdAt: string;
}

const PROB_LABELS: Record<number, string> = {
  5: "Almost Certain", 4: "Likely", 3: "Possible", 2: "Unlikely", 1: "Rare",
};
const IMPACT_LABELS: Record<number, string> = {
  1: "Negligible", 2: "Minor", 3: "Moderate", 4: "Major", 5: "Catastrophic",
};
const CAT_LABELS: Record<Risk["category"], string> = {
  schedule: "Schedule", cost: "Cost", safety: "Safety",
  regulatory: "Regulatory", technical: "Technical",
  environmental: "Environmental", resource: "Resource",
};
const CAT_COLORS: Record<Risk["category"], string> = {
  schedule: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  cost: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  safety: "bg-red-500/10 text-red-400 border-red-500/20",
  regulatory: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  technical: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  environmental: "bg-green-500/10 text-green-400 border-green-500/20",
  resource: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
};
const STATUS_META: Record<Risk["status"], { label: string; icon: typeof CheckCircle2; cls: string }> = {
  open:       { label: "Open",       icon: AlertTriangle, cls: "bg-red-500/10 text-red-400 border-red-500/20" },
  mitigating: { label: "Mitigating", icon: Clock,         cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  accepted:   { label: "Accepted",   icon: ShieldAlert,   cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  closed:     { label: "Closed",     icon: CheckCircle2,  cls: "bg-green-500/10 text-green-400 border-green-500/20" },
};

function score(r: Risk) { return r.probability * r.impact; }
function ragClass(s: number) {
  if (s >= 15) return { bg: "bg-red-500", text: "text-red-400", label: "HIGH", border: "border-red-500/40" };
  if (s >= 5)  return { bg: "bg-yellow-500", text: "text-yellow-400", label: "MEDIUM", border: "border-yellow-500/40" };
  return { bg: "bg-green-500", text: "text-green-400", label: "LOW", border: "border-green-500/40" };
}

function cellColor(p: number, i: number) {
  const s = p * i;
  if (s >= 15) return "bg-red-500/25 border-red-500/30 hover:bg-red-500/40";
  if (s >= 5)  return "bg-yellow-500/20 border-yellow-500/30 hover:bg-yellow-500/35";
  return "bg-green-500/15 border-green-500/30 hover:bg-green-500/30";
}

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

const EMPTY_FORM: Omit<Risk, "id" | "createdAt"> = {
  title: "", category: "schedule", description: "",
  probability: 3, impact: 3, owner: "", reviewDate: "",
  status: "open", trend: "stable", mitigation: "",
};

export default function RiskRegister() {
  const [, params] = useRoute("/projects/:id/risk");
  const projectId = params?.id ?? "1";
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: risks = [], isLoading } = useQuery<Risk[]>({
    queryKey: ["risks", projectId],
    queryFn: () =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks`).then(r => r.json()),
    enabled: !!projectId,
  });

  const createRisk = useMutation({
    mutationFn: (body: object) =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["risks", projectId] });
      toast({ title: "Risk added to register" });
      setShowModal(false);
    },
  });

  const updateRisk = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["risks", projectId] });
      toast({ title: "Risk updated" });
      setShowModal(false);
    },
  });

  const deleteRisk = useMutation({
    mutationFn: (id: string) =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["risks", projectId] });
      setShowDeleteId(null);
      toast({ title: "Risk removed" });
    },
  });

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [heatFilter, setHeatFilter] = useState<{ p: number; i: number } | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"score" | "date">("score");
  const [sortAsc, setSortAsc] = useState(false);
  const [showDeleteId, setShowDeleteId] = useState<string | null>(null);

  const openAdd = () => { setForm(EMPTY_FORM); setEditingId(null); setShowModal(true); };
  const openEdit = (r: Risk) => {
    setForm({ title: r.title, category: r.category, description: r.description,
      probability: r.probability, impact: r.impact, owner: r.owner,
      reviewDate: r.reviewDate, status: r.status, trend: r.trend, mitigation: r.mitigation });
    setEditingId(r.id); setShowModal(true);
  };

  const save = () => {
    if (!form.title.trim()) return;
    if (editingId) {
      updateRisk.mutate({ id: editingId, body: form });
    } else {
      createRisk.mutate(form);
    }
  };

  const remove = (id: string) => {
    deleteRisk.mutate(id);
  };

  const filtered = useMemo(() => {
    let list = [...risks];
    if (heatFilter) list = list.filter(r => r.probability === heatFilter.p && r.impact === heatFilter.i);
    if (statusFilter !== "all") list = list.filter(r => r.status === statusFilter);
    if (catFilter !== "all") list = list.filter(r => r.category === catFilter);
    list.sort((a, b) => {
      const diff = sortBy === "score" ? score(b) - score(a) : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return sortAsc ? -diff : diff;
    });
    return list;
  }, [risks, heatFilter, statusFilter, catFilter, sortBy, sortAsc]);

  const summary = useMemo(() => ({
    total: risks.length,
    high: risks.filter(r => score(r) >= 15).length,
    medium: risks.filter(r => score(r) >= 5 && score(r) < 15).length,
    low: risks.filter(r => score(r) < 5).length,
    open: risks.filter(r => r.status === "open").length,
  }), [risks]);

  const allCategories = useMemo(() => [...new Set(risks.map(r => r.category))], [risks]);

  const risksByCell = useMemo(() => {
    const map: Record<string, Risk[]> = {};
    risks.forEach(r => {
      const k = `${r.probability}_${r.impact}`;
      if (!map[k]) map[k] = [];
      map[k].push(r);
    });
    return map;
  }, [risks]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortAsc(a => !a);
    else { setSortBy(col); setSortAsc(false); }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-16 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-sm font-mono">Loading risk register…</span>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">

      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="glass-panel p-6 rounded-2xl border border-border relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-56 h-56 bg-red-500/8 rounded-full blur-[70px]" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <ShieldAlert className="w-5 h-5 text-red-400" />
              <h1 className="text-2xl font-display font-bold text-foreground">Risk Register</h1>
              <Badge className="font-mono text-xs bg-red-500/10 text-red-400 border-red-500/20">PROJECT RISK</Badge>
            </div>
            <p className="text-sm text-muted-foreground">Probability × impact assessment · RAG status · Mitigation tracking</p>
          </div>
          <Button onClick={openAdd} className="bg-primary text-primary-foreground hover:bg-primary/90 shrink-0">
            <Plus className="w-4 h-4 mr-2" /> Add Risk
          </Button>
        </div>

        {/* Summary tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 relative z-10">
          {[
            { label: "Total Risks", value: summary.total, cls: "text-foreground" },
            { label: "High", value: summary.high, cls: "text-red-400" },
            { label: "Medium", value: summary.medium, cls: "text-yellow-400" },
            { label: "Low", value: summary.low, cls: "text-green-400" },
            { label: "Open", value: summary.open, cls: "text-orange-400" },
          ].map(tile => (
            <div key={tile.label} className="p-3 bg-background/50 rounded-xl border border-border text-center">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{tile.label}</p>
              <p className={`text-2xl font-mono font-bold ${tile.cls}`}>{tile.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Two-column layout: Heat Map + List ──────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6">

        {/* ── 5×5 Heat Map ─────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" /> Risk Matrix
            </h2>
            {heatFilter && (
              <button onClick={() => setHeatFilter(null)} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                <X className="w-3 h-3" /> Clear filter
              </button>
            )}
          </div>

          {/* X-axis label */}
          <div className="pl-8">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider text-center mb-1">Impact →</p>
            <div className="grid grid-cols-5 gap-1 mb-1">
              {[1,2,3,4,5].map(i => (
                <div key={i} className="text-[9px] text-muted-foreground text-center font-mono leading-tight">
                  {IMPACT_LABELS[i].slice(0,4)}
                </div>
              ))}
            </div>
          </div>

          {/* Grid */}
          <div className="flex gap-2">
            {/* Y-axis */}
            <div className="flex flex-col-reverse gap-1 justify-between shrink-0 w-7">
              {[1,2,3,4,5].map(p => (
                <div key={p} className="text-[9px] text-muted-foreground font-mono text-right h-12 flex items-center justify-end leading-tight">
                  {PROB_LABELS[p].slice(0,3)}
                </div>
              ))}
            </div>
            {/* Cells */}
            <div className="flex-1 grid grid-rows-5 gap-1">
              {[5,4,3,2,1].map(p => (
                <div key={p} className="grid grid-cols-5 gap-1">
                  {[1,2,3,4,5].map(i => {
                    const key = `${p}_${i}`;
                    const cellRisks = risksByCell[key] || [];
                    const isActive = heatFilter?.p === p && heatFilter?.i === i;
                    return (
                      <button
                        key={i}
                        onClick={() => setHeatFilter(isActive ? null : { p, i })}
                        className={cn(
                          "h-12 rounded-lg border transition-all relative flex items-center justify-center",
                          cellColor(p, i),
                          isActive && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                        )}
                        title={`P:${PROB_LABELS[p]} × I:${IMPACT_LABELS[i]} = Score ${p*i}${cellRisks.length > 0 ? ` · ${cellRisks.length} risk${cellRisks.length > 1 ? "s" : ""}` : ""}`}
                      >
                        {cellRisks.length > 0 && (
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="w-5 h-5 rounded-full bg-foreground/90 text-background text-[10px] font-bold flex items-center justify-center shadow-md">
                              {cellRisks.length}
                            </span>
                          </span>
                        )}
                        <span className="absolute bottom-0.5 right-1 text-[8px] font-mono opacity-40">{p*i}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Legend */}
          <div className="flex items-center gap-3 text-[10px] text-muted-foreground pt-1">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-green-500/40 border border-green-500/50" />Low (1–4)</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-yellow-500/40 border border-yellow-500/50" />Medium (5–14)</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-red-500/40 border border-red-500/50" />High (≥15)</span>
          </div>

          {/* Y-axis label */}
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider text-center">↑ Probability</p>
        </div>

        {/* ── Risk List ─────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-border/60 bg-muted/10">
            <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <select
              className="bg-background border border-border text-xs text-foreground rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="mitigating">Mitigating</option>
              <option value="accepted">Accepted</option>
              <option value="closed">Closed</option>
            </select>
            <select
              className="bg-background border border-border text-xs text-foreground rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
              value={catFilter}
              onChange={e => setCatFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              {allCategories.map(c => <option key={c} value={c}>{CAT_LABELS[c]}</option>)}
            </select>
            <button
              onClick={() => toggleSort("score")}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors ml-auto"
            >
              <ArrowUpDown className="w-3 h-3" />
              Sort by {sortBy === "score" ? (sortAsc ? "Score ↑" : "Score ↓") : "Date ↓"}
            </button>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto divide-y divide-border/40">
            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <ShieldAlert className="w-10 h-10 mb-3 opacity-30" />
                {risks.length === 0 ? (
                  <>
                    <p className="text-sm">No risks logged yet.</p>
                    <button onClick={openAdd} className="text-xs text-primary mt-2">Add the first risk</button>
                  </>
                ) : (
                  <>
                    <p className="text-sm">No risks match current filters.</p>
                    <button onClick={() => { setHeatFilter(null); setStatusFilter("all"); setCatFilter("all"); }} className="text-xs text-primary mt-2">Clear filters</button>
                  </>
                )}
              </div>
            )}
            {filtered.map(r => {
              const s = score(r);
              const rag = ragClass(s);
              const sm = STATUS_META[r.status];
              const StatusIcon = sm.icon;
              return (
                <div key={r.id} className="px-4 py-4 hover:bg-muted/10 transition-colors group">
                  <div className="flex items-start gap-3">
                    {/* Score pill */}
                    <div className={cn("shrink-0 w-10 h-10 rounded-xl flex items-center justify-center font-mono font-black text-sm border", rag.border,
                      s >= 15 ? "bg-red-500/10 text-red-400" : s >= 5 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400"
                    )}>
                      {s}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-semibold text-sm text-foreground leading-tight">{r.title}</span>
                        <Badge className={cn("text-[9px] font-mono border shrink-0", rag.border,
                          s >= 15 ? "bg-red-500/10 text-red-400" : s >= 5 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400"
                        )}>
                          {rag.label}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <Badge className={cn("text-[9px] font-mono border", CAT_COLORS[r.category])}>{CAT_LABELS[r.category]}</Badge>
                        <Badge className={cn("text-[9px] font-mono border flex items-center gap-1", sm.cls)}>
                          <StatusIcon className="w-2.5 h-2.5" /> {sm.label}
                        </Badge>
                        <span className="text-[10px] font-mono text-muted-foreground">
                          P{r.probability} × I{r.impact}
                        </span>
                        {r.trend === "improving" && <TrendingDown className="w-3 h-3 text-green-400" aria-label="Trend: Improving" />}
                        {r.trend === "worsening" && <TrendingUp className="w-3 h-3 text-red-400" aria-label="Trend: Worsening" />}
                        {r.trend === "stable" && <Minus className="w-3 h-3 text-muted-foreground" aria-label="Trend: Stable" />}
                        {r.owner && <span className="text-[10px] text-muted-foreground">Owner: {r.owner}</span>}
                        {r.reviewDate && <span className="text-[10px] text-muted-foreground">Review: {new Date(r.reviewDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })}</span>}
                      </div>
                      {r.description && <p className="text-xs text-muted-foreground leading-relaxed mb-1.5 line-clamp-2">{r.description}</p>}
                      {r.mitigation && (
                        <div className="text-xs text-muted-foreground bg-background/50 rounded-lg px-3 py-2 border border-border/40">
                          <span className="text-primary font-mono text-[9px] uppercase tracking-wider mr-1.5">Mitigation:</span>
                          <span className="line-clamp-2">{r.mitigation}</span>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setShowDeleteId(r.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filtered.length > 0 && (
            <div className="px-4 py-2 border-t border-border/40 bg-muted/5 text-[10px] font-mono text-muted-foreground">
              {filtered.length} of {risks.length} risks
            </div>
          )}
        </div>
      </div>

      <AIInsightPanel projectId={projectId!} page="risk" />

      {/* ── Add / Edit Modal ─────────────────────────────────────────── */}
      <Dialog open={showModal} onOpenChange={v => { if (!v) setShowModal(false); }}>
        <DialogContent className="bg-card border-border max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-400" />
              {editingId ? "Edit Risk" : "Add Risk"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Risk Title *</Label>
              <Input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Characterization Uncertainty — C-14 in concrete" className="bg-background/50" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Category</Label>
                <Select value={form.category} onValueChange={v => setForm(p => ({ ...p, category: v as Risk["category"] }))}>
                  <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(CAT_LABELS) as Risk["category"][]).map(c => (
                      <SelectItem key={c} value={c}>{CAT_LABELS[c]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Status</Label>
                <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v as Risk["status"] }))}>
                  <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="mitigating">Mitigating</SelectItem>
                    <SelectItem value="accepted">Accepted</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                  Probability (1–5) — <span className="text-primary">{PROB_LABELS[form.probability]}</span>
                </Label>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(v => (
                    <button key={v} onClick={() => setForm(p => ({ ...p, probability: v as ProbabilityLevel }))}
                      className={cn("flex-1 h-9 rounded-lg text-sm font-mono font-bold border transition-all",
                        form.probability === v ? "bg-primary text-primary-foreground border-primary" : "bg-background/50 border-border text-muted-foreground hover:border-primary/50"
                      )}>{v}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                  Impact (1–5) — <span className="text-primary">{IMPACT_LABELS[form.impact]}</span>
                </Label>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(v => (
                    <button key={v} onClick={() => setForm(p => ({ ...p, impact: v as ImpactLevel }))}
                      className={cn("flex-1 h-9 rounded-lg text-sm font-mono font-bold border transition-all",
                        form.impact === v ? "bg-primary text-primary-foreground border-primary" : "bg-background/50 border-border text-muted-foreground hover:border-primary/50"
                      )}>{v}</button>
                  ))}
                </div>
              </div>
            </div>
            {/* Score preview */}
            <div className={cn("flex items-center gap-3 p-3 rounded-xl border", ragClass(form.probability * form.impact).border,
              form.probability * form.impact >= 15 ? "bg-red-500/5" : form.probability * form.impact >= 5 ? "bg-yellow-500/5" : "bg-green-500/5"
            )}>
              <span className="text-xs font-mono text-muted-foreground">Risk Score:</span>
              <span className={cn("text-2xl font-black font-mono", ragClass(form.probability * form.impact).text)}>{form.probability * form.impact}</span>
              <Badge className={cn("text-[9px] font-mono border", ragClass(form.probability * form.impact).border,
                form.probability * form.impact >= 15 ? "bg-red-500/10 text-red-400" : form.probability * form.impact >= 5 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400"
              )}>{ragClass(form.probability * form.impact).label}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Risk Owner</Label>
                <Input value={form.owner} onChange={e => setForm(p => ({ ...p, owner: e.target.value }))} placeholder="e.g. Rad Eng Lead" className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Review Date</Label>
                <Input type="date" value={form.reviewDate} onChange={e => setForm(p => ({ ...p, reviewDate: e.target.value }))} className="bg-background/50" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Trend</Label>
              <div className="flex gap-2">
                {(["improving","stable","worsening"] as Risk["trend"][]).map(t => (
                  <button key={t} onClick={() => setForm(p => ({ ...p, trend: t }))}
                    className={cn("flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-mono border transition-all capitalize",
                      form.trend === t ? "bg-primary text-primary-foreground border-primary" : "bg-background/50 border-border text-muted-foreground hover:border-primary/50"
                    )}>
                    {t === "improving" ? <TrendingDown className="w-3.5 h-3.5" /> : t === "worsening" ? <TrendingUp className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Description</Label>
              <textarea
                className="w-full min-h-[72px] rounded-lg bg-background/50 border border-border text-sm text-foreground px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground"
                placeholder="Describe the risk event and its potential cause..."
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Mitigation Plan</Label>
              <textarea
                className="w-full min-h-[80px] rounded-lg bg-background/50 border border-border text-sm text-foreground px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground"
                placeholder="How is this risk being managed or reduced?"
                value={form.mitigation}
                onChange={e => setForm(p => ({ ...p, mitigation: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowModal(false)} className="border-border text-xs">Cancel</Button>
            <Button
              onClick={save}
              disabled={!form.title.trim() || createRisk.isPending || updateRisk.isPending}
              className="bg-primary text-primary-foreground text-xs"
            >
              {(createRisk.isPending || updateRisk.isPending) && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              {editingId ? "Save Changes" : "Add Risk"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete confirm ───────────────────────────────────────────── */}
      <Dialog open={!!showDeleteId} onOpenChange={v => { if (!v) setShowDeleteId(null); }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-xl text-destructive">
              <Trash2 className="w-5 h-5" /> Remove Risk
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-3">
            Remove this risk from the register? This cannot be undone.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowDeleteId(null)} className="border-border text-xs">Cancel</Button>
            <Button onClick={() => showDeleteId && remove(showDeleteId)} className="bg-destructive text-destructive-foreground text-xs">
              Remove Risk
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AIInsightPanel projectId={projectId!} page="risk" />
    </div>
  );
}
