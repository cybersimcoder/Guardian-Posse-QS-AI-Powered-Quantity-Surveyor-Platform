import { useState } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { RegContextPanel } from "@/components/RegContextPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Cog, Plus, Trash2, Loader2, ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Info, Activity, BarChart2 } from "lucide-react";
import HangerScheduleBridgePanel from "@/components/HangerScheduleBridgePanel";
import WasteManifestBridgePanel from "@/components/WasteManifestBridgePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

const STARTER_TYPES = ["VFD", "Soft-Starter", "DOL", "Star-Delta", "Reduced Voltage", "Servo Drive", "Stepper", "Contactor-Only"];
const STATUSES = ["active", "standby", "decommissioned", "maintenance", "failed"];

const STATUS_CONFIG: Record<string, string> = {
  active:         "bg-primary/10 text-primary border-primary/20",
  standby:        "bg-sky-500/10 text-sky-400 border-sky-500/20",
  decommissioned: "bg-muted/30 text-muted-foreground border-border",
  maintenance:    "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  failed:         "bg-red-500/10 text-red-400 border-red-500/20",
};

const STARTER_COLORS: Record<string, string> = {
  "VFD": "bg-violet-500/10 text-violet-400 border-violet-500/20",
  "Soft-Starter": "bg-orange-500/10 text-orange-400 border-orange-500/20",
  "DOL": "bg-muted/30 text-muted-foreground border-border",
  "Servo Drive": "bg-pink-500/10 text-pink-400 border-pink-500/20",
  "Stepper": "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

interface MotorAsset {
  id: number; projectId: number; assetTag: string; description: string;
  motorHp: number | null; voltage: string; frame: string; fla: number | null;
  ratedRpm: number | null; vfdMake: string; vfdModel: string; vfdKva: number | null;
  starterType: string; location: string; status: string; notes: string; createdAt: string;
}

const EMPTY = {
  assetTag: "", description: "", motorHp: "", voltage: "", frame: "", fla: "",
  ratedRpm: "", vfdMake: "", vfdModel: "", vfdKva: "",
  starterType: "VFD", location: "", status: "active", notes: "",
};

export default function AssetRegister() {
  const [, params] = useRoute("/projects/:id/asset-register");
  const projectId = params?.id;
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY });

  const { data: assets = [], isLoading } = useQuery<MotorAsset[]>({
    queryKey: ["motor-assets", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/motor-assets`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: (body: typeof EMPTY) =>
      fetch(`${API_BASE}/api/projects/${projectId}/motor-assets`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["motor-assets", projectId] });
        toast({ title: "Asset added" });
        setShowForm(false); setForm({ ...EMPTY });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/motor-assets/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["motor-assets", projectId] }); toast({ title: "Asset deleted" }); },
  });

  const f = (k: keyof typeof EMPTY, v: string) => setForm(p => ({ ...p, [k]: v }));

  // Summary stats
  const totalHp = assets.reduce((s, a) => s + (a.motorHp ?? 0), 0);
  const activeCount = assets.filter(a => a.status === "active").length;
  const vfdCount = assets.filter(a => a.starterType === "VFD").length;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <Cog className="w-6 h-6 text-primary" /> Motor & Drive Asset Register
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Motor nameplate data, VFD specs, starter types, and location tracking</p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-black hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> Add Asset
        </Button>
      </div>

      {/* Context banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            Nameplate data for every motor, VFD, and drive controller on site — HP, voltage, frame, FLA, and rated RPM alongside drive make, model, and kVA. This is the equipment inventory your entire project health picture is built on. Asset status (<span className="font-mono text-xs text-foreground">active</span>, <span className="font-mono text-xs text-foreground">standby</span>, <span className="font-mono text-xs text-foreground">maintenance</span>, <span className="font-mono text-xs text-foreground">failed</span>) feeds directly into OEE availability calculations — equipment flagged <span className="font-mono text-xs text-red-400">failed</span> here shows up as lost uptime in the dashboard. During D&amp;D operations, this register also supports 10 CFR 50 Appendix B documentation that rotating equipment was properly characterized and disposition-tracked before final removal.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Data pipeline:</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-primary/10 text-primary border border-primary/25 rounded px-2 py-0.5">
              <Cog className="w-3 h-3" /> Motor Assets
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Activity className="w-3 h-3" /> Loop Log
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <BarChart2 className="w-3 h-3" /> OEE Dashboard
            </span>
          </div>
        </div>
      </div>

      {/* Hanger Schedule bridge from Lead-on-Pipe (B7) */}
      <HangerScheduleBridgePanel />

      {/* Waste Manifest bridge from Waste Class Calculator (B5) */}
      <WasteManifestBridgePanel />

      {/* Summary KPIs */}
      {assets.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "Total Assets", value: assets.length.toString() },
            { label: "Total HP", value: totalHp.toFixed(1) },
            { label: "Active / VFD", value: `${activeCount} / ${vfdCount}` },
          ].map(({ label, value }) => (
            <div key={label} className="bg-card border border-border rounded-xl p-4">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
              <p className="text-2xl font-display font-black text-primary">{value}</p>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <form onSubmit={e => { e.preventDefault(); if (!form.assetTag) { toast({ title: "Asset tag required", variant: "destructive" }); return; } addMut.mutate(form); }}
          className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">New Asset</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {([
              ["assetTag", "Asset Tag *", "M-101"],
              ["motorHp", "Motor HP", "50"],
              ["voltage", "Voltage", "460V"],
              ["frame", "Frame", "286T"],
              ["fla", "FLA (A)", "65.2"],
              ["ratedRpm", "Rated RPM", "1800"],
              ["vfdMake", "VFD Make", "AB"],
              ["vfdModel", "VFD Model", "PowerFlex 755"],
              ["vfdKva", "VFD kVA", "45"],
              ["location", "Location", "MCC-3, Row B"],
            ] as [keyof typeof EMPTY, string, string][]).map(([k, label, ph]) => (
              <div key={k}>
                <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
                <Input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={ph} className="bg-background border-border text-sm" />
              </div>
            ))}
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Starter Type</Label>
              <select value={form.starterType} onChange={e => f("starterType", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {STARTER_TYPES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
              <select value={form.status} onChange={e => f("status", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {STATUSES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-span-2 md:col-span-4">
              <Label className="text-xs text-muted-foreground mb-1 block">Description / Notes</Label>
              <Input value={form.notes} onChange={e => f("notes", e.target.value)} placeholder="Coolant pump, duty unit; standby is M-102" className="bg-background border-border text-sm" />
            </div>
          </div>
          <div className="flex gap-3">
            <Button type="submit" disabled={addMut.isPending} className="bg-primary text-black hover:bg-primary/90 gap-2">
              {addMut.isPending && <Loader2 className="w-3 h-3 animate-spin" />} Save Asset
            </Button>
            <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }}>Cancel</Button>
          </div>
        </form>
      )}

      {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
      {!isLoading && assets.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Cog className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-mono text-sm">No assets yet — document your motors and drives.</p>
        </div>
      )}

      <div className="space-y-2">
        {assets.map(asset => {
          const isOpen = expanded === asset.id;
          return (
            <div key={asset.id} className="bg-card border border-border rounded-xl overflow-hidden">
              <button className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/20 transition-colors text-left"
                onClick={() => setExpanded(isOpen ? null : asset.id)}>
                <div className="flex items-center gap-3">
                  <Cog className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-mono font-bold text-foreground text-sm">{asset.assetTag}</span>
                  <Badge className={cn("text-[10px] border", STATUS_CONFIG[asset.status] ?? "bg-muted/30 text-muted-foreground border-border")}>
                    {asset.status}
                  </Badge>
                  <Badge className={cn("text-[10px] border", STARTER_COLORS[asset.starterType] ?? "bg-muted/30 text-muted-foreground border-border")}>
                    {asset.starterType}
                  </Badge>
                  {asset.motorHp && <span className="text-muted-foreground text-xs hidden sm:block">{asset.motorHp} HP</span>}
                  {asset.voltage && <span className="text-muted-foreground text-xs hidden md:block">{asset.voltage}</span>}
                  {asset.location && <span className="text-muted-foreground text-xs hidden lg:block">{asset.location}</span>}
                </div>
                {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
              </button>
              {isOpen && (
                <div className="border-t border-border px-5 py-4 space-y-4">
                  <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm md:grid-cols-4">
                    {[
                      ["Motor HP", asset.motorHp ?? "—"],
                      ["Voltage", asset.voltage || "—"],
                      ["Frame", asset.frame || "—"],
                      ["FLA", asset.fla != null ? `${asset.fla} A` : "—"],
                      ["Rated RPM", asset.ratedRpm ?? "—"],
                      ["Starter Type", asset.starterType],
                      ["VFD Make", asset.vfdMake || "—"],
                      ["VFD Model", asset.vfdModel || "—"],
                      ["VFD kVA", asset.vfdKva ?? "—"],
                      ["Location", asset.location || "—"],
                    ].map(([label, value]) => (
                      <div key={String(label)}>
                        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
                        <p className="font-medium text-foreground">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                  {asset.notes && <p className="text-sm text-muted-foreground border-t border-border/40 pt-3">{asset.notes}</p>}
                  <div className="flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => deleteMut.mutate(asset.id)}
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

      <AIInsightPanel projectId={projectId!} page="motor-assets" />

      <RegContextPanel pageContext="assets" title="DOE Maintenance & Equipment QA Regs" />
    </div>
  );
}
