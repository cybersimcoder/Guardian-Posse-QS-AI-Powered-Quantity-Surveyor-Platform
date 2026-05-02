/**
 * RFI Log — Guardian Posse QS
 *
 * Request for Information register — tracks questions directed to designers,
 * clients, NRC, KDHE, or other parties, with response due-date tracking
 * and linkage to PCOs in the Change Order log.
 *
 * CRUD via:
 *   GET    /api/projects/:id/rfis
 *   POST   /api/projects/:id/rfis
 *   PATCH  /api/projects/:id/rfis/:rfiId
 *   DELETE /api/projects/:id/rfis/:rfiId
 */

import { useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MessageSquareQuote, Plus, Pencil, Trash2, CheckCircle2, Clock,
  AlertTriangle, XCircle, Filter, X, Save, ChevronDown, Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RegContextPanel } from "@/components/RegContextPanel";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface RFI {
  id: number; projectId: number; rfiRef: string; subject: string;
  question: string; category: string; status: string; priority: string;
  directedTo: string; raisedBy: string; dateRaised: string;
  responseDue: string; dateAnswered: string; response: string;
  linkedPcoRef: string; costImpact: number | null; scheduleImpact: number | null;
  notes: string; createdAt: string; updatedAt: string;
}

const CATEGORIES = ["technical","regulatory","design","constructability","safety","environmental"] as const;
const STATUSES   = ["open","answered","closed","withdrawn","on_hold"] as const;
const PRIORITIES = ["low","normal","high","urgent"] as const;

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  open:      { label: "Open",      color: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30" },
  answered:  { label: "Answered",  color: "text-blue-400",   bg: "bg-blue-400/10",   border: "border-blue-400/30"  },
  closed:    { label: "Closed",    color: "text-emerald-400",bg: "bg-emerald-400/10",border: "border-emerald-400/30"},
  withdrawn: { label: "Withdrawn", color: "text-zinc-400",   bg: "bg-zinc-400/10",   border: "border-zinc-400/30"  },
  on_hold:   { label: "On Hold",   color: "text-orange-400", bg: "bg-orange-400/10", border: "border-orange-400/30"},
};

const PRIORITY_CFG: Record<string, { label: string; color: string }> = {
  low:    { label: "Low",    color: "text-zinc-400"   },
  normal: { label: "Normal", color: "text-blue-400"   },
  high:   { label: "High",   color: "text-orange-400" },
  urgent: { label: "Urgent", color: "text-red-400"    },
};

function fmtDate(d: string) { return d ? new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"; }
function isOverdue(responseDue: string, status: string) { return responseDue && !["answered","closed","withdrawn"].includes(status) && new Date(responseDue + "T00:00:00") < new Date(); }

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.open;
  return (
    <span className={cn("inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border", cfg.color, cfg.bg, cfg.border)}>
      {cfg.label}
    </span>
  );
}

const BLANK: Partial<RFI> = { rfiRef: "", subject: "", question: "", category: "technical", status: "open", priority: "normal", directedTo: "", raisedBy: "", dateRaised: "", responseDue: "", response: "", linkedPcoRef: "", notes: "" };

// ── Component ─────────────────────────────────────────────────────────────────

