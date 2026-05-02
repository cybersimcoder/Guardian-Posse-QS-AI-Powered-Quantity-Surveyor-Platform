/**
 * Submittal Register — Guardian Posse QS
 *
 * Tracks all formal project submittals: NRC packages, KDHE reports,
 * engineering drawings, safety procedures, QA records, etc.
 * ISO 9001 / 10 CFR 50 Appendix B QA documentation discipline.
 *
 * CRUD via:
 *   GET    /api/projects/:id/submittals
 *   POST   /api/projects/:id/submittals
 *   PATCH  /api/projects/:id/submittals/:submittalId
 *   DELETE /api/projects/:id/submittals/:submittalId
 */

import { useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileCheck2, Plus, Pencil, Trash2, CheckCircle2, Clock, AlertTriangle,
  XCircle, RefreshCw, Filter, ChevronDown, Send, FileText, X, Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RegContextPanel } from "@/components/RegContextPanel";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface Submittal {
  id: number; projectId: number; submittalRef: string; title: string;
  description: string; category: string; status: string;
  requiredDate: string; submittedDate: string; approvedDate: string;
  linkedClaimNumber: number | null; preparedBy: string; reviewedBy: string;
  notes: string; createdAt: string; updatedAt: string;
}

const CATEGORIES = ["technical","safety","regulatory","environmental","quality","design"] as const;
const STATUSES   = ["draft","submitted","under_review","approved","rejected","resubmit","superseded"] as const;

