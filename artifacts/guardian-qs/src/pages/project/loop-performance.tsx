import { useState } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, Plus, Trash2, Loader2, ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Clock, Info, Cog, BarChart2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

const TUNING_METHODS = ["Manual", "Ziegler-Nichols", "Cohen-Coon", "IMC", "SIMC", "Lambda", "Auto-Tune", "Model-Based"];
const CONTROLLER_TYPES = ["PID", "PI", "PD", "P-only", "Cascade", "Feedforward", "Ratio", "Override"];
const STATUSES = ["active", "detuned", "bypassed", "failed", "tuning"];

const STATUS_CONFIG: Record<string, { color: string; icon: React.ElementType }> = {
  active:    { color: "bg-primary/10 text-primary border-primary/20", icon: CheckCircle2 },
  detuned:   { color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20", icon: AlertTriangle },
  bypassed:  { color: "bg-orange-500/10 text-orange-400 border-orange-500/20", icon: AlertTriangle },
  failed:    { color: "bg-red-500/10 text-red-400 border-red-500/20", icon: AlertTriangle },
  tuning:    { color: "bg-sky-500/10 text-sky-400 border-sky-500/20", icon: Clock },
};

interface LoopEntry {
  id: number; projectId: number; loopTag: string; controllerType: string;
  kp: number; ki: number; kd: number; overshootPct: number | null;
  settleTimeSec: number | null; setpoint: number | null; processVar: number | null;
  tuningMethod: string; status: string; notes: string; tuneDate: string; createdAt: string;
}

const EMPTY = {
  loopTag: "", controllerType: "PID", kp: "", ki: "", kd: "",
  overshootPct: "", settleTimeSec: "", setpoint: "", processVar: "",
  tuningMethod: "Manual", status: "active", notes: "", tuneDate: "",
};

export default function LoopPerformance() {
  const [, params] = useRoute("/projects/:id/loop-performance");
  const projectId = params?.id;
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY });

  const { data: loops = [], isLoading } = useQuery<LoopEntry[]>({
    queryKey: ["loop-performance", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/loop-performance`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: (body: typeof EMPTY) =>
      fetch(`${API_BASE}/api/projects/${projectId}/loop-performance`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["loop-performance", projectId] });
        toast({ title: "Loop record saved" });
        setShowForm(false); setForm({ ...EMPTY });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/loop-performance/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["loop-performance", projectId] }); toast({ title: "Record deleted" }); },
  });

  const f = (k: keyof typeof EMPTY, v: string) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" /> Control Loop Performance Log
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track PID tuning history, overshoot, settle times and loop status</p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-black hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> Log Loop
        </Button>
      </div>

      {/* Context banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            A timestamped engineering record for every PID, PI, cascade, and feedforward control loop on site — gains (Kp, Ki, Kd), tuning method, overshoot %, and settle time per loop tag. During active D&amp;D operations, detuned or bypassed control loops are a direct pathway to process upsets that can trigger ALARA violations or contamination spread events. Loops logged here with status <span className="font-mono text-xs text-yellow-400">detuned</span> or <span className="font-mono text-xs text-red-400">failed</span> surface automatically as risk flags in your Risk Register and in Kojie AI analysis — linking control loop health directly to your project's regulatory standing.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Data pipeline:</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Cog className="w-3 h-3" /> Motor Assets
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-primary/10 text-primary border border-primary/25 rounded px-2 py-0.5">
              <Activity className="w-3 h-3" /> Loop Log
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <BarChart2 className="w-3 h-3" /> OEE Dashboard
            </span>
          </div>
        </div>
      </div>

      {showForm && (
        <form onSubmit={e => { e.preventDefault(); if (!form.loopTag) { toast({ title: "Loop tag required", variant: "destructive" }); return; } addMut.mutate(form); }}
          className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">New Loop Record</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Loop Tag *</Label>
              <Input value={form.loopTag} onChange={e => f("loopTag", e.target.value)} placeholder="TIC-101" className="bg-background border-border text-sm" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Controller Type</Label>
              <select value={form.controllerType} onChange={e => f("controllerType", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {CONTROLLER_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Tuning Method</Label>
              <select value={form.tuningMethod} onChange={e => f("tuningMethod", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {TUNING_METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
              <select value={form.status} onChange={e => f("status", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {STATUSES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            {([["kp", "Kp (Gain)", "1.2"], ["ki", "Ki (Integral)", "0.5"], ["kd", "Kd (Derivative)", "0.1"], ["setpoint", "Setpoint", "75.0"], ["processVar", "Process Var", "74.8"], ["overshootPct", "Overshoot %", "5"], ["settleTimeSec", "Settle Time (s)", "30"], ["tuneDate", "Tune Date", "2025-01-15"]] as [keyof typeof EMPTY, string, string][]).map(([k, label, ph]) => (
              <div key={k}>
                <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
                <Input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={ph}
                  type={k === "tuneDate" ? "date" : "text"} className="bg-background border-border text-sm" />
              </div>
            ))}
            <div className="col-span-2 md:col-span-4">
              <Label className="text-xs text-muted-foreground mb-1 block">Notes</Label>
              <textarea value={form.notes} onChange={e => f("notes", e.target.value)} rows={2}
                className="w-full rounded-md border border-border bg-background text-foreground text-sm px-3 py-2 resize-none"
                placeholder="Observations, process upsets, recommended next steps…" />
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
      {!isLoading && loops.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Activity className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-mono text-sm">No loop records yet — start tracking your control loops.</p>
        </div>
      )}

      <div className="space-y-2">
        {loops.map(loop => {
          const isOpen = expanded === loop.id;
          const cfg = STATUS_CONFIG[loop.status] ?? STATUS_CONFIG.active;
          const StatusIcon = cfg.icon;
          return (
            <div key={loop.id} className="bg-card border border-border rounded-xl overflow-hidden">
              <button className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/20 transition-colors text-left"
                onClick={() => setExpanded(isOpen ? null : loop.id)}>
                <div className="flex items-center gap-3">
                  <Activity className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-mono font-bold text-foreground text-sm">{loop.loopTag}</span>
                  <Badge className={cn("text-[10px] border", cfg.color)}>
                    <StatusIcon className="w-3 h-3 mr-1" />{loop.status}
                  </Badge>
                  <span className="text-muted-foreground text-xs hidden sm:block">{loop.controllerType} · {loop.tuningMethod}</span>
                  <span className="text-muted-foreground text-xs hidden md:block">Kp={loop.kp} Ki={loop.ki} Kd={loop.kd}</span>
                </div>
                <div className="flex items-center gap-2">
                  {loop.tuneDate && <span className="text-[10px] font-mono text-muted-foreground">{loop.tuneDate}</span>}
                  {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-border px-5 py-4 space-y-4">
                  <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm md:grid-cols-4">
                    {[
                      ["Controller", loop.controllerType], ["Tuning Method", loop.tuningMethod],
                      ["Kp", loop.kp], ["Ki", loop.ki], ["Kd", loop.kd],
                      ["Setpoint", loop.setpoint ?? "—"], ["Process Var", loop.processVar ?? "—"],
                      ["Overshoot", loop.overshootPct != null ? `${loop.overshootPct}%` : "—"],
                      ["Settle Time", loop.settleTimeSec != null ? `${loop.settleTimeSec}s` : "—"],
                      ["Tune Date", loop.tuneDate || "—"],
                    ].map(([label, value]) => (
                      <div key={String(label)}>
                        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
                        <p className="font-medium text-foreground">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                  {loop.notes && <p className="text-sm text-muted-foreground border-t border-border/40 pt-3">{loop.notes}</p>}
                  <div className="flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => deleteMut.mutate(loop.id)}
                      disabled={deleteMut.isPending} className="text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-1.5">
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <AIInsightPanel projectId={projectId!} page="loop-performance" />
    </div>
  );
}
