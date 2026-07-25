import { useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Trash2, ChevronDown, ChevronUp, AlertTriangle, Info, ArrowDownToLine, ArrowUpFromLine, Settings2, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

const API_BASE = getApiBase();

interface PartListing {
  id: number; partNumber: string; description: string; manufacturer: string;
  category: string; unitOfMeasure: string; unitCost: number | null;
  safetyRelated: boolean; qaLevel: string; hazmat: boolean;
  totalOnHand: number; reorderPoint: number | null;
  notes: string; createdAt: string;
}
interface InventoryRow {
  id: number; partId: number; location: string; binLocation: string;
  onHand: number; reserved: number;
  minLevel: number | null; maxLevel: number | null; reorderPoint: number | null;
  lastCountDate: string | null; updatedAt: string;
}
interface TxRow {
  id: number; partId: number; inventoryId: number | null; woId: number | null;
  txType: string; quantity: number; performedBy: string; performedAt: string; notes: string;
}

const EMPTY_PART = {
  partNumber: "", description: "", manufacturer: "", mfrPartNumber: "",
  category: "general", unitOfMeasure: "EA", unitCost: "", leadTimeDays: "",
  safetyRelated: false, qaLevel: "commercial", hazmat: false, notes: "",
};

const QA_LEVELS = ["CGI", "QL1", "QL2", "QL3", "commercial"];
const TX_TYPES = ["receive", "issue", "return", "adjust", "count"];

export default function PartsInventoryPage() {
  const [, params] = useRoute("/projects/:id/parts-inventory");
  const projectId = params?.id;
  const { toast } = useToast();
  const { userEmail } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_PART });

  const { data: parts = [], isLoading } = useQuery<PartListing[]>({
    queryKey: ["parts", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/parts`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: () => fetch(`${API_BASE}/api/projects/${projectId}/parts`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({
        ...form,
        unitCost: form.unitCost ? Number(form.unitCost) : null,
        leadTimeDays: form.leadTimeDays ? Number(form.leadTimeDays) : null,
      }),
    }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["parts", projectId] });
        toast({ title: "Part added to catalog" });
        setShowForm(false); setForm({ ...EMPTY_PART });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/parts/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["parts", projectId] }); toast({ title: "Deleted" }); },
  });

  const f = (k: keyof typeof EMPTY_PART, v: any) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <Package className="w-6 h-6 text-primary" /> Parts Inventory
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Catalog, on-hand stock, and an append-only audit trail of every receive, issue, return, adjust and count.
          </p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> New Part
        </Button>
      </div>

      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-sm text-foreground/90 leading-relaxed">
          Stock movements are atomic — issuing more than the on-hand count returns a 409 with the actual stock level rather than silently going negative. Safety-related parts and QA-level (CGI/QL1-3) flags are preserved per ASME NQA-1 for procurement traceability.
        </p>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-foreground">Add part to catalog</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Part Number *"><Input value={form.partNumber} onChange={e => f("partNumber", e.target.value)} /></Field>
            <Field label="Description"><Input value={form.description} onChange={e => f("description", e.target.value)} /></Field>
            <Field label="Manufacturer"><Input value={form.manufacturer} onChange={e => f("manufacturer", e.target.value)} /></Field>
            <Field label="Mfr Part Number"><Input value={form.mfrPartNumber} onChange={e => f("mfrPartNumber", e.target.value)} /></Field>
            <Field label="Category"><Input value={form.category} onChange={e => f("category", e.target.value)} /></Field>
            <Field label="UoM"><Input value={form.unitOfMeasure} onChange={e => f("unitOfMeasure", e.target.value)} /></Field>
            <Field label="Unit Cost"><Input type="number" step="0.01" value={form.unitCost} onChange={e => f("unitCost", e.target.value)} /></Field>
            <Field label="Lead Time (days)"><Input type="number" value={form.leadTimeDays} onChange={e => f("leadTimeDays", e.target.value)} /></Field>
            <Field label="QA Level">
              <select value={form.qaLevel} onChange={e => f("qaLevel", e.target.value)}
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground">
                {QA_LEVELS.map(q => <option key={q} value={q}>{q}</option>)}
              </select>
            </Field>
            <div className="flex items-center gap-4 pt-6">
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input type="checkbox" checked={form.safetyRelated} onChange={e => f("safetyRelated", e.target.checked)} />
                Safety-related
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input type="checkbox" checked={form.hazmat} onChange={e => f("hazmat", e.target.checked)} />
                Hazmat
              </label>
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => addMut.mutate()} disabled={!form.partNumber || addMut.isPending} className="bg-primary text-primary-foreground">
              {addMut.isPending ? "Saving…" : "Add"}
            </Button>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : parts.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground">
          No parts yet. Click <span className="text-foreground font-medium">New Part</span> to start the catalog.
        </div>
      ) : (
        <div className="space-y-2">
          {parts.map(p => {
            const isOpen = expanded === p.id;
            const low = p.reorderPoint != null && Number(p.totalOnHand) <= Number(p.reorderPoint);
            return (
              <div key={p.id} className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <button onClick={() => setExpanded(isOpen ? null : p.id)} className="text-muted-foreground hover:text-foreground">
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm text-foreground font-semibold">{p.partNumber}</span>
                      <span className="text-foreground truncate">{p.description}</span>
                      {p.safetyRelated && <Badge className="bg-yellow-500/10 text-yellow-400 border-yellow-500/20 text-xs">SR</Badge>}
                      {p.qaLevel !== "commercial" && <Badge className="bg-violet-500/10 text-violet-400 border-violet-500/20 text-xs">{p.qaLevel}</Badge>}
                      {p.hazmat && <Badge className="bg-orange-500/10 text-orange-400 border-orange-500/20 text-xs">HAZMAT</Badge>}
                      {low && <Badge className="bg-red-500/10 text-red-400 border-red-500/20 text-xs gap-1"><AlertTriangle className="w-3 h-3" />reorder</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">{p.manufacturer || "—"} · {p.category}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-mono text-foreground">{Number(p.totalOnHand).toFixed(2)} <span className="text-xs text-muted-foreground">{p.unitOfMeasure}</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground">on hand</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => deleteMut.mutate(p.id)}>
                    <Trash2 className="w-3 h-3 text-red-400" />
                  </Button>
                </div>
                {isOpen && <PartInventoryPanel partId={p.id} unitOfMeasure={p.unitOfMeasure} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>{children}</div>;
}

function PartInventoryPanel({ partId, unitOfMeasure }: { partId: number; unitOfMeasure: string }) {
  const { toast } = useToast();
  const { userEmail } = useAuth();
  const qc = useQueryClient();
  const { data: inv = [] } = useQuery<InventoryRow[]>({
    queryKey: ["inventory", partId],
    queryFn: () => fetch(`${API_BASE}/api/parts/${partId}/inventory`, { headers: apiHeaders() }).then(r => r.json()),
  });
  const { data: txs = [] } = useQuery<TxRow[]>({
    queryKey: ["tx", partId],
    queryFn: () => fetch(`${API_BASE}/api/parts/${partId}/transactions`, { headers: apiHeaders() }).then(r => r.json()),
  });
  const [locForm, setLocForm] = useState({ location: "MAIN", binLocation: "", onHand: "0", reorderPoint: "" });
  const [txForm, setTxForm] = useState({ inventoryId: "", txType: "receive", quantity: "", notes: "" });

  const addLocMut = useMutation({
    mutationFn: () => fetch(`${API_BASE}/api/parts/${partId}/inventory`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({
        location: locForm.location,
        binLocation: locForm.binLocation,
        onHand: Number(locForm.onHand) || 0,
        reorderPoint: locForm.reorderPoint ? Number(locForm.reorderPoint) : null,
      }),
    }).then(r => r.json()),
    onSuccess: (r) => {
      if (r.ok) {
        qc.invalidateQueries({ queryKey: ["inventory", partId] });
        qc.invalidateQueries({ queryKey: ["parts"] });
        setLocForm({ location: "MAIN", binLocation: "", onHand: "0", reorderPoint: "" });
      } else {
        toast({ title: "Error", description: r.error, variant: "destructive" });
      }
    },
  });

  const txMut = useMutation({
    mutationFn: () => fetch(`${API_BASE}/api/parts/${partId}/transactions`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({
        inventoryId: Number(txForm.inventoryId),
        txType: txForm.txType,
        quantity: Number(txForm.quantity),
        performedBy: userEmail || "system",
        notes: txForm.notes,
      }),
    }).then(async r => ({ status: r.status, body: await r.json() })),
    onSuccess: ({ status, body }) => {
      if (status === 200) {
        qc.invalidateQueries({ queryKey: ["inventory", partId] });
        qc.invalidateQueries({ queryKey: ["tx", partId] });
        qc.invalidateQueries({ queryKey: ["parts"] });
        setTxForm(p => ({ ...p, quantity: "", notes: "" }));
        toast({ title: `Posted ${txForm.txType}`, description: `On hand now ${body.onHandAfter}` });
      } else if (status === 409) {
        toast({ title: "Insufficient stock", description: `Only ${body.onHand} on hand`, variant: "destructive" });
      } else {
        toast({ title: "Error", description: body.error, variant: "destructive" });
      }
    },
  });

  return (
    <div className="border-t border-border bg-background/50 px-4 py-4 space-y-5">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Settings2 className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Stock by location</span>
        </div>
        {inv.length === 0 ? (
          <div className="pl-6 text-xs text-muted-foreground">No storage locations defined for this part. Add one below to start tracking stock.</div>
        ) : (
          <div className="pl-6 space-y-1">
            {inv.map(i => (
              <div key={i.id} className="text-sm flex items-center gap-3 py-1 border-b border-border/50 last:border-0">
                <span className="font-mono text-xs text-muted-foreground w-32">{i.location}{i.binLocation ? ` / ${i.binLocation}` : ""}</span>
                <span className="font-mono text-foreground flex-1">{Number(i.onHand).toFixed(2)} {unitOfMeasure}</span>
                {i.reorderPoint != null && <span className="text-xs text-muted-foreground">reorder ≤ {Number(i.reorderPoint).toFixed(2)}</span>}
                {i.lastCountDate && <span className="text-xs text-muted-foreground">counted {i.lastCountDate}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 pt-2 pl-6">
          <Input placeholder="Location" value={locForm.location} onChange={e => setLocForm(f => ({ ...f, location: e.target.value }))} />
          <Input placeholder="Bin" value={locForm.binLocation} onChange={e => setLocForm(f => ({ ...f, binLocation: e.target.value }))} />
          <Input type="number" step="0.01" placeholder="Initial on-hand" value={locForm.onHand} onChange={e => setLocForm(f => ({ ...f, onHand: e.target.value }))} />
          <Input type="number" step="0.01" placeholder="Reorder point" value={locForm.reorderPoint} onChange={e => setLocForm(f => ({ ...f, reorderPoint: e.target.value }))} />
          <Button size="sm" onClick={() => locForm.location && addLocMut.mutate()}>Add location</Button>
        </div>
      </div>

      {inv.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            {txForm.txType === "issue" ? <ArrowUpFromLine className="w-4 h-4 text-primary" /> : <ArrowDownToLine className="w-4 h-4 text-primary" />}
            <span className="text-sm font-semibold text-foreground">Post transaction</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 pl-6">
            <select value={txForm.inventoryId} onChange={e => setTxForm(f => ({ ...f, inventoryId: e.target.value }))}
              className="bg-background border border-border rounded-md px-2 py-2 text-sm text-foreground">
              <option value="">— location —</option>
              {inv.map(i => <option key={i.id} value={i.id}>{i.location}{i.binLocation ? `/${i.binLocation}` : ""}</option>)}
            </select>
            <select value={txForm.txType} onChange={e => setTxForm(f => ({ ...f, txType: e.target.value }))}
              className="bg-background border border-border rounded-md px-2 py-2 text-sm text-foreground">
              {TX_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <Input type="number" step="0.01" placeholder={txForm.txType === "count" ? "New count" : "Quantity"} value={txForm.quantity} onChange={e => setTxForm(f => ({ ...f, quantity: e.target.value }))} />
            <Input placeholder="Notes" value={txForm.notes} onChange={e => setTxForm(f => ({ ...f, notes: e.target.value }))} className="md:col-span-2" />
            <Button size="sm" onClick={() => txForm.inventoryId && Number(txForm.quantity) >= 0 && txMut.mutate()} disabled={txMut.isPending}>
              {txMut.isPending ? "…" : "Post"}
            </Button>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 mb-2">
          <ClipboardList className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Transaction history</span>
          <Badge variant="outline" className="text-xs">{txs.length}</Badge>
        </div>
        {txs.length === 0 ? (
          <div className="pl-6 text-xs text-muted-foreground">No transactions yet.</div>
        ) : (
          <div className="pl-6 space-y-0.5 max-h-64 overflow-y-auto">
            {txs.map(t => (
              <div key={t.id} className="text-xs flex items-center gap-3 py-1 border-b border-border/50 last:border-0">
                <span className="font-mono text-muted-foreground w-36">{t.performedAt.slice(0,16).replace("T", " ")}</span>
                <span className={`font-mono w-20 ${t.quantity < 0 ? "text-red-400" : "text-primary"}`}>{t.txType}</span>
                <span className={`font-mono w-20 text-right ${t.quantity < 0 ? "text-red-400" : "text-foreground"}`}>{t.quantity > 0 ? "+" : ""}{Number(t.quantity).toFixed(2)}</span>
                <span className="text-muted-foreground flex-1 truncate">{t.notes || (t.woId ? `WO #${t.woId}` : "")}</span>
                <span className="text-muted-foreground truncate">{t.performedBy}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
