import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "wouter";
import {
  Mail, FileText, Phone, MessageSquare, Bell, CheckCircle2,
  Loader2, ChevronDown, ChevronUp, Calendar, Filter,
  Download, Users, Clock, AlertCircle, Archive,
} from "lucide-react";
import { crmFetch } from "@/lib/crm-api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Communication {
  id: number;
  workOrderId: number;
  changeOrderId?: number | null;
  contactId?: number | null;
  commType: string;
  direction: string;
  subject: string;
  body: string;
  documentType?: string | null;
  generatedBy: string;
  sentTo?: string | null;
  sentBy: string;
  effectiveDate?: string | null;
  referenceNumber?: string | null;
  acknowledgedAt?: string | null;
  crtaReceiptHash?: string | null;
  createdAt: string;
  // Joined
  workOrderTitle?: string;
  contactName?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const TYPE_META: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  notification:    { label: "Change Notification",       icon: Bell,          color: "text-blue-400" },
  confirmation:    { label: "Implementation Confirmation", icon: CheckCircle2, color: "text-emerald-400" },
  status_update:   { label: "Status Update",             icon: Clock,         color: "text-yellow-400" },
  formal_notice:   { label: "Formal Notice",             icon: FileText,      color: "text-purple-400" },
  email:           { label: "Email Record",              icon: Mail,          color: "text-primary" },
  call:            { label: "Call Record",               icon: Phone,         color: "text-orange-400" },
  memo:            { label: "Internal Memo",             icon: MessageSquare, color: "text-muted-foreground" },
  meeting_minutes:          { label: "Meeting Minutes",          icon: Users,   color: "text-teal-400" },
  meeting_minutes_archived: { label: "Minutes (Archived)",       icon: Archive, color: "text-muted-foreground" },
};

function fmt(iso: string) { return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); }
function fmtShort(iso: string) { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }

// ── Communication Card ─────────────────────────────────────────────────────────

