import { useState, useMemo } from "react";
import { useRoute, Link } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  TrendingUp, TrendingDown, Minus, Plus, Trash2, Edit2, X, CheckCircle2,
  Clock, AlertTriangle, BarChart3, DollarSign, Calendar, ChevronDown,
  FileText, AlertCircle, Loader2, Info,
} from "lucide-react";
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
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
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

type BoqItem  = { id: number; plannedQuantity: number; unitRate: number | null; completionPct: number; description: string };
type Snapshot = { id: number; periodLabel: string; periodDate: string; plannedPct: number; earnedPct: number; actualCost: number; notes: string };
type ChangeItem = {
  id: number; changeRef: string; title: string; description: string; requestedBy: string;
  status: string; costImpact: number | null; scheduleImpactDays: number | null;
  dateSubmitted: string; dateDecided: string | null; notes: string;
};

const EMPTY_SNAP = { periodLabel: "", periodDate: new Date().toISOString().slice(0, 10), plannedPct: "", earnedPct: "", actualCost: "", notes: "" };
const EMPTY_CHANGE = { changeRef: "", title: "", description: "", requestedBy: "", status: "pending", costImpact: "", scheduleImpactDays: "", dateSubmitted: new Date().toISOString().slice(0, 10), dateDecided: "", notes: "" };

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
  const [activeTab, setActiveTab] = useState<"evm" | "changes">("evm");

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
  const eac  = cpi && cpi > 0 ? bac / cpi : null;
  const etc  = eac != null && ac != null ? eac - ac : null;
  const vac  = eac != null ? bac - eac : null;
  const tcpi = (bac > 0 && ac != null && ev != null)
    ? (bac - ev) / (bac - ac) : null;

  const chartData = snaps.map(s => ({
    label: s.periodLabel,
    PV: bac > 0 ? Number(((s.plannedPct / 100) * bac).toFixed(0)) : 0,
    EV: bac > 0 ? Number(((s.earnedPct  / 100) * bac).toFixed(0)) : 0,
    AC: Number(s.actualCost.toFixed(0)),
  }));

  const approvedCostImpact = changes
    .filter(c => c.status === "approved" && c.costImpact != null)
    .reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const pendingCostImpact = changes
    .filter(c => c.status === "pending" && c.costImpact != null)
    .reduce((s, c) => s + (c.costImpact ?? 0), 0);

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
      periodLabel: snapForm.periodLabel,
      periodDate: snapForm.periodDate,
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
        changeRef: changeForm.changeRef,
        title: changeForm.title,
        description: changeForm.description,
        requestedBy: changeForm.requestedBy,
        status: changeForm.status,
        costImpact: changeForm.costImpact !== "" ? Number(changeForm.costImpact) : null,
        scheduleImpactDays: changeForm.scheduleImpactDays !== "" ? Number(changeForm.scheduleImpactDays) : null,
        dateSubmitted: changeForm.dateSubmitted,
        dateDecided: changeForm.dateDecided || null,
        notes: changeForm.notes,
      },
    });
  };

  const kpis = [
    { label: "BAC", value: fmt$(bac || null), desc: "Budget at Completion", icon: DollarSign, cls: "text-primary" },
    { label: "EV", value: fmt$(ev || null), desc: "Earned Value (BCWP)", icon: TrendingUp, cls: "text-teal-400" },
    { label: "PV", value: fmt$(pv), desc: "Planned Value (BCWS)", icon: BarChart3, cls: "text-blue-400" },
    { label: "AC", value: fmt$(ac), desc: "Actual Cost (ACWP)", icon: DollarSign, cls: "text-violet-400" },
  ];

  type EvmIndex = { label: string; value: number | null; formatted?: string; desc: string; note: string; cls?: string };
  const evmIndices: EvmIndex[] = [
    { label: "SPI",  value: spi,  desc: "Schedule Performance Index", note: spi  != null ? (spi  >= 1 ? "Ahead / On Schedule" : "Behind Schedule") : "Needs PV data" },
    { label: "CPI",  value: cpi,  desc: "Cost Performance Index",     note: cpi  != null ? (cpi  >= 1 ? "Under / On Budget"   : "Over Budget")     : "Needs AC data" },
    { label: "EAC",  value: null, formatted: fmt$(eac), desc: "Estimate at Completion",    note: eac  != null ? `ETC: ${fmt$(etc)}`                            : "Needs CPI",  cls: "text-orange-400" },
    { label: "TCPI", value: tcpi, desc: "To-Complete Perf. Index",    note: tcpi != null ? (tcpi <= 1 ? "Achievable" : "Aggressive recovery needed") : "Needs data" },
  ];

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
            Project Controls <span className="text-primary">—</span> EVM
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Earned Value, S-Curve, and Change Control Register
          </p>
        </div>
        <Link href="/program" className="text-xs text-primary hover:underline flex items-center gap-1">
          <BarChart3 className="w-3 h-3" /> Program Dashboard
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border pb-0">
        {([["evm", "EVM Dashboard"], ["changes", "Change Control Register"]] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setActiveTab(k)}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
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

      {/* ─── EVM TAB ──────────────────────────────────────────────────────── */}
      {activeTab === "evm" && (
        <div className="space-y-6">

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
                <div className={cn("text-[10px] mt-1 font-mono", k.value !== undefined ? spiCpiColor(k.value) : "text-orange-400/70")}>{k.note}</div>
              </div>
            ))}
          </div>

          {/* Variances */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {[
              { label: "Schedule Variance (SV)", value: sv,  desc: "EV − PV",   unit: "$" },
              { label: "Cost Variance (CV)",      value: cv,  desc: "EV − AC",   unit: "$" },
              { label: "Var. at Completion (VAC)", value: vac, desc: "BAC − EAC", unit: "$" },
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

          {/* S-Curve Chart */}
          {chartData.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" /> S-Curve — PV / EV / AC Over Time
              </h3>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={v => "$" + (v / 1000).toFixed(0) + "k"} />
                  <Tooltip formatter={(v: number) => fmt$(v)} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }} />
                  <Legend />
                  <Line type="monotone" dataKey="PV" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="EV" stroke="#00ffc8" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="AC" stroke="#a78bfa" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 3" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Period Snapshot table */}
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
                      <th className="text-right pr-4">AC</th>
                      <th className="text-right pr-4">SPI</th>
                      <th className="text-right pr-4">CPI</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {snaps.map(s => {
                      const spv = bac > 0 ? (s.plannedPct / 100) * bac : null;
                      const sev = bac > 0 ? (s.earnedPct  / 100) * bac : null;
                      const sspi = spv && spv > 0 && sev != null ? sev / spv : null;
                      const scpi = s.actualCost > 0 && sev != null ? sev / s.actualCost : null;
                      return (
                        <tr key={s.id} className="hover:bg-muted/10">
                          <td className="py-2 pr-4 font-medium">{s.periodLabel}</td>
                          <td className="text-right pr-4 text-muted-foreground font-mono text-xs">{s.periodDate}</td>
                          <td className="text-right pr-4 font-mono">{fmtPct(s.plannedPct)}</td>
                          <td className="text-right pr-4 font-mono">{fmtPct(s.earnedPct)}</td>
                          <td className="text-right pr-4 font-mono">{fmt$(s.actualCost)}</td>
                          <td className={cn("text-right pr-4 font-mono font-bold", spiCpiColor(sspi))}>{fmtIdx(sspi)}</td>
                          <td className={cn("text-right pr-4 font-mono font-bold", spiCpiColor(scpi))}>{fmtIdx(scpi)}</td>
                          <td>
                            <button onClick={() => deleteSnapMut.mutate(s.id)} className="p-1 hover:text-red-400 text-muted-foreground transition-colors">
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

            {bac === 0 && (
              <div className="mt-3 flex items-start gap-2 bg-yellow-500/5 border border-yellow-500/20 rounded-lg p-3 text-xs text-yellow-400">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                BOQ items have no unit rates set — BAC is $0. Add unit rates to your Bill of Quantities for full EVM calculations.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── CHANGE CONTROL TAB ──────────────────────────────────────────── */}
      {activeTab === "changes" && (
        <div className="space-y-5">

          {/* Summary row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Changes",    value: changes.length,                          cls: "text-foreground" },
              { label: "Pending",          value: changes.filter(c => c.status === "pending").length,    cls: "text-yellow-400" },
              { label: "Approved ΔCost",   value: fmt$(approvedCostImpact || null),         cls: approvedCostImpact >= 0 ? "text-green-400" : "text-red-400" },
              { label: "Pending ΔCost",    value: fmt$(pendingCostImpact || null),           cls: "text-yellow-400" },
            ].map(k => (
              <div key={k.label} className="bg-card border border-border rounded-xl p-4">
                <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</div>
                <div className={cn("text-xl font-bold font-mono", k.cls)}>{k.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" /> Change Control Register
              </h3>
              <Button size="sm" onClick={() => { setEditingChange(null); setChangeForm({ ...EMPTY_CHANGE }); setShowChangeForm(true); }} className="bg-primary text-background">
                <Plus className="w-3.5 h-3.5 mr-1" /> Log Change
              </Button>
            </div>

            {changes.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">
                No change notices logged. Use the button above to log your first PCO or CCN.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground font-mono uppercase">
                      <th className="text-left py-2 pr-3">Ref</th>
                      <th className="text-left pr-3">Title</th>
                      <th className="text-left pr-3">Requested By</th>
                      <th className="text-left pr-3">Status</th>
                      <th className="text-right pr-3">ΔCost</th>
                      <th className="text-right pr-3">ΔDays</th>
                      <th className="text-right pr-3">Submitted</th>
                      <th className="w-16"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {changes.map(c => {
                      const sm = STATUS_META[c.status as ChangeStatus] ?? STATUS_META.pending;
                      return (
                        <tr key={c.id} className="hover:bg-muted/10">
                          <td className="py-2.5 pr-3 font-mono text-xs text-primary">{c.changeRef}</td>
                          <td className="pr-3 font-medium max-w-[180px] truncate" title={c.title}>{c.title}</td>
                          <td className="pr-3 text-muted-foreground text-xs">{c.requestedBy || "—"}</td>
                          <td className="pr-3">
                            <Badge className={cn("text-[10px] border", sm.cls)}>{sm.label}</Badge>
                          </td>
                          <td className={cn("text-right pr-3 font-mono text-xs", c.costImpact == null ? "text-muted-foreground" : c.costImpact >= 0 ? "text-green-400" : "text-red-400")}>
                            {c.costImpact == null ? "—" : (c.costImpact >= 0 ? "+" : "") + fmt$(c.costImpact)}
                          </td>
                          <td className={cn("text-right pr-3 font-mono text-xs", c.scheduleImpactDays == null ? "text-muted-foreground" : c.scheduleImpactDays > 0 ? "text-red-400" : "text-green-400")}>
                            {c.scheduleImpactDays == null ? "—" : (c.scheduleImpactDays > 0 ? "+" : "") + c.scheduleImpactDays + "d"}
                          </td>
                          <td className="text-right pr-3 text-xs text-muted-foreground">{c.dateSubmitted}</td>
                          <td className="flex gap-1 justify-end py-2.5">
                            <button onClick={() => openEditChange(c)} className="p-1 hover:text-primary text-muted-foreground transition-colors"><Edit2 className="w-3.5 h-3.5" /></button>
                            <button onClick={() => deleteChangeMut.mutate(c.id)} className="p-1 hover:text-red-400 text-muted-foreground transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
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

      <AIInsightPanel projectId={projectId!} page="controls" />

      {/* Change Log Dialog */}
      <Dialog open={showChangeForm} onOpenChange={v => { setShowChangeForm(v); if (!v) { setEditingChange(null); setChangeForm({ ...EMPTY_CHANGE }); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingChange ? "Edit Change Notice" : "Log Change Notice"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div>
              <Label className="text-xs">Change Ref (CCN / PCO)</Label>
              <Input placeholder="CCN-001" value={changeForm.changeRef} onChange={e => setChangeForm(f => ({ ...f, changeRef: e.target.value }))} className="mt-1 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Requested By</Label>
              <Input placeholder="Contractor / Owner name" value={changeForm.requestedBy} onChange={e => setChangeForm(f => ({ ...f, requestedBy: e.target.value }))} className="mt-1" />
            </div>
            <div className="col-span-full">
              <Label className="text-xs">Title</Label>
              <Input placeholder="Brief description of the change" value={changeForm.title} onChange={e => setChangeForm(f => ({ ...f, title: e.target.value }))} className="mt-1" />
            </div>
            <div className="col-span-full">
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} placeholder="Scope of the change, reason, affected work packages…" value={changeForm.description} onChange={e => setChangeForm(f => ({ ...f, description: e.target.value }))} className="mt-1 text-sm" />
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
            <div>
              <Label className="text-xs">Date Decided</Label>
              <Input type="date" value={changeForm.dateDecided} onChange={e => setChangeForm(f => ({ ...f, dateDecided: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Cost Impact ($)</Label>
              <Input type="number" step={100} placeholder="+5000 or -2000" value={changeForm.costImpact} onChange={e => setChangeForm(f => ({ ...f, costImpact: e.target.value }))} className="mt-1 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Schedule Impact (days)</Label>
              <Input type="number" step={1} placeholder="+7 or -3" value={changeForm.scheduleImpactDays} onChange={e => setChangeForm(f => ({ ...f, scheduleImpactDays: e.target.value }))} className="mt-1 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Date Submitted</Label>
              <Input type="date" value={changeForm.dateSubmitted} onChange={e => setChangeForm(f => ({ ...f, dateSubmitted: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Notes</Label>
              <Input placeholder="Reference, contract clause, etc." value={changeForm.notes} onChange={e => setChangeForm(f => ({ ...f, notes: e.target.value }))} className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowChangeForm(false)}>Cancel</Button>
            <Button onClick={submitChange} disabled={upsertChangeMut.isPending} className="bg-primary text-background">
              {upsertChangeMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : editingChange ? "Update Change" : "Log Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