const STATUS_CFG: Record<string, { label: string; icon: any; color: string; bg: string; border: string }> = {
  draft:         { label: "Draft",         icon: FileText,     color: "text-zinc-400",   bg: "bg-zinc-400/10",   border: "border-zinc-400/30"   },
  submitted:     { label: "Submitted",      icon: Send,         color: "text-blue-400",   bg: "bg-blue-400/10",   border: "border-blue-400/30"   },
  under_review:  { label: "Under Review",   icon: RefreshCw,    color: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30" },
  approved:      { label: "Approved",       icon: CheckCircle2, color: "text-emerald-400",bg: "bg-emerald-400/10",border: "border-emerald-400/30"},
  rejected:      { label: "Rejected",       icon: XCircle,      color: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/30"    },
  resubmit:      { label: "Resubmit",       icon: RefreshCw,    color: "text-orange-400", bg: "bg-orange-400/10", border: "border-orange-400/30" },
  superseded:    { label: "Superseded",     icon: XCircle,      color: "text-zinc-500",   bg: "bg-zinc-500/10",   border: "border-zinc-500/30"   },
};

function fmtDate(d: string) { return d ? new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"; }
function isOverdue(d: string, status: string) { return d && !["approved","superseded"].includes(status) && new Date(d + "T00:00:00") < new Date(); }

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.draft;
  const SIcon = cfg.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border", cfg.color, cfg.bg, cfg.border)}>
      <SIcon className="w-2.5 h-2.5" />{cfg.label}
    </span>
  );
}

const BLANK: Partial<Submittal> = { submittalRef: "", title: "", description: "", category: "technical", status: "draft", requiredDate: "", submittedDate: "", approvedDate: "", preparedBy: "", reviewedBy: "", notes: "" };

// ── Component ─────────────────────────────────────────────────────────────────

export default function SubmittalRegister() {
  const [, params] = useRoute("/projects/:id/submittals");
  const projectId  = params?.id ?? "";
  const qc         = useQueryClient();
  const { toast }  = useToast();

  const [showForm,    setShowForm]    = useState(false);
  const [editingId,   setEditingId]   = useState<number | null>(null);
  const [form,        setForm]        = useState<Partial<Submittal>>(BLANK);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterCat,   setFilterCat]   = useState<string>("all");

  const { data: submittals = [], isLoading } = useQuery<Submittal[]>({
    queryKey: ["submittals", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/submittals`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!projectId,
  });

  const createMut = useMutation({
    mutationFn: (body: Partial<Submittal>) =>
      fetch(`${API_BASE}/api/projects/${projectId}/submittals`, { method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["submittals", projectId] }); resetForm(); toast({ title: "Submittal created" }); },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<Submittal> }) =>
      fetch(`${API_BASE}/api/projects/${projectId}/submittals/${id}`, { method: "PATCH", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["submittals", projectId] }); resetForm(); toast({ title: "Submittal updated" }); },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/submittals/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["submittals", projectId] }); toast({ title: "Submittal deleted" }); },
  });

  function resetForm() { setShowForm(false); setEditingId(null); setForm(BLANK); }
  function openEdit(s: Submittal) { setEditingId(s.id); setForm({ ...s }); setShowForm(true); }
  function openNew()              { setEditingId(null); setForm(BLANK); setShowForm(true); }

  function handleSave() {
    if (!form.title?.trim()) { toast({ title: "Title is required", variant: "destructive" }); return; }
    if (editingId) updateMut.mutate({ id: editingId, body: form });
    else           createMut.mutate(form);
  }

  // ── KPIs ──────────────────────────────────────────────────────────────────

  const total      = submittals.length;
  const approved   = submittals.filter(s => s.status === "approved").length;
  const inReview   = submittals.filter(s => s.status === "under_review").length;
  const overdue    = submittals.filter(s => isOverdue(s.requiredDate, s.status)).length;

  // ── Filter ───────────────────────────────────────────────────────────────

  const filtered = submittals.filter(s =>
    (filterStatus === "all" || s.status === filterStatus) &&
    (filterCat    === "all" || s.category === filterCat)
  );

  // ── Field setter helper ────────────────────────────────────────────────────

  const set = (key: keyof Submittal, val: string) => setForm(f => ({ ...f, [key]: val }));

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Submittal Register</h1>
          <p className="text-muted-foreground mt-1">
            Track NRC packages, KDHE reports, engineering submittals, QA records, and regulatory deliverables.
          </p>
        </div>
        <Button onClick={openNew} className="bg-primary text-primary-foreground font-bold gap-2">
          <Plus className="w-4 h-4" /> New Submittal
        </Button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total",       value: total,    color: "text-foreground"   },
          { label: "Approved",    value: approved, color: "text-emerald-400"  },
          { label: "In Review",   value: inReview, color: "text-yellow-400"   },
          { label: "Overdue",     value: overdue,  color: overdue > 0 ? "text-red-400" : "text-muted-foreground" },
        ].map(k => (
          <div key={k.label} className="bg-card border border-border rounded-xl px-4 py-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className={cn("text-2xl font-mono font-bold", k.color)}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <Filter className="w-3.5 h-3.5 text-muted-foreground" />
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
          className="h-7 rounded-md border border-border bg-card text-xs px-2 text-foreground focus:outline-none focus:border-primary/50">
          <option value="all">All Statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{STATUS_CFG[s]?.label ?? s}</option>)}
        </select>
        <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
          className="h-7 rounded-md border border-border bg-card text-xs px-2 text-foreground focus:outline-none focus:border-primary/50">
          <option value="all">All Categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
        </select>
        {(filterStatus !== "all" || filterCat !== "all") && (
          <button onClick={() => { setFilterStatus("all"); setFilterCat("all"); }} className="text-xs text-muted-foreground hover:text-foreground gap-1 flex items-center">
            <X className="w-3 h-3" /> Clear
          </button>
        )}
        <span className="ml-auto text-[10px] font-mono text-muted-foreground">{filtered.length} of {total}</span>
      </div>

      {/* Add/Edit form */}
      {showForm && (
        <div className="rounded-2xl border border-border bg-card/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">{editingId ? "Edit Submittal" : "New Submittal"}</h3>
            <button onClick={resetForm}><X className="w-4 h-4 text-muted-foreground hover:text-foreground" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Title *</label>
              <Input value={form.title ?? ""} onChange={e => set("title", e.target.value)} placeholder="Submittal title…" className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Ref</label>
              <Input value={form.submittalRef ?? ""} onChange={e => set("submittalRef", e.target.value)} placeholder="SUB-001" className="h-8 text-sm font-mono bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Category</label>
              <select value={form.category ?? "technical"} onChange={e => set("category", e.target.value)}
                className="w-full h-8 rounded-md border border-border bg-background/60 text-sm px-2 text-foreground focus:outline-none focus:border-primary/50">
                {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Status</label>
              <select value={form.status ?? "draft"} onChange={e => set("status", e.target.value)}
                className="w-full h-8 rounded-md border border-border bg-background/60 text-sm px-2 text-foreground focus:outline-none focus:border-primary/50">
                {STATUSES.map(s => <option key={s} value={s}>{STATUS_CFG[s]?.label ?? s}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Required Date</label>
              <Input type="date" value={form.requiredDate ?? ""} onChange={e => set("requiredDate", e.target.value)} className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Submitted Date</label>
              <Input type="date" value={form.submittedDate ?? ""} onChange={e => set("submittedDate", e.target.value)} className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Approved Date</label>
              <Input type="date" value={form.approvedDate ?? ""} onChange={e => set("approvedDate", e.target.value)} className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Prepared By</label>
              <Input value={form.preparedBy ?? ""} onChange={e => set("preparedBy", e.target.value)} placeholder="Name…" className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Reviewed By</label>
              <Input value={form.reviewedBy ?? ""} onChange={e => set("reviewedBy", e.target.value)} placeholder="Name…" className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Description / Notes</label>
              <textarea value={form.notes ?? ""} onChange={e => set("notes", e.target.value)}
                rows={2} placeholder="Notes or description…"
                className="w-full rounded-md border border-border bg-background/60 text-sm px-3 py-2 text-foreground focus:outline-none focus:border-primary/50 resize-none" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={resetForm} className="h-8 text-xs text-foreground">Cancel</Button>
            <Button size="sm" onClick={handleSave} disabled={createMut.isPending || updateMut.isPending} className="h-8 text-xs gap-1.5">
              <Save className="w-3.5 h-3.5" /> {editingId ? "Save Changes" : "Create Submittal"}
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center gap-3 py-12 justify-center text-muted-foreground">
          <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span className="text-sm">Loading submittals…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <FileCheck2 className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-base font-bold text-foreground mb-1">No submittals yet</p>
          <p className="text-sm text-muted-foreground mb-4">Create your first submittal to track NRC packages, KDHE reports, and engineering deliverables.</p>
          <Button onClick={openNew} className="bg-primary text-primary-foreground font-bold gap-2">
            <Plus className="w-4 h-4" /> New Submittal
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-card/80">
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 w-24">Ref</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Title</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden md:table-cell">Category</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Status</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden lg:table-cell">Required</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden lg:table-cell">Submitted</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden xl:table-cell">Prepared By</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {filtered.map(s => {
                const od = isOverdue(s.requiredDate, s.status);
                return (
                  <tr key={s.id} className="border-b border-border/40 hover:bg-card/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-primary">{s.submittalRef}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground leading-snug">{s.title}</p>
                      {s.notes && <p className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-xs">{s.notes}</p>}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="text-xs text-muted-foreground capitalize">{s.category}</span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                    <td className="px-4 py-3 hidden lg:table-cell">
                      <span className={cn("text-xs font-mono", od ? "text-red-400 font-bold" : "text-muted-foreground")}>
                        {fmtDate(s.requiredDate)}{od ? " ⚠" : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-xs font-mono text-muted-foreground">{fmtDate(s.submittedDate)}</td>
                    <td className="px-4 py-3 hidden xl:table-cell text-xs text-muted-foreground">{s.preparedBy || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 justify-end">
                        <button onClick={() => openEdit(s)} className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => { if (confirm(`Delete ${s.submittalRef}?`)) deleteMut.mutate(s.id); }}
                          className="text-muted-foreground hover:text-red-400 transition-colors p-1 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <RegContextPanel pageContext="documents" title="DOE PC/PM — Submittals & Document Control Regs" />
    </div>
  );
}
