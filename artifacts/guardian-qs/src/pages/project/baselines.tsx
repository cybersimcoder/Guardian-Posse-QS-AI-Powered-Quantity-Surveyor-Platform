import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Layers, Plus, Loader2, XCircle, Lock, Unlock, Trash2,
  CheckCircle2, ClipboardCheck, Clock, ShieldCheck, ShieldAlert,
  BarChart2, CalendarDays, AlertCircle, Network, Sparkles,
  RefreshCcw, FileSearch, ChevronRight, BookLock, BookOpen,
} from "lucide-react";

const API_BASE = getApiBase();

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; icon: any }> = {
  draft:      { label: "Draft",       color: "text-zinc-400",   bg: "bg-zinc-400/10 border-zinc-400/30",   icon: BookOpen },
  active:     { label: "Active",      color: "text-green-400",  bg: "bg-green-400/10 border-green-400/30", icon: CheckCircle2 },
  locked:     { label: "Locked",      color: "text-blue-400",   bg: "bg-blue-400/10 border-blue-400/30",   icon: BookLock },
  superseded: { label: "Superseded",  color: "text-zinc-500",   bg: "bg-zinc-500/10 border-zinc-500/30",   icon: XCircle },
};

const APPROVAL_CFG: Record<string, { label: string; color: string; bg: string; icon: any }> = {
  pending:  { label: "Pending",  color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30", icon: Clock },
  approved: { label: "Approved", color: "text-green-400",  bg: "bg-green-400/10 border-green-400/30",  icon: CheckCircle2 },
  rejected: { label: "Rejected", color: "text-red-400",    bg: "bg-red-400/10 border-red-400/30",      icon: XCircle },
  expired:  { label: "Expired",  color: "text-zinc-400",   bg: "bg-zinc-400/10 border-zinc-400/30",    icon: AlertCircle },
};

interface Baseline {
  id: number; projectId: number; code: string; name: string;
  description?: string; status: string; lockedAt?: string; lockedBy?: string;
  createdAt: string; updatedAt: string;
}

interface Approval {
  id: number; entityType: string; entityId: number; baselineId?: number;
  title: string; summary?: string; rationale?: string; riskIfNotApproved?: string;
  status: string; requestedBy?: string; requestedAt: string;
  approvedBy?: string; approvedAt?: string; rejectedReason?: string;
  dueDate?: string; calendarEventId?: number;
}

interface ComplianceScan {
  id: number; scanType: string; status: string; riskScore?: number;
  passCount?: number; failCount?: number; warnCount?: number;
  summary?: string; findings?: any[]; createdAt: string; completedAt?: string;
  dispatchId?: string;
}

type View = "baselines" | "approvals" | "compliance";

export default function BaselinesPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [view, setView]               = useState<View>("baselines");
  const [baselines, setBaselines]     = useState<Baseline[]>([]);
  const [approvals, setApprovals]     = useState<Approval[]>([]);
  const [scans, setScans]             = useState<ComplianceScan[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);

  // Baseline form
  const [showForm, setShowForm]       = useState(false);
  const [newName, setNewName]         = useState("");
  const [newDesc, setNewDesc]         = useState("");
  const [saving, setSaving]           = useState(false);

  // Approval form
  const [showApprovalForm, setShowApprovalForm] = useState(false);
  const [apvEntityType, setApvEntityType]       = useState("intel-note");
  const [apvEntityId, setApvEntityId]           = useState("");
  const [apvTitle, setApvTitle]                 = useState("");
  const [apvRationale, setApvRationale]         = useState("");
  const [apvRisk, setApvRisk]                   = useState("");
  const [apvDue, setApvDue]                     = useState("");
  const [apvRequestedBy, setApvRequestedBy]     = useState("");
  const [apvBaselineId, setApvBaselineId]       = useState("");
  const [savingApv, setSavingApv]               = useState(false);

  // Approval decision form
  const [decidingId, setDecidingId]   = useState<number | null>(null);
  const [decisionApprovedBy, setDecisionApprovedBy] = useState("");
  const [decisionReason, setDecisionReason]         = useState("");
  const [deciding, setDeciding]                     = useState(false);

  // Compliance scan
  const [scanning, setScanning]       = useState(false);
  const [scanFocusAreas, setScanFocusAreas] = useState<string[]>(["data-protection", "access-control", "audit-logging", "encryption", "nrc-regulatory"]);

  async function load() {
    setLoading(true); setError(null);
    try {
      const [blRes, apvRes, scanRes] = await Promise.all([
        fetch(`${API_BASE}/api/projects/${projectId}/baselines`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/approvals`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/compliance-scans`, { headers: apiHeaders() }),
      ]);
      if (blRes.ok)   setBaselines(await blRes.json());
      if (apvRes.ok)  setApprovals(await apvRes.json());
      if (scanRes.ok) setScans(await scanRes.json());
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [projectId]);

  async function createBaseline() {
    if (!newName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/baselines`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setNewName(""); setNewDesc(""); setShowForm(false);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function lockBaseline(id: number) {
    await fetch(`${API_BASE}/api/projects/${projectId}/baselines/${id}/lock`, {
      method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ lockedBy: "project-controller" }),
    });
    await load();
  }

  async function deleteBaseline(id: number) {
    const res = await fetch(`${API_BASE}/api/projects/${projectId}/baselines/${id}`, { method: "DELETE", headers: apiHeaders() });
    if (!res.ok) { const e = await res.json(); setError(e.error); return; }
    await load();
  }

  async function requestApproval() {
    if (!apvTitle.trim() || !apvEntityId.trim()) return;
    setSavingApv(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/approvals`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: apvEntityType, entityId: Number(apvEntityId),
          baselineId: apvBaselineId ? Number(apvBaselineId) : undefined,
          title: apvTitle.trim(), rationale: apvRationale.trim(),
          riskIfNotApproved: apvRisk.trim(), dueDate: apvDue || undefined,
          requestedBy: apvRequestedBy.trim() || "project-controller",
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setShowApprovalForm(false);
      setApvTitle(""); setApvEntityId(""); setApvRationale(""); setApvRisk(""); setApvDue(""); setApvRequestedBy("");
      setView("approvals"); await load();
    } catch (e: any) { setError(e.message); }
    finally { setSavingApv(false); }
  }

  async function decide(aid: number, decision: "approved" | "rejected") {
    if (!decisionApprovedBy.trim()) return;
    setDeciding(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/approvals/${aid}/decide`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ decision, approvedBy: decisionApprovedBy, rejectedReason: decisionReason || undefined }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setDecidingId(null); setDecisionApprovedBy(""); setDecisionReason("");
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setDeciding(false); }
  }

  async function runComplianceScan() {
    setScanning(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/compliance-scan`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ scanType: "gp-cyber", focusAreas: scanFocusAreas, requestedBy: "project-controller" }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setView("compliance"); await load();
    } catch (e: any) { setError(e.message); }
    finally { setScanning(false); }
  }

  const pendingApprovals = approvals.filter(a => a.status === "pending");

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Layers className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-foreground">Baselines & Approvals</h1>
              <p className="text-xs text-muted-foreground">Schedule versions · human-in-the-middle approvals · GP compliance scanning</p>
            </div>
          </div>
          {pendingApprovals.length > 0 && (
            <button onClick={() => setView("approvals")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-yellow-400/30 bg-yellow-400/10 text-yellow-400 text-xs font-bold animate-pulse">
              <Clock className="w-3.5 h-3.5" /> {pendingApprovals.length} Pending Approval{pendingApprovals.length !== 1 ? "s" : ""}
            </button>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <XCircle className="w-4 h-4 flex-shrink-0" /> {error}
            <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-card border border-border/50">
          {(["baselines", "approvals", "compliance"] as View[]).map(v => (
            <button key={v} onClick={() => setView(v)}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold capitalize transition-colors relative ${
                view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}>
              {v === "baselines" ? `Baselines (${baselines.length})` :
               v === "approvals" ? `Approvals ${pendingApprovals.length > 0 ? `(${pendingApprovals.length} pending)` : `(${approvals.length})`}` :
               `Compliance (${scans.length})`}
            </button>
          ))}
        </div>

        {/* ── BASELINES ─────────────────────────────────────────────── */}
        {view === "baselines" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Each baseline is a named, versioned snapshot of your project schedule. Lock a baseline to freeze it for audit purposes.
              </p>
              <button onClick={() => setShowForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity">
                <Plus className="w-3.5 h-3.5" /> New Baseline
              </button>
            </div>

            {showForm && (
              <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider">New Baseline</p>
                <div className="space-y-2">
                  <input value={newName} onChange={e => setNewName(e.target.value)}
                    placeholder="Name — e.g. Original Contract Baseline, Owner Change #1, Scope Revision 2…"
                    className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)}
                    rows={2} placeholder="Description — what changed in this version, why it was created…"
                    className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none" />
                </div>
                <div className="flex gap-2">
                  <button onClick={createBaseline} disabled={saving || !newName.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-50">
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Create
                  </button>
                  <button onClick={() => setShowForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                </div>
              </div>
            )}

            {baselines.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Layers className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No baselines yet. Create your first baseline to start tracking schedule versions (B0 Original, B1 Amendment, etc.).</p>
              </div>
            ) : (
              <div className="space-y-3">
                {baselines.map(b => {
                  const cfg = STATUS_CFG[b.status] ?? STATUS_CFG.draft;
                  const StatusIcon = cfg.icon;
                  return (
                    <div key={b.id} className={`p-4 rounded-xl border bg-card group ${b.status === "locked" ? "border-blue-400/20" : "border-border/50"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                            <span className="text-sm font-black text-primary">{b.code}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground">{b.name}</p>
                            {b.description && <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{b.description}</p>}
                            {b.status === "locked" && b.lockedBy && (
                              <p className="text-[10px] text-blue-400 mt-1 flex items-center gap-1">
                                <Lock className="w-3 h-3" /> Locked by {b.lockedBy} on {new Date(b.lockedAt!).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${cfg.bg} ${cfg.color}`}>
                            <StatusIcon className="w-3 h-3" /> {cfg.label}
                          </span>
                          {b.status !== "locked" && (
                            <>
                              <button onClick={() => lockBaseline(b.id)} title="Lock baseline"
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-muted-foreground hover:text-blue-400 hover:bg-blue-400/10 transition-colors">
                                <Lock className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => deleteBaseline(b.id)} title="Delete"
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-[10px] text-muted-foreground/50">
                        <CalendarDays className="w-3 h-3" /> Created {new Date(b.createdAt).toLocaleDateString()}
                        <span className="ml-auto">ID #{b.id}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick request approval */}
            <div className="pt-2 border-t border-border/30">
              <button onClick={() => { setShowApprovalForm(v => !v); setView("approvals"); }}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors">
                <ClipboardCheck className="w-3.5 h-3.5" /> Request a human-in-the-middle approval for any entity
              </button>
            </div>
          </div>
        )}

        {/* ── APPROVALS ─────────────────────────────────────────────── */}
        {view === "approvals" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Human-in-the-middle checkpoints — any decision that requires explicit sign-off before proceeding.</p>
              <button onClick={() => setShowApprovalForm(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity">
                <Plus className="w-3.5 h-3.5" /> Request Approval
              </button>
            </div>

            {showApprovalForm && (
              <div className="p-4 rounded-xl border border-yellow-400/20 bg-yellow-400/5 space-y-3">
                <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" /> Request Human Approval
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Entity Type</label>
                    <select value={apvEntityType} onChange={e => setApvEntityType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                      <option value="intel-note">Intelligence Note</option>
                      <option value="supply-todo">Supply Chain Action</option>
                      <option value="supply-vendor">Vendor Record</option>
                      <option value="compliance-finding">Compliance Finding</option>
                      <option value="baseline">Baseline Version</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Entity ID #</label>
                    <input value={apvEntityId} onChange={e => setApvEntityId(e.target.value)} type="number"
                      placeholder="e.g. 42"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Approval Title *</label>
                    <input value={apvTitle} onChange={e => setApvTitle(e.target.value)}
                      placeholder="What needs to be approved and why?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Why Approval is Required (rationale)</label>
                    <textarea value={apvRationale} onChange={e => setApvRationale(e.target.value)} rows={2}
                      placeholder="Explain the reasoning — what data or analysis led to this decision point?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Risk if NOT Approved</label>
                    <input value={apvRisk} onChange={e => setApvRisk(e.target.value)}
                      placeholder="What is the consequence of skipping this approval?"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Requested By</label>
                    <input value={apvRequestedBy} onChange={e => setApvRequestedBy(e.target.value)}
                      placeholder="Your name or email"
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Due Date</label>
                    <input type="date" value={apvDue} onChange={e => setApvDue(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none" />
                  </div>
                  {baselines.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[10px] text-muted-foreground uppercase tracking-wider">Link to Baseline</label>
                      <select value={apvBaselineId} onChange={e => setApvBaselineId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none">
                        <option value="">No baseline</option>
                        {baselines.map(b => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={requestApproval} disabled={savingApv || !apvTitle.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-yellow-500 text-black text-xs font-black hover:opacity-90 disabled:opacity-50">
                    {savingApv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardCheck className="w-3.5 h-3.5" />}
                    Request Approval + Add to Calendar
                  </button>
                  <button onClick={() => setShowApprovalForm(false)} className="px-3 py-2 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                </div>
              </div>
            )}

            {approvals.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <ClipboardCheck className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No approval requests yet. Create one when a decision needs explicit sign-off from a team member or regulator.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {approvals.map(a => {
                  const cfg = APPROVAL_CFG[a.status] ?? APPROVAL_CFG.pending;
                  const ApvIcon = cfg.icon;
                  const isOverdue = a.dueDate && a.status === "pending" && new Date(a.dueDate) < new Date();
                  return (
                    <div key={a.id} className={`p-4 rounded-xl border bg-card space-y-3 ${a.status === "pending" ? (isOverdue ? "border-red-400/30 bg-red-400/5" : "border-yellow-400/20 bg-yellow-400/5") : "border-border/50"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground">{a.title}</p>
                          <p className="text-[10px] text-muted-foreground capitalize mt-0.5">{a.entityType} #{a.entityId}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 flex-shrink-0 ${cfg.bg} ${cfg.color}`}>
                          <ApvIcon className="w-3 h-3" /> {cfg.label}
                        </span>
                      </div>

                      {a.rationale && (
                        <div className="space-y-1">
                          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Why Approval Required</p>
                          <p className="text-xs text-foreground/80 leading-relaxed">{a.rationale}</p>
                        </div>
                      )}

                      {a.riskIfNotApproved && (
                        <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-red-500/5 border border-red-500/20">
                          <ShieldAlert className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />
                          <p className="text-xs text-red-300/80">{a.riskIfNotApproved}</p>
                        </div>
                      )}

                      <div className="flex items-center gap-3 flex-wrap text-[10px] text-muted-foreground/60">
                        {a.requestedBy && <span>Requested by: {a.requestedBy}</span>}
                        <span>{new Date(a.requestedAt).toLocaleDateString()}</span>
                        {a.dueDate && <span className={isOverdue ? "text-red-400 font-semibold" : ""}>{isOverdue ? "OVERDUE: " : "Due: "}{a.dueDate}</span>}
                        {a.approvedBy && <span className="text-green-400">Decided by: {a.approvedBy}</span>}
                      </div>

                      {/* Decision form */}
                      {a.status === "pending" && (
                        decidingId === a.id ? (
                          <div className="space-y-2 pt-2 border-t border-border/30">
                            <input value={decisionApprovedBy} onChange={e => setDecisionApprovedBy(e.target.value)}
                              placeholder="Your name / email *"
                              className="w-full px-3 py-1.5 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none focus:border-primary/50" />
                            <input value={decisionReason} onChange={e => setDecisionReason(e.target.value)}
                              placeholder="Reason (required if rejecting)"
                              className="w-full px-3 py-1.5 rounded-lg bg-card border border-border/50 text-xs text-foreground focus:outline-none focus:border-primary/50" />
                            <div className="flex gap-2">
                              <button onClick={() => decide(a.id, "approved")} disabled={deciding || !decisionApprovedBy.trim()}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500/20 border border-green-500/30 text-green-400 text-xs font-bold hover:bg-green-500/30 disabled:opacity-50">
                                {deciding ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />} Approve
                              </button>
                              <button onClick={() => decide(a.id, "rejected")} disabled={deciding || !decisionApprovedBy.trim()}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-bold hover:bg-red-500/30 disabled:opacity-50">
                                <XCircle className="w-3 h-3" /> Reject
                              </button>
                              <button onClick={() => setDecidingId(null)} className="px-2 py-1 text-[10px] text-muted-foreground hover:text-foreground">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <button onClick={() => setDecidingId(a.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-yellow-400/30 bg-yellow-400/10 text-yellow-400 text-xs font-semibold hover:bg-yellow-400/20 transition-colors">
                            <ClipboardCheck className="w-3.5 h-3.5" /> Make Decision
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── COMPLIANCE SCANS ──────────────────────────────────────── */}
        {view === "compliance" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  GP cybersecurity compliance scans run against your platform and project data, powered by your relay connection to GPCybersecurity.com. Results include findings, risk scores, and remediation recommendations.
                </p>
              </div>
              <button onClick={runComplianceScan} disabled={scanning}
                className="flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-50">
                {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {scanning ? "Scanning…" : "Run GP Scan"}
              </button>
            </div>

            {scans.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <ShieldCheck className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No compliance scans yet. Run a GP Cybersecurity scan to assess your platform's compliance posture across 10 GP-CYBER standards.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {scans.map(scan => (
                  <div key={scan.id} className="p-4 rounded-xl border border-border/50 bg-card space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-foreground uppercase tracking-wide">{scan.scanType} Compliance Scan</p>
                        <p className="text-[10px] text-muted-foreground">{new Date(scan.createdAt).toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {scan.riskScore !== undefined && scan.riskScore !== null && (
                          <div className={`text-center ${scan.riskScore > 70 ? "text-red-400" : scan.riskScore > 40 ? "text-yellow-400" : "text-green-400"}`}>
                            <p className="text-2xl font-black leading-none">{scan.riskScore}</p>
                            <p className="text-[10px]">Risk Score</p>
                          </div>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
                          scan.status === "completed" ? "text-green-400 border-green-400/30 bg-green-400/10" :
                          scan.status === "running" ? "text-yellow-400 border-yellow-400/30 bg-yellow-400/10" :
                          "text-red-400 border-red-400/30 bg-red-400/10"
                        }`}>{scan.status}</span>
                      </div>
                    </div>

                    {/* Pass/Fail/Warn tally */}
                    {scan.status === "completed" && (
                      <div className="flex gap-4">
                        <div className="flex items-center gap-1.5 text-green-400 text-sm font-bold">
                          <CheckCircle2 className="w-4 h-4" /> {scan.passCount ?? 0} Pass
                        </div>
                        <div className="flex items-center gap-1.5 text-yellow-400 text-sm font-bold">
                          <AlertCircle className="w-4 h-4" /> {scan.warnCount ?? 0} Warn
                        </div>
                        <div className="flex items-center gap-1.5 text-red-400 text-sm font-bold">
                          <XCircle className="w-4 h-4" /> {scan.failCount ?? 0} Fail
                        </div>
                      </div>
                    )}

                    {scan.summary && (
                      <p className="text-xs text-muted-foreground leading-relaxed border-l-2 border-primary/30 pl-3">{scan.summary}</p>
                    )}

                    {/* Findings */}
                    {Array.isArray(scan.findings) && scan.findings.length > 0 && (
                      <div className="space-y-2">
                        {(scan.findings as any[]).filter(f => f.standardId !== "GP-RELAY").map((f: any, i: number) => (
                          <div key={i} className={`p-3 rounded-lg border text-xs space-y-1 ${
                            f.status === "pass" ? "border-green-500/20 bg-green-500/5" :
                            f.status === "warn" ? "border-yellow-500/20 bg-yellow-500/5" :
                            "border-red-500/20 bg-red-500/5"
                          }`}>
                            <div className="flex items-center gap-2">
                              {f.status === "pass" ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 flex-shrink-0" /> :
                               f.status === "warn" ? <AlertCircle className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0" /> :
                               <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
                              <span className="font-bold text-foreground">{f.standardId}</span>
                              <span className="text-muted-foreground">{f.standardName}</span>
                              {f.severity && (
                                <span className={`ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold border capitalize ${
                                  f.severity === "critical" ? "text-red-400 border-red-400/30" :
                                  f.severity === "high" ? "text-orange-400 border-orange-400/30" :
                                  f.severity === "medium" ? "text-yellow-400 border-yellow-400/30" :
                                  "text-zinc-400 border-zinc-400/30"
                                }`}>{f.severity}</span>
                              )}
                            </div>
                            <p className="text-foreground/80">{f.finding}</p>
                            {f.whyItMatters && <p className="text-muted-foreground italic">{f.whyItMatters}</p>}
                            {f.recommendation && (
                              <p className="text-blue-400/80 flex items-start gap-1">
                                <ChevronRight className="w-3 h-3 mt-0.5 flex-shrink-0" /> {f.recommendation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {scan.dispatchId && (
                      <p className="text-[10px] text-muted-foreground/40 flex items-center gap-1">
                        <Network className="w-3 h-3" /> Relay dispatch: {scan.dispatchId}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
