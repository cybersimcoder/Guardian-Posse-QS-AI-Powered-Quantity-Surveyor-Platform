import { useState } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileCode2, Plus, Trash2, ChevronDown, ChevronUp, Loader2,
  Tag, Cpu, Thermometer, Gauge, Zap, Info, Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

const INSTRUMENT_TYPES = [
  "Temperature", "Pressure", "Flow", "Level", "Analytical", "Position", "Speed", "Current", "Voltage", "Other",
];

const TYPE_COLORS: Record<string, string> = {
  Temperature: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  Pressure: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  Flow: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  Level: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Analytical: "bg-lime-500/10 text-lime-400 border-lime-500/20",
  Position: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  Speed: "bg-pink-500/10 text-pink-400 border-pink-500/20",
  Current: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  Voltage: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  Other: "bg-muted/30 text-muted-foreground border-border",
};

interface Sheet {
  id: number;
  instrumentTag: string;
  instrumentType: string;
  manufacturer: string;
  model: string;
  location: string;
  processFluid: string;
  minRange: string;
  maxRange: string;
  units: string;
  failState: string;
  signal: string;
  notes: string;
  projectId: number;
  createdAt: string;
}

const EMPTY_FORM = {
  instrumentTag: "", instrumentType: "Temperature", manufacturer: "", model: "",
  location: "", processFluid: "", minRange: "", maxRange: "",
  units: "", failState: "Fail-Safe", signal: "4–20 mA", notes: "",
};

