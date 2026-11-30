import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { crmFetch } from "@/lib/crm-api";
import {
  ArrowLeft, GitBranch, CheckCircle2, XCircle, Loader2,
  AlertTriangle, Clock, X, Plus, Shield, ChevronDown, ChevronUp,
  Lock, Activity, Mail, FileText, Send, ClipboardList,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ChangeOrder {
  id: number;
  workOrderId: number;
  sequenceNumber: number;
  changeType: string;
  title: string;
  description: string;
  justification?: string | null;
  impactAssessment?: string | null;
  previousBaseline?: Record<string, unknown> | null;
  newBaseline?: Record<string, unknown> | null;
  status: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  implementedAt?: string | null;
  prevReceiptHash?: string | null;
  crtaReceiptHash?: string | null;
  govCoSig?: string | null;
  chainPosition: number;
  createdAt: string;
}

interface WorkOrderDetail {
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
  actualHours?: number | null;
  dueDate?: string | null;
  baselineHash?: string | null;
  currentHash?: string | null;
  changeOrderCount: number;
  crtaReceiptHash?: string | null;
  contactName?: string | null;
  contactCompany?: string | null;
  dealTitle?: string | null;
  changeOrders: ChangeOrder[];
  createdAt: string;
  updatedAt: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const CO_STATUS: Record<string, { label: string; color: string }> = {
  proposed:     { label: "PROPOSED",     color: "text-blue-400 border-blue-700/40 bg-blue-900/20" },
  under_review: { label: "UNDER REVIEW", color: "text-purple-400 border-purple-700/40 bg-purple-900/20" },
  approved:     { label: "APPROVED",     color: "text-yellow-400 border-yellow-700/40 bg-yellow-900/20" },
  rejected:     { label: "REJECTED",     color: "text-red-400 border-red-700/40 bg-red-900/20" },
  implemented:  { label: "IMPLEMENTED",  color: "text-emerald-400 border-emerald-700/40 bg-emerald-900/20" },
};

const CHANGE_TYPES = ["scope","schedule","budget","compliance","technical","personnel"];

function shortHash(h?: string | null) { return h ? h.slice(7, 21) + "…" : "—"; }

// ── Propose Change Order Modal ────────────────────────────────────────────────

function ProposeModal({ open, onOpenChange, workOrderId, currentHash, onCreated }: {
  open: boolean; onOpenChange: (open: boolean) => void; workOrderId: number; currentHash?: string | null; onCreated: () => void;
}) {
  const [form, setForm] = useState({
    changeType: "scope", title: "", description: "", justification: "", impactAssessment: "",
  });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title || !form.description) { setErr("Title and description required."); return; }
    setErr("");
    setLoading(true);
    try {
      const res = await crmFetch(`/api/crm/work-orders/${workOrderId}/change-orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          previousBaseline: { capturedHash: currentHash },
        }),
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error((e as {error?:string}).error ?? `HTTP ${res.status}`); }
      onCreated();
      onOpenChange(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed");
    } finally { setLoading(false); }
  }

  const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 gap-0 border-border rounded-none max-h-[100dvh] flex flex-col">
        <DialogHeader className="px-5 py-3 border-b border-border flex-shrink-0 text-left">
          <DialogTitle className="text-sm font-bold font-mono tracking-wider">PROPOSE CHANGE ORDER</DialogTitle>
          <DialogDescription className="text-[10px] font-mono text-muted-foreground">
            Baseline: {shortHash(currentHash)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="p-5 space-y-3 overflow-y-auto">
          <div className="space-y-1">
            <label htmlFor="f-changeType" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Change Type</label>
            <select id="f-changeType" className={inp} value={form.changeType} onChange={e => set("changeType", e.target.value)}>
              {CHANGE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="f-title" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Title *</label>
            <input id="f-title" className={inp} value={form.title} onChange={e => set("title", e.target.value)} placeholder="Add POAM remediation milestone to scope" />
          </div>
          <div className="space-y-1">
            <label htmlFor="f-desc" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Description *</label>
            <textarea id="f-desc" className={inp + " resize-none h-20"} value={form.description} onChange={e => set("description", e.target.value)} placeholder="What exactly is changing and why…" />
          </div>
          <div className="space-y-1">
            <label htmlFor="f-just" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Justification</label>
            <textarea id="f-just" className={inp + " resize-none h-14"} value={form.justification} onChange={e => set("justification", e.target.value)} placeholder="Business or regulatory reason for this change…" />
          </div>
          <div className="space-y-1">
            <label htmlFor="f-impact" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Impact Assessment</label>
            <textarea id="f-impact" className={inp + " resize-none h-14"} value={form.impactAssessment} onChange={e => set("impactAssessment", e.target.value)} placeholder="Schedule, cost, compliance posture impact…" />
          </div>
          {err && <p className="text-xs text-red-400 font-mono">{err}</p>}
          <div className="flex flex-col sm:flex-row gap-2 pt-3 mt-2">
            <Button type="submit" disabled={loading} className="font-mono rounded-none gap-2 flex-1 h-11 sm:h-9">
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "SUBMITTING…" : "PROPOSE CHANGE ORDER"}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="font-mono rounded-none h-11 sm:h-9 w-full sm:w-auto">CANCEL</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Change Order Card ─────────────────────────────────────────────────────────

export function ChangeOrderCard({ co, onAction }: { co: ChangeOrder; onAction: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [approvedBy, setApprovedBy] = useState("Guardian Posse");
  const sm = CO_STATUS[co.status] ?? CO_STATUS.proposed;

  async function doAction(action: "approve" | "reject" | "implement") {
    setLoading(action);
    setActionError("");
    try {
      const url = action === "implement"
        ? `/api/crm/change-orders/${co.id}/implement`
        : `/api/crm/change-orders/${co.id}/${action}`;
      const res = await crmFetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "approve" ? { approvedBy } : {}),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      onAction();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    } finally { setLoading(null); }
  }

  return (
    <div className="border border-border/50 bg-card/20">
      <div className="flex items-start gap-3 p-4">
        {/* Chain position indicator */}
        <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
          <div className="w-6 h-6 rounded-full border border-border/60 flex items-center justify-center text-[10px] font-mono text-muted-foreground">
            {co.chainPosition}
          </div>
          <div className="w-px flex-1 bg-border/30 min-h-[20px]" />
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <div className="font-medium text-sm">
                CO-{String(co.sequenceNumber).padStart(3, "0")} · {co.title}
              </div>
              <div className="text-[10px] font-mono text-muted-foreground mt-0.5 uppercase">
                {co.changeType} change · {new Date(co.createdAt).toLocaleDateString()}
              </div>
            </div>
            <div className={`text-[10px] font-mono px-1.5 py-0.5 border shrink-0 ${sm.color}`}>{sm.label}</div>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed">{co.description}</p>

          {/* Expand toggle */}
          <button
            onClick={() => setExpanded(e => !e)}
            className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/60 hover:text-muted-foreground transition-colors"
          >
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {expanded ? "COLLAPSE" : "DETAILS + RECEIPT"}
          </button>

          {expanded && (
            <div className="space-y-2 pt-1">
              {co.justification && (
                <div className="text-xs text-muted-foreground border-l-2 border-primary/30 pl-2">
                  <span className="font-mono opacity-60">Justification: </span>{co.justification}
                </div>
              )}
              {co.impactAssessment && (
                <div className="text-xs text-muted-foreground border-l-2 border-orange-700/40 pl-2">
                  <span className="font-mono opacity-60">Impact: </span>{co.impactAssessment}
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 bg-black/20 p-2">
                {[
                  ["Prev Hash", shortHash(co.prevReceiptHash)],
                  ["CHOR-CR Hash", co.crtaReceiptHash ? shortHash(co.crtaReceiptHash) : "—"],
                  ["Gov Co-Sig", co.govCoSig ? co.govCoSig.slice(0, 28) + "…" : "—"],
                  ["Approved By", co.approvedBy ?? "—"],
                  ["Approved At", co.approvedAt ? new Date(co.approvedAt).toLocaleString() : "—"],
                  ["Implemented", co.implementedAt ? new Date(co.implementedAt).toLocaleString() : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-mono text-muted-foreground/50">{k}: </span>
                    <span className="text-[10px] font-mono text-muted-foreground">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {actionError && (
            <p className="text-xs text-red-400 font-mono border border-red-700/30 bg-red-900/10 px-2 py-1 flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3 shrink-0" /> {actionError}
            </p>
          )}

          {/* Action buttons */}
          {co.status === "proposed" && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <input
                className="bg-background border border-border/60 px-2 py-1 text-xs font-mono rounded-none w-32 focus:outline-none focus:border-primary"
                value={approvedBy}
                onChange={e => setApprovedBy(e.target.value)}
                placeholder="Approved by"
              />
              <button
                onClick={() => doAction("approve")}
                disabled={!!loading}
                className="flex items-center gap-1 px-2.5 py-1 border border-emerald-700/40 bg-emerald-900/20 text-emerald-400 text-xs font-mono hover:bg-emerald-900/40 transition-colors disabled:opacity-50"
              >
                {loading === "approve" ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                APPROVE
              </button>
              <button
                onClick={() => doAction("reject")}
                disabled={!!loading}
                className="flex items-center gap-1 px-2.5 py-1 border border-red-700/40 bg-red-900/20 text-red-400 text-xs font-mono hover:bg-red-900/40 transition-colors disabled:opacity-50"
              >
                {loading === "reject" ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                REJECT
              </button>
            </div>
          )}
          {co.status === "approved" && (
            <button
              onClick={() => doAction("implement")}
              disabled={!!loading}
              className="flex items-center gap-1 px-2.5 py-1 border border-yellow-700/40 bg-yellow-900/20 text-yellow-400 text-xs font-mono hover:bg-yellow-900/40 transition-colors disabled:opacity-50"
            >
              {loading === "implement" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3" />}
              IMPLEMENT — PROPAGATE BASELINE
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

interface Comm {
  id: number; commType: string; subject: string; body: string;
  generatedBy: string; sentTo: string | null; referenceNumber: string | null;
  acknowledgedAt: string | null; createdAt: string; documentType: string | null;
}

export default function WorkOrderDetail() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id ?? "0");
  const [wo, setWo] = useState<WorkOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showPropose, setShowPropose] = useState(false);
  const [comms, setComms] = useState<Comm[]>([]);
  const [commsError, setCommsError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [expandedComm, setExpandedComm] = useState<number | null>(null);
  const [minutesOpen, setMinutesOpen] = useState(true);
  const [expandedMinute, setExpandedMinute] = useState<number | null>(null);
  const mountedRef = useRef(true);
  const loadRequest = useRef(0);
  const commsRequest = useRef(0);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  const load = useCallback(async () => {
    const currentRequest = ++loadRequest.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await crmFetch(`/api/crm/work-orders/${id}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!data || typeof data !== "object" || !Array.isArray(data.changeOrders)) {
        throw new Error("Invalid work order response.");
      }
      if (mountedRef.current && currentRequest === loadRequest.current) setWo(data);
    } catch (e) {
      if (mountedRef.current && currentRequest === loadRequest.current && (e as Error).name !== "AbortError") {
        setLoadError(e instanceof Error ? e.message : "Failed to load work order");
      }
    } finally {
      if (mountedRef.current && currentRequest === loadRequest.current) setLoading(false);
    }
  }, [id]);

  const loadComms = useCallback(async () => {
    const currentRequest = ++commsRequest.current;
    setCommsError(null);
    try {
      const res = await crmFetch(`/api/crm/work-orders/${id}/communications`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid communications response.");
      if (mountedRef.current && currentRequest === commsRequest.current) setComms(data);
    } catch (e) {
      if (mountedRef.current && currentRequest === commsRequest.current && (e as Error).name !== "AbortError") {
        setCommsError(e instanceof Error ? e.message : "Failed to load communications");
      }
    }
  }, [id]);

  useEffect(() => {
    void load();
    void loadComms();
    return () => { loadRequest.current++; commsRequest.current++; };
  }, [load, loadComms]);

  async function generateNotification(notificationType: string, coId?: number) {
    setGenerating(true);
    setGenError(null);
    try {
      const endpoint = coId
        ? `/api/crm/change-orders/${coId}/generate-notification`
        : `/api/crm/work-orders/${id}/generate-notification`;
      const res = await crmFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationType }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      await loadComms();
    } catch (e) {
      if (mountedRef.current) setGenError(e instanceof Error ? e.message : "Failed to generate notification");
    } finally {
      if (mountedRef.current) setGenerating(false);
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64 gap-2 text-primary font-mono text-sm animate-pulse">
      <Loader2 className="w-4 h-4 animate-spin" /> LOADING WORK ORDER…
    </div>
  );

  if (loadError) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3 text-muted-foreground font-mono">
      <AlertTriangle className="w-8 h-8 text-red-400 opacity-70" />
      <p className="text-red-400 text-sm">Failed to load work order</p>
      <p className="text-xs text-muted-foreground">{loadError}</p>
      <div className="flex gap-3 mt-2">
        <button onClick={load} className="text-primary text-xs border border-primary/40 px-3 py-1.5 hover:bg-primary/10 transition-colors font-mono">RETRY</button>
        <Link href="/work-orders" className="text-muted-foreground text-xs border border-border/60 px-3 py-1.5 hover:border-border transition-colors font-mono">← WORK ORDERS</Link>
      </div>
    </div>
  );

  if (!wo) return (
    <div className="flex flex-col items-center justify-center h-64 gap-2 text-muted-foreground font-mono">
      <AlertTriangle className="w-8 h-8 opacity-30" />
      WORK ORDER NOT FOUND
      <Link href="/work-orders" className="text-primary text-sm mt-2">← Back to Work Orders</Link>
    </div>
  );

  const hasDrift = (wo.changeOrderCount ?? 0) > 0;
  const baselineIntact = wo.baselineHash === wo.currentHash;
  const pending = wo.changeOrders.filter(co => ["proposed", "under_review"].includes(co.status));

  return (
    <div className="space-y-6 h-full flex flex-col overflow-y-auto pb-6">
      <ProposeModal
        open={showPropose}
        onOpenChange={setShowPropose}
        workOrderId={wo.id}
        currentHash={wo.currentHash}
        onCreated={load}
      />

      {/* Back + header */}
      <div className="flex-shrink-0 space-y-3">
        <Link href="/work-orders" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-primary transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> WORK ORDERS
        </Link>

        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{wo.title}</h1>
            <p className="text-sm text-muted-foreground font-mono mt-0.5">
              {wo.type.toUpperCase()} · PRIORITY: {wo.priority.toUpperCase()} · {wo.contactName ?? "—"}
              {wo.contactCompany ? ` · ${wo.contactCompany}` : ""}
            </p>
          </div>
          <Button onClick={() => setShowPropose(true)} className="font-mono rounded-none gap-2 shrink-0">
            <Plus className="w-4 h-4" /> PROPOSE CHANGE ORDER
          </Button>
        </div>
      </div>

      {/* Baseline integrity banner */}
      <div className={`flex-shrink-0 border p-3 flex items-start gap-3 ${
        baselineIntact
          ? "border-emerald-700/40 bg-emerald-900/10"
          : "border-orange-700/40 bg-orange-900/10"
      }`}>
        <Shield className={`w-5 h-5 mt-0.5 shrink-0 ${baselineIntact ? "text-emerald-400" : "text-orange-400"}`} />
        <div>
          <div className={`text-sm font-mono font-medium ${baselineIntact ? "text-emerald-400" : "text-orange-400"}`}>
            {baselineIntact ? "BASELINE INTACT — No changes incorporated" : `REVISION ${wo.changeOrderCount} — Baseline has been modified`}
          </div>
          <div className="text-xs font-mono text-muted-foreground mt-0.5">
            {baselineIntact ? "WOCO-CR" : "BSLN-CR"}: {shortHash(wo.currentHash)}
            {!baselineIntact && ` · Base: ${shortHash(wo.baselineHash)}`}
          </div>
          {pending.length > 0 && (
            <div className="text-xs font-mono text-yellow-400 mt-1">
              ⚠ {pending.length} pending change order{pending.length > 1 ? "s" : ""} awaiting review
            </div>
          )}
        </div>
      </div>

      {/* Meta grid */}
      <div className="flex-shrink-0 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["Assignee",    wo.assignee ?? "—"],
          ["Est. Hours",  wo.estimatedHours ? `${wo.estimatedHours}h` : "—"],
          ["Actual Hours", wo.actualHours ? `${wo.actualHours}h` : "—"],
          ["Due Date",    wo.dueDate ?? "—"],
          ["Created",     new Date(wo.createdAt).toLocaleDateString()],
          ["Status",      wo.status.replace("_", " ").toUpperCase()],
          ["Change Orders", String(wo.changeOrderCount)],
          ["Deal",        wo.dealTitle ?? "—"],
        ].map(([k, v]) => (
          <div key={k} className="border border-border/40 bg-card/20 px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-muted-foreground/60">{k}</div>
            <div className="text-sm font-mono mt-0.5 truncate">{v}</div>
          </div>
        ))}
      </div>

      {wo.description && (
        <div className="flex-shrink-0 border-l-2 border-primary/30 pl-3 text-sm text-muted-foreground leading-relaxed">
          {wo.description}
        </div>
      )}

      {/* CRTA */}
      <div className="flex-shrink-0 border border-border/30 bg-card/10 p-3">
        <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
          <Lock className="w-3 h-3" />
          WOCO-CR: {shortHash(wo.crtaReceiptHash)} · Baseline: {shortHash(wo.baselineHash)}
        </div>
      </div>

      {/* Change order timeline */}
      <div className="flex-shrink-0 space-y-2">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
          <GitBranch className="w-3.5 h-3.5" />
          Change Order Chain ({wo.changeOrders.length})
        </div>

        {/* Baseline node */}
        <div className="border border-emerald-700/30 bg-emerald-900/10 p-3 flex items-start gap-3">
          <div className="w-6 h-6 rounded-full border border-emerald-700/40 bg-emerald-900/20 flex items-center justify-center text-[10px] font-mono text-emerald-400">0</div>
          <div>
            <div className="text-sm font-medium text-emerald-400">BASELINE ESTABLISHED</div>
            <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
              WOCO-CR · {new Date(wo.createdAt).toLocaleString()} · {shortHash(wo.baselineHash)}
            </div>
          </div>
        </div>

        {wo.changeOrders.length === 0 ? (
          <div className="border border-dashed border-border/30 p-6 text-center text-xs font-mono text-muted-foreground">
            NO CHANGE ORDERS YET — BASELINE IS UNMODIFIED
          </div>
        ) : (
          <div className="space-y-2">
            {wo.changeOrders.map(co => (
              <ChangeOrderCard key={co.id} co={co} onAction={load} />
            ))}
          </div>
        )}
      </div>

      {/* Communications Panel */}
      <div className="flex-shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
            <Mail className="w-3.5 h-3.5" />
            Client Communications ({comms.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Generate buttons */}
            {wo.changeOrders.some(c => c.status === "implemented") && (
              <button
                onClick={() => {
                  const lastImpl = [...wo.changeOrders].reverse().find(c => c.status === "implemented");
                  if (lastImpl) generateNotification("confirmation", lastImpl.id);
                }}
                disabled={generating}
                className="flex items-center gap-1.5 px-2.5 py-1 border border-emerald-700/40 bg-emerald-900/10 text-emerald-400 text-[10px] font-mono hover:bg-emerald-900/20 transition-colors disabled:opacity-50"
              >
                {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                GEN IMPLEMENTATION CONFIRMATION
              </button>
            )}
            {wo.changeOrders.some(c => c.status === "approved") && (
              <button
                onClick={() => {
                  const lastApproved = [...wo.changeOrders].reverse().find(c => c.status === "approved");
                  if (lastApproved) generateNotification("notification", lastApproved.id);
                }}
                disabled={generating}
                className="flex items-center gap-1.5 px-2.5 py-1 border border-yellow-700/40 bg-yellow-900/10 text-yellow-400 text-[10px] font-mono hover:bg-yellow-900/20 transition-colors disabled:opacity-50"
              >
                {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
                GEN CHANGE NOTIFICATION
              </button>
            )}
            <button
              onClick={() => generateNotification("status_update")}
              disabled={generating}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-border/60 text-muted-foreground text-[10px] font-mono hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mail className="w-3 h-3" />}
              GEN STATUS UPDATE
            </button>
          </div>
        </div>

        {genError && (
          <div className="border border-red-700/30 bg-red-900/10 px-3 py-2 text-xs text-red-400 font-mono flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {genError}
          </div>
        )}

        {commsError && (
          <div className="border border-red-700/30 bg-red-900/10 px-3 py-2 text-xs text-red-400 font-mono flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Could not load communications: {commsError}
          </div>
        )}

        {!commsError && comms.length === 0 ? (
          <div className="border border-dashed border-border/30 p-4 text-center text-[10px] font-mono text-muted-foreground">
            NO COMMUNICATIONS LOGGED YET — USE THE BUTTONS ABOVE TO GENERATE A FORMAL CM NOTIFICATION
          </div>
        ) : (
          <div className="space-y-1">
            {comms.slice(0, 5).map(c => (
              <div key={c.id} className="border border-border/40 bg-card/20">
                <div className="flex items-start gap-3 px-3 py-2">
                  <Mail className="w-3.5 h-3.5 mt-0.5 text-primary/60 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-medium truncate">{c.subject}</div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.acknowledgedAt && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                        <span className="text-[10px] font-mono text-muted-foreground/50">
                          {new Date(c.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5 flex items-center gap-2">
                      <span className="text-primary/60">{c.documentType ?? c.commType}</span>
                      {c.sentTo && <><span>·</span><span className="truncate">{c.sentTo}</span></>}
                      {c.referenceNumber && <><span>·</span><span className="font-mono">{c.referenceNumber}</span></>}
                      <span>·</span>
                      <span>{c.generatedBy === "ai" ? "AI-Assisted" : "Manual"}</span>
                    </div>
                    {expandedComm === c.id && (
                      <div className="mt-2 border border-border/30 bg-background/50 p-3 text-[11px] font-mono leading-relaxed whitespace-pre-wrap text-foreground/80">
                        {c.body}
                      </div>
                    )}
                    <button
                      onClick={() => setExpandedComm(expandedComm === c.id ? null : c.id)}
                      className="text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground mt-0.5 flex items-center gap-1"
                    >
                      {expandedComm === c.id
                        ? <><ChevronUp className="w-3 h-3" /> COLLAPSE</>
                        : <><ChevronDown className="w-3 h-3" /> READ DOCUMENT</>}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {comms.length > 5 && (
              <Link
                href="/communications"
                className="block text-center text-[10px] font-mono text-primary/60 hover:text-primary py-1 transition-colors"
              >
                +{comms.length - 5} more — VIEW FULL COMMUNICATION REGISTER →
              </Link>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <Link
            href="/communications"
            className="text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors"
          >
            OPEN COMMUNICATION REGISTER →
          </Link>
          <Link
            href="/cm-process"
            className="text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors"
          >
            CM PROCESS GUIDE →
          </Link>
        </div>
      </div>

      {/* Meeting Minutes Section */}
      {(() => {
        const minutes = comms.filter(c => c.commType === "meeting_minutes");
        return (
          <div className="flex-shrink-0 space-y-2">
            <button
              onClick={() => setMinutesOpen(o => !o)}
              className="w-full flex items-center justify-between text-xs font-mono uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
            >
              <div className="flex items-center gap-2">
                <ClipboardList className="w-3.5 h-3.5" />
                Meeting Minutes ({minutes.length})
              </div>
              {minutesOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {minutesOpen && (
              minutes.length === 0 ? (
                <div className="border border-dashed border-border/30 p-4 text-center text-[10px] font-mono text-muted-foreground">
                  NO MEETING MINUTES ON RECORD
                </div>
              ) : (
                <div className="space-y-1">
                  {minutes.map(m => (
                    <div key={m.id} className="border border-border/40 bg-card/20">
                      <div className="flex items-start gap-3 px-3 py-2">
                        <ClipboardList className="w-3.5 h-3.5 mt-0.5 text-primary/60 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-medium truncate">{m.subject}</div>
                            <div className="flex items-center gap-2 shrink-0">
                              {m.acknowledgedAt && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                              <span className="text-[10px] font-mono text-muted-foreground/50">
                                {new Date(m.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                          <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5 flex items-center gap-2 flex-wrap">
                            <span className="text-primary/60">MEETING MINUTES</span>
                            {m.referenceNumber && (
                              <><span>·</span><span className="font-mono">{m.referenceNumber}</span></>
                            )}
                            {m.sentTo && (
                              <><span>·</span><span className="truncate">{m.sentTo}</span></>
                            )}
                          </div>
                          {expandedMinute === m.id && (
                            <div className="mt-2 border border-border/30 bg-background/50 p-3 text-[11px] font-mono leading-relaxed whitespace-pre-wrap text-foreground/80">
                              {m.body}
                            </div>
                          )}
                          <button
                            onClick={() => setExpandedMinute(expandedMinute === m.id ? null : m.id)}
                            className="text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground mt-0.5 flex items-center gap-1"
                          >
                            {expandedMinute === m.id
                              ? <><ChevronUp className="w-3 h-3" /> COLLAPSE</>
                              : <><ChevronDown className="w-3 h-3" /> VIEW FULL DOCUMENT</>}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        );
      })()}

      {/* Contact link */}
      <div className="flex-shrink-0 pt-2">
        <Link
          href={`/contacts/${wo.contactId}`}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-primary transition-colors border border-border/40 px-3 py-1.5"
        >
          View Contact: {wo.contactName} <Clock className="w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}