function CommCard({ comm, onAcknowledge }: { comm: Communication; onAcknowledge: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [acking, setAcking] = useState(false);
  const meta = TYPE_META[comm.commType] ?? TYPE_META.notification;
  const Icon = meta.icon;

  async function acknowledge() {
    setAcking(true);
    try {
      const res = await crmFetch(`/api/crm/communications/${comm.id}/acknowledge`, { method: "PATCH" });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        console.error("[CommunicationHub] acknowledge failed:", (e as { error?: string }).error ?? `HTTP ${res.status}`);
        return;
      }
      onAcknowledge();
    } catch (e) {
      console.error("[CommunicationHub] acknowledge network error:", e);
    } finally { setAcking(false); }
  }

  return (
    <div className={`border bg-card/20 ${comm.commType === "meeting_minutes_archived" ? "border-border/20 opacity-70" : comm.acknowledgedAt ? "border-border/30" : "border-border/60"}`}>
      <div className="flex items-start gap-3 p-4">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.color}`} />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <div className="font-medium text-sm flex items-center gap-2">
                {comm.subject}
                {comm.commType === "meeting_minutes_archived" && (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 border border-border/40 text-muted-foreground bg-muted/20 tracking-wider">
                    ARCHIVED
                  </span>
                )}
              </div>
              <div className="text-[10px] font-mono text-muted-foreground mt-0.5 space-x-2">
                <span className={meta.color}>{meta.label}</span>
                <span>·</span>
                <span>{comm.direction === "outbound" ? "Sent to" : "Received from"}: {comm.sentTo ?? comm.contactName ?? "—"}</span>
                <span>·</span>
                <span>{fmtShort(comm.createdAt)}</span>
                {comm.referenceNumber && <><span>·</span><span className="font-mono">REF: {comm.referenceNumber}</span></>}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {comm.acknowledgedAt ? (
                <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> ACK {fmtShort(comm.acknowledgedAt)}
                </span>
              ) : comm.direction === "outbound" ? (
                <button
                  onClick={acknowledge}
                  disabled={acking}
                  className="text-[10px] font-mono px-2 py-0.5 border border-border/60 text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors flex items-center gap-1"
                >
                  {acking ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                  MARK ACKNOWLEDGED
                </button>
              ) : null}
              <Link href={`/work-orders/${comm.workOrderId}`} className="text-[10px] font-mono text-muted-foreground/60 hover:text-primary transition-colors truncate max-w-[120px]">
                WO→
              </Link>
            </div>
          </div>

          {/* Body preview */}
          {!expanded && (
            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{comm.body}</p>
          )}

          <button
            onClick={() => setExpanded(e => !e)}
            className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground transition-colors"
          >
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {expanded ? "COLLAPSE DOCUMENT" : "VIEW FULL DOCUMENT"}
          </button>

          {expanded && (
            <div className="mt-2 border border-border/30 bg-background/50 p-4 space-y-3">
              {/* Formal header */}
              <div className="border-b border-border/30 pb-3 space-y-0.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  {comm.documentType ?? meta.label}
                </div>
                {comm.referenceNumber && (
                  <div className="text-[10px] font-mono text-muted-foreground">Ref: {comm.referenceNumber}</div>
                )}
                <div className="text-[10px] font-mono text-muted-foreground">
                  Date: {fmt(comm.createdAt)}
                  {comm.effectiveDate ? ` | Effective: ${comm.effectiveDate}` : ""}
                </div>
                <div className="text-[10px] font-mono text-muted-foreground">
                  Prepared by: {comm.sentBy} | Generated by: {comm.generatedBy === "ai" ? "AI-Assisted (Human Reviewed)" : "Manual Entry"}
                </div>
              </div>

              <div className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/90 font-mono text-xs">
                {comm.body}
              </div>

              {comm.crtaReceiptHash && (
                <div className="border-t border-border/30 pt-2 text-[10px] font-mono text-muted-foreground/50">
                  CRTA Receipt: {comm.crtaReceiptHash.slice(0, 32)}…
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CommunicationHub() {
  const [comms, setComms] = useState<Communication[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState("all");
  const [filterDir, setFilterDir] = useState("all");
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const requestId = useRef(0);
  const mounted = useRef(true);
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await crmFetch("/api/crm/communications");
      if (!res.ok) {
        const e = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(e.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid communications list response.");
      if (mounted.current && currentRequest === requestId.current) setComms(data);
    } catch (e) {
      if (mounted.current && currentRequest === requestId.current) {
        setLoadError(e instanceof Error ? e.message : "Failed to load communications");
      }
    } finally {
      if (mounted.current && currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => { mounted.current = false; requestId.current++; };
  }, [load]);

  const archivedCount = comms.filter(c => c.commType === "meeting_minutes_archived").length;

  const filtered = comms.filter(c => {
    if (!showArchived && c.commType === "meeting_minutes_archived") return false;
    if (filterType !== "all" && c.commType !== filterType) return false;
    if (filterDir !== "all" && c.direction !== filterDir) return false;
    if (search && !c.subject.toLowerCase().includes(search.toLowerCase()) &&
        !(c.sentTo ?? "").toLowerCase().includes(search.toLowerCase()) &&
        !(c.workOrderTitle ?? "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const pending = comms.filter(c => c.direction === "outbound" && !c.acknowledgedAt).length;
  const aiGenerated = comms.filter(c => c.generatedBy === "ai").length;
  const thisMonth = comms.filter(c => {
    const d = new Date(c.createdAt);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const inp = "bg-background border border-border/60 px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <div className="space-y-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start justify-between flex-shrink-0 gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Communication Register</h1>
          <p className="text-sm text-muted-foreground font-mono">
            HR / CONFIGURATION MANAGEMENT · CLIENT COMMUNICATION LOG · FORMAL RECORD
          </p>
        </div>
        <Link
          href="/cm-process"
          className="flex items-center gap-1.5 px-3 py-2 border border-border/60 text-xs font-mono text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors w-full sm:w-auto justify-center sm:justify-start"
        >
          <FileText className="w-3.5 h-3.5" /> CM PROCESS GUIDE
        </Link>
      </div>

      {/* Stat bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-shrink-0">
        {[
          { label: "Total Logged",          value: comms.length,  icon: Mail,         color: "text-primary" },
          { label: "Pending Acknowledgment", value: pending,       icon: AlertCircle,  color: "text-yellow-400" },
          { label: "This Month",             value: thisMonth,     icon: Calendar,     color: "text-blue-400" },
          { label: "AI-Assisted",            value: aiGenerated,   icon: FileText,     color: "text-purple-400" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="border border-border/40 bg-card/20 px-4 py-3 flex items-center gap-3">
            <Icon className={`w-4 h-4 shrink-0 ${color}`} />
            <div>
              <div className={`text-xl font-bold font-mono ${color}`}>{value}</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">{label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center flex-shrink-0">
        <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <input
          className={inp + " w-48"}
          placeholder="Search subject / recipient…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className={inp} value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="all">All Types</option>
          {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className={inp} value={filterDir} onChange={e => setFilterDir(e.target.value)}>
          <option value="all">Both Directions</option>
          <option value="outbound">Outbound</option>
          <option value="inbound">Inbound</option>
        </select>
        <button
          onClick={() => setShowArchived(v => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-mono transition-colors ${
            showArchived
              ? "border-teal-500/60 text-teal-400 bg-teal-500/10"
              : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground"
          }`}
        >
          <Archive className="w-3 h-3" />
          {showArchived ? "HIDE ARCHIVED" : `SHOW ARCHIVED${archivedCount > 0 ? ` (${archivedCount})` : ""}`}
        </button>
        <span className="text-[10px] font-mono text-muted-foreground ml-auto">
          {filtered.length} of {showArchived ? comms.length : comms.length - archivedCount} records
        </span>
      </div>

      {/* Communication list */}
      <div className="flex-1 overflow-y-auto space-y-2 pb-2">
        {loading ? (
          <div className="flex items-center justify-center h-32 gap-2 text-primary font-mono text-sm animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin" /> LOADING REGISTER…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2 text-red-400 font-mono text-sm border border-dashed border-border/30">
            <AlertCircle className="w-5 h-5" />
            <span>FAILED TO LOAD COMMUNICATIONS: {loadError}</span>
            <button onClick={load} className="text-primary underline">RETRY</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2 text-muted-foreground font-mono text-sm border border-dashed border-border/30">
            <Mail className="w-8 h-8 opacity-20" />
            NO COMMUNICATIONS FOUND
            <Link href="/work-orders" className="text-primary text-xs mt-1">Generate from a Work Order →</Link>
          </div>
        ) : (
          filtered.map(c => <CommCard key={c.id} comm={c} onAcknowledge={load} />)
        )}
      </div>

      {/* Footer note */}
      <div className="flex-shrink-0 border-t border-border/20 pt-3 text-[10px] font-mono text-muted-foreground/50">
        All communications are permanently recorded in the GP CRM audit chain. Records cannot be modified after creation.
        Generated documents carry a CRTA receipt for authenticity verification.
      </div>
    </div>
  );
}
