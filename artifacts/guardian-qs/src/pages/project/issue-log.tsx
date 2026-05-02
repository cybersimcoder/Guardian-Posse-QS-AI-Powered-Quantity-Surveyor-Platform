import { useState, useMemo, useEffect } from "react";
import { useRoute, Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Plus, X, CheckCircle2, Clock, Loader2, Edit2,
  Trash2, ArrowRight, Info, ShieldAlert, DollarSign, Calendar,
  ChevronDown, ChevronUp, ExternalLink, FileWarning,
} from "lucide-react";
import { RegContextPanel } from "@/components/RegContextPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

type IssueSeverity = "low" | "medium" | "high" | "critical";
type IssueStatus = "open" | "investigating" | "action_required" | "resolved" | "closed";
type IssueCategory = "schedule" | "cost" | "safety" | "regulatory" | "technical" | "environmental" | "resource";

interface Issue {
  id: number;
  issueRef: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueSeverity;
  status: IssueStatus;
  linkedRiskId: string | null;
  rootCause: string;
  correctiveAction: string;
  owner: string;
  dueDate: string;
  closedDate: string;
  closingEvidence: string;
  costImpact: number | null;
  scheduleImpact: number | null;
  raisedBy: string;
  createdAt: string;
  updatedAt: string;
}