export default function RFILog() {
  const [, params] = useRoute("/projects/:id/rfi-log");
  const projectId  = params?.id ?? "";
  const qc         = useQueryClient();
  const { toast }  = useToast();

  const [showForm,     setShowForm]     = useState(false);
  const [editingId,    setEditingId]    = useState<number | null>(null);
  const [form,         setForm]         = useState<Partial<RFI>>(BLANK);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterPri,    setFilterPri]    = useState<string>("all");
  const [expandedId,   setExpandedId]   = useState<number | null>(null);

  const { data: rfis = [], isLoading } = useQuery<RFI[]>({
    queryKey: ["rfis", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/rfis`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!projectId,
  });

  const createMut = useMutation({
    mutationFn: (body: Partial<RFI>) =>
      fetch(`${API_BASE}/api/projects/${projectId}/rfis`, { method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rfis", projectId] }); resetForm(); toast({ title: "RFI created" }); },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<RFI> }) =>
      fetch(`${API_BASE}/api/projects/${projectId}/rfis/${id}`, { method: "PATCH", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rfis", projectId] }); resetForm(); toast({ title: "RFI updated" }); },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/rfis/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rfis", projectId] }); toast({ title: "RFI deleted" }); },
  });

  function resetForm() { setShowForm(false); setEditingId(null); setForm(BLANK); }
  function openEdit(r: RFI)  { setEditingId(r.id); setForm({ ...r }); setShowForm(true); }
  function openNew()          { setEditingId(null); setForm({ ...BLANK, dateRaised: new Date().toISOString().split("T")[0] }); setShowForm(true); }

  function handleSave() {
    if (!form.subject?.trim()) { toast({ title: "Subject is required", variant: "destructive" }); return; }
    if (editingId) updateMut.mutate({ id: editingId, body: form });
    else           createMut.mutate(form);
  }

  // ── KPIs ──────────────────────────────────────────────────────────────────

  const total      = rfis.length;
  const open       = rfis.filter(r => r.status === "open").length;
  const overdue    = rfis.filter(r => isOverdue(r.responseDue, r.status)).length;
  const urgent     = rfis.filter(r => r.priority === "urgent" && !["closed","withdrawn"].includes(r.status)).length;

  // ── Filter ────────────────────────────────────────────────────────────────

  const filtered = rfis.filter(r =>
    (filterStatus === "all" || r.status   === filterStatus) &&
    (filterPri    === "all" || r.priority === filterPri)
  ).sort((a, b) => {
    const po = { urgent: 0, high: 1, normal: 2, low: 3 };
    return (po[a.priority as keyof typeof po] ?? 2) - (po[b.priority as keyof typeof po] ?? 2);
  });

  const set = (key: keyof RFI, val: string) => setForm(f => ({ ...f, [key]: val }));

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">RFI Log</h1>
          <p className="text-muted-foreground mt-1">
            Request for Information register — track questions to designers, NRC, KDHE, and other parties.
          </p>
        </div>
        <Button onClick={openNew} className="bg-primary text-primary-foreground font-bold gap-2">
          <Plus className="w-4 h-4" /> New RFI
        </Button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total RFIs",    value: total,    color: "text-foreground"   },
          { label: "Open",          value: open,     color: "text-yellow-400"   },
          { label: "Overdue",       value: overdue,  color: overdue > 0 ? "text-red-400" : "text-muted-foreground" },
          { label: "Urgent",        value: urgent,   color: urgent  > 0 ? "text-orange-400" : "text-muted-foreground" },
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
        <select value={filterPri} onChange={e => setFilterPri(e.target.value)}
          className="h-7 rounded-md border border-border bg-card text-xs px-2 text-foreground focus:outline-none focus:border-primary/50">
          <option value="all">All Priorities</option>
          {PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_CFG[p]?.label ?? p}</option>)}
        </select>
        {(filterStatus !== "all" || filterPri !== "all") && (
          <button onClick={() => { setFilterStatus("all"); setFilterPri("all"); }} className="text-xs text-muted-foreground hover:text-foreground gap-1 flex items-center">
            <X className="w-3 h-3" /> Clear
          </button>
        )}
        <span className="ml-auto text-[10px] font-mono text-muted-foreground">{filtered.length} of {total}</span>
      </div>

      {/* Add/Edit form */}
      {showForm && (
        <div className="rounded-2xl border border-border bg-card/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">{editingId ? "Edit RFI" : "New RFI"}</h3>
            <button onClick={resetForm}><X className="w-4 h-4 text-muted-foreground hover:text-foreground" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Subject *</label>
              <Input value={form.subject ?? ""} onChange={e => set("subject", e.target.value)} placeholder="RFI subject…" className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Ref</label>
              <Input value={form.rfiRef ?? ""} onChange={e => set("rfiRef", e.target.value)} placeholder="RFI-001" className="h-8 text-sm font-mono bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Priority</label>
              <select value={form.priority ?? "normal"} onChange={e => set("priority", e.target.value)}
                className="w-full h-8 rounded-md border border-border bg-background/60 text-sm px-2 text-foreground focus:outline-none focus:border-primary/50">
                {PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_CFG[p].label}</option>)}
              </select>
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
              <select value={form.status ?? "open"} onChange={e => set("status", e.target.value)}
                className="w-full h-8 rounded-md border border-border bg-background/60 text-sm px-2 text-foreground focus:outline-none focus:border-primary/50">
                {STATUSES.map(s => <option key={s} value={s}>{STATUS_CFG[s]?.label ?? s}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Directed To</label>
              <Input value={form.directedTo ?? ""} onChange={e => set("directedTo", e.target.value)} placeholder="NRC / KDHE / Designer…" className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Raised By</label>
              <Input value={form.raisedBy ?? ""} onChange={e => set("raisedBy", e.target.value)} placeholder="Name…" className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Date Raised</label>
              <Input type="date" value={form.dateRaised ?? ""} onChange={e => set("dateRaised", e.target.value)} className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Response Due</label>
              <Input type="date" value={form.responseDue ?? ""} onChange={e => set("responseDue", e.target.value)} className="h-8 text-sm bg-background/60" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Linked PCO Ref</label>
              <Input value={form.linkedPcoRef ?? ""} onChange={e => set("linkedPcoRef", e.target.value)} placeholder="PCO-001" className="h-8 text-sm font-mono bg-background/60" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Question / Detail</label>
              <textarea value={form.question ?? ""} onChange={e => set("question", e.target.value)}
                rows={2} placeholder="Full question or request detail…"
                className="w-full rounded-md border border-border bg-background/60 text-sm px-3 py-2 text-foreground focus:outline-none focus:border-primary/50 resize-none" />
            </div>
            {(form.status === "answered" || form.status === "closed") && (
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Response</label>
                <textarea value={form.response ?? ""} onChange={e => set("response", e.target.value)}
                  rows={2} placeholder="Response received…"
                  className="w-full rounded-md border border-border bg-background/60 text-sm px-3 py-2 text-foreground focus:outline-none focus:border-primary/50 resize-none" />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={resetForm} className="h-8 text-xs text-foreground">Cancel</Button>
            <Button size="sm" onClick={handleSave} disabled={createMut.isPending || updateMut.isPending} className="h-8 text-xs gap-1.5">
              <Save className="w-3.5 h-3.5" /> {editingId ? "Save Changes" : "Create RFI"}
            </Button>
          </div>
        </div>
      )}

      {/* RFI List */}
      {isLoading ? (
        <div className="flex items-center gap-3 py-12 justify-center text-muted-foreground">
          <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span className="text-sm">Loading RFIs…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <MessageSquareQuote className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-base font-bold text-foreground mb-1">No RFIs logged</p>
          <p className="text-sm text-muted-foreground mb-4">Track questions directed to regulators, designers, and clients — with response due dates and PCO linkage.</p>
          <Button onClick={openNew} className="bg-primary text-primary-foreground font-bold gap-2">
            <Plus className="w-4 h-4" /> New RFI
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-card/80">
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 w-24">Ref</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Subject</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden md:table-cell">Priority</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3">Status</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden lg:table-cell">Directed To</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden lg:table-cell">Due</th>
                <th className="text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground px-4 py-3 hidden xl:table-cell">PCO Link</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => {
                const od = isOverdue(r.responseDue, r.status);
                const isExpanded = expandedId === r.id;
                const priCfg = PRIORITY_CFG[r.priority] ?? PRIORITY_CFG.normal;
                return (
                  <>
                    <tr
                      key={r.id}
                      className={cn("border-b border-border/40 hover:bg-card/40 transition-colors cursor-pointer", isExpanded && "bg-card/40")}
                      onClick={() => setExpandedId(isExpanded ? null : r.id)}
                    >
                      <td className="px-4 py-3 font-mono text-xs font-bold text-primary">{r.rfiRef}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground leading-snug">{r.subject}</p>
                        {r.linkedPcoRef && <p className="text-[10px] text-blue-400 font-mono mt-0.5 flex items-center gap-1"><Link2 className="w-2.5 h-2.5" />{r.linkedPcoRef}</p>}
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        <span className={cn("text-xs font-bold", priCfg.color)}>{priCfg.label}</span>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                      <td className="px-4 py-3 hidden lg:table-cell text-xs text-muted-foreground">{r.directedTo || "—"}</td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        <span className={cn("text-xs font-mono", od ? "text-red-400 font-bold" : "text-muted-foreground")}>
                          {fmtDate(r.responseDue)}{od ? " ⚠" : ""}
                        </span>
                      </td>
                      <td className="px-4 py-3 hidden xl:table-cell text-xs font-mono text-muted-foreground">{r.linkedPcoRef || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 justify-end">
                          <button onClick={e => { e.stopPropagation(); openEdit(r); }} className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={e => { e.stopPropagation(); if (confirm(`Delete ${r.rfiRef}?`)) deleteMut.mutate(r.id); }}
                            className="text-muted-foreground hover:text-red-400 transition-colors p-1 rounded">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (r.question || r.response) && (
                      <tr key={`${r.id}-detail`} className="border-b border-border/40 bg-card/20">
                        <td colSpan={8} className="px-4 py-3">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            {r.question && (
                              <div>
                                <p className="text-[10px] font-mono uppercase text-muted-foreground mb-1">Question</p>
                                <p className="text-foreground leading-relaxed">{r.question}</p>
                              </div>
                            )}
                            {r.response && (
                              <div>
                                <p className="text-[10px] font-mono uppercase text-emerald-400 mb-1">Response</p>
                                <p className="text-foreground leading-relaxed">{r.response}</p>
                                {r.dateAnswered && <p className="text-muted-foreground mt-1 font-mono">Answered: {fmtDate(r.dateAnswered)}</p>}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <RegContextPanel pageContext="documents" title="DOE PC/PM — RFI & Communication Regs" />
    </div>
  );
}
