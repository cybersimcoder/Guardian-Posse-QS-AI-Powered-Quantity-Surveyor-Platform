import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, Square, Trash2, Plus, Download, Coffee } from "lucide-react";
import { api, ApiError, type MpsProject, type MpsTimeEntry, type MpsUser, type MpsEmployee } from "../lib/api";
import { formatHMS, formatHoursMinutes, liveElapsedSeconds, todayLocalISO, formatLocalDateTime } from "../lib/format";
import { entriesToCsv, downloadCsv } from "../lib/csv";

interface Props { user: MpsUser; employee: MpsEmployee | null }

export function EmployeeView({ user: _user, employee: _employee }: Props) {
  const [projects, setProjects] = useState<MpsProject[]>([]);
  const [entries, setEntries] = useState<MpsTimeEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [notes, setNotes] = useState("");
  const [now, setNow] = useState(Date.now());

  // 1s tick — only when a timer is active. We refresh `now` so the live
  // elapsed display ticks; underlying state mutations come from the server.
  const tickRef = useRef<number | null>(null);
  useEffect(() => {
    const hasActive = entries.some(e => e.isActive);
    if (!hasActive) {
      if (tickRef.current) { window.clearInterval(tickRef.current); tickRef.current = null; }
      return;
    }
    if (tickRef.current) return;
    tickRef.current = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { if (tickRef.current) { window.clearInterval(tickRef.current); tickRef.current = null; } };
  }, [entries]);

  async function load() {
    try {
      const [p, e] = await Promise.all([api.projects(false), api.timeEntries()]);
      setProjects(p);
      setEntries(e);
      if (selectedProjectId == null && p.length > 0) setSelectedProjectId(p[0].id);
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed to load.");
    }
  }
  useEffect(() => { void load(); }, []);

  const activeEntry = useMemo(() => entries.find(e => e.isActive) ?? null, [entries]);
  const todayEntries = useMemo(() => entries.filter(e => e.date === todayLocalISO()), [entries]);
  const todayTotalSec = useMemo(() => todayEntries.reduce((sum, e) => sum + liveElapsedSeconds(e, now), 0), [todayEntries, now]);

  async function startTimer() {
    setErr(null); setBusy(true);
    try {
      let projectId = selectedProjectId ?? undefined;
      let projectName: string | undefined;
      const trimmed = newProjectName.trim();
      if (trimmed) { projectName = trimmed; projectId = undefined; }
      if (!projectId && !projectName) { setErr("Pick a project or enter a name."); return; }
      const entry = await api.startTimer({ projectId, projectName, notes: notes || undefined, localDate: todayLocalISO() });
      setNewProjectName("");
      setNotes("");
      // Refresh project list in case we created a new one
      await load();
      setSelectedProjectId(entry.projectId);
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed to start timer.");
    } finally { setBusy(false); }
  }

  async function pauseResume() {
    if (!activeEntry) return;
    setBusy(true);
    try {
      const action = activeEntry.breakStartTime ? "resume" : "pause";
      const updated = await api.patchEntry(activeEntry.id, { action });
      setEntries(prev => prev.map(e => e.id === updated.id ? updated : e));
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed.");
    } finally { setBusy(false); }
  }

  async function stopTimer() {
    if (!activeEntry) return;
    setBusy(true);
    try {
      const updated = await api.patchEntry(activeEntry.id, { action: "stop", notes: notes || undefined });
      setEntries(prev => prev.map(e => e.id === updated.id ? updated : e));
      setNotes("");
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed to stop timer.");
    } finally { setBusy(false); }
  }

  async function deleteEntry(id: number) {
    if (!confirm("Delete this entry? This can't be undone.")) return;
    try {
      await api.deleteEntry(id);
      setEntries(prev => prev.filter(e => e.id !== id));
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed to delete.");
    }
  }

  function exportCsv() {
    const csv = entriesToCsv(entries);
    downloadCsv(`mps-time-${todayLocalISO()}.csv`, csv);
  }

  const activeElapsed = activeEntry ? liveElapsedSeconds(activeEntry, now) : 0;
  const isOnBreak = !!activeEntry?.breakStartTime;

  return (
    <div className="space-y-6">
      {/* Active timer card */}
      <section className="mps-card p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs uppercase tracking-wider text-violet-300 font-semibold mb-1">
              {activeEntry ? (isOnBreak ? "On break" : "Currently tracking") : "Ready to track"}
            </div>
            <div className="text-5xl md:text-6xl font-bold tabular-nums text-white tracking-tight">
              {activeEntry ? formatHMS(activeElapsed) : "00:00:00"}
            </div>
            {activeEntry?.project && (
              <div className="mt-2 text-sm text-violet-200">
                <span className="text-violet-400">Project:</span> <span className="font-semibold">{activeEntry.project.name}</span>
              </div>
            )}
          </div>

          <div className="flex gap-2">
            {activeEntry ? (
              <>
                <button onClick={pauseResume} disabled={busy}
                  className={`mps-btn ${isOnBreak ? "mps-btn-primary" : "mps-btn-ghost"}`}>
                  {isOnBreak ? <><Play className="w-4 h-4" /> Resume</> : <><Coffee className="w-4 h-4" /> Break</>}
                </button>
                <button onClick={stopTimer} disabled={busy} className="mps-btn mps-btn-danger">
                  <Square className="w-4 h-4" /> Stop
                </button>
              </>
            ) : (
              <button onClick={startTimer} disabled={busy || (!selectedProjectId && !newProjectName.trim())}
                className="mps-btn mps-btn-primary">
                <Play className="w-4 h-4" /> Start
              </button>
            )}
          </div>
        </div>

        {!activeEntry && (
          <div className="mt-6 grid md:grid-cols-2 gap-4">
            <div>
              <label className="mps-label">Project</label>
              <select
                className="mps-input"
                value={selectedProjectId ?? ""}
                onChange={e => { setSelectedProjectId(e.target.value ? Number(e.target.value) : null); setNewProjectName(""); }}
              >
                <option value="">— choose —</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <div className="mt-2 flex gap-2 items-center">
                <Plus className="w-4 h-4 text-violet-300" />
                <input
                  className="mps-input"
                  type="text"
                  placeholder="…or type a new project name"
                  value={newProjectName}
                  onChange={e => { setNewProjectName(e.target.value); if (e.target.value) setSelectedProjectId(null); }}
                />
              </div>
            </div>
            <div>
              <label className="mps-label">Notes (optional)</label>
              <textarea
                className="mps-input min-h-[100px] resize-none"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="What are you working on?"
              />
            </div>
          </div>
        )}

        {activeEntry && (
          <div className="mt-4">
            <label className="mps-label">Notes</label>
            <textarea
              className="mps-input min-h-[60px] resize-none"
              value={notes || activeEntry.notes || ""}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add notes before stopping…"
            />
            {activeEntry.breakSeconds > 0 && (
              <div className="mt-2 text-xs text-violet-300">
                Break time excluded: {formatHoursMinutes(activeEntry.breakSeconds)}
              </div>
            )}
          </div>
        )}

        {err && (
          <div className="mt-4 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            {err}
          </div>
        )}
      </section>

      {/* Today summary */}
      <section className="mps-card p-5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="text-xs uppercase tracking-wider text-violet-300 font-semibold">Today</div>
            <div className="text-2xl font-bold text-white tabular-nums">{formatHMS(todayTotalSec)}</div>
            <div className="text-xs text-violet-300/80">{todayEntries.length} entr{todayEntries.length === 1 ? "y" : "ies"}</div>
          </div>
          <button onClick={exportCsv} className="mps-btn mps-btn-ghost">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </section>

      {/* Entries list */}
      <section className="mps-card p-5">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Recent entries</h2>
        {entries.length === 0 ? (
          <div className="text-sm text-violet-300/70 py-6 text-center">No entries yet. Start your first timer above.</div>
        ) : (
          <div className="space-y-2">
            {entries.slice(0, 25).map(e => {
              const sec = liveElapsedSeconds(e, now);
              return (
                <div key={e.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-white/5 border border-white/5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white">{e.project?.name ?? `#${e.projectId}`}</span>
                      {e.isActive && (
                        <span className={`mps-badge ${e.breakStartTime ? "mps-badge-warning" : "mps-badge-success"}`}>
                          {e.breakStartTime ? "On break" : "Running"}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-violet-300/80 mt-0.5">
                      {formatLocalDateTime(e.startTime)} → {e.endTime ? formatLocalDateTime(e.endTime) : "now"}
                    </div>
                    {e.notes && <div className="text-xs text-violet-200/80 mt-1 italic">{e.notes}</div>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-white tabular-nums">{formatHMS(sec)}</div>
                    {e.breakSeconds > 0 && (
                      <div className="text-xs text-violet-300/70">break {formatHoursMinutes(e.breakSeconds)}</div>
                    )}
                  </div>
                  {!e.isActive && (
                    <button onClick={() => deleteEntry(e.id)} className="text-red-400 hover:text-red-300 p-1 rounded">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