const SEV_META: Record<IssueSeverity, { label: string; cls: string; icon: typeof AlertTriangle }> = {
  low:      { label: "Low",      cls: "bg-green-500/10 text-green-400 border-green-500/25",   icon: Info },
  medium:   { label: "Medium",   cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/25", icon: AlertTriangle },
  high:     { label: "High",     cls: "bg-orange-500/10 text-orange-400 border-orange-500/25", icon: AlertTriangle },
  critical: { label: "Critical", cls: "bg-red-500/10 text-red-400 border-red-500/25",          icon: ShieldAlert },
};
const STATUS_META: Record<IssueStatus, { label: string; cls: string }> = {
  open:            { label: "Open",            cls: "bg-red-500/10 text-red-400 border-red-500/20" },
  investigating:   { label: "Investigating",   cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  action_required: { label: "Action Required", cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  resolved:        { label: "Resolved",        cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  closed:          { label: "Closed",          cls: "bg-green-500/10 text-green-400 border-green-500/20" },
};
const CAT_META: Record<IssueCategory, { label: string; cls: string }> = {
  schedule:      { label: "Schedule",      cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  cost:          { label: "Cost",          cls: "bg-violet-500/10 text-violet-400 border-violet-500/20" },
  safety:        { label: "Safety",        cls: "bg-red-500/10 text-red-400 border-red-500/20" },
  regulatory:    { label: "Regulatory",   cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  technical:     { label: "Technical",    cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  environmental: { label: "Environmental", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
  resource:      { label: "Resource",     cls: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" },
};

const EMPTY: Omit<Issue, "id" | "createdAt" | "updatedAt"> = {
  issueRef: "", title: "", description: "", category: "schedule", severity: "medium",
  status: "open", linkedRiskId: null, rootCause: "", correctiveAction: "", owner: "",
  dueDate: "", closedDate: "", closingEvidence: "", costImpact: null, scheduleImpact: null, raisedBy: "",
};

function fmtDate(d: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}
function fmtMoney(v?: number | null) {
  if (!v && v !== 0) return null;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000)     return `$${(v / 1_000).toFixed(0)}K`;
  return `$${v.toLocaleString()}`;
}
function isOverdue(dueDate: string, status: IssueStatus) {
  if (!dueDate || status === "closed") return false;
  return new Date(dueDate) < new Date();
}

export default function IssueLog() {
  const [, params] = useRoute("/projects/:id/issue-log");
  const projectId = params?.id;
  const qc = useQueryClient();
  const { toast } = useToast();

  const [showForm, setShowForm]   = useState(false);
  const [editing,  setEditing]    = useState<Issue | null>(null);
  const [form,     setForm]       = useState<typeof EMPTY>({ ...EMPTY });
  const [expanded, setExpanded]   = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterSev,    setFilterSev]    = useState<string>("all");
  const [pendingPrefill, setPendingPrefill] = useState<Record<string, any> | null>(null);

  // Read sessionStorage prefill from Risk Register "Escalate to Issue"
  useEffect(() => {
    const raw = sessionStorage.getItem("gqs_prefill_issue");
    if (!raw) return;
    try {
      const prefill = JSON.parse(raw);
      sessionStorage.removeItem("gqs_prefill_issue");
      setPendingPrefill(prefill);
    } catch {
      sessionStorage.removeItem("gqs_prefill_issue");
    }
  }, []);

  const { data: issues = [], isLoading } = useQuery<Issue[]>({
    queryKey: ["issues", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/issues`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("Failed to fetch issues");
      return r.json();
    },
    enabled: !!projectId,
  });

  // Once issues load, apply any pending prefill and open the form
  useEffect(() => {
    if (!pendingPrefill || isLoading) return;
    const nextRef = `ISS-${String(issues.length + 1).padStart(3, "0")}`;
    setForm(f => ({
      ...f,
      issueRef: nextRef,
      title: pendingPrefill.title ?? "",
      description: pendingPrefill.description ?? "",
      category: pendingPrefill.category ?? "schedule",
      linkedRiskId: pendingPrefill.linkedRiskId ?? null,
      costImpact: pendingPrefill.costImpact ?? null,
      scheduleImpact: pendingPrefill.scheduleImpact ?? null,
      owner: pendingPrefill.owner ?? "",
      raisedBy: pendingPrefill.raisedBy ?? "",
    }));
    setEditing(null);
    setShowForm(true);
    setPendingPrefill(null);
  }, [pendingPrefill, isLoading, issues.length]);

  const { data: risks = [] } = useQuery<{ id: string; title: string }[]>({
    queryKey: ["risks", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/risks`, { headers: apiHeaders() });
      if (!r.ok) return [];
      const data = await r.json();
      return data.map((r: any) => ({ id: r.id, title: r.title }));
    },
    enabled: !!projectId,
  });

  const createMut = useMutation({
    mutationFn: async (body: typeof EMPTY) => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/issues`, {
        method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error("Failed to create issue");
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["issues", projectId] }); closeForm(); toast({ title: "Issue logged" }); },
    onError: () => toast({ title: "Error", description: "Could not save issue", variant: "destructive" }),
  });

  const updateMut = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: Partial<Issue> }) => {
      const r = await fetch(`${API_BASE}/projects/${projectId}/issues/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", ...apiHeaders() }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error("Failed to update issue");
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["issues", projectId] }); closeForm(); toast({ title: "Issue updated" }); },
    onError: () => toast({ title: "Error", description: "Could not update issue", variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      await fetch(`${API_BASE}/projects/${projectId}/issues/${id}`, { method: "DELETE", headers: apiHeaders() });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["issues", projectId] }); toast({ title: "Issue deleted" }); },
  });

  function openCreate() {
    const nextRef = `ISS-${String(issues.length + 1).padStart(3, "0")}`;
    setForm({ ...EMPTY, issueRef: nextRef });
    setEditing(null);
    setShowForm(true);
  }
  function openEdit(issue: Issue) {
    setForm({ ...issue });
    setEditing(issue);
    setShowForm(true);
  }
  function closeForm() { setShowForm(false); setEditing(null); }
  function submit() {
    const body = {
      ...form,
      costImpact: form.costImpact ? Number(form.costImpact) : null,
      scheduleImpact: form.scheduleImpact ? Number(form.scheduleImpact) : null,
    };
    if (editing) updateMut.mutate({ id: editing.id, body });
    else createMut.mutate(body);
  }
  function setF(k: string, v: any) { setForm(f => ({ ...f, [k]: v })); }

  const filtered = useMemo(() => issues.filter(i => {
    if (filterStatus !== "all" && i.status !== filterStatus) return false;
    if (filterSev !== "all" && i.severity !== filterSev) return false;
    return true;
  }), [issues, filterStatus, filterSev]);

  // Summary stats
  const openCount     = issues.filter(i => i.status === "open" || i.status === "action_required").length;
  const criticalCount = issues.filter(i => i.severity === "critical" && i.status !== "closed").length;
  const overdueCount  = issues.filter(i => isOverdue(i.dueDate, i.status)).length;
  const totalCost     = issues.filter(i => i.costImpact).reduce((s, i) => s + (i.costImpact ?? 0), 0);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground tracking-tight">Issue Log</h1>
          <p className="text-muted-foreground text-sm mt-1 leading-relaxed">
            Risks that have materialized into active project issues. Formal escalation pathway with root cause, corrective action, and evidence of closure.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button size="sm" onClick={openCreate} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Log Issue
          </Button>
          <Link href={`/projects/${projectId}/risk-report`}>
            <Button size="sm" variant="outline" className="gap-1.5">
              <FileWarning className="w-3.5 h-3.5" /> Risk Report
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Open / Action Required", value: openCount, cls: openCount > 0 ? "text-red-400" : "text-green-400" },
          { label: "Critical Severity",      value: criticalCount, cls: criticalCount > 0 ? "text-red-400" : "text-muted-foreground" },
          { label: "Overdue",                value: overdueCount, cls: overdueCount > 0 ? "text-amber-400" : "text-muted-foreground" },
          { label: "Total Cost Impact",      value: totalCost > 0 ? fmtMoney(totalCost) : "—", cls: "text-violet-400" },
        ].map(({ label, value, cls }) => (
          <div key={label} className="bg-card border border-border/60 rounded-lg px-4 py-3">
            <div className="text-xs text-muted-foreground mb-1">{label}</div>
            <div className={`text-xl font-bold font-mono ${cls}`}>{value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-44 h-8 text-xs bg-card border-border/60">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.entries(STATUS_META).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterSev} onValueChange={setFilterSev}>
          <SelectTrigger className="w-40 h-8 text-xs bg-card border-border/60">
            <SelectValue placeholder="All severities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severities</SelectItem>
            {Object.entries(SEV_META).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {(filterStatus !== "all" || filterSev !== "all") && (
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setFilterStatus("all"); setFilterSev("all"); }}>
            <X className="w-3 h-3 mr-1" /> Clear
          </Button>
        )}
      </div>

      {/* Issue list */}
      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading issues…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 border border-border/40 border-dashed rounded-xl">
          <CheckCircle2 className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">
            {issues.length === 0 ? "No issues logged yet. Use the Risk Register to track potential threats and log issues here when they materialize." : "No issues match the current filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(issue => {
            const sev = SEV_META[issue.severity];
            const stat = STATUS_META[issue.status];
            const cat = CAT_META[issue.category];
            const overdue = isOverdue(issue.dueDate, issue.status);
            const isOpen = expanded === issue.id;
            const SevIcon = sev.icon;

            return (
              <div key={issue.id} className={cn(
                "bg-card border rounded-lg transition-all",
                issue.severity === "critical" ? "border-red-500/30" : "border-border/60",
                overdue && "ring-1 ring-amber-500/20"
              )}>
                {/* Row header */}
                <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setExpanded(isOpen ? null : issue.id)}>
                  <SevIcon className={cn("w-4 h-4 shrink-0", issue.severity === "critical" ? "text-red-400" : issue.severity === "high" ? "text-orange-400" : issue.severity === "medium" ? "text-yellow-400" : "text-green-400")} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-muted-foreground">{issue.issueRef}</span>
                      <span className="font-medium text-sm text-foreground">{issue.title}</span>
                      {overdue && <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">OVERDUE</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <Badge className={cn("text-[10px] py-0 border", sev.cls)}>{sev.label}</Badge>
                      <Badge className={cn("text-[10px] py-0 border", stat.cls)}>{stat.label}</Badge>
                      <Badge className={cn("text-[10px] py-0 border", cat.cls)}>{cat.label}</Badge>
                      {issue.owner && <span className="text-xs text-muted-foreground">Owner: {issue.owner}</span>}
                      {issue.dueDate && <span className="text-xs text-muted-foreground">Due: {fmtDate(issue.dueDate)}</span>}
                      {issue.costImpact && <span className="text-xs text-violet-400 font-mono">{fmtMoney(issue.costImpact)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={e => { e.stopPropagation(); openEdit(issue); }}>
                      <Edit2 className="w-3 h-3" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400/60 hover:text-red-400" onClick={e => { e.stopPropagation(); if (confirm("Delete this issue?")) deleteMut.mutate(issue.id); }}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </div>

                {/* Expanded detail */}
                {isOpen && (
                  <div className="border-t border-border/40 px-4 py-4 space-y-4 bg-muted/5">
                    {issue.description && (
                      <div>
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Description</div>
                        <p className="text-sm text-foreground/80 leading-relaxed">{issue.description}</p>
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {issue.rootCause && (
                        <div>
                          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Root Cause</div>
                          <p className="text-sm text-foreground/80 leading-relaxed">{issue.rootCause}</p>
                        </div>
                      )}
                      {issue.correctiveAction && (
                        <div>
                          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Corrective Action</div>
                          <p className="text-sm text-foreground/80 leading-relaxed">{issue.correctiveAction}</p>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      {[
                        { label: "Raised By",        val: issue.raisedBy },
                        { label: "Schedule Impact",  val: issue.scheduleImpact ? `${issue.scheduleImpact} days` : null },
                        { label: "Closed Date",      val: issue.closedDate ? fmtDate(issue.closedDate) : null },
                        { label: "Linked Risk",      val: issue.linkedRiskId ? risks.find(r => r.id === issue.linkedRiskId)?.title ?? issue.linkedRiskId : null },
                      ].filter(x => x.val).map(({ label, val }) => (
                        <div key={label} className="bg-muted/20 rounded p-2 border border-border/30">
                          <div className="text-muted-foreground mb-0.5">{label}</div>
                          <div className="font-medium text-foreground">{val}</div>
                        </div>
                      ))}
                    </div>
                    {issue.closingEvidence && (
                      <div>
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Closing Evidence</div>
                        <p className="text-sm text-foreground/80 leading-relaxed">{issue.closingEvidence}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Form dialog */}
      <Dialog open={showForm} onOpenChange={v => !v && closeForm()}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-card border-border">
          <DialogHeader>
            <DialogTitle className="font-semibold">{editing ? "Edit Issue" : "Log New Issue"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Issue Reference</Label>
                <Input value={form.issueRef} onChange={e => setF("issueRef", e.target.value)} placeholder="ISS-001" className="font-mono h-8 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Raised By</Label>
                <Input value={form.raisedBy} onChange={e => setF("raisedBy", e.target.value)} placeholder="Name / role" className="h-8 text-sm" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Issue Title *</Label>
              <Input value={form.title} onChange={e => setF("title", e.target.value)} placeholder="Concise description of the issue" className="h-8 text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Description</Label>
              <Textarea value={form.description} onChange={e => setF("description", e.target.value)} rows={2} className="text-sm resize-none" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: "Category", key: "category", opts: Object.entries(CAT_META).map(([k, v]) => ({ value: k, label: v.label })) },
                { label: "Severity", key: "severity", opts: Object.entries(SEV_META).map(([k, v]) => ({ value: k, label: v.label })) },
                { label: "Status",   key: "status",   opts: Object.entries(STATUS_META).map(([k, v]) => ({ value: k, label: v.label })) },
              ].map(({ label, key, opts }) => (
                <div key={key} className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">{label}</Label>
                  <Select value={(form as any)[key]} onValueChange={v => setF(key, v)}>
                    <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {opts.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              ))}
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Linked Risk</Label>
                <Select value={form.linkedRiskId ?? "none"} onValueChange={v => setF("linkedRiskId", v === "none" ? null : v)}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {risks.map(r => <SelectItem key={r.id} value={r.id} className="text-xs">{r.title.slice(0, 50)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Root Cause</Label>
              <Textarea value={form.rootCause} onChange={e => setF("rootCause", e.target.value)} rows={2} className="text-sm resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Corrective Action</Label>
              <Textarea value={form.correctiveAction} onChange={e => setF("correctiveAction", e.target.value)} rows={2} className="text-sm resize-none" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Owner</Label>
                <Input value={form.owner} onChange={e => setF("owner", e.target.value)} placeholder="Name" className="h-8 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Due Date</Label>
                <Input type="date" value={form.dueDate} onChange={e => setF("dueDate", e.target.value)} className="h-8 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Cost Impact ($)</Label>
                <Input type="number" value={form.costImpact ?? ""} onChange={e => setF("costImpact", e.target.value ? Number(e.target.value) : null)} placeholder="0" className="h-8 text-sm font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">Schedule Impact (days)</Label>
                <Input type="number" value={form.scheduleImpact ?? ""} onChange={e => setF("scheduleImpact", e.target.value ? Number(e.target.value) : null)} placeholder="0" className="h-8 text-sm font-mono" />
              </div>
            </div>
            {(form.status === "resolved" || form.status === "closed") && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">Closed Date</Label>
                  <Input type="date" value={form.closedDate} onChange={e => setF("closedDate", e.target.value)} className="h-8 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">Closing Evidence</Label>
                  <Textarea value={form.closingEvidence} onChange={e => setF("closingEvidence", e.target.value)} rows={2} placeholder="Document reference, test result, sign-off record…" className="text-sm resize-none" />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={closeForm}>Cancel</Button>
            <Button onClick={submit} disabled={!form.title || !form.issueRef || createMut.isPending || updateMut.isPending}>
              {(createMut.isPending || updateMut.isPending) ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              {editing ? "Save Changes" : "Log Issue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RegContextPanel pageContext="general" title="DOE PC/PM — Issue & Corrective Action Regs" />
    </div>
  );
}
