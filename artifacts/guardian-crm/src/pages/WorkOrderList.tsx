import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useListCrmContacts, useListCrmDeals } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { crmFetch } from "@/lib/crm-api";
import {
  ClipboardList, Plus, X, Loader2, AlertTriangle,
  Clock, CheckCircle2, Circle, ChevronRight, GitBranch,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface WorkOrder {
  id: number;
  contactId: number;
  dealId?: number | null;
  title: string;
  description?: string | null;
  type: string;
  priority: string;
  status: string;
  assignee?: string | null;
  estimatedHours?: number | null;
  dueDate?: string | null;
  baselineHash?: string | null;
  currentHash?: string | null;
  changeOrderCount: number;
  crtaReceiptHash?: string | null;
  contactName?: string | null;
  dealTitle?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_META: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  draft:       { label: "DRAFT",       color: "text-muted-foreground border-border/40",         icon: Circle },
  open:        { label: "OPEN",        color: "text-blue-400 border-blue-700/40 bg-blue-900/20",   icon: Circle },
  in_progress: { label: "IN PROGRESS", color: "text-yellow-400 border-yellow-700/40 bg-yellow-900/20", icon: Clock },
  review:      { label: "REVIEW",      color: "text-purple-400 border-purple-700/40 bg-purple-900/20", icon: Clock },
  closed:      { label: "CLOSED",      color: "text-emerald-400 border-emerald-700/40 bg-emerald-900/20", icon: CheckCircle2 },
  cancelled:   { label: "CANCELLED",   color: "text-red-400 border-red-700/40",                  icon: X },
};

const PRIORITY_COLOR: Record<string, string> = {
  low:      "text-muted-foreground",
  medium:   "text-yellow-400",
  high:     "text-orange-400",
  critical: "text-red-400 font-bold",
};

const TYPES = ["implementation","assessment","integration","audit","remediation"];
const PRIORITIES = ["low","medium","high","critical"];

function field(id: string, label: string, children: React.ReactNode) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

// ── Create Modal ──────────────────────────────────────────────────────────────

function CreateModal({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: () => void }) {
  const { data: contacts } = useListCrmContacts({});
  const { data: deals } = useListCrmDeals({});
  const [form, setForm] = useState({
    contactId: "", dealId: "", title: "", description: "",
    type: "implementation", priority: "medium", assignee: "", estimatedHours: "", dueDate: "",
  });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.contactId || !form.title) { setErr("Contact and title required."); return; }
    setErr("");
    setLoading(true);
    try {
      const body: Record<string, unknown> = {
        contactId: parseInt(form.contactId),
        title: form.title,
        description: form.description || undefined,
        type: form.type,
        priority: form.priority,
        assignee: form.assignee || undefined,
        estimatedHours: form.estimatedHours ? parseFloat(form.estimatedHours) : undefined,
        dueDate: form.dueDate || undefined,
      };
      if (form.dealId) body.dealId = parseInt(form.dealId);
      const res = await crmFetch("/api/crm/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error((e as {error?:string}).error ?? `HTTP ${res.status}`); }
      onCreated();
      onOpenChange(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to create work order");
    } finally {
      setLoading(false);
    }
  }

  const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 gap-0 border-border rounded-none max-h-[100dvh] flex flex-col">
        <DialogHeader className="px-5 py-3 border-b border-border flex-shrink-0 text-left">
          <DialogTitle className="text-sm font-bold font-mono tracking-wider">CREATE WORK ORDER</DialogTitle>
          <DialogDescription className="text-[10px] font-mono text-muted-foreground">
            WOCO-CR baseline will be minted on save
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto flex-1">
          <form onSubmit={submit} className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {field("f-contact", "Contact *", (
                <select id="f-contact" className={inp} value={form.contactId} onChange={e => set("contactId", e.target.value)}>
                  <option value="">— select contact —</option>
                  {contacts?.map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} · {c.company}</option>)}
                </select>
              ))}
              {field("f-deal", "Linked Deal", (
                <select id="f-deal" className={inp} value={form.dealId} onChange={e => set("dealId", e.target.value)}>
                  <option value="">— none —</option>
                  {deals?.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              ))}
            </div>

            {field("f-title", "Title *", <input id="f-title" className={inp} value={form.title} onChange={e => set("title", e.target.value)} placeholder="CMMC L2 Implementation — Phase 1" />)}
            {field("f-description", "Description", <textarea id="f-description" className={inp + " resize-none h-20 sm:h-16"} value={form.description} onChange={e => set("description", e.target.value)} placeholder="Scope, deliverables, success criteria…" />)}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {field("f-type", "Type", (
                <select id="f-type" className={inp} value={form.type} onChange={e => set("type", e.target.value)}>
                  {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              ))}
              {field("f-priority", "Priority", (
                <select id="f-priority" className={inp} value={form.priority} onChange={e => set("priority", e.target.value)}>
                  {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {field("f-assignee", "Assignee",   <input id="f-assignee" className={inp} value={form.assignee}       onChange={e => set("assignee",       e.target.value)} placeholder="Jane Smith" />)}
              {field("f-hours", "Est. Hours", <input id="f-hours" className={inp} type="number" min="0" step="0.5" value={form.estimatedHours} onChange={e => set("estimatedHours", e.target.value)} placeholder="40" />)}
              {field("f-due", "Due Date",   <input id="f-due" className={inp} type="date" value={form.dueDate} onChange={e => set("dueDate", e.target.value)} />)}
            </div>

            {err && <p className="text-xs text-red-400 font-mono">{err}</p>}

            <div className="flex gap-2 pt-2 pb-2">
              <Button type="submit" disabled={loading} className="font-mono rounded-none gap-2 flex-1 h-11 sm:h-9">
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {loading ? "MINTING WOCO-CR…" : "CREATE WORK ORDER"}
              </Button>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="font-mono rounded-none h-11 sm:h-9">CANCEL</Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function WorkOrderList() {
  const [showCreate, setShowCreate] = useState(false);
  const [workOrders, setWorkOrders] = useState<WorkOrder[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const requestId = useRef(0);
  const mounted = useRef(true);

  const loadWorkOrders = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await crmFetch("/api/crm/work-orders");
      if (!res.ok) {
        const e = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(e.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid work order list response.");
      if (mounted.current && currentRequest === requestId.current) setWorkOrders(data);
    } catch (e) {
      if (mounted.current && currentRequest === requestId.current) {
        setLoadError(e instanceof Error ? e.message : "Failed to load work orders");
      }
    } finally {
      if (mounted.current && currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadWorkOrders();
    return () => { mounted.current = false; requestId.current++; };
  }, [loadWorkOrders]);

  const safeWorkOrders = Array.isArray(workOrders) ? workOrders : [];
  const filtered = filterStatus === "all"
    ? safeWorkOrders
    : safeWorkOrders.filter(w => w.status === filterStatus);

  return (
    <div className="space-y-6 h-full flex flex-col">
      <CreateModal open={showCreate} onOpenChange={setShowCreate} onCreated={loadWorkOrders} />

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Work Orders</h1>
          <p className="text-sm text-muted-foreground font-mono">WOCO-CR · BSLN-CR · CHANGE MANAGEMENT · GOV^RND</p>
        </div>
        <Button className="font-mono rounded-none gap-2 w-full sm:w-auto h-11 sm:h-9" onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4 shrink-0" /> CREATE WORK ORDER
        </Button>
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap gap-2 flex-shrink-0">
        {["all", ...Object.keys(STATUS_META)].map(s => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            className={`text-[10px] font-mono uppercase px-2.5 py-1 border transition-colors ${
              filterStatus === s ? "border-primary bg-primary/10 text-primary" : "border-border/40 text-muted-foreground hover:border-primary/40"
            }`}
          >
            {s === "all" ? "ALL" : STATUS_META[s].label}
            {s !== "all" && (workOrders ?? []).length > 0 && (
              <span className="ml-1.5 opacity-60">
                {(workOrders ?? []).filter(w => w.status === s).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        {loading ? (
          <div className="flex items-center justify-center h-32 gap-2 text-primary font-mono text-sm animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin" /> LOADING WORK ORDERS…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center h-32 text-red-400 font-mono text-sm gap-2">
            <AlertTriangle className="w-5 h-5" />
            <span>FAILED TO LOAD WORK ORDERS: {loadError}</span>
            <button onClick={loadWorkOrders} className="text-primary underline">RETRY</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-muted-foreground font-mono text-sm gap-2">
            <ClipboardList className="w-8 h-8 opacity-20" />
            NO WORK ORDERS FOUND
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-sidebar sticky top-0 z-10">
              <tr className="border-b border-border/50">
                <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase text-muted-foreground">Work Order</th>
                <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase text-muted-foreground">Contact</th>
                <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase text-muted-foreground">Type</th>
                <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase text-muted-foreground">Priority</th>
                <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase text-muted-foreground">Status</th>
                <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase text-muted-foreground">Changes</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {filtered.map(wo => {
                const sm = STATUS_META[wo.status] ?? STATUS_META.draft;
                const StatusIcon = sm.icon;
                const hasDrift = wo.changeOrderCount > 0;
                return (
                  <tr key={wo.id} className="border-b border-border/30 hover:bg-sidebar-accent/20 group">
                    <td className="px-4 py-3">
                      <div className="font-medium group-hover:text-primary transition-colors">{wo.title}</div>
                      {wo.description && (
                        <div className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{wo.description}</div>
                      )}
                      {wo.baselineHash && (
                        <div className="text-[10px] font-mono text-muted-foreground/50 mt-0.5">
                          {hasDrift ? "REV" : "BASE"}: {(wo.currentHash ?? wo.baselineHash).slice(7, 21)}…
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm">{wo.contactName ?? "—"}</div>
                      {wo.dealTitle && <div className="text-xs text-muted-foreground">{wo.dealTitle}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-mono text-muted-foreground uppercase">{wo.type}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-mono uppercase ${PRIORITY_COLOR[wo.priority]}`}>{wo.priority}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 border ${sm.color}`}>
                        <StatusIcon className="w-2.5 h-2.5" />
                        {sm.label}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className={`flex items-center gap-1 text-xs font-mono ${hasDrift ? "text-orange-400" : "text-muted-foreground/50"}`}>
                        <GitBranch className="w-3 h-3" />
                        {wo.changeOrderCount} CO{wo.changeOrderCount !== 1 ? "s" : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/work-orders/${wo.id}`} className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground hover:text-primary transition-colors">
                        OPEN <ChevronRight className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
