import { useEffect, useMemo, useState } from "react";
import { Check, Download, FolderPlus, RotateCcw, Trash2, Users, BarChart3 } from "lucide-react";
import { api, ApiError, type MpsProject, type MpsTimeEntry, type MpsStats, type MpsEmployee } from "../lib/api";
import { formatHMS, formatHoursMinutes, decimalHours, formatLocalDateTime, liveElapsedSeconds } from "../lib/format";
import { entriesToCsv, downloadCsv } from "../lib/csv";

export function AdminView() {
  const [projects, setProjects] = useState<MpsProject[]>([]);
  const [employees, setEmployees] = useState<MpsEmployee[]>([]);
  const [entries, setEntries] = useState<MpsTimeEntry[]>([]);
  const [stats, setStats] = useState<MpsStats | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [employeeFilter, setEmployeeFilter] = useState<string>("");
  const [projectFilter, setProjectFilter] = useState<string>("");

  async function load() {
    try {
      const [p, em, en, st] = await Promise.all([
        api.projects(true),
        api.employees(),
        api.timeEntries(),
        api.stats(),
      ]);
      setProjects(p);
      setEmployees(em);
      setEntries(en);
      setStats(st);
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed to load.");
    }
  }
  useEffect(() => { void load(); }, []);

  async function createProject() {
    const name = newProjectName.trim();
    if (!name) return;
    setBusy(true); setErr(null);
    try {
      await api.createProject({ name });
      setNewProjectName("");
      await load();
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed.");
    } finally { setBusy(false); }
  }

  async function toggleComplete(p: MpsProject) {
    try {
      if (p.completed) await api.uncompleteProject(p.id);
      else await api.completeProject(p.id);
      await load();
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed.");
    }
  }

  async function deleteProject(p: MpsProject) {
    if (!confirm(`Delete project "${p.name}"? This deletes ALL its time entries.`)) return;
    try {
      await api.deleteProject(p.id);
      await load();
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed.");
    }
  }

  async function deleteEntry(id: number) {
    if (!confirm("Delete this entry?")) return;
    try {
      await api.deleteEntry(id);
      setEntries(prev => prev.filter(e => e.id !== id));
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Failed.");
    }
  }

  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      if (employeeFilter && e.employeeId !== employeeFilter) return false;
      if (projectFilter && String(e.projectId) !== projectFilter) return false;
      return true;
    });
  }, [entries, employeeFilter, projectFilter]);

  function exportCsv() {
    const csv = entriesToCsv(filteredEntries);
    downloadCsv(`mps-admin-export-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  return (
    <div className="space-y-6">
      {err && (
        <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
          {err}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={<BarChart3 className="w-4 h-4" />} label="Total (30d)" value={formatHMS(stats?.totalSeconds ?? 0)} />
        <StatCard icon={<BarChart3 className="w-4 h-4" />} label="Entries (30d)" value={String(stats?.totalEntries ?? 0)} />
        <StatCard icon={<Users className="w-4 h-4" />} label="Employees" value={String(employees.length)} />
        <StatCard icon={<FolderPlus className="w-4 h-4" />} label="Active projects" value={String(projects.filter(p => !p.completed).length)} />
      </div>

      {/* By-project breakdown */}
      <section className="mps-card p-5">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Hours by project (last 30 days)</h2>
        {stats && stats.byProject.length > 0 ? (
          <div className="space-y-2">
            {stats.byProject.map(row => {
              const max = stats.byProject[0].seconds || 1;
              const pct = (row.seconds / max) * 100;
              return (
                <div key={row.project}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-white font-medium">{row.project}</span>
                    <span className="text-violet-200 tabular-nums">{formatHoursMinutes(row.seconds)} · {decimalHours(row.seconds)}h</span>
                  </div>
                  <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-violet-500 to-indigo-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-sm text-violet-300/70 text-center py-4">No completed entries yet.</div>
        )}
      </section>

      {/* Projects */}
      <section className="mps-card p-5">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Projects</h2>
        <div className="flex gap-2 mb-4">
          <input
            className="mps-input"
            type="text"
            placeholder="New project name…"
            value={newProjectName}
            onChange={e => setNewProjectName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") createProject(); }}
          />
          <button onClick={createProject} disabled={busy || !newProjectName.trim()} className="mps-btn mps-btn-primary shrink-0">
            <FolderPlus className="w-4 h-4" /> Add
          </button>
        </div>
        {projects.length === 0 ? (
          <div className="text-sm text-violet-300/70 text-center py-4">No projects yet.</div>
        ) : (
          <div className="space-y-2">
            {projects.map(p => (
              <div key={p.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white/5 border border-white/5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${p.completed ? "text-violet-300 line-through" : "text-white"}`}>{p.name}</span>
                    {p.completed && <span className="mps-badge">Completed</span>}
                  </div>
                  {p.completedAt && (
                    <div className="text-xs text-violet-300/70">Completed {formatLocalDateTime(p.completedAt)}</div>
                  )}
                </div>
                <button onClick={() => toggleComplete(p)} className="mps-btn mps-btn-ghost !py-1.5 !px-3 !text-xs">
                  {p.completed ? <><RotateCcw className="w-3.5 h-3.5" /> Reopen</> : <><Check className="w-3.5 h-3.5" /> Complete</>}
                </button>
                <button onClick={() => deleteProject(p)} className="text-red-400 hover:text-red-300 p-1.5 rounded">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* All entries */}
      <section className="mps-card p-5">
        <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">All time entries</h2>
          <button onClick={exportCsv} className="mps-btn mps-btn-ghost">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
          <select className="mps-input" value={employeeFilter} onChange={e => setEmployeeFilter(e.target.value)}>
            <option value="">All employees</option>
            {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <select className="mps-input" value={projectFilter} onChange={e => setProjectFilter(e.target.value)}>
            <option value="">All projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="text-sm text-violet-300/70 text-center py-6">No entries match.</div>
        ) : (
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filteredEntries.map(e => {
              const sec = liveElapsedSeconds(e);
              return (
                <div key={e.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-white/5 border border-white/5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white">{e.employee?.name ?? "?"}</span>
                      <span className="text-violet-300">·</span>
                      <span className="text-violet-100">{e.project?.name ?? `#${e.projectId}`}</span>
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
                  <button onClick={() => deleteEntry(e.id)} className="text-red-400 hover:text-red-300 p-1 rounded">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="mps-card p-4">
      <div className="flex items-center gap-2 text-violet-300 text-xs uppercase tracking-wider font-semibold mb-1">
        {icon} {label}
      </div>
      <div className="text-2xl font-bold text-white tabular-nums">{value}</div>
    </div>
  );
}
