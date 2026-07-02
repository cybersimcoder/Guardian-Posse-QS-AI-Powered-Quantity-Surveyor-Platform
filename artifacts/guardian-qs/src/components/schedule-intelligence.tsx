/**
 * Schedule Intelligence components — Tier 1 drilldown, Tier 2 baseline diff,
 * Tier 3 natural-language Q&A. All wired against the /api/schedules endpoints
 * served by artifacts/api-server/src/routes/schedules.ts.
 *
 * Exports:
 *   SavedSchedulesPanel  — list snapshots, mark baseline, rename, delete,
 *                          pick two to diff (raises onCompare and onAsk).
 *   DiffPanel            — render structured changeset returned by /diff.
 *   ActivityDrilldown    — modal drawer for one activity (preds/succs/resources).
 *   SchedulesChat        — natural-language Q&A panel.
 */
import { useEffect, useMemo, useState } from "react";
import {
  X, Star, StarOff, Trash2, GitCompareArrows, Pencil, Check,
  Send, Sparkles, AlertCircle, ArrowRight, Calendar, Users, Link2, Activity,
  FolderPlus, FolderOpen, Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAiLoadingMessage, AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";

const API_BASE = getApiBase();

export interface ScheduleSnapshotMeta {
  id:             string;
  label:          string;
  filename:       string;
  /** FK to qs_projects.id when attached, else NULL = "global" snapshot. */
  projectId?:     number | null;
  projectName:    string | null;
  planStart:      string | null;
  planEnd:        string | null;
  isBaseline:     boolean;
  uploadedAt:     string;
  activityCount:  number;
  summary:        any;
}

function fmtDate(s?: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}

// ──────────────────────────────────────────────────────────────────────────────
// Saved Schedules — list, rename, mark baseline, pick-2-to-diff
// ──────────────────────────────────────────────────────────────────────────────
export function SavedSchedulesPanel({
  currentId,
  refreshKey,
  projectId,
  initialFromId,
  initialToId,
  onCompare,
  onAsk,
  onOpen,
  onDeleted,
  onProjectCreated,
}: {
  currentId?: string | null;
  refreshKey?: number;
  /** When set, the list is scoped to schedules attached to this project. */
  projectId?: number | string | null;
  /** Seed the compare picker when the page is opened with ?from=…&to=… in
   *  the URL so the dropdowns reflect the reopened diff. */
  initialFromId?: string | null;
  initialToId?: string | null;
  onCompare: (fromId: string, toId: string) => void;
  onAsk:     (snapshotId: string, compareWithId?: string | null) => void;
  /** Load a saved snapshot back into the main dashboard view (re-renders KPIs,
   *  Gantt, status, activities — everything the original upload produced). */
  onOpen?:   (snapshotId: string) => void;
  onDeleted?: (id: string) => void;
  /** Called after a new project is spun up from an unattached snapshot.
   *  The host page typically navigates to /projects/:projectId. */
  onProjectCreated?: (projectId: number, snapshotId: string) => void;
}) {
  const [snaps, setSnaps]   = useState<ScheduleSnapshotMeta[]>([]);
  const [loading, setLoad]  = useState(false);
  const [error, setError]   = useState("");
  const [fromId, setFrom]   = useState<string>(initialFromId ?? "");
  const [toId, setTo]       = useState<string>(initialToId ?? "");
  const [editingId, setEdit] = useState<string | null>(null);
  const [editingLabel, setEditLabel] = useState("");
  // "Create project from snapshot" modal state — null = closed, else the
  // snapshot we're promoting. Only shown for snapshots with no projectId.
  const [promoteSnap, setPromoteSnap] = useState<ScheduleSnapshotMeta | null>(null);
  const [promoteForm, setPromoteForm] = useState({ name: "", address: "", clientName: "" });
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promoteErr,  setPromoteErr]  = useState("");

  function openPromote(s: ScheduleSnapshotMeta) {
    setPromoteSnap(s);
    setPromoteForm({
      name: s.projectName || s.label || s.filename.replace(/\.[^.]+$/i, ""),
      address: "",
      clientName: "",
    });
    setPromoteErr("");
  }

  async function submitPromote() {
    if (!promoteSnap) return;
    if (!promoteForm.name.trim()) { setPromoteErr("Project name is required."); return; }
    setPromoteBusy(true); setPromoteErr("");
    try {
      const res = await fetch(`${API_BASE}/api/schedules/${promoteSnap.id}/create-project`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(promoteForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || `Create failed (${res.status})`);
      const newProjectId = Number(data?.project?.id);
      const snapId = promoteSnap.id;
      setPromoteSnap(null);
      await load();
      if (Number.isFinite(newProjectId) && onProjectCreated) onProjectCreated(newProjectId, snapId);
    } catch (e: any) {
      setPromoteErr(e?.message || "Failed to create project.");
    } finally {
      setPromoteBusy(false);
    }
  }

  async function load() {
    setLoad(true); setError("");
    try {
      const url = projectId != null && projectId !== ""
        ? `${API_BASE}/api/schedules?projectId=${encodeURIComponent(String(projectId))}`
        : `${API_BASE}/api/schedules`;
      const res = await fetch(url, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`Failed to load schedules (${res.status})`);
      const data = await res.json();
      setSnaps(data.snapshots ?? []);
    } catch (e: any) { setError(e.message); }
    finally { setLoad(false); }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [refreshKey, projectId]);

  // Pre-select the most recent upload as "to" once data lands.
  useEffect(() => {
    if (snaps.length > 0 && !toId)   setTo(currentId ?? snaps[0].id);
    if (snaps.length > 1 && !fromId) setFrom(snaps.find(s => s.id !== (currentId ?? snaps[0].id))?.id ?? snaps[1].id);
  }, [snaps, currentId]);  // eslint-disable-line

  // URL → picker sync: when the parent page's URL changes (browser back/
  // forward, or shareable link reopened) the picker must follow. Also
  // discard IDs that don't exist in the loaded snapshot list so a stale
  // URL can't fire a compare request against deleted snapshots.
  useEffect(() => {
    if (initialFromId !== undefined && initialFromId !== null && initialFromId !== fromId) {
      setFrom(initialFromId);
    }
    if (initialToId !== undefined && initialToId !== null && initialToId !== toId) {
      setTo(initialToId);
    }
  }, [initialFromId, initialToId]);  // eslint-disable-line
  useEffect(() => {
    if (snaps.length === 0) return;
    const ids = new Set(snaps.map(s => s.id));
    if (fromId && !ids.has(fromId)) setFrom("");
    if (toId   && !ids.has(toId))   setTo("");
  }, [snaps]);  // eslint-disable-line

  async function patchSnap(id: string, patch: { label?: string; isBaseline?: boolean }) {
    try {
      const res = await fetch(`${API_BASE}/api/schedules/${id}`, {
        method: "PATCH",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(`Update failed (${res.status})`);
      await load();
    } catch (e: any) { setError(e.message); }
  }

  async function deleteSnap(id: string) {
    if (!confirm("Delete this schedule snapshot? This cannot be undone.")) return;
    try {
      const res = await fetch(`${API_BASE}/api/schedules/${id}`, { method: "DELETE", headers: apiHeaders() });
      if (!res.ok) throw new Error(`Delete failed (${res.status})`);
      if (onDeleted) onDeleted(id);
      await load();
    } catch (e: any) { setError(e.message); }
  }

  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" /> Saved Schedules & Baselines
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Mark any snapshot as a baseline, then compare two to see what shifted, or ask the AI in plain English.
          </p>
        </div>
        <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20 font-mono">{snaps.length} saved</Badge>
      </div>

      {error && <div className="text-xs text-destructive flex items-center gap-2"><AlertCircle className="w-3 h-3" />{error}</div>}
      {loading && <p className="text-[11px] text-muted-foreground">Loading…</p>}

      {snaps.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs min-w-[640px]">
              <thead className="bg-muted/30">
                <tr>
                  <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Label / File</th>
                  <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Uploaded</th>
                  <th className="text-right p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Activities</th>
                  <th className="text-center p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Baseline</th>
                  <th className="text-right p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {snaps.map(s => {
                  const isCurrent = s.id === currentId;
                  return (
                    <tr key={s.id} className={`hover:bg-muted/20 ${isCurrent ? "bg-primary/5" : ""}`}>
                      <td className="p-2.5">
                        {editingId === s.id ? (
                          <div className="flex items-center gap-1">
                            <Input value={editingLabel} onChange={e => setEditLabel(e.target.value)}
                              className="h-7 text-xs" autoFocus
                              onKeyDown={e => { if (e.key === "Enter") { patchSnap(s.id, { label: editingLabel }); setEdit(null); } }}/>
                            <button onClick={() => { patchSnap(s.id, { label: editingLabel }); setEdit(null); }} className="text-primary hover:text-primary/80">
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div className="flex items-center gap-1.5">
                              {isCurrent && <Badge className="text-[8px] bg-primary/15 text-primary border-primary/30 font-mono">CURRENT</Badge>}
                              <span className="text-foreground font-medium">{s.label || s.filename}</span>
                              <button onClick={() => { setEdit(s.id); setEditLabel(s.label || ""); }} className="text-muted-foreground hover:text-foreground">
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                            <p className="text-[10px] text-muted-foreground font-mono">{s.projectName ?? s.filename}</p>
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 font-mono text-muted-foreground text-[11px]">{fmtDate(s.uploadedAt)}</td>
                      <td className="p-2.5 text-right font-mono text-foreground/80">{s.activityCount}</td>
                      <td className="p-2.5 text-center">
                        <button onClick={() => patchSnap(s.id, { isBaseline: !s.isBaseline })}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded ${s.isBaseline ? "bg-amber-500/10 text-amber-400" : "text-muted-foreground hover:text-foreground"}`}
                          title={s.isBaseline ? "Unmark as baseline" : "Mark as baseline"}>
                          {s.isBaseline ? <Star className="w-3.5 h-3.5 fill-amber-400" /> : <StarOff className="w-3.5 h-3.5" />}
                        </button>
                      </td>
                      <td className="p-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {/* Open = re-hydrate this snapshot's full dashboard
                              (KPIs, Gantt, status, activities, milestones)
                              into the page without re-uploading the file. */}
                          {onOpen && (
                            <button
                              onClick={() => onOpen(s.id)}
                              className="text-muted-foreground hover:text-primary"
                              title="Open dashboard for this snapshot"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {/* Ask AI about this snapshot in a chat overlay. */}
                          <button
                            onClick={() => onAsk(s.id, null)}
                            className="text-muted-foreground hover:text-primary"
                            title="Ask AI about this snapshot"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                          {/* Only "global" snapshots (not yet tied to a project)
                              can be promoted into a brand-new project. */}
                          {s.projectId == null && (
                            <button
                              onClick={() => openPromote(s)}
                              className="text-muted-foreground hover:text-primary"
                              title="Create project from this schedule"
                            >
                              <FolderPlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button onClick={() => deleteSnap(s.id)} className="text-muted-foreground hover:text-destructive" title="Delete">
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

          {/* Compare 2 snapshots */}
          <div className="flex flex-wrap items-end gap-2 p-3 bg-background/50 rounded-lg border border-border">
            <div className="flex-1 min-w-[160px]">
              <label className="text-[10px] font-mono text-muted-foreground uppercase block mb-1">From (older)</label>
              <select value={fromId} onChange={e => setFrom(e.target.value)}
                className="w-full h-8 text-xs bg-background border border-input rounded-md px-2 text-foreground">
                {snaps.map(s => <option key={s.id} value={s.id}>{(s.isBaseline ? "★ " : "") + (s.label || s.filename)}</option>)}
              </select>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground mb-2" />
            <div className="flex-1 min-w-[160px]">
              <label className="text-[10px] font-mono text-muted-foreground uppercase block mb-1">To (newer)</label>
              <select value={toId} onChange={e => setTo(e.target.value)}
                className="w-full h-8 text-xs bg-background border border-input rounded-md px-2 text-foreground">
                {snaps.map(s => <option key={s.id} value={s.id}>{(s.isBaseline ? "★ " : "") + (s.label || s.filename)}</option>)}
              </select>
            </div>
            <Button size="sm" onClick={() => fromId && toId && fromId !== toId && onCompare(fromId, toId)}
              disabled={!fromId || !toId || fromId === toId}
              className="h-8 text-xs gap-1">
              <GitCompareArrows className="w-3.5 h-3.5" /> Compare
            </Button>
            <Button size="sm" variant="outline" onClick={() => onAsk(toId || (currentId ?? ""), fromId && fromId !== toId ? fromId : null)}
              disabled={!toId && !currentId}
              className="h-8 text-xs gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Ask AI
            </Button>
          </div>
        </>
      )}

      {snaps.length === 0 && !loading && (
        <p className="text-xs text-muted-foreground text-center py-6">
          No saved snapshots yet — upload a Primavera XER to begin building your baseline library.
        </p>
      )}

      {/* ── Create-project-from-snapshot modal ─────────────────────────── */}
      {promoteSnap && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
             onClick={() => !promoteBusy && setPromoteSnap(null)}>
          <div className="bg-card border border-border rounded-xl w-full max-w-md p-5 space-y-4"
               onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-primary" /> New project from schedule
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Pre-filled from <span className="font-mono">{promoteSnap.filename}</span>. This snapshot
                  will be attached to the new project automatically.
                </p>
              </div>
              <button onClick={() => !promoteBusy && setPromoteSnap(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-mono text-muted-foreground uppercase block mb-1">Project name *</label>
                <Input value={promoteForm.name}
                       onChange={e => setPromoteForm(f => ({ ...f, name: e.target.value }))}
                       className="h-8 text-xs" disabled={promoteBusy} />
              </div>
              <div>
                <label className="text-[10px] font-mono text-muted-foreground uppercase block mb-1">Site address</label>
                <Input value={promoteForm.address}
                       onChange={e => setPromoteForm(f => ({ ...f, address: e.target.value }))}
                       placeholder="Optional — XER files don't carry this"
                       className="h-8 text-xs" disabled={promoteBusy} />
              </div>
              <div>
                <label className="text-[10px] font-mono text-muted-foreground uppercase block mb-1">Client name</label>
                <Input value={promoteForm.clientName}
                       onChange={e => setPromoteForm(f => ({ ...f, clientName: e.target.value }))}
                       placeholder="Optional"
                       className="h-8 text-xs" disabled={promoteBusy} />
              </div>

              {(promoteSnap.planStart || promoteSnap.planEnd) && (
                <div className="text-[10px] text-muted-foreground font-mono bg-muted/30 rounded px-2 py-1.5 border border-border/50">
                  Plan window from XER: {fmtDate(promoteSnap.planStart)} → {fmtDate(promoteSnap.planEnd)} · {promoteSnap.activityCount} activities
                </div>
              )}

              {promoteErr && (
                <div className="text-xs text-destructive flex items-center gap-1.5">
                  <AlertCircle className="w-3 h-3" /> {promoteErr}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => setPromoteSnap(null)} disabled={promoteBusy} className="h-8 text-xs">
                Cancel
              </Button>
              <Button size="sm" onClick={submitPromote} disabled={promoteBusy || !promoteForm.name.trim()} className="h-8 text-xs gap-1">
                {promoteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderPlus className="w-3.5 h-3.5" />}
                Create project
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Diff results
// ──────────────────────────────────────────────────────────────────────────────
interface DiffData {
  from:    { id: string; label: string; filename: string; uploadedAt: string; activityCount: number };
  to:      { id: string; label: string; filename: string; uploadedAt: string; activityCount: number };
  summary: {
    addedCount: number; removedCount: number; changedCount: number;
    slippedCount: number; pulledInCount: number;
    becameCriticalCount: number; leftCriticalCount: number;
  };
  topSlippages: Array<{ taskCode: string; taskName: string; endShiftDays: number | null; wbsPath?: string }>;
  added:   any[];
  removed: any[];
  changed: Array<{
    taskCode: string; taskName: string; wbsPath?: string;
    startShiftDays?: number | null; endShiftDays?: number | null;
    durationDeltaDays?: number; pctDelta?: number;
    statusFrom?: string | null; statusTo?: string | null;
    floatDeltaHours?: number | null;
    becameCritical?: boolean; leftCriticalPath?: boolean;
  }>;
}

export function DiffPanel({ fromId, toId, onClose }: { fromId: string; toId: string; onClose: () => void }) {
  const [data, setData]   = useState<DiffData | null>(null);
  const [loading, setLoad] = useState(false);
  const [error, setError]  = useState("");
  const [tab, setTab]     = useState<"changed" | "added" | "removed" | "slippages">("slippages");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoad(true); setError(""); setData(null);
      try {
        const res = await fetch(`${API_BASE}/api/schedules/diff`, {
          method: "POST",
          headers: { ...apiHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ fromId, toId }),
        });
        if (!res.ok) throw new Error(`Diff failed (${res.status})`);
        const d = await res.json();
        if (!cancelled) setData(d);
      } catch (e: any) { if (!cancelled) setError(e.message); }
      finally { if (!cancelled) setLoad(false); }
    }
    run();
    return () => { cancelled = true; };
  }, [fromId, toId]);

  return (
    <div className="bg-card border border-primary/30 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <GitCompareArrows className="w-4 h-4 text-primary" /> Baseline Comparison
          </h3>
          {data && (
            <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
              {data.from.label || data.from.filename} → {data.to.label || data.to.filename}
            </p>
          )}
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </button>
      </div>

      {loading && <p className="text-xs text-muted-foreground">Comparing snapshots…</p>}
      {error   && <p className="text-xs text-destructive flex items-center gap-2"><AlertCircle className="w-3 h-3" />{error}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Stat label="Slipped"        value={data.summary.slippedCount}        color="text-red-400" />
            <Stat label="Pulled In"      value={data.summary.pulledInCount}       color="text-green-400" />
            <Stat label="Added"          value={data.summary.addedCount}          color="text-cyan-400" />
            <Stat label="Removed"        value={data.summary.removedCount}        color="text-amber-400" />
            <Stat label="Became Critical" value={data.summary.becameCriticalCount} color="text-orange-400" />
            <Stat label="Off Critical"    value={data.summary.leftCriticalCount}   color="text-emerald-400" />
            <Stat label="Total Changes"   value={data.summary.changedCount}        color="text-primary" />
            <Stat label="Activities (To)" value={data.to.activityCount}            color="text-muted-foreground" />
          </div>

          <div className="flex flex-wrap gap-1 border-b border-border">
            {([
              ["slippages", `Top Slippages (${data.topSlippages.length})`],
              ["changed",   `Changed (${data.changed.length})`],
              ["added",     `Added (${data.added.length})`],
              ["removed",   `Removed (${data.removed.length})`],
            ] as const).map(([key, label]) => (
              <button key={key} onClick={() => setTab(key as any)}
                className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider border-b-2 transition-colors ${
                  tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}>{label}</button>
            ))}
          </div>

          <div className="overflow-x-auto max-h-[420px] overflow-y-auto rounded-lg border border-border">
            {tab === "slippages" && (
              <table className="w-full text-xs min-w-[520px]">
                <thead className="bg-muted/30 sticky top-0"><tr>
                  <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Code</th>
                  <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Activity</th>
                  <th className="text-right p-2.5 font-mono text-[10px] text-muted-foreground uppercase">End Shift (days)</th>
                </tr></thead>
                <tbody className="divide-y divide-border/50">
                  {data.topSlippages.map((s, i) => (
                    <tr key={i} className="hover:bg-muted/20">
                      <td className="p-2.5 font-mono text-foreground">{s.taskCode}</td>
                      <td className="p-2.5 text-foreground/80">{s.taskName}</td>
                      <td className="p-2.5 text-right font-mono text-red-400 font-bold">+{s.endShiftDays}d</td>
                    </tr>
                  ))}
                  {data.topSlippages.length === 0 && <tr><td colSpan={3} className="p-6 text-center text-muted-foreground">No activities slipped between these snapshots.</td></tr>}
                </tbody>
              </table>
            )}
            {tab === "changed" && <ChangedTable rows={data.changed} />}
            {tab === "added"   && <SimpleActsTable rows={data.added}   emptyLabel="No activities added." />}
            {tab === "removed" && <SimpleActsTable rows={data.removed} emptyLabel="No activities removed." />}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-background/50 border border-border rounded-lg p-2.5">
      <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className={`text-lg font-mono font-bold ${color}`}>{value}</p>
    </div>
  );
}

function ChangedTable({ rows }: { rows: DiffData["changed"] }) {
  return (
    <table className="w-full text-xs min-w-[680px]">
      <thead className="bg-muted/30 sticky top-0"><tr>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Code</th>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Activity</th>
        <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">Start Δ</th>
        <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">End Δ</th>
        <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">Dur Δ</th>
        <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">% Δ</th>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Status</th>
        <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase">CP</th>
      </tr></thead>
      <tbody className="divide-y divide-border/50">
        {rows.map((r, i) => (
          <tr key={i} className="hover:bg-muted/20">
            <td className="p-2 font-mono">{r.taskCode}</td>
            <td className="p-2 text-foreground/80">{r.taskName}</td>
            <td className={`p-2 text-right font-mono ${(r.startShiftDays ?? 0) > 0 ? "text-red-400" : (r.startShiftDays ?? 0) < 0 ? "text-green-400" : "text-muted-foreground"}`}>{r.startShiftDays ?? "—"}</td>
            <td className={`p-2 text-right font-mono ${(r.endShiftDays ?? 0) > 0 ? "text-red-400" : (r.endShiftDays ?? 0) < 0 ? "text-green-400" : "text-muted-foreground"}`}>{r.endShiftDays ?? "—"}</td>
            <td className="p-2 text-right font-mono text-muted-foreground">{r.durationDeltaDays !== 0 ? r.durationDeltaDays : "—"}</td>
            <td className="p-2 text-right font-mono text-muted-foreground">{r.pctDelta !== 0 ? `${(r.pctDelta ?? 0) > 0 ? "+" : ""}${r.pctDelta}` : "—"}</td>
            <td className="p-2 text-[10px] text-muted-foreground">{r.statusFrom ? `${r.statusFrom} → ${r.statusTo}` : "—"}</td>
            <td className="p-2 text-center">
              {r.becameCritical && <span title="Became critical" className="text-orange-400">→●</span>}
              {r.leftCriticalPath && <span title="Off critical path" className="text-green-400">●→</span>}
            </td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">No changed activities.</td></tr>}
      </tbody>
    </table>
  );
}

function SimpleActsTable({ rows, emptyLabel }: { rows: any[]; emptyLabel: string }) {
  return (
    <table className="w-full text-xs min-w-[480px]">
      <thead className="bg-muted/30 sticky top-0"><tr>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Code</th>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Activity</th>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Start</th>
        <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">End</th>
      </tr></thead>
      <tbody className="divide-y divide-border/50">
        {rows.map((r, i) => (
          <tr key={i} className="hover:bg-muted/20">
            <td className="p-2 font-mono">{r.taskCode}</td>
            <td className="p-2 text-foreground/80">{r.taskName}</td>
            <td className="p-2 font-mono text-muted-foreground">{fmtDate(r.startDate)}</td>
            <td className="p-2 font-mono text-muted-foreground">{fmtDate(r.endDate)}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">{emptyLabel}</td></tr>}
      </tbody>
    </table>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Activity drilldown drawer
// ──────────────────────────────────────────────────────────────────────────────
export function ActivityDrilldown({ snapshotId, taskCode, onClose }: {
  snapshotId: string; taskCode: string; onClose: () => void;
}) {
  const [data, setData]    = useState<any | null>(null);
  const [loading, setLoad] = useState(false);
  const [error, setError]  = useState("");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoad(true); setError(""); setData(null);
      try {
        const res = await fetch(`${API_BASE}/api/schedules/${snapshotId}/activities/${encodeURIComponent(taskCode)}`, { headers: apiHeaders() });
        if (!res.ok) throw new Error(`Failed (${res.status})`);
        const d = await res.json();
        if (!cancelled) setData(d);
      } catch (e: any) { if (!cancelled) setError(e.message); }
      finally { if (!cancelled) setLoad(false); }
    }
    run();
    return () => { cancelled = true; };
  }, [snapshotId, taskCode]);

  const a = data?.activity;
  const v = data?.variance;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-stretch justify-end" onClick={onClose}>
      <div className="w-full max-w-2xl bg-card border-l border-border h-full overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-card border-b border-border p-4 flex items-center justify-between z-10">
          <div>
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Activity Drilldown</p>
            <h3 className="text-sm font-bold text-foreground">{a?.taskName ?? "Loading…"}</h3>
            <p className="text-[11px] font-mono text-muted-foreground">[{taskCode}]</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-4">
          {loading && <p className="text-xs text-muted-foreground">Loading…</p>}
          {error   && <p className="text-xs text-destructive">{error}</p>}
          {a && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <KV label="WBS Path"     v={a.wbsPath || "—"} mono />
                <KV label="Status"       v={a.status ?? "—"} />
                <KV label="Type"         v={(a.taskType ?? "").replace("TT_", "")} />
                <KV label="% Complete"   v={`${a.pctComplete}%`} color="text-primary" />
                <KV label="Duration"     v={`${a.durationDays.toFixed(1)} days`} />
                <KV label="Total Float"  v={a.totalFloatHours != null ? `${(a.totalFloatHours / 8).toFixed(1)} d` : "—"}
                   color={a.isCritical ? "text-orange-400 font-bold" : ""} />
              </div>

              <div className="bg-background/50 border border-border rounded-lg p-3 space-y-2">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Calendar className="w-3 h-3" /> Dates & Variance</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <KV label="Start (current)"  v={fmtDate(a.startDate)} mono />
                  <KV label="Finish (current)" v={fmtDate(a.endDate)}   mono />
                  <KV label="Baseline Start"   v={fmtDate(a.baselineStartDate)} mono />
                  <KV label="Baseline Finish"  v={fmtDate(a.baselineEndDate)}   mono />
                  <KV label="Start Shift"  v={v?.startShiftDays != null ? `${v.startShiftDays > 0 ? "+" : ""}${v.startShiftDays} d` : "—"}
                     color={(v?.startShiftDays ?? 0) > 0 ? "text-red-400" : (v?.startShiftDays ?? 0) < 0 ? "text-green-400" : ""} />
                  <KV label="Finish Shift" v={v?.endShiftDays   != null ? `${v.endShiftDays   > 0 ? "+" : ""}${v.endShiftDays}   d` : "—"}
                     color={(v?.endShiftDays ?? 0) > 0 ? "text-red-400" : (v?.endShiftDays ?? 0) < 0 ? "text-green-400" : ""} />
                </div>
              </div>

              <DrillSection title="Predecessors" icon={Link2} count={a.predecessors?.length ?? 0}>
                {a.predecessors?.length === 0 && <p className="text-xs text-muted-foreground italic">No predecessors</p>}
                {a.predecessors?.map((p: any, i: number) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-background/50 rounded border border-border/50">
                    <div><span className="font-mono text-foreground text-xs">[{p.taskCode}]</span> <span className="text-xs text-foreground/80">{p.taskName}</span></div>
                    <span className="text-[10px] font-mono text-muted-foreground">{p.type}{p.lagHours ? ` ${p.lagHours / 8 > 0 ? "+" : ""}${(p.lagHours / 8).toFixed(1)}d` : ""}</span>
                  </div>
                ))}
              </DrillSection>

              <DrillSection title="Successors" icon={Link2} count={a.successors?.length ?? 0}>
                {a.successors?.length === 0 && <p className="text-xs text-muted-foreground italic">No successors</p>}
                {a.successors?.map((p: any, i: number) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-background/50 rounded border border-border/50">
                    <div><span className="font-mono text-foreground text-xs">[{p.taskCode}]</span> <span className="text-xs text-foreground/80">{p.taskName}</span></div>
                    <span className="text-[10px] font-mono text-muted-foreground">{p.type}{p.lagHours ? ` ${p.lagHours / 8 > 0 ? "+" : ""}${(p.lagHours / 8).toFixed(1)}d` : ""}</span>
                  </div>
                ))}
              </DrillSection>

              <DrillSection title="Resources" icon={Users} count={a.resources?.length ?? 0}>
                {a.resources?.length === 0 && <p className="text-xs text-muted-foreground italic">No resources assigned</p>}
                {a.resources?.map((r: any, i: number) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-background/50 rounded border border-border/50">
                    <div><span className="font-mono text-foreground text-xs">{r.code}</span> <span className="text-xs text-foreground/80">{r.name}</span></div>
                    <span className="text-[10px] font-mono text-muted-foreground">{r.units} units{r.cost ? ` · $${r.cost.toLocaleString()}` : ""}</span>
                  </div>
                ))}
              </DrillSection>

              {(a.constraintType || a.calendarId) && (
                <div className="bg-background/50 border border-border rounded-lg p-3 space-y-1.5">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Constraints / Calendar</p>
                  {a.constraintType && <p className="text-xs text-foreground/80">{a.constraintType.replace("CS_", "")} {a.constraintDate ? `→ ${fmtDate(a.constraintDate)}` : ""}</p>}
                  {a.calendarId && <p className="text-[11px] font-mono text-muted-foreground">Calendar: {a.calendarId}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function KV({ label, v, mono, color }: { label: string; v: string; mono?: boolean; color?: string }) {
  return (
    <div>
      <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className={`text-xs ${mono ? "font-mono" : ""} text-foreground/80 ${color ?? ""}`}>{v}</p>
    </div>
  );
}

function DrillSection({ title, icon: Icon, count, children }: {
  title: string; icon: any; count: number; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1">
        <Icon className="w-3 h-3" /> {title} <span className="text-primary">({count})</span>
      </p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Natural-language Q&A
// ──────────────────────────────────────────────────────────────────────────────
export function SchedulesChat({ snapshotId, compareWithId, onClose }: {
  snapshotId: string; compareWithId?: string | null; onClose: () => void;
}) {
  const [q, setQ]            = useState("");
  const [messages, setMsgs]  = useState<Array<{ role: "user" | "assistant"; content: string; meta?: any }>>([]);
  const [loading, setLoad]   = useState(false);
  const [error, setError]    = useState("");
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${API_BASE}/api`, {
    fast: "",
    slow: AI_SLOW_MODEL_NOTICE,
  });

  const suggestions = useMemo(() => compareWithId ? [
    "What's the difference between these two snapshots?",
    "Which critical-path activities slipped the most?",
    "Did any milestones move? Which ones?",
  ] : [
    "What's the biggest schedule risk right now?",
    "Which activities are late and why?",
    "Show me the critical path and what's blocking it.",
  ], [compareWithId]);

  async function ask(question: string) {
    if (!question.trim() || loading) return;
    setMsgs(m => [...m, { role: "user", content: question }]);
    setQ(""); setError(""); setLoad(true);
    try {
      const res = await fetch(`${API_BASE}/api/schedules/${snapshotId}/ask`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ question, compareWithId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || `Ask failed (${res.status})`);
      }
      const data = await res.json();
      setMsgs(m => [...m, { role: "assistant", content: data.answer, meta: data.contextStats }]);
    } catch (e: any) {
      setError(e.message);
    } finally { setLoad(false); }
  }

  return (
    <div className="bg-card border border-primary/30 rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" /> Ask the Schedule Anything
          {compareWithId && <Badge className="text-[9px] bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono">comparing</Badge>}
        </h3>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
      </div>

      {messages.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s, i) => (
            <button key={i} onClick={() => ask(s)}
              className="text-[11px] px-2.5 py-1 rounded-full border border-border bg-background/50 hover:bg-primary/10 hover:border-primary/30 text-muted-foreground hover:text-foreground transition-colors">
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2 max-h-[420px] overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={`p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap ${
            m.role === "user" ? "bg-primary/10 border-primary/20 text-foreground ml-8" : "bg-background/50 border-border text-foreground/90 mr-8"
          }`}>
            {m.content}
            {m.meta && (
              <p className="text-[9px] font-mono text-muted-foreground mt-2 pt-2 border-t border-border/40">
                {m.meta.activitiesCited} of {m.meta.activitiesInScope} activities considered
              </p>
            )}
          </div>
        ))}
        {loading && (
          <div className="p-3 rounded-lg border border-border bg-background/50 text-xs text-muted-foreground mr-8 space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              Thinking…
            </div>
            {aiLoadingMessage && (
              <p className="text-[11px] text-amber-400">
                {aiLoadingMessage}
              </p>
            )}
          </div>
        )}
      </div>

      {error && <p className="text-xs text-destructive flex items-center gap-2"><AlertCircle className="w-3 h-3" />{error}</p>}

      <div className="flex items-center gap-2 pt-2 border-t border-border">
        <Input value={q} onChange={e => setQ(e.target.value)}
          placeholder="Ask about activities, slippage, critical path…"
          className="text-xs h-9"
          onKeyDown={e => { if (e.key === "Enter") ask(q); }} />
        <Button size="sm" onClick={() => ask(q)} disabled={!q.trim() || loading} className="h-9 gap-1">
          <Send className="w-3.5 h-3.5" /> Ask
        </Button>
      </div>
    </div>
  );
}