export default function LoopDatasheets() {
  const [, params] = useRoute("/projects/:id/loop-datasheets");
  const projectId = params?.id;
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const { data: sheets = [], isLoading } = useQuery<Sheet[]>({
    queryKey: ["loop-datasheets", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/loop-datasheets`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: (body: typeof EMPTY_FORM) =>
      fetch(`${API_BASE}/api/projects/${projectId}/loop-datasheets`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["loop-datasheets", projectId] });
        toast({ title: "Datasheet saved" });
        setShowForm(false);
        setForm({ ...EMPTY_FORM });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/loop-datasheets/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["loop-datasheets", projectId] });
      toast({ title: "Datasheet deleted" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.instrumentTag) { toast({ title: "Instrument tag required", variant: "destructive" }); return; }
    addMut.mutate(form);
  };

  const f = (k: keyof typeof EMPTY_FORM, v: string) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <FileCode2 className="w-6 h-6 text-primary" />
            Instrument Loop Datasheets
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Per-instrument loop documentation — tag, range, signal, and fail-state
          </p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-black hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> New Datasheet
        </Button>
      </div>

      {/* Context banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            The instrument-level specification record for every sensor, transmitter, and final element on site — tag ID, measurement type, manufacturer, model, process fluid, calibrated range, engineering units, signal type (4–20 mA, HART, discrete), and fail-state. In ISA-5.1 terms, this is the formal datasheet that defines what each instrument <em>is</em> so it can be specified, ordered, configured, or replaced without returning to the P&amp;ID. During D&amp;D, calibration verification and fail-state documentation are required before any system isolation or energized electrical work — a sensor with fail-state <span className="font-mono text-xs text-orange-400">Fail-Open</span> on a radioactive liquid line carries different exposure risk than one set to <span className="font-mono text-xs text-primary">Fail-Safe</span>, and this register makes that distinction auditable.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            The instrument tags here (e.g. <span className="font-mono text-xs text-foreground">TIC-101</span>, <span className="font-mono text-xs text-foreground">FIC-202</span>) are the same tags you log in the Loop Performance record. The Datasheet tells you what the instrument is; the Loop Log tells you how the controller governing it is tuned. Together they form the complete ISA loop documentation package for NRC project review.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">I&amp;C documentation pipeline:</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-primary/10 text-primary border border-primary/25 rounded px-2 py-0.5">
              <FileCode2 className="w-3 h-3" /> Loop Datasheets
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Activity className="w-3 h-3" /> Loop Performance Log
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Tag className="w-3 h-3" /> SCADA Tag Register
            </span>
          </div>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">New Loop Datasheet</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {[
              { k: "instrumentTag" as const, label: "Instrument Tag *", placeholder: "FT-101" },
              { k: "manufacturer" as const, label: "Manufacturer", placeholder: "Rosemount" },
              { k: "model" as const, label: "Model", placeholder: "3051" },
              { k: "location" as const, label: "Location", placeholder: "Bldg A, Panel 3" },
              { k: "processFluid" as const, label: "Process Fluid", placeholder: "Cooling Water" },
              { k: "units" as const, label: "Eng. Units", placeholder: "GPM" },
              { k: "minRange" as const, label: "Min Range", placeholder: "0" },
              { k: "maxRange" as const, label: "Max Range", placeholder: "100" },
            ].map(({ k, label, placeholder }) => (
              <div key={k}>
                <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
                <Input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={placeholder}
                  className="bg-background border-border text-sm" />
              </div>
            ))}
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Instrument Type</Label>
              <select value={form.instrumentType} onChange={e => f("instrumentType", e.target.value)}
                className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {INSTRUMENT_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Signal Type</Label>
              <select value={form.signal} onChange={e => f("signal", e.target.value)}
                className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {["4–20 mA", "HART", "Profibus PA", "Foundation Fieldbus", "0–10 V", "Discrete", "RTD", "Thermocouple", "Modbus RTU"].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Fail State</Label>
              <select value={form.failState} onChange={e => f("failState", e.target.value)}
                className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {["Fail-Safe", "Fail-Open", "Fail-Closed", "Fail-Last", "Fail-High", "Fail-Low"].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Notes</Label>
            <textarea value={form.notes} onChange={e => f("notes", e.target.value)} rows={2}
              className="w-full rounded-md border border-border bg-background text-foreground text-sm px-3 py-2 resize-none"
              placeholder="Installation notes, calibration intervals, special conditions…" />
          </div>
          <div className="flex gap-3">
            <Button type="submit" disabled={addMut.isPending} className="bg-primary text-black hover:bg-primary/90 gap-2">
              {addMut.isPending && <Loader2 className="w-3 h-3 animate-spin" />} Save Datasheet
            </Button>
            <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm({ ...EMPTY_FORM }); }}>Cancel</Button>
          </div>
        </form>
      )}

      {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
      {!isLoading && sheets.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <FileCode2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-mono text-sm">No datasheets yet — add your first instrument loop.</p>
        </div>
      )}

      <div className="space-y-2">
        {sheets.map(sheet => {
          const isOpen = expanded === sheet.id;
          return (
            <div key={sheet.id} className="bg-card border border-border rounded-xl overflow-hidden">
              <button className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/20 transition-colors text-left"
                onClick={() => setExpanded(isOpen ? null : sheet.id)}>
                <div className="flex items-center gap-3">
                  <Tag className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-mono font-bold text-foreground text-sm">{sheet.instrumentTag}</span>
                  <Badge className={cn("text-[10px] border", TYPE_COLORS[sheet.instrumentType] ?? TYPE_COLORS.Other)}>
                    {sheet.instrumentType}
                  </Badge>
                  <span className="text-muted-foreground text-xs hidden sm:block">{sheet.manufacturer} {sheet.model}</span>
                  <span className="text-muted-foreground text-xs hidden md:block">{sheet.signal}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-muted-foreground">{sheet.failState}</span>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-border px-5 py-4 space-y-4">
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm md:grid-cols-4">
                    {[
                      ["Location", sheet.location],
                      ["Process Fluid", sheet.processFluid],
                      ["Signal", sheet.signal],
                      ["Fail State", sheet.failState],
                      ["Range", sheet.minRange && sheet.maxRange ? `${sheet.minRange} – ${sheet.maxRange} ${sheet.units}` : sheet.units || "—"],
                      ["Units", sheet.units],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
                        <p className="font-medium text-foreground">{value || "—"}</p>
                      </div>
                    ))}
                  </div>
                  {sheet.notes && <p className="text-sm text-muted-foreground border-t border-border/40 pt-3">{sheet.notes}</p>}
                  <div className="flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => deleteMut.mutate(sheet.id)}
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

      <AIInsightPanel projectId={projectId!} page="loop-datasheets" />
    </div>
  );
}
