import { useState, useMemo } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { RegContextPanel } from "@/components/RegContextPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BarChart2, Plus, Trash2, Loader2, TrendingUp, TrendingDown, Minus, Info, Cog, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

const SHIFTS = ["Day", "Evening", "Night", "All-Day"];

interface OeeRecord {
  id: number; projectId: number; lineName: string; recordDate: string; shift: string;
  plannedTimeMin: number; availabilityPct: number; performancePct: number; qualityPct: number;
  oeePct: number; goodParts: number | null; rejectParts: number | null; notes: string; createdAt: string;
}

const EMPTY = {
  lineName: "", recordDate: "", shift: "Day", plannedTimeMin: "",
  availabilityPct: "", performancePct: "", qualityPct: "", oeePct: "",
  goodParts: "", rejectParts: "", notes: "",
};

function oeeColor(pct: number) {
  if (pct >= 85) return "text-primary";
  if (pct >= 65) return "text-yellow-400";
  return "text-red-400";
}

function OeeGauge({ value, label }: { value: number; label: string }) {
  const clamp = Math.min(100, Math.max(0, value));
  const color = value >= 85 ? "#00ffc8" : value >= 65 ? "#facc15" : "#f87171";
  const cx = 50, cy = 50, r = 38;
  const circ = 2 * Math.PI * r;
  const half = circ / 2;
  const dash = (clamp / 100) * half;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 100 60" className="w-28 h-20">
        <path d={`M${cx - r},${cy} A${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke="#1e2536" strokeWidth="10" />
        <path d={`M${cx - r},${cy} A${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke={color}
          strokeWidth="10" strokeDasharray={`${dash} ${half}`} strokeLinecap="round" style={{ transition: "stroke-dasharray 0.5s" }} />
        <text x={cx} y={cy - 4} textAnchor="middle" fill={color} fontSize="14" fontWeight="bold" fontFamily="monospace">
          {value.toFixed(1)}%
        </text>
      </svg>
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider -mt-1">{label}</p>
    </div>
  );
}

export default function OeeDashboard() {
  const [, params] = useRoute("/projects/:id/oee-dashboard");
  const projectId = params?.id;
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [autoCalc, setAutoCalc] = useState(true);
  const [form, setForm] = useState({ ...EMPTY });

  const { data: records = [], isLoading } = useQuery<OeeRecord[]>({
    queryKey: ["oee-records", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/oee-records`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: (body: typeof EMPTY) => {
      // Sweep 21 BATCH 5 future-sweep item #3: strip the now-server-derived
      // `oeePct` field from the request body. The server computes the OEE
      // composite from availabilityPct × performancePct × qualityPct and
      // ignores any client-supplied `oeePct`. The local form still carries
      // `oeePct` for the live preview field (auto-calc readout in the form
      // input at L220) — we just don't transmit it.
      const { oeePct: _drop, ...sanitized } = body;
      return fetch(`${API_BASE}/api/projects/${projectId}/oee-records`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(sanitized),
      }).then(r => r.json());
    },
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["oee-records", projectId] });
        toast({ title: "Record saved" });
        setShowForm(false); setForm({ ...EMPTY });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/oee-records/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["oee-records", projectId] }); toast({ title: "Record deleted" }); },
  });

  const f = (k: keyof typeof EMPTY, v: string) => {
    const next = { ...form, [k]: v };
    if (autoCalc && ["availabilityPct", "performancePct", "qualityPct"].includes(k)) {
      const a = parseFloat(next.availabilityPct) / 100 || 0;
      const p = parseFloat(next.performancePct) / 100 || 0;
      const q = parseFloat(next.qualityPct) / 100 || 0;
      next.oeePct = (a * p * q * 100).toFixed(2);
    }
    setForm(next);
  };

  const avg = useMemo(() => {
    if (!records.length) return null;
    const n = records.length;
    return {
      oee: records.reduce((s, r) => s + r.oeePct, 0) / n,
      av:  records.reduce((s, r) => s + r.availabilityPct, 0) / n,
      pe:  records.reduce((s, r) => s + r.performancePct, 0) / n,
      qu:  records.reduce((s, r) => s + r.qualityPct, 0) / n,
    };
  }, [records]);

  const lines = useMemo(() => Array.from(new Set(records.map(r => r.lineName))), [records]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.lineName || !form.recordDate || !form.plannedTimeMin) {
      toast({ title: "Line name, date, and planned time required", variant: "destructive" }); return;
    }
    addMut.mutate(form);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <BarChart2 className="w-6 h-6 text-primary" /> OEE Production Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Overall Equipment Effectiveness — availability, performance & quality tracking</p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-black hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> Log Shift
        </Button>
      </div>

      {/* Context banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            OEE = Availability × Performance × Quality — the industry metric for how effectively your equipment is doing useful work. World-class is ≥ 85%; most D&amp;D sites run 55–75% due to unplanned downtime and rework. This dashboard applies that metric to any repetitive process on site: debris packaging lines, waste drum processing stations, HEPA decontamination runs, or concrete demolition cycles. <strong className="text-foreground font-medium">Availability</strong> drops when motors in the Asset Register go to <span className="font-mono text-xs text-red-400">failed</span> or <span className="font-mono text-xs text-yellow-400">maintenance</span>. <strong className="text-foreground font-medium">Performance</strong> drops when control loops in the Loop Log are <span className="font-mono text-xs text-yellow-400">detuned</span>. The OEE Dashboard is where those equipment signals become a cost-and-schedule number you can show a client or NRC project manager.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Data pipeline:</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Cog className="w-3 h-3" /> Motor Assets
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Activity className="w-3 h-3" /> Loop Log
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-primary/10 text-primary border border-primary/25 rounded px-2 py-0.5">
              <BarChart2 className="w-3 h-3" /> OEE Dashboard
            </span>
          </div>
        </div>
      </div>

      {/* Average KPI gauges */}
      {avg && (
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-4">
            Rolling Average — {records.length} records · {lines.length} line{lines.length !== 1 ? "s" : ""}
          </p>
          <div className="flex flex-wrap justify-around gap-4">
            <OeeGauge value={avg.oee} label="OEE" />
            <OeeGauge value={avg.av}  label="Availability" />
            <OeeGauge value={avg.pe}  label="Performance" />
            <OeeGauge value={avg.qu}  label="Quality" />
          </div>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">New Shift Record</h2>
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input type="checkbox" checked={autoCalc} onChange={e => setAutoCalc(e.target.checked)} className="accent-primary" />
              Auto-calculate OEE
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Line / Cell Name *</Label>
              <Input value={form.lineName} onChange={e => f("lineName", e.target.value)} placeholder="Line 1" className="bg-background border-border text-sm" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Date *</Label>
              <Input type="date" value={form.recordDate} onChange={e => f("recordDate", e.target.value)} className="bg-background border-border text-sm" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Shift</Label>
              <select value={form.shift} onChange={e => f("shift", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {SHIFTS.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Planned Time (min) *</Label>
              <Input value={form.plannedTimeMin} onChange={e => f("plannedTimeMin", e.target.value)} placeholder="480" className="bg-background border-border text-sm" />
            </div>
            {([["availabilityPct", "Availability %", "95"], ["performancePct", "Performance %", "88"], ["qualityPct", "Quality %", "99"]] as [keyof typeof EMPTY, string, string][]).map(([k, label, ph]) => (
              <div key={k}>
                <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
                <Input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={ph} className="bg-background border-border text-sm" />
              </div>
            ))}
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">
                OEE % {autoCalc && <span className="text-primary">(auto)</span>}
              </Label>
              <Input value={form.oeePct} onChange={e => f("oeePct", e.target.value)} readOnly={autoCalc}
                placeholder="83.6" className={cn("bg-background border-border text-sm", autoCalc && "text-primary font-bold")} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Good Parts</Label>
              <Input value={form.goodParts} onChange={e => f("goodParts", e.target.value)} placeholder="1240" className="bg-background border-border text-sm" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Reject Parts</Label>
              <Input value={form.rejectParts} onChange={e => f("rejectParts", e.target.value)} placeholder="12" className="bg-background border-border text-sm" />
            </div>
            <div className="col-span-2 md:col-span-4">
              <Label className="text-xs text-muted-foreground mb-1 block">Notes</Label>
              <Input value={form.notes} onChange={e => f("notes", e.target.value)} placeholder="Downtime events, changeovers, quality holds…" className="bg-background border-border text-sm" />
            </div>
          </div>
          <div className="flex gap-3">
            <Button type="submit" disabled={addMut.isPending} className="bg-primary text-black hover:bg-primary/90 gap-2">
              {addMut.isPending && <Loader2 className="w-3 h-3 animate-spin" />} Save Record
            </Button>
            <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }}>Cancel</Button>
          </div>
        </form>
      )}

      {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
      {!isLoading && records.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <BarChart2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-mono text-sm">No OEE records yet — log your first production shift.</p>
        </div>
      )}

      {records.length > 0 && (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/20">
                  {["Date", "Line", "Shift", "Avail %", "Perf %", "Qual %", "OEE %", "Good", "Rejects", ""].map(h => (
                    <th key={h} className="px-4 py-2.5 text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {records.map(r => (
                  <tr key={r.id} className="hover:bg-muted/10 transition-colors">
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{r.recordDate}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-bold text-foreground">{r.lineName}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground">{r.shift}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground text-right">{r.availabilityPct.toFixed(1)}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground text-right">{r.performancePct.toFixed(1)}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground text-right">{r.qualityPct.toFixed(1)}</td>
                    <td className={cn("px-4 py-2.5 text-xs font-bold text-right", oeeColor(r.oeePct))}>{r.oeePct.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground text-right">{r.goodParts ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground text-right">{r.rejectParts ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <Button variant="ghost" size="icon" onClick={() => deleteMut.mutate(r.id)}
                        className="w-7 h-7 text-red-400 hover:text-red-300 hover:bg-red-500/10">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AIInsightPanel projectId={projectId!} page="oee" />

      <RegContextPanel pageContext="oee" title="DOE Maintenance & Operations Regs" />
    </div>
  );
}
