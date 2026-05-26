import { useMemo, useState } from "react";
import { useRoute, Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText, Plus, X, Trash2, ChevronDown, ChevronRight, Loader2,
  CheckCircle2, DollarSign, Calendar, AlertTriangle, Hammer, Wrench,
  Truck, Settings2, Send,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

// ─────────────────────────────────────────────────────────────────────────────
//  Variation Agreement Request (VAR) ingestor — Phase A
//  Two tabs:
//    1. VARs — list + create + expand → labor/materials/other line editor +
//              Approve & Push to Change Log
//    2. Rate Card — per-craft × {merit, davis_bacon} hourly rate table
// ─────────────────────────────────────────────────────────────────────────────

type RateType = "merit" | "davis_bacon";
type VarStatus = "draft" | "submitted" | "under-review" | "approved" | "rejected" | "withdrawn";

interface Variation {
  id: number; projectId: number; varRef: string; title: string;
  description: string; contractorRef: string; submittedBy: string;
  basisOfClaim: string; status: VarStatus;
  totalLabor: number; totalMaterials: number; totalOther: number; totalCost: number;
  scheduleImpactDays: number;
  linkedChangeLogId: number | null;
  dateSubmitted: string | null; dateDecided: string | null; decidedBy: string | null;
  notes: string; createdAt: string; updatedAt: string;
}
interface LaborLine {
  id: number; variationId: number; craft: string; rateType: RateType;
  rateCardId: number | null; hours: number; baseRate: number;
  burdenPct: number; otFactor: number; lineTotal: number; notes: string;
}
interface MaterialLine {
  id: number; variationId: number; description: string; qty: number;
  unit: string; unitCost: number; markupPct: number; lineTotal: number; notes: string;
}
interface OtherLine {
  id: number; variationId: number; kind: "equipment" | "subcontract" | "overhead" | "profit" | "other";
  description: string; qty: number; unit: string; unitCost: number;
  markupPct: number; lineTotal: number; notes: string;
}
interface RateCardRow {
  id: number; projectId: number; craft: string; rateType: RateType;
  baseRate: number; burdenPct: number; fringePct: number;
  effectiveDate: string; wageDecisionRef: string; county: string; notes: string;
}

const STATUS_META: Record<VarStatus, { label: string; cls: string }> = {
  draft:          { label: "Draft",          cls: "bg-slate-500/10 text-slate-300 border-slate-500/25" },
  submitted:      { label: "Submitted",      cls: "bg-blue-500/10 text-blue-400 border-blue-500/25" },
  "under-review": { label: "Under Review",   cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/25" },
  approved:       { label: "Approved",       cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25" },
  rejected:       { label: "Rejected",       cls: "bg-red-500/10 text-red-400 border-red-500/25" },
  withdrawn:      { label: "Withdrawn",      cls: "bg-zinc-500/10 text-zinc-400 border-zinc-500/25" },
};

const RATE_TYPE_META: Record<RateType, { label: string; cls: string }> = {
  merit:       { label: "Merit",       cls: "bg-violet-500/10 text-violet-300 border-violet-500/25" },
  davis_bacon: { label: "Davis-Bacon", cls: "bg-amber-500/10 text-amber-300 border-amber-500/25" },
};

const OTHER_KINDS = ["equipment", "subcontract", "overhead", "profit", "other"] as const;

function fmtMoney(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000)     return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

const EMPTY_VAR = {
  varRef: "", title: "", description: "", contractorRef: "", submittedBy: "",
  basisOfClaim: "change order", scheduleImpactDays: 0,
  dateSubmitted: new Date().toISOString().slice(0, 10), notes: "",
};

export default function VariationsPage() {
  const [, params] = useRoute("/projects/:id/variations");
  const projectId = params?.id;
  const qc = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = useState<"vars" | "rate-card">("vars");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_VAR });
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // ── Queries ────────────────────────────────────────────────────────────
  const { data: variations = [], isLoading } = useQuery<Variation[]>({
    queryKey: ["variations", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/variations`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("Failed to load variations");
      return r.json();
    },
    enabled: !!projectId,
  });

  const { data: rateCard = [] } = useQuery<RateCardRow[]>({
    queryKey: ["rate-card", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/rate-card`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("Failed to load rate card");
      return r.json();
    },
    enabled: !!projectId,
  });

  // ── Mutations ──────────────────────────────────────────────────────────
  const createVar = useMutation({
    mutationFn: async (body: typeof EMPTY_VAR) => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/variations`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "Failed to create");
      return j.row as Variation;
    },
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: ["variations", projectId] });
      setShowCreate(false);
      setForm({ ...EMPTY_VAR });
      setExpandedId(row.id);
      toast({ title: "VAR created", description: `${row.varRef} — ${row.title}` });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const deleteVar = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/variations/${id}`, {
        method: "DELETE", headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("Failed to delete");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["variations", projectId] });
      qc.invalidateQueries({ queryKey: ["change-log", projectId] });
      toast({ title: "VAR deleted" });
    },
  });

  const approveVar = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/variations/${id}/approve`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "Failed to approve");
      return j;
    },
    onSuccess: (j: any) => {
      qc.invalidateQueries({ queryKey: ["variations", projectId] });
      qc.invalidateQueries({ queryKey: ["change-log", projectId] });
      const breached = j?.cdStatus?.breached;
      toast({
        title: breached ? "Approved — CD-gate breached" : "Approved & pushed to Change Log",
        description: breached
          ? "DOE 413.3B threshold exceeded — re-baseline approval auto-created."
          : `Change Log entry #${j?.linkedChangeLogId} synced.`,
        variant: breached ? "destructive" : "default",
      });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const totals = useMemo(() => {
    const all = variations.reduce((s, v) => s + v.totalCost, 0);
    const approved = variations.filter(v => v.status === "approved").reduce((s, v) => s + v.totalCost, 0);
    const pending = variations.filter(v => ["submitted", "under-review", "draft"].includes(v.status))
      .reduce((s, v) => s + v.totalCost, 0);
    return { all, approved, pending };
  }, [variations]);

  if (!projectId) return null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href={`/projects/${projectId}`} className="text-sm text-slate-400 hover:text-slate-200">← Project</Link>
            <span className="text-slate-600">/</span>
            <FileText className="h-5 w-5 text-violet-400" />
            <h1 className="text-xl font-semibold">Variation Agreement Requests</h1>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)} className="bg-violet-600 hover:bg-violet-500">
            <Plus className="h-4 w-4 mr-1" /> New VAR
          </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Summary KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <KPI label="Total VARs" value={String(variations.length)} icon={<FileText className="h-4 w-4" />} />
          <KPI label="Total Value" value={fmtMoney(totals.all)} icon={<DollarSign className="h-4 w-4" />} />
          <KPI label="Approved Δ" value={fmtMoney(totals.approved)} icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />} />
          <KPI label="Pending" value={fmtMoney(totals.pending)} icon={<AlertTriangle className="h-4 w-4 text-yellow-400" />} />
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList className="bg-slate-900 border border-slate-800">
            <TabsTrigger value="vars">Variations ({variations.length})</TabsTrigger>
            <TabsTrigger value="rate-card">Rate Card ({rateCard.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="vars" className="mt-4 space-y-3">
            {isLoading && (
              <div className="text-center py-16 text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin mx-auto" />
              </div>
            )}
            {!isLoading && variations.length === 0 && (
              <div className="text-center py-16 border border-dashed border-slate-800 rounded-lg">
                <FileText className="h-10 w-10 text-slate-700 mx-auto mb-3" />
                <p className="text-slate-400">No variations yet.</p>
                <Button size="sm" onClick={() => setShowCreate(true)} className="mt-3 bg-violet-600 hover:bg-violet-500">
                  <Plus className="h-4 w-4 mr-1" /> Create first VAR
                </Button>
              </div>
            )}
            {variations.map((v) => (
              <VarRow
                key={v.id}
                v={v}
                expanded={expandedId === v.id}
                onToggle={() => setExpandedId(expandedId === v.id ? null : v.id)}
                onDelete={() => {
                  if (confirm(`Delete ${v.varRef}? This cannot be undone.`)) deleteVar.mutate(v.id);
                }}
                onApprove={() => approveVar.mutate(v.id)}
                approving={approveVar.isPending}
                projectId={projectId}
                rateCard={rateCard}
              />
            ))}
          </TabsContent>

          <TabsContent value="rate-card" className="mt-4">
            <RateCardManager projectId={projectId} rows={rateCard} />
          </TabsContent>
        </Tabs>
      </main>

      {/* Create VAR Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-slate-900 border-slate-800 text-slate-100 max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Variation Agreement Request</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="VAR Ref *">
              <Input value={form.varRef} placeholder="VAR-001" onChange={(e) => setForm({ ...form, varRef: e.target.value })} />
            </Field>
            <Field label="Contractor Ref">
              <Input value={form.contractorRef} placeholder="PCO-2026-014" onChange={(e) => setForm({ ...form, contractorRef: e.target.value })} />
            </Field>
            <Field label="Title *" className="col-span-2">
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Description" className="col-span-2">
              <Textarea value={form.description} rows={3} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label="Submitted By">
              <Input value={form.submittedBy} onChange={(e) => setForm({ ...form, submittedBy: e.target.value })} />
            </Field>
            <Field label="Basis of Claim">
              <Select value={form.basisOfClaim} onValueChange={(v) => setForm({ ...form, basisOfClaim: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["change order", "extra work", "scope change", "differing site condition", "other"].map(o =>
                    <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Date Submitted">
              <Input type="date" value={form.dateSubmitted} onChange={(e) => setForm({ ...form, dateSubmitted: e.target.value })} />
            </Field>
            <Field label="Schedule Impact (days)">
              <Input type="number" value={form.scheduleImpactDays}
                onChange={(e) => setForm({ ...form, scheduleImpactDays: Number(e.target.value) || 0 })} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={() => createVar.mutate(form)} disabled={!form.varRef || !form.title || createVar.isPending}
              className="bg-violet-600 hover:bg-violet-500">
              {createVar.isPending && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── KPI tile ────────────────────────────────────────────────────────────────
function KPI({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg px-4 py-3">
      <div className="flex items-center justify-between text-slate-500 text-xs uppercase tracking-wide">
        <span>{label}</span>{icon}
      </div>
      <div className="text-2xl font-semibold mt-1 text-slate-100">{value}</div>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label className="text-xs text-slate-400 mb-1 block">{label}</Label>
      {children}
    </div>
  );
}

// ── Variation row (collapsible) ─────────────────────────────────────────────
function VarRow({ v, expanded, onToggle, onDelete, onApprove, approving, projectId, rateCard }: {
  v: Variation; expanded: boolean; onToggle: () => void; onDelete: () => void;
  onApprove: () => void; approving: boolean; projectId: string; rateCard: RateCardRow[];
}) {
  const sm = STATUS_META[v.status];
  return (
    <div className="border border-slate-800 rounded-lg bg-slate-900/40">
      <button onClick={onToggle} className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-900/60">
        {expanded ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
        <div className="font-mono text-xs text-slate-400 w-24">{v.varRef}</div>
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate">{v.title}</div>
          {v.basisOfClaim && <div className="text-xs text-slate-500 truncate">{v.basisOfClaim}{v.contractorRef ? ` · ${v.contractorRef}` : ""}</div>}
        </div>
        <Badge className={cn("font-normal", sm.cls)}>{sm.label}</Badge>
        <div className="text-right w-28">
          <div className="text-sm font-semibold">{fmtMoney(v.totalCost)}</div>
          {v.scheduleImpactDays !== 0 && (
            <div className="text-xs text-slate-500 flex items-center gap-1 justify-end">
              <Calendar className="h-3 w-3" />{v.scheduleImpactDays > 0 ? "+" : ""}{v.scheduleImpactDays}d
            </div>
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-800 p-4 space-y-4">
          <VarDetail projectId={projectId} variation={v} rateCard={rateCard} />
          <div className="flex justify-between items-center pt-3 border-t border-slate-800">
            <div className="text-xs text-slate-500">
              {v.linkedChangeLogId
                ? <>Linked to Change Log entry <span className="text-slate-300 font-mono">#{v.linkedChangeLogId}</span></>
                : "Not yet pushed to Change Log"}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={onDelete} className="text-red-400 hover:text-red-300">
                <Trash2 className="h-3 w-3 mr-1" /> Delete
              </Button>
              {v.status !== "approved" && (
                <Button size="sm" onClick={onApprove} disabled={approving || v.totalCost === 0}
                  className="bg-emerald-600 hover:bg-emerald-500">
                  {approving ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Send className="h-3 w-3 mr-1" />}
                  Approve &amp; Push to Change Log
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Detail: labor / materials / other line editors ──────────────────────────
function VarDetail({ projectId, variation, rateCard }: { projectId: string; variation: Variation; rateCard: RateCardRow[] }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{
    variation: Variation; labor: LaborLine[]; materials: MaterialLine[]; other: OtherLine[];
  }>({
    queryKey: ["variation-detail", projectId, variation.id],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/variations/${variation.id}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("Failed to load detail");
      return r.json();
    },
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["variation-detail", projectId, variation.id] });
    qc.invalidateQueries({ queryKey: ["variations", projectId] });
  };

  if (isLoading || !data) {
    return <div className="text-center py-8 text-slate-500"><Loader2 className="h-5 w-5 animate-spin mx-auto" /></div>;
  }

  return (
    <div className="space-y-5">
      <LaborSection projectId={projectId} variationId={variation.id} rows={data.labor} rateCard={rateCard} onChanged={invalidate} />
      <MaterialsSection projectId={projectId} variationId={variation.id} rows={data.materials} onChanged={invalidate} />
      <OtherSection projectId={projectId} variationId={variation.id} rows={data.other} onChanged={invalidate} />

      <div className="grid grid-cols-4 gap-3 pt-3 border-t border-slate-800">
        <Totals label="Labor"     value={data.variation.totalLabor}     />
        <Totals label="Materials" value={data.variation.totalMaterials} />
        <Totals label="Other"     value={data.variation.totalOther}     />
        <Totals label="TOTAL"     value={data.variation.totalCost} bold />
      </div>
    </div>
  );
}

function Totals({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={cn("rounded border border-slate-800 px-3 py-2", bold && "bg-violet-500/5 border-violet-500/30")}>
      <div className="text-xs text-slate-500 uppercase tracking-wide">{label}</div>
      <div className={cn("text-base", bold ? "font-bold text-violet-300" : "text-slate-200")}>{fmtMoney(value)}</div>
    </div>
  );
}

// ── Labor section ──────────────────────────────────────────────────────────
function LaborSection({ projectId, variationId, rows, rateCard, onChanged }: {
  projectId: string; variationId: number; rows: LaborLine[]; rateCard: RateCardRow[]; onChanged: () => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState({
    craft: "", rateType: "merit" as RateType, rateCardId: null as number | null,
    hours: 0, baseRate: 0, burdenPct: 35, otFactor: 1,
  });

  const add = async () => {
    if (!draft.craft) return toast({ title: "Craft required", variant: "destructive" });
    const r = await fetch(`${API_BASE}/projects/${projectId}/variations/${variationId}/labor`, {
      method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return toast({ title: "Failed", description: j?.error || "error", variant: "destructive" });
    }
    setDraft({ ...draft, craft: "", hours: 0 });
    onChanged();
  };

  const del = async (id: number) => {
    await fetch(`${API_BASE}/projects/${projectId}/variations/${variationId}/labor/${id}`, {
      method: "DELETE", headers: apiHeaders(),
    });
    onChanged();
  };

  // Pull rate from rate card when craft+rateType selected
  const applyRateCard = (rateCardId: number) => {
    const rc = rateCard.find(r => r.id === rateCardId);
    if (!rc) return;
    setDraft({ ...draft, rateCardId, craft: rc.craft, rateType: rc.rateType, baseRate: rc.baseRate, burdenPct: rc.burdenPct });
  };

  return (
    <section>
      <div className="flex items-center gap-2 mb-2">
        <Hammer className="h-4 w-4 text-amber-400" />
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-300">Labor</h3>
      </div>
      <div className="border border-slate-800 rounded overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-xs text-slate-400 uppercase">
            <tr>
              <th className="px-2 py-1.5 text-left">Craft</th>
              <th className="px-2 py-1.5 text-left">Type</th>
              <th className="px-2 py-1.5 text-right">Hrs</th>
              <th className="px-2 py-1.5 text-right">Base $/hr</th>
              <th className="px-2 py-1.5 text-right">Burden %</th>
              <th className="px-2 py-1.5 text-right">OT</th>
              <th className="px-2 py-1.5 text-right">Total</th>
              <th className="px-2 py-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-t border-slate-800">
                <td className="px-2 py-1.5">{r.craft}</td>
                <td className="px-2 py-1.5">
                  <Badge className={cn("font-normal text-[10px]", RATE_TYPE_META[r.rateType].cls)}>
                    {RATE_TYPE_META[r.rateType].label}
                  </Badge>
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.hours}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">${r.baseRate.toFixed(2)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.burdenPct}%</td>
                <td className="px-2 py-1.5 text-right tabular-nums">×{r.otFactor}</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmtMoney(r.lineTotal)}</td>
                <td className="px-2 py-1.5 text-right">
                  <button onClick={() => del(r.id)} className="text-red-400 hover:text-red-300">
                    <X className="h-3 w-3" />
                  </button>
                </td>
              </tr>
            ))}
            {/* Add-row */}
            <tr className="border-t border-slate-800 bg-slate-900/30">
              <td className="px-2 py-1">
                <Input placeholder="Craft" value={draft.craft} className="h-7 text-xs"
                  onChange={(e) => setDraft({ ...draft, craft: e.target.value, rateCardId: null })} />
              </td>
              <td className="px-2 py-1">
                <Select value={draft.rateType} onValueChange={(v) => setDraft({ ...draft, rateType: v as RateType, rateCardId: null })}>
                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="merit">Merit</SelectItem>
                    <SelectItem value="davis_bacon">Davis-Bacon</SelectItem>
                  </SelectContent>
                </Select>
              </td>
              <td className="px-2 py-1">
                <Input type="number" value={draft.hours} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, hours: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" step="0.01" value={draft.baseRate} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, baseRate: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" value={draft.burdenPct} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, burdenPct: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" step="0.1" value={draft.otFactor} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, otFactor: Number(e.target.value) || 1 })} />
              </td>
              <td className="px-2 py-1 text-right tabular-nums text-xs text-slate-500">
                {fmtMoney(draft.hours * draft.baseRate * (1 + draft.burdenPct / 100) * draft.otFactor)}
              </td>
              <td className="px-2 py-1 text-right">
                <Button size="sm" onClick={add} className="h-7 px-2"><Plus className="h-3 w-3" /></Button>
              </td>
            </tr>
            {/* Rate-card quick-pick */}
            {rateCard.length > 0 && (
              <tr className="bg-slate-900/20">
                <td colSpan={8} className="px-2 py-1.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">Pull from rate card:</span>
                    <Select value="" onValueChange={(v) => applyRateCard(Number(v))}>
                      <SelectTrigger className="h-7 text-xs w-72"><SelectValue placeholder="Select craft × rate type" /></SelectTrigger>
                      <SelectContent>
                        {rateCard.map(rc => (
                          <SelectItem key={rc.id} value={String(rc.id)}>
                            {rc.craft} · {RATE_TYPE_META[rc.rateType].label} · ${rc.baseRate.toFixed(2)}/hr + {rc.burdenPct}%
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ── Materials section ──────────────────────────────────────────────────────
function MaterialsSection({ projectId, variationId, rows, onChanged }: {
  projectId: string; variationId: number; rows: MaterialLine[]; onChanged: () => void;
}) {
  const [draft, setDraft] = useState({ description: "", qty: 0, unit: "ea", unitCost: 0, markupPct: 15 });
  const { toast } = useToast();

  const add = async () => {
    if (!draft.description) return toast({ title: "Description required", variant: "destructive" });
    const r = await fetch(`${API_BASE}/projects/${projectId}/variations/${variationId}/materials`, {
      method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (r.ok) { setDraft({ ...draft, description: "", qty: 0, unitCost: 0 }); onChanged(); }
  };
  const del = async (id: number) => {
    await fetch(`${API_BASE}/projects/${projectId}/variations/${variationId}/materials/${id}`,
      { method: "DELETE", headers: apiHeaders() });
    onChanged();
  };

  return (
    <section>
      <div className="flex items-center gap-2 mb-2">
        <Wrench className="h-4 w-4 text-cyan-400" />
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-300">Materials</h3>
      </div>
      <div className="border border-slate-800 rounded overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-xs text-slate-400 uppercase">
            <tr>
              <th className="px-2 py-1.5 text-left">Description</th>
              <th className="px-2 py-1.5 text-right">Qty</th>
              <th className="px-2 py-1.5 text-left">Unit</th>
              <th className="px-2 py-1.5 text-right">Unit $</th>
              <th className="px-2 py-1.5 text-right">Markup %</th>
              <th className="px-2 py-1.5 text-right">Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-t border-slate-800">
                <td className="px-2 py-1.5">{r.description}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.qty}</td>
                <td className="px-2 py-1.5">{r.unit}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">${r.unitCost.toFixed(2)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.markupPct}%</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmtMoney(r.lineTotal)}</td>
                <td className="px-2 py-1.5 text-right">
                  <button onClick={() => del(r.id)} className="text-red-400 hover:text-red-300"><X className="h-3 w-3" /></button>
                </td>
              </tr>
            ))}
            <tr className="border-t border-slate-800 bg-slate-900/30">
              <td className="px-2 py-1">
                <Input value={draft.description} placeholder="e.g. 1.5&quot; conduit, EMT" className="h-7 text-xs"
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" value={draft.qty} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, qty: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input value={draft.unit} className="h-7 text-xs" onChange={(e) => setDraft({ ...draft, unit: e.target.value })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" step="0.01" value={draft.unitCost} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, unitCost: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" value={draft.markupPct} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, markupPct: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1 text-right tabular-nums text-xs text-slate-500">
                {fmtMoney(draft.qty * draft.unitCost * (1 + draft.markupPct / 100))}
              </td>
              <td className="px-2 py-1 text-right">
                <Button size="sm" onClick={add} className="h-7 px-2"><Plus className="h-3 w-3" /></Button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ── Other (equipment / subcontract / OH / profit) ──────────────────────────
function OtherSection({ projectId, variationId, rows, onChanged }: {
  projectId: string; variationId: number; rows: OtherLine[]; onChanged: () => void;
}) {
  const [draft, setDraft] = useState({ kind: "equipment" as OtherLine["kind"], description: "", qty: 1, unit: "ls", unitCost: 0, markupPct: 10 });
  const { toast } = useToast();
  const add = async () => {
    if (!draft.description) return toast({ title: "Description required", variant: "destructive" });
    const r = await fetch(`${API_BASE}/projects/${projectId}/variations/${variationId}/other`, {
      method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (r.ok) { setDraft({ ...draft, description: "", unitCost: 0 }); onChanged(); }
  };
  const del = async (id: number) => {
    await fetch(`${API_BASE}/projects/${projectId}/variations/${variationId}/other/${id}`,
      { method: "DELETE", headers: apiHeaders() });
    onChanged();
  };

  return (
    <section>
      <div className="flex items-center gap-2 mb-2">
        <Truck className="h-4 w-4 text-emerald-400" />
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-300">Equipment / Subcontract / OH / Profit</h3>
      </div>
      <div className="border border-slate-800 rounded overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-xs text-slate-400 uppercase">
            <tr>
              <th className="px-2 py-1.5 text-left">Kind</th>
              <th className="px-2 py-1.5 text-left">Description</th>
              <th className="px-2 py-1.5 text-right">Qty</th>
              <th className="px-2 py-1.5 text-left">Unit</th>
              <th className="px-2 py-1.5 text-right">Unit $</th>
              <th className="px-2 py-1.5 text-right">Markup %</th>
              <th className="px-2 py-1.5 text-right">Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-t border-slate-800">
                <td className="px-2 py-1.5 capitalize">{r.kind}</td>
                <td className="px-2 py-1.5">{r.description}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.qty}</td>
                <td className="px-2 py-1.5">{r.unit}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">${r.unitCost.toFixed(2)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.markupPct}%</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmtMoney(r.lineTotal)}</td>
                <td className="px-2 py-1.5 text-right">
                  <button onClick={() => del(r.id)} className="text-red-400 hover:text-red-300"><X className="h-3 w-3" /></button>
                </td>
              </tr>
            ))}
            <tr className="border-t border-slate-800 bg-slate-900/30">
              <td className="px-2 py-1">
                <Select value={draft.kind} onValueChange={(v) => setDraft({ ...draft, kind: v as OtherLine["kind"] })}>
                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {OTHER_KINDS.map(k => <SelectItem key={k} value={k} className="capitalize">{k}</SelectItem>)}
                  </SelectContent>
                </Select>
              </td>
              <td className="px-2 py-1">
                <Input value={draft.description} className="h-7 text-xs"
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" value={draft.qty} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, qty: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input value={draft.unit} className="h-7 text-xs"
                  onChange={(e) => setDraft({ ...draft, unit: e.target.value })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" step="0.01" value={draft.unitCost} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, unitCost: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1">
                <Input type="number" value={draft.markupPct} className="h-7 text-xs text-right"
                  onChange={(e) => setDraft({ ...draft, markupPct: Number(e.target.value) || 0 })} />
              </td>
              <td className="px-2 py-1 text-right tabular-nums text-xs text-slate-500">
                {fmtMoney(draft.qty * draft.unitCost * (1 + draft.markupPct / 100))}
              </td>
              <td className="px-2 py-1 text-right">
                <Button size="sm" onClick={add} className="h-7 px-2"><Plus className="h-3 w-3" /></Button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ── Rate Card manager ──────────────────────────────────────────────────────
function RateCardManager({ projectId, rows }: { projectId: string; rows: RateCardRow[] }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [draft, setDraft] = useState({
    craft: "", rateType: "merit" as RateType, baseRate: 0, burdenPct: 35,
    fringePct: 0, effectiveDate: new Date().toISOString().slice(0, 10),
    wageDecisionRef: "", county: "", notes: "",
  });

  const add = async () => {
    if (!draft.craft) return toast({ title: "Craft required", variant: "destructive" });
    const r = await fetch(`${API_BASE}/projects/${projectId}/rate-card`, {
      method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const j = await r.json();
    if (!r.ok) return toast({ title: "Failed", description: j?.error || "error", variant: "destructive" });
    qc.invalidateQueries({ queryKey: ["rate-card", projectId] });
    setDraft({ ...draft, craft: "", baseRate: 0, fringePct: 0, wageDecisionRef: "" });
    toast({ title: "Rate added" });
  };
  const del = async (id: number) => {
    await fetch(`${API_BASE}/projects/${projectId}/rate-card/${id}`, { method: "DELETE", headers: apiHeaders() });
    qc.invalidateQueries({ queryKey: ["rate-card", projectId] });
  };

  // Group by craft for compact display
  const byCraft = useMemo(() => {
    const m: Record<string, RateCardRow[]> = {};
    for (const r of rows) (m[r.craft] ??= []).push(r);
    return m;
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="border border-slate-800 rounded-lg bg-slate-900/40 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Settings2 className="h-4 w-4 text-violet-400" />
          <h3 className="text-sm font-semibold">Add rate row</h3>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Field label="Craft *">
            <Input value={draft.craft} placeholder="Electrician" onChange={(e) => setDraft({ ...draft, craft: e.target.value })} />
          </Field>
          <Field label="Rate Type">
            <Select value={draft.rateType} onValueChange={(v) => setDraft({ ...draft, rateType: v as RateType })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="merit">Merit</SelectItem>
                <SelectItem value="davis_bacon">Davis-Bacon</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Base $/hr *">
            <Input type="number" step="0.01" value={draft.baseRate}
              onChange={(e) => setDraft({ ...draft, baseRate: Number(e.target.value) || 0 })} />
          </Field>
          <Field label="Burden %">
            <Input type="number" value={draft.burdenPct}
              onChange={(e) => setDraft({ ...draft, burdenPct: Number(e.target.value) || 0 })} />
          </Field>
          <Field label="Fringe % (DB only)">
            <Input type="number" value={draft.fringePct}
              onChange={(e) => setDraft({ ...draft, fringePct: Number(e.target.value) || 0 })} />
          </Field>
          <Field label="Effective Date">
            <Input type="date" value={draft.effectiveDate}
              onChange={(e) => setDraft({ ...draft, effectiveDate: e.target.value })} />
          </Field>
          <Field label="Wage Decision Ref">
            <Input value={draft.wageDecisionRef} placeholder="KS20240015"
              onChange={(e) => setDraft({ ...draft, wageDecisionRef: e.target.value })} />
          </Field>
          <Field label="County">
            <Input value={draft.county} placeholder="Wyandotte"
              onChange={(e) => setDraft({ ...draft, county: e.target.value })} />
          </Field>
        </div>
        <div className="flex justify-end mt-3">
          <Button onClick={add} size="sm" className="bg-violet-600 hover:bg-violet-500">
            <Plus className="h-3 w-3 mr-1" /> Add rate
          </Button>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="text-center py-12 border border-dashed border-slate-800 rounded text-slate-500">
          No rate card rows yet. Add a craft above to start.
        </div>
      )}

      {Object.entries(byCraft).map(([craft, list]) => (
        <div key={craft} className="border border-slate-800 rounded-lg bg-slate-900/40 overflow-hidden">
          <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 text-sm font-semibold">{craft}</div>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-1.5 text-left">Type</th>
                <th className="px-3 py-1.5 text-right">Base $/hr</th>
                <th className="px-3 py-1.5 text-right">Burden %</th>
                <th className="px-3 py-1.5 text-right">Fringe %</th>
                <th className="px-3 py-1.5 text-right">All-in $/hr</th>
                <th className="px-3 py-1.5 text-left">Effective</th>
                <th className="px-3 py-1.5 text-left">WD Ref / County</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map(r => {
                const allIn = r.baseRate * (1 + r.burdenPct / 100);
                return (
                  <tr key={r.id} className="border-t border-slate-800">
                    <td className="px-3 py-1.5">
                      <Badge className={cn("font-normal text-[10px]", RATE_TYPE_META[r.rateType].cls)}>
                        {RATE_TYPE_META[r.rateType].label}
                      </Badge>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">${r.baseRate.toFixed(2)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{r.burdenPct}%</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{r.fringePct}%</td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-semibold">${allIn.toFixed(2)}</td>
                    <td className="px-3 py-1.5 text-xs text-slate-400">{r.effectiveDate}</td>
                    <td className="px-3 py-1.5 text-xs text-slate-400">
                      {r.wageDecisionRef || "—"}{r.county ? ` · ${r.county}` : ""}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button onClick={() => del(r.id)} className="text-red-400 hover:text-red-300">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
