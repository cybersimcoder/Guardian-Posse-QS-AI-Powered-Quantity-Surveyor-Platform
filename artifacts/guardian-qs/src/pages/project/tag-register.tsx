import { useState } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tag, Plus, Trash2, Loader2, Filter, Info, FileCode2, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

const DATA_TYPES = ["REAL", "INT", "DINT", "BOOL", "STRING", "WORD", "DWORD", "FLOAT", "DOUBLE"];
const PROTOCOLS = ["Modbus TCP", "Modbus RTU", "EtherNet/IP", "Profibus DP", "OPC-UA", "DNP3", "IEC-61850", "BACnet", "Serial ASCII", "Internal"];

const PROTOCOL_COLORS: Record<string, string> = {
  "Modbus TCP":   "bg-sky-500/10 text-sky-400 border-sky-500/20",
  "Modbus RTU":   "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  "EtherNet/IP":  "bg-orange-500/10 text-orange-400 border-orange-500/20",
  "Profibus DP":  "bg-violet-500/10 text-violet-400 border-violet-500/20",
  "OPC-UA":       "bg-lime-500/10 text-lime-400 border-lime-500/20",
  "DNP3":         "bg-red-500/10 text-red-400 border-red-500/20",
  "IEC-61850":    "bg-pink-500/10 text-pink-400 border-pink-500/20",
  "BACnet":       "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  "Internal":     "bg-muted/30 text-muted-foreground border-border",
  "Serial ASCII": "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

interface TagEntry {
  id: number; projectId: number; tagName: string; address: string; dataType: string;
  unit: string; protocol: string; updateRateMs: number; description: string; notes: string; createdAt: string;
}

const EMPTY = { tagName: "", address: "", dataType: "REAL", unit: "", protocol: "Modbus TCP", updateRateMs: "1000", description: "", notes: "" };

export default function TagRegister() {
  const [, params] = useRoute("/projects/:id/tag-register");
  const projectId = params?.id;
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [filterProto, setFilterProto] = useState("All");
  const [form, setForm] = useState({ ...EMPTY });

  const { data: tags = [], isLoading } = useQuery<TagEntry[]>({
    queryKey: ["tag-register", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/tag-register`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: (body: typeof EMPTY) =>
      fetch(`${API_BASE}/api/projects/${projectId}/tag-register`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, updateRateMs: Number(body.updateRateMs) }),
      }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["tag-register", projectId] });
        toast({ title: "Tag added" });
        setShowForm(false); setForm({ ...EMPTY });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/tag-register/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tag-register", projectId] }); toast({ title: "Tag deleted" }); },
  });

  const f = (k: keyof typeof EMPTY, v: string) => setForm(p => ({ ...p, [k]: v }));

  const filtered = filterProto === "All" ? tags : tags.filter(t => t.protocol === filterProto);
  const protocols = Array.from(new Set(tags.map(t => t.protocol)));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <Tag className="w-6 h-6 text-primary" /> SCADA Tag Register
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Centralized tag database — address mapping, data types & scan rates</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground font-mono">{tags.length} tags</span>
          <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-black hover:bg-primary/90 gap-2">
            <Plus className="w-4 h-4" /> Add Tag
          </Button>
        </div>
      </div>

      {/* Context banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            The source-of-truth mapping table for every live process variable in your control system — from field sensor to PLC register to HMI display. Each tag entry records the register address, data type (<span className="font-mono text-xs text-foreground">REAL</span>, <span className="font-mono text-xs text-foreground">BOOL</span>, <span className="font-mono text-xs text-foreground">DINT</span>, etc.), engineering unit, communication protocol, and scan rate in milliseconds. Without this register, a PLC firmware update, network migration, or control system handover becomes a guessing game — "what address was that flow meter again?" is a question that has caused real D&amp;D schedule slippages when contract operators change mid-project.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            For D&amp;D projects, SCADA tag documentation is required by Operational Safety Requirements (OSR) and facility-specific Technical Specifications. The NRC expects that safety-significant process signals are correctly identified, address-verified, and scan-rate-appropriate before approving continued operations or a system layup. The update rate (ms) stored here also feeds directly into the SCADA Tag Bandwidth Calculator in Kojie Tools — you can validate that your OT network stays under 70% link utilization at these scan rates before a bandwidth overrun causes missed safety readings.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">I&amp;C documentation pipeline:</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <FileCode2 className="w-3 h-3" /> Loop Datasheets
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border rounded px-2 py-0.5">
              <Activity className="w-3 h-3" /> Loop Performance Log
            </span>
            <span className="text-muted-foreground text-xs">→</span>
            <span className="flex items-center gap-1 text-[10px] font-mono bg-primary/10 text-primary border border-primary/25 rounded px-2 py-0.5">
              <Tag className="w-3 h-3" /> SCADA Tag Register
            </span>
          </div>
        </div>
      </div>

      {/* Filter bar */}
      {protocols.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-4 h-4 text-muted-foreground" />
          {["All", ...protocols].map(p => (
            <button key={p} onClick={() => setFilterProto(p)}
              className={cn("px-3 py-1 rounded-full text-xs font-mono border transition-colors",
                filterProto === p ? "bg-primary/10 text-primary border-primary/30" : "border-border text-muted-foreground hover:border-primary/20")}>
              {p}
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <form onSubmit={e => { e.preventDefault(); if (!form.tagName) { toast({ title: "Tag name required", variant: "destructive" }); return; } addMut.mutate(form); }}
          className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">New Tag</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {([["tagName", "Tag Name *", "AI_101"], ["address", "Address", "40001"], ["unit", "Eng. Unit", "°C"], ["updateRateMs", "Update Rate (ms)", "1000"]] as [keyof typeof EMPTY, string, string][]).map(([k, label, ph]) => (
              <div key={k}>
                <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
                <Input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={ph} className="bg-background border-border text-sm" />
              </div>
            ))}
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Data Type</Label>
              <select value={form.dataType} onChange={e => f("dataType", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {DATA_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Protocol</Label>
              <select value={form.protocol} onChange={e => f("protocol", e.target.value)} className="w-full text-sm rounded-md border border-border bg-background text-foreground px-3 py-2 h-9">
                {PROTOCOLS.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs text-muted-foreground mb-1 block">Description</Label>
              <Input value={form.description} onChange={e => f("description", e.target.value)} placeholder="Analog input, coolant temp sensor" className="bg-background border-border text-sm" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs text-muted-foreground mb-1 block">Notes</Label>
              <Input value={form.notes} onChange={e => f("notes", e.target.value)} placeholder="Optional notes" className="bg-background border-border text-sm" />
            </div>
          </div>
          <div className="flex gap-3">
            <Button type="submit" disabled={addMut.isPending} className="bg-primary text-black hover:bg-primary/90 gap-2">
              {addMut.isPending && <Loader2 className="w-3 h-3 animate-spin" />} Save Tag
            </Button>
            <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }}>Cancel</Button>
          </div>
        </form>
      )}

      {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
      {!isLoading && filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Tag className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-mono text-sm">No tags yet — build your project tag database.</p>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/20">
                  {["Tag Name", "Address", "Type", "Unit", "Protocol", "Rate (ms)", "Description", ""].map(h => (
                    <th key={h} className="px-4 py-2.5 text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(tag => (
                  <tr key={tag.id} className="hover:bg-muted/10 transition-colors">
                    <td className="px-4 py-2.5 font-mono font-bold text-primary text-xs whitespace-nowrap">{tag.tagName}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-foreground">{tag.address || "—"}</td>
                    <td className="px-4 py-2.5"><Badge className="text-[10px] border bg-sky-500/10 text-sky-400 border-sky-500/20">{tag.dataType}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-foreground">{tag.unit || "—"}</td>
                    <td className="px-4 py-2.5"><Badge className={cn("text-[10px] border", PROTOCOL_COLORS[tag.protocol] ?? "bg-muted/30 text-muted-foreground border-border")}>{tag.protocol}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-foreground text-right">{tag.updateRateMs}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[200px] truncate">{tag.description || "—"}</td>
                    <td className="px-4 py-2.5">
                      <Button variant="ghost" size="icon" onClick={() => deleteMut.mutate(tag.id)}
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

      <AIInsightPanel projectId={projectId!} page="tag-register" />
    </div>
  );
}
