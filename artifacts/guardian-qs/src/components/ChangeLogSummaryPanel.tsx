import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  ClipboardList, Plus, ChevronDown, ChevronUp, ExternalLink,
  DollarSign, CalendarClock, AlertTriangle, CheckCircle2, XCircle,
  Clock, Save, X, TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ── Types ─────────────────────────────────────────────────────────────────────

type PCOStatus = "pending" | "approved" | "rejected";

interface ChangeItem {
  id: number;
  changeRef: string;
  title: string;
  description: string;
  requestedBy: string;
  status: PCOStatus;
  costImpact: number | null;
  scheduleImpactDays: number | null;
  dateSubmitted: string;
  dateDecided: string | null;
  notes: string;
  designBasisImpact?: string;
  licensingImpact?: string;
  safetyClassification?: string;
  screeningStatus?: string;
  cdGateBreached?: boolean;
}

const DBI_SHORT: Record<string, { short: string; cls: string }> = {
  none:     { short: "DB:None",     cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400" },
  indirect: { short: "DB:Indirect", cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300" },
  direct:   { short: "DB:Direct",   cls: "border-red-500/30 bg-red-500/10 text-red-300" },
  unknown:  { short: "DB:?",        cls: "border-border bg-muted/20 text-muted-foreground" },
};
const SCREEN_SHORT: Record<string, { short: string; cls: string }> = {
  "required":                   { short: "50.59 ⏳",    cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300" },
  "in-progress":                { short: "50.59 ⋯",    cls: "border-blue-500/30 bg-blue-500/10 text-blue-300" },
  "screened-out":               { short: "50.59 ✓",    cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300" },
  "proceed-under-50.59":        { short: "50.59 OK",   cls: "border-green-500/30 bg-green-500/10 text-green-300" },
  "requires-license-amendment": { short: "LICENSE!",   cls: "border-red-500/30 bg-red-500/10 text-red-300" },
};

// ── Formatters ────────────────────────────────────────────────────────────────

const fmt$ = (n: number) => {
  const abs = Math.abs(n);
  const s = n < 0 ? "−" : "+";
  if (abs >= 1_000_000) return `${s}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1_000)     return `${s}$${(abs / 1e3).toFixed(0)}K`;
  return `${s}$${abs.toFixed(0)}`;
};

const fmtDays = (d: number) => `${d > 0 ? "+" : ""}${d}d`;

// ── Status config ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<PCOStatus, { label: string; badge: string; icon: React.ReactNode }> = {
  pending:  { label: "Pending",  badge: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30", icon: <Clock        className="w-3 h-3" /> },
  approved: { label: "Approved", badge: "bg-green-500/15  text-green-400  border-green-500/30",  icon: <CheckCircle2 className="w-3 h-3" /> },
  rejected: { label: "Rejected", badge: "bg-zinc-500/15   text-zinc-400   border-zinc-500/30",   icon: <XCircle      className="w-3 h-3" /> },
};

// ── Quick-add form (minimal — full edit in Controls) ─────────────────────────

interface QuickForm {
  changeRef: string;
  title: string;
  status: PCOStatus;
  costImpact: string;
  scheduleImpactDays: string;
  requestedBy: string;
  dateSubmitted: string;
}

function blankForm(): QuickForm {
  return {
    changeRef: "",
    title: "",
    status: "pending",
    costImpact: "",
    scheduleImpactDays: "",
    requestedBy: "",
    dateSubmitted: new Date().toISOString().slice(0, 10),
  };
}

// ── PCO Row ───────────────────────────────────────────────────────────────────

function PCORow({ item, onManage }: { item: ChangeItem; onManage: () => void }) {
  const sc = STATUS_CONFIG[item.status as PCOStatus] ?? STATUS_CONFIG.pending;
  return (
    <div className={cn(
      "flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-2.5 rounded-lg border transition-colors",
      item.status === "pending"  && "border-yellow-500/15 bg-yellow-500/5 hover:bg-yellow-500/8",
      item.status === "approved" && "border-green-500/15  bg-green-500/5  hover:bg-green-500/8",
      item.status === "rejected" && "border-border/40     bg-card/60       hover:bg-card",
    )}>
      {/* Ref + title */}
      <div className="flex items-start gap-2 flex-1 min-w-0">
        <span className="text-[9px] font-mono font-bold text-muted-foreground bg-background/60 border border-border/40 px-1.5 py-0.5 rounded shrink-0 mt-0.5">
          {item.changeRef}
        </span>
        <div className="min-w-0">
          <p className={cn("text-xs font-semibold truncate", item.status === "rejected" && "text-muted-foreground line-through")}>
            {item.title}
          </p>
          {item.requestedBy && (
            <p className="text-[10px] text-muted-foreground">by {item.requestedBy}</p>
          )}
        </div>
      </div>

      {/* Chips */}
      <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
        {item.costImpact != null && (
          <span className={cn(
            "inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border",
            item.costImpact > 0 ? "text-red-400 bg-red-500/10 border-red-500/20" : "text-green-400 bg-green-500/10 border-green-500/20",
          )}>
            <DollarSign className="w-2.5 h-2.5" />
            {fmt$(item.costImpact)}
          </span>
        )}
        {item.scheduleImpactDays != null && item.scheduleImpactDays !== 0 && (
          <span className={cn(
            "inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border",
            item.scheduleImpactDays > 0 ? "text-orange-400 bg-orange-500/10 border-orange-500/20" : "text-green-400 bg-green-500/10 border-green-500/20",
          )}>
            <CalendarClock className="w-2.5 h-2.5" />
            {fmtDays(item.scheduleImpactDays)}
          </span>
        )}
        <span className={cn("inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded border", sc.badge)}>
          {sc.icon} {sc.label}
        </span>
        {item.designBasisImpact && item.designBasisImpact !== "unknown" && item.designBasisImpact !== "none" && (() => {
          const d = DBI_SHORT[item.designBasisImpact] ?? DBI_SHORT.unknown;
          return <span title={`Design Basis: ${item.designBasisImpact}`} className={cn("inline-flex items-center text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border", d.cls)}>{d.short}</span>;
        })()}
        {item.screeningStatus && item.screeningStatus !== "not-required" && SCREEN_SHORT[item.screeningStatus] && (() => {
          const s = SCREEN_SHORT[item.screeningStatus];
          return <span title={`10 CFR 50.59: ${item.screeningStatus}`} className={cn("inline-flex items-center text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border", s.cls)}>{s.short}</span>;
        })()}
        {item.cdGateBreached && (
          <span title="DOE 413.3B threshold breached — re-baseline required" className="inline-flex items-center text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-red-500/40 bg-red-500/15 text-red-300">
            CD-GATE!
          </span>
        )}
      </div>
    </div>
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────

interface Props {
  projectId: string;
}

export default function ChangeLogSummaryPanel({ projectId }: Props) {
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<QuickForm>(blankForm());
  const [showAll, setShowAll] = useState(false);

  const API_BASE = getApiBase();

  const { data: items = [], isLoading } = useQuery<ChangeItem[]>({
    queryKey: ["change-log-summary", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/change-log`, { headers: apiHeaders() });
      if (!r.ok) return [];
      return r.json();
    },
    staleTime: 30_000,
  });

  const addMut = useMutation({
    mutationFn: async (body: object) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/change-log`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["change-log-summary", projectId] });
      qc.invalidateQueries({ queryKey: ["change-log", projectId] });
      setShowForm(false);
      setForm(blankForm());
      toast({ title: "PCO logged" });
    },
    onError: () => toast({ title: "Error saving PCO", variant: "destructive" }),
  });

  const handleSave = useCallback(() => {
    if (!form.changeRef.trim() || !form.title.trim()) return;
    addMut.mutate({
      changeRef: form.changeRef.trim(),
      title: form.title.trim(),
      status: form.status,
      requestedBy: form.requestedBy.trim(),
      costImpact: form.costImpact !== "" ? Number(form.costImpact) : null,
      scheduleImpactDays: form.scheduleImpactDays !== "" ? Number(form.scheduleImpactDays) : null,
      dateSubmitted: form.dateSubmitted,
      description: "",
      notes: "",
    });
  }, [form, addMut]);

  // ── Stats ─────────────────────────────────────────────────────────────────
  const pending  = items.filter(c => c.status === "pending");
  const approved = items.filter(c => c.status === "approved");
  const rejected = items.filter(c => c.status === "rejected");

  const approvedCost  = approved.reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const pendingCost   = pending.reduce((s,  c) => s + (c.costImpact ?? 0), 0);
  const pendingDays   = pending.reduce((s,  c) => s + (c.scheduleImpactDays ?? 0), 0);

  // Display: pending first, then recently decided, up to 5 unless showAll
  const ordered = [
    ...pending.sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime()),
    ...[...approved, ...rejected].sort((a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime()),
  ];
  const visible = showAll ? ordered : ordered.slice(0, 5);

  const goControls = useCallback(() =>
    setLocation(`/projects/${projectId}/controls`), [projectId, setLocation]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Change Log · PCOs</span>
        <div className="flex-1 h-px bg-border/40" />
        <div className="flex items-center gap-2">
          {pending.length > 0 && (
            <Badge variant="outline" className="text-[9px] px-1.5 border-yellow-500/30 text-yellow-300 bg-yellow-500/10">
              {pending.length} pending
            </Badge>
          )}
          {pendingCost !== 0 && (
            <Badge variant="outline" className={cn("text-[9px] px-1.5", pendingCost > 0 ? "border-red-500/30 text-red-400 bg-red-500/10" : "border-green-500/30 text-green-400 bg-green-500/10")}>
              {fmt$(pendingCost)} exposure
            </Badge>
          )}
          <button onClick={() => setCollapsed(c => !c)} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors">
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-3">
          {/* Summary KPI strip */}
          {items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 px-3 py-2">
                <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Pending</p>
                <p className="text-lg font-mono font-black text-yellow-300">{pending.length}</p>
                <p className="text-[9px] text-muted-foreground">awaiting decision</p>
              </div>
              <div className="rounded-lg border border-border/40 bg-card/60 px-3 py-2">
                <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Approved Cost Δ</p>
                <p className={cn("text-lg font-mono font-black", approvedCost > 0 ? "text-red-400" : approvedCost < 0 ? "text-green-400" : "text-foreground")}>
                  {approvedCost !== 0 ? fmt$(approvedCost) : "—"}
                </p>
                <p className="text-[9px] text-muted-foreground">{approved.length} approved</p>
              </div>
              <div className={cn("rounded-lg border px-3 py-2", pendingCost > 0 ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-card/60")}>
                <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Pending Exposure</p>
                <p className={cn("text-lg font-mono font-black", pendingCost > 0 ? "text-red-400" : "text-foreground")}>
                  {pendingCost !== 0 ? fmt$(pendingCost) : "—"}
                </p>
                <p className="text-[9px] text-muted-foreground">not yet decided</p>
              </div>
              <div className={cn("rounded-lg border px-3 py-2", pendingDays > 30 ? "border-orange-500/20 bg-orange-500/5" : "border-border/40 bg-card/60")}>
                <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Schedule at Risk</p>
                <p className={cn("text-lg font-mono font-black", pendingDays > 30 ? "text-orange-400" : pendingDays > 0 ? "text-yellow-400" : "text-foreground")}>
                  {pendingDays !== 0 ? `${pendingDays > 0 ? "+" : ""}${pendingDays}d` : "—"}
                </p>
                <p className="text-[9px] text-muted-foreground">pending PCOs</p>
              </div>
            </div>
          )}

          {/* PCO list */}
          {isLoading ? (
            <div className="h-16 rounded-lg bg-card/40 animate-pulse" />
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/40 p-6 flex flex-col items-center gap-2 text-center">
              <ClipboardList className="w-8 h-8 text-muted-foreground/40" />
              <p className="text-sm font-semibold text-foreground">No change orders logged</p>
              <p className="text-xs text-muted-foreground">Track potential change orders — cost impact, schedule impact, and approval status.</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {visible.map(item => (
                <PCORow key={item.id} item={item} onManage={goControls} />
              ))}
              {ordered.length > 5 && (
                <button
                  onClick={() => setShowAll(s => !s)}
                  className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors py-1 w-full text-center"
                >
                  {showAll ? "Show less" : `+${ordered.length - 5} more`}
                </button>
              )}
            </div>
          )}

          {/* Quick-add form */}
          {showForm && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-mono font-bold text-primary uppercase tracking-wider">Log PCO / Change Order</p>
                <button onClick={() => { setShowForm(false); setForm(blankForm()); }} className="text-muted-foreground hover:text-foreground transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Reference #</Label>
                  <Input value={form.changeRef} onChange={e => setForm(f => ({ ...f, changeRef: e.target.value }))}
                    placeholder="PCO-001" className="h-8 text-xs bg-background/60 border-border" autoFocus />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Status</Label>
                  <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v as PCOStatus }))}>
                    <SelectTrigger className="h-8 text-xs bg-background/60 border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending"  className="text-xs">Pending</SelectItem>
                      <SelectItem value="approved" className="text-xs">Approved</SelectItem>
                      <SelectItem value="rejected" className="text-xs">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Title / Description</Label>
                  <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Unforeseen asbestos ACM removal — Rm 214-A" className="h-8 text-xs bg-background/60 border-border" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Cost Impact ($)</Label>
                  <Input type="number" value={form.costImpact} onChange={e => setForm(f => ({ ...f, costImpact: e.target.value }))}
                    placeholder="e.g. 45000 or -12000" className="h-8 text-xs bg-background/60 border-border" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Schedule Impact (days)</Label>
                  <Input type="number" value={form.scheduleImpactDays} onChange={e => setForm(f => ({ ...f, scheduleImpactDays: e.target.value }))}
                    placeholder="e.g. 14 or -3" className="h-8 text-xs bg-background/60 border-border" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Requested By</Label>
                  <Input value={form.requestedBy} onChange={e => setForm(f => ({ ...f, requestedBy: e.target.value }))}
                    placeholder="e.g. Site PM / Owner" className="h-8 text-xs bg-background/60 border-border" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Date Submitted</Label>
                  <Input type="date" value={form.dateSubmitted} onChange={e => setForm(f => ({ ...f, dateSubmitted: e.target.value }))}
                    className="h-8 text-xs bg-background/60 border-border" />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button size="sm" variant="ghost" onClick={() => { setShowForm(false); setForm(blankForm()); }} className="h-7 text-xs">Cancel</Button>
                <Button size="sm" onClick={handleSave} disabled={!form.changeRef.trim() || !form.title.trim() || addMut.isPending} className="h-7 text-xs gap-1.5">
                  <Save className="w-3 h-3" />
                  {addMut.isPending ? "Saving…" : "Log PCO"}
                </Button>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between pt-1 border-t border-border/20">
            <span className="text-[10px] font-mono text-muted-foreground">
              {items.length} change order{items.length !== 1 ? "s" : ""} · {rejected.length} rejected · Full CRUD in Project Controls
            </span>
            <div className="flex items-center gap-2">
              {!showForm && (
                <Button size="sm" variant="ghost" onClick={() => setShowForm(true)} className="h-7 text-xs gap-1.5">
                  <Plus className="w-3 h-3" /> Quick-add PCO
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={goControls} className="h-7 text-xs gap-1.5">
                <TrendingUp className="w-3 h-3" /> Full Controls
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
