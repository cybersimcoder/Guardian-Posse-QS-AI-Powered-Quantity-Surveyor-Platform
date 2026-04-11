/**
 * Radiation Work Permit (RWP) Management
 *
 * NRC 10 CFR 20.1101 — ALARA work control mechanism.
 * Each permit authorises a specific task in a radiological area and tracks
 * dose limits, PPE requirements, and closure data.
 */

import { useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck, Plus, X, CheckCircle2, AlertTriangle, Clock,
  Printer, Loader2, ChevronDown, ChevronUp, User, MapPin,
  Activity, FileText, Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { getApiBase, apiHeaders as buildApiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

// ─── Types ────────────────────────────────────────────────────────────────────

interface RwpPermit {
  id: number; projectId: number; permitNumber: string; workTitle: string;
  workLocation: string; surveyUnitRef: string | null; hazardType: string;
  radiologicalHazards: string | null; contaminationClass: string;
  ppe: string; dosimeterRequired: boolean;
  doseRateLimitMremHr: number | null; doseLimitMrem: number | null;
  issuedBy: string; approvedBy: string | null;
  workStartDate: string | null; workEndDate: string | null;
  workers: string | null; status: string;
  closedBy: string | null; closedAt: string | null;
  closureNotes: string | null; actualDoseMrem: number | null;
  createdAt: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function statusBadge(status: string) {
  if (status === "open") return <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30">OPEN</Badge>;
  if (status === "closed") return <Badge className="bg-zinc-500/20 text-zinc-400 border-zinc-500/30">CLOSED</Badge>;
  if (status === "suspended") return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">SUSPENDED</Badge>;
  return <Badge variant="outline">{status}</Badge>;
}

const CONTAMINATION_CLASSES = ["Class 1", "Class 2", "Class 3", "Restricted Area", "High Radiation Area"];
const PPE_OPTIONS = [
  "Standard dosimetry, lab coat, gloves",
  "TLD + ring badge, anti-C, gloves, shoe covers",
  "TLD + ring badge, full anti-C coveralls, gloves, booties, tape",
  "Full anti-C + respirator (half-face APF 10)",
  "Full anti-C + supplied air respirator (SAR)",
  "Full PAPR + double anti-C",
];

// ─── Create Permit Form ───────────────────────────────────────────────────────

function CreateRwpModal({ projectId, onClose, onSaved }: { projectId: number; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    permitNumber: `RWP-${Date.now().toString().slice(-6)}`,
    workTitle: "", workLocation: "", surveyUnitRef: "",
    contaminationClass: "Class 3", hazardType: "radiological",
    radiologicalHazards: "", ppe: PPE_OPTIONS[0],
    dosimeterRequired: true, doseRateLimitMremHr: "",
    doseLimitMrem: "", issuedBy: "", approvedBy: "",
    workStartDate: new Date().toISOString().slice(0, 10),
    workEndDate: "", workers: "",
  });
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.workTitle || !form.workLocation || !form.issuedBy) {
      toast({ title: "Required fields missing", description: "Work title, location, and issued-by are required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const headers = buildApiHeaders();
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/rwp`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...form,
          doseRateLimitMremHr: form.doseRateLimitMremHr ? Number(form.doseRateLimitMremHr) : null,
          doseLimitMrem: form.doseLimitMrem ? Number(form.doseLimitMrem) : null,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast({ title: "RWP issued", description: `Permit ${form.permitNumber} created.` });
      onSaved();
      onClose();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  const set = (k: keyof typeof form, v: any) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card border border-border rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-orange-400" />
            <h2 className="font-semibold text-sm">Issue New Radiation Work Permit</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Permit Number *</Label>
              <Input value={form.permitNumber} onChange={e => set("permitNumber", e.target.value)} className="mt-1 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-xs">Contamination Class *</Label>
              <Select value={form.contaminationClass} onValueChange={v => set("contaminationClass", v)}>
                <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{CONTAMINATION_CLASSES.map(c => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs">Work Title / Description *</Label>
            <Input value={form.workTitle} onChange={e => set("workTitle", e.target.value)} placeholder="e.g. Class 1 decon of Reactor Building Basement" className="mt-1 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Work Location *</Label>
              <Input value={form.workLocation} onChange={e => set("workLocation", e.target.value)} placeholder="Bldg / Room / Area" className="mt-1 text-xs" />
            </div>
            <div>
              <Label className="text-xs">Survey Unit Reference</Label>
              <Input value={form.surveyUnitRef} onChange={e => set("surveyUnitRef", e.target.value)} placeholder="e.g. SU-003" className="mt-1 text-xs" />
            </div>
          </div>
          <div>
            <Label className="text-xs">Radiological Hazards Present</Label>
            <Input value={form.radiologicalHazards} onChange={e => set("radiologicalHazards", e.target.value)} placeholder="e.g. C-14 fixed, H-3 removable, elevated direct radiation" className="mt-1 text-xs" />
          </div>
          <div>
            <Label className="text-xs">Required PPE / Protective Equipment</Label>
            <Select value={form.ppe} onValueChange={v => set("ppe", v)}>
              <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{PPE_OPTIONS.map(p => <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Dose Rate Limit (mrem/hr)</Label>
              <Input type="number" value={form.doseRateLimitMremHr} onChange={e => set("doseRateLimitMremHr", e.target.value)} placeholder="e.g. 2.5" className="mt-1 text-xs" />
            </div>
            <div>
              <Label className="text-xs">Stay-Time Dose Limit (mrem)</Label>
              <Input type="number" value={form.doseLimitMrem} onChange={e => set("doseLimitMrem", e.target.value)} placeholder="e.g. 50" className="mt-1 text-xs" />
            </div>
            <div className="flex items-end pb-1 gap-2">
              <input type="checkbox" id="dosimeter" checked={form.dosimeterRequired} onChange={e => set("dosimeterRequired", e.target.checked)} className="accent-orange-400" />
              <Label htmlFor="dosimeter" className="text-xs cursor-pointer">Dosimeter Required</Label>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Work Start Date</Label>
              <Input type="date" value={form.workStartDate} onChange={e => set("workStartDate", e.target.value)} className="mt-1 text-xs" />
            </div>
            <div>
              <Label className="text-xs">Work End Date (estimated)</Label>
              <Input type="date" value={form.workEndDate} onChange={e => set("workEndDate", e.target.value)} className="mt-1 text-xs" />
            </div>
          </div>
          <div>
            <Label className="text-xs">Authorized Workers</Label>
            <Textarea value={form.workers} onChange={e => set("workers", e.target.value)} placeholder="List worker names or badge numbers, one per line" rows={2} className="mt-1 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Issued By (RP Supervisor) *</Label>
              <Input value={form.issuedBy} onChange={e => set("issuedBy", e.target.value)} placeholder="Name / Badge" className="mt-1 text-xs" />
            </div>
            <div>
              <Label className="text-xs">Approved By (RCT / CHP)</Label>
              <Input value={form.approvedBy} onChange={e => set("approvedBy", e.target.value)} placeholder="Name / Badge" className="mt-1 text-xs" />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" size="sm" disabled={saving} className="gap-2 bg-orange-500 hover:bg-orange-600 text-white">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              Issue RWP
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Close Permit Modal ───────────────────────────────────────────────────────

function CloseRwpModal({ permit, onClose, onSaved }: { permit: RwpPermit; onClose: () => void; onSaved: () => void }) {
  const [closedBy, setClosedBy] = useState("");
  const [actualDoseMrem, setActualDoseMrem] = useState("");
  const [closureNotes, setClosureNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  async function handleClose(e: React.FormEvent) {
    e.preventDefault();
    if (!closedBy) { toast({ title: "Closed-by is required", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const headers = buildApiHeaders();
      const res = await fetch(`${API_BASE}/api/rwp/${permit.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "closed", closedBy, closureNotes, actualDoseMrem: actualDoseMrem ? Number(actualDoseMrem) : null }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast({ title: "RWP closed", description: `Permit ${permit.permitNumber} closed successfully.` });
      onSaved();
      onClose();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card border border-border rounded-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-semibold text-sm">Close Permit — {permit.permitNumber}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={handleClose} className="p-5 space-y-3">
          <div>
            <Label className="text-xs">Closed By (name / badge) *</Label>
            <Input value={closedBy} onChange={e => setClosedBy(e.target.value)} className="mt-1 text-xs" />
          </div>
          <div>
            <Label className="text-xs">Actual Dose Received (mrem)</Label>
            <Input type="number" value={actualDoseMrem} onChange={e => setActualDoseMrem(e.target.value)} placeholder="e.g. 12.5" className="mt-1 text-xs" />
          </div>
          <div>
            <Label className="text-xs">Closure Notes / Summary</Label>
            <Textarea value={closureNotes} onChange={e => setClosureNotes(e.target.value)} rows={3} placeholder="Work completed, any issues encountered, final radiological status..." className="mt-1 text-xs" />
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" size="sm" disabled={saving} className="gap-2">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Close Permit
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── RWP Card ─────────────────────────────────────────────────────────────────

function RwpCard({ permit, onRefresh }: { permit: RwpPermit; onRefresh: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [closeModal, setCloseModal] = useState(false);
  const { toast } = useToast();

  async function handleDelete() {
    if (!window.confirm(`Delete permit ${permit.permitNumber}? This cannot be undone.`)) return;
    try {
      const headers = buildApiHeaders();
      await fetch(`${API_BASE}/api/rwp/${permit.id}`, { method: "DELETE", headers });
      toast({ title: "Permit deleted" });
      onRefresh();
    } catch {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  }

  function handlePrint() {
    const w = window.open("", "_blank", "width=800,height=700");
    if (!w) return;
    w.document.write(`
      <html><head><title>RWP ${permit.permitNumber}</title>
      <style>body{font-family:Arial,sans-serif;margin:20px;font-size:12px}
      h1{font-size:18px;margin-bottom:4px} .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .section{border:1px solid #ccc;padding:8px;border-radius:4px;margin-bottom:8px}
      .label{font-size:10px;color:#666;text-transform:uppercase;font-weight:bold}
      .value{font-size:12px;margin-top:2px} .header{border-bottom:2px solid #333;padding-bottom:8px;margin-bottom:16px}
      .sig{border-bottom:1px solid #333;margin-top:24px;padding-bottom:4px;font-size:10px}
      </style></head><body>
      <div class="header">
        <h1>RADIATION WORK PERMIT</h1>
        <p><strong>Permit No:</strong> ${permit.permitNumber} &nbsp;&nbsp; <strong>Status:</strong> ${permit.status.toUpperCase()}</p>
      </div>
      <div class="section"><div class="grid">
        <div><div class="label">Work Title</div><div class="value">${permit.workTitle}</div></div>
        <div><div class="label">Location</div><div class="value">${permit.workLocation}</div></div>
        <div><div class="label">Contamination Class</div><div class="value">${permit.contaminationClass}</div></div>
        <div><div class="label">Survey Unit Ref</div><div class="value">${permit.surveyUnitRef ?? "—"}</div></div>
        <div><div class="label">Work Start</div><div class="value">${permit.workStartDate ?? "—"}</div></div>
        <div><div class="label">Work End (Est.)</div><div class="value">${permit.workEndDate ?? "—"}</div></div>
      </div></div>
      <div class="section">
        <div class="label">Radiological Hazards</div>
        <div class="value">${permit.radiologicalHazards ?? "—"}</div>
      </div>
      <div class="section">
        <div class="label">Required PPE</div>
        <div class="value">${permit.ppe}</div>
      </div>
      <div class="section"><div class="grid">
        <div><div class="label">Dose Rate Limit</div><div class="value">${permit.doseRateLimitMremHr != null ? permit.doseRateLimitMremHr + " mrem/hr" : "—"}</div></div>
        <div><div class="label">Stay-Time Dose Limit</div><div class="value">${permit.doseLimitMrem != null ? permit.doseLimitMrem + " mrem" : "—"}</div></div>
        <div><div class="label">Dosimeter Required</div><div class="value">${permit.dosimeterRequired ? "YES" : "No"}</div></div>
      </div></div>
      <div class="section">
        <div class="label">Authorized Workers</div>
        <div class="value">${permit.workers ?? "—"}</div>
      </div>
      <div class="section"><div class="grid">
        <div><div class="label">Issued By</div><div class="value">${permit.issuedBy}</div></div>
        <div><div class="label">Approved By</div><div class="value">${permit.approvedBy ?? "—"}</div></div>
      </div></div>
      <div style="margin-top:24px">
        <div class="sig">Worker Signature / Date: ___________________________________</div>
        <div class="sig">RP Supervisor Signature / Date: ____________________________</div>
      </div>
      <p style="margin-top:16px;font-size:9px;color:#999">Generated by Guardian Posse QS · 10 CFR 20.1101 ALARA Work Control</p>
      </body></html>
    `);
    w.document.close();
    w.focus();
    w.print();
  }

  return (
    <>
      {closeModal && <CloseRwpModal permit={permit} onClose={() => setCloseModal(false)} onSaved={onRefresh} />}
      <div className={`border rounded-xl bg-card transition-all ${permit.status === "open" ? "border-orange-500/20" : "border-border/40 opacity-70"}`}>
        <div className="flex items-center justify-between p-4 cursor-pointer" onClick={() => setExpanded(x => !x)}>
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${permit.status === "open" ? "bg-orange-500/10 border border-orange-500/30" : "bg-muted/30 border border-border/40"}`}>
              <ShieldCheck className={`w-4 h-4 ${permit.status === "open" ? "text-orange-400" : "text-muted-foreground"}`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold">{permit.permitNumber}</span>
                {statusBadge(permit.status)}
                <Badge variant="outline" className="text-[9px] font-mono">{permit.contaminationClass}</Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{permit.workTitle} · {permit.workLocation}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-2">
            <Button size="icon" variant="ghost" className="w-7 h-7" onClick={e => { e.stopPropagation(); handlePrint(); }}>
              <Printer className="w-3.5 h-3.5" />
            </Button>
            {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </div>
        </div>
        {expanded && (
          <div className="px-4 pb-4 border-t border-border/40 pt-4 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Radiological Hazards</p>
                <p className="mt-0.5">{permit.radiologicalHazards ?? "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Required PPE</p>
                <p className="mt-0.5">{permit.ppe}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Dose Rate Limit</p>
                <p className="mt-0.5">{permit.doseRateLimitMremHr != null ? `${permit.doseRateLimitMremHr} mrem/hr` : "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Dose Limit</p>
                <p className="mt-0.5">{permit.doseLimitMrem != null ? `${permit.doseLimitMrem} mrem` : "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Work Period</p>
                <p className="mt-0.5">{permit.workStartDate ?? "—"} → {permit.workEndDate ?? "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Issued By</p>
                <p className="mt-0.5">{permit.issuedBy}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Approved By</p>
                <p className="mt-0.5">{permit.approvedBy ?? "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Dosimeter Required</p>
                <p className={`mt-0.5 font-semibold ${permit.dosimeterRequired ? "text-orange-400" : "text-muted-foreground"}`}>
                  {permit.dosimeterRequired ? "YES" : "No"}
                </p>
              </div>
            </div>
            {permit.workers && (
              <div className="text-xs">
                <p className="text-[10px] font-mono text-muted-foreground uppercase mb-0.5">Authorized Workers</p>
                <p className="whitespace-pre-line">{permit.workers}</p>
              </div>
            )}
            {permit.status === "closed" && (
              <div className="bg-zinc-500/10 border border-zinc-500/20 rounded-lg p-3 text-xs space-y-1">
                <p className="font-mono text-[10px] text-muted-foreground uppercase">Closure Record</p>
                <p>Closed by: <strong>{permit.closedBy}</strong> on {permit.closedAt ? new Date(permit.closedAt).toLocaleDateString() : "—"}</p>
                {permit.actualDoseMrem != null && <p>Actual dose received: <strong>{permit.actualDoseMrem} mrem</strong></p>}
                {permit.closureNotes && <p>Notes: {permit.closureNotes}</p>}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              {permit.status === "open" && (
                <Button size="sm" onClick={() => setCloseModal(true)} className="gap-2 text-xs">
                  <CheckCircle2 className="w-3 h-3" /> Close Permit
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={handlePrint} className="gap-2 text-xs">
                <Printer className="w-3 h-3" /> Print RWP
              </Button>
              <Button size="sm" variant="ghost" onClick={handleDelete} className="gap-2 text-xs text-orange-400 hover:text-orange-300">
                <Trash2 className="w-3 h-3" /> Delete
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function RwpPage() {
  const [, params] = useRoute("/projects/:id/rwp");
  const projectId = Number(params?.id);
  const [showCreate, setShowCreate] = useState(false);
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");
  const qc = useQueryClient();

  const { data: permits = [], isLoading } = useQuery<RwpPermit[]>({
    queryKey: ["rwp", projectId],
    queryFn: () => {
      const headers = buildApiHeaders();
      return fetch(`${API_BASE}/api/projects/${projectId}/rwp`, { headers }).then(r => r.json());
    },
  });

  function refresh() { qc.invalidateQueries({ queryKey: ["rwp", projectId] }); }

  const filtered = permits.filter(p => filter === "all" ? true : p.status === filter);
  const openCount = permits.filter(p => p.status === "open").length;
  const closedCount = permits.filter(p => p.status === "closed").length;

  return (
    <>
      {showCreate && <CreateRwpModal projectId={projectId} onClose={() => setShowCreate(false)} onSaved={refresh} />}
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="font-bold text-lg">Radiation Work Permits</h1>
              <p className="text-xs text-muted-foreground">NRC 10 CFR 20.1101 — ALARA Work Control</p>
            </div>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)} className="gap-2 bg-orange-500 hover:bg-orange-600 text-white">
            <Plus className="w-3.5 h-3.5" /> Issue RWP
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total Permits", value: permits.length, icon: FileText, color: "text-foreground" },
            { label: "Open", value: openCount, icon: Activity, color: "text-emerald-400" },
            { label: "Closed", value: closedCount, icon: CheckCircle2, color: "text-zinc-400" },
          ].map(s => (
            <Card key={s.label} className="border-border/60">
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-5 h-5 ${s.color}`} />
                <div>
                  <p className={`text-xl font-bold font-mono ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter tabs */}
        <div className="flex gap-2">
          {(["all", "open", "closed"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${filter === f ? "bg-orange-500/20 text-orange-400 border border-orange-500/30" : "text-muted-foreground hover:text-foreground"}`}>
              {f} {f === "open" ? `(${openCount})` : f === "closed" ? `(${closedCount})` : `(${permits.length})`}
            </button>
          ))}
        </div>

        {/* Permit list */}
        {isLoading ? (
          <div className="flex items-center justify-center h-32 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading permits…
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <ShieldCheck className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No permits found.</p>
            <p className="text-xs mt-1">Issue your first RWP using the button above.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(p => <RwpCard key={p.id} permit={p} onRefresh={refresh} />)}
          </div>
        )}

        {/* Regulatory note */}
        <div className="bg-muted/20 border border-border/40 rounded-lg p-3 text-xs text-muted-foreground">
          <p className="font-mono text-orange-400 mb-1 text-[10px] uppercase tracking-widest">Regulatory Basis</p>
          Radiation Work Permits are a primary ALARA work control mechanism per <strong>10 CFR 20.1101</strong>.
          Each permit must specify radiological hazards, required PPE, and dose limits before work begins in any
          radiologically controlled area. Closed permits and actual dose data are retained for NRC inspection.
        </div>
      </div>
    </>
  );
}
