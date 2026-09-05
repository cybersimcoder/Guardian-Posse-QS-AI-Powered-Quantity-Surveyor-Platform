/**
 * FAM-ATS — AI Task Scheduler Dashboard
 * GP-#2325–#2334 · GP-NP-141
 *
 * Sovereign AI Workload Scheduler — dispatches inference and compliance tasks
 * across the Pi fleet with priority queuing, load balancing, and CRTA sealing.
 */
import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

// ── Types ────────────────────────────────────────────────────────────────────
interface AtsSpec {
  protocol: string;
  version: string;
  family: string;
  invention: string;
  patent: string;
  modules: { id: string; gp: string; name: string; route: string }[];
  priorityClasses: string[];
  capabilities: string[];
  compliance?: string[];
}

interface TaskType {
  id: number;
  type_key: string;
  display_name: string;
  description: string;
  capability: string;
  priority: string;
  deadline_policy: string;
  deadline_minutes: number | null;
}

interface Task {
  id: number;
  type_key: string;
  title: string;
  priority: string;
  status: string;
  assigned_agent: string | null;
  submitted_by: string;
  deadline_at: string | null;
  submitted_at: string;
  crta_tag: string;
  progress_pct: number | null;
}

interface AgentLoad {
  agentId: string;
  agentName: string;
  capabilities: string[];
  activeTasks: number;
  completedTasks: number;
  loadScore: number;
  status: "live" | "stale";
}

interface LoadReport {
  generatedAt: string;
  taskSummary: {
    queued: string; scheduled: string; in_progress: string;
    completed: string; failed: string; overdue: string;
  };
  agents: AgentLoad[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const PRIORITY_COLOR: Record<string, string> = {
  critical:   "bg-red-500/15 text-red-300 border-red-500/30",
  high:       "bg-orange-500/15 text-orange-300 border-orange-500/30",
  normal:     "bg-blue-500/15 text-blue-300 border-blue-500/30",
  low:        "bg-slate-500/15 text-slate-300 border-slate-500/30",
  background: "bg-slate-600/15 text-slate-400 border-slate-600/30",
};
const STATUS_COLOR: Record<string, string> = {
  queued:      "bg-slate-500/15 text-slate-300",
  scheduled:   "bg-blue-500/15 text-blue-300",
  dispatched:  "bg-indigo-500/15 text-indigo-300",
  "in-progress":"bg-amber-500/15 text-amber-300",
  completed:   "bg-emerald-500/15 text-emerald-300",
  failed:      "bg-red-500/15 text-red-300",
  overdue:     "bg-red-600/20 text-red-400",
};

function PriorityBadge({ p }: { p: string }) {
  return (
    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${PRIORITY_COLOR[p] ?? PRIORITY_COLOR.normal}`}>
      {p.toUpperCase()}
    </span>
  );
}
function StatusBadge({ s }: { s: string }) {
  const label = s.replace("-", " ").replace(/\b\w/g, c => c.toUpperCase());
  return (
    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${STATUS_COLOR[s] ?? "bg-slate-500/15 text-slate-300"}`}>
      {label}
    </span>
  );
}
function ts(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ── Submit Task Modal ─────────────────────────────────────────────────────────
function SubmitTaskModal({
  taskTypes,
  onClose,
  onSubmit,
}: {
  taskTypes: TaskType[];
  onClose: () => void;
  onSubmit: (result: unknown) => void;
}) {
  const [typeKey, setTypeKey] = useState(taskTypes[0]?.type_key ?? "");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("normal");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = taskTypes.find(t => t.type_key === typeKey);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch(`${getApiBase()}/api/ats/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          typeKey,
          title: title || undefined,
          priority,
          submittedBy: "hub-admin",
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error ?? "Submit failed");
      onSubmit(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Submit failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="submit-task-title">
      <div className="bg-[#0f1929] border border-slate-700/50 rounded-xl shadow-2xl w-full max-w-md p-6 overflow-y-auto max-h-[90vh]">
        <div className="flex items-center justify-between mb-5">
          <h3 id="submit-task-title" className="font-semibold text-white">Submit AI Task</h3>
          <button onClick={onClose} aria-label="Close modal" className="text-slate-500 hover:text-slate-300 min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg">✕</button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="task-type" className="block text-sm font-medium text-slate-300 mb-1">Task Type <span className="text-red-400" aria-hidden="true">*</span></label>
            <select
              id="task-type"
              value={typeKey}
              onChange={e => setTypeKey(e.target.value)}
              aria-required="true"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 min-h-[44px] text-base text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-blue-500"
            >
              {taskTypes.map(t => (
                <option key={t.type_key} value={t.type_key}>{t.display_name}</option>
              ))}
            </select>
            {selected && (
              <p className="text-xs text-slate-500 mt-1.5">{selected.description}</p>
            )}
          </div>

          <div>
            <label htmlFor="task-title" className="block text-sm font-medium text-slate-300 mb-1">Title (optional)</label>
            <input
              id="task-title"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder={selected?.display_name ?? "Task title"}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 min-h-[44px] text-base text-white placeholder:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="task-priority" className="block text-sm font-medium text-slate-300 mb-1">Priority</label>
            <select
              id="task-priority"
              value={priority}
              onChange={e => setPriority(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 min-h-[44px] text-base text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-blue-500"
            >
              {["critical", "high", "normal", "low", "background"].map(p => (
                <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
              ))}
            </select>
          </div>

          {selected?.deadline_minutes && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-2" role="status">
              <p className="text-sm text-amber-300 font-medium">
                <span aria-hidden="true">⏱ </span>Deadline: {selected.deadline_minutes} min ({selected.deadline_policy})
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2" role="alert">
              <p className="text-sm text-red-300 font-medium">{error}</p>
            </div>
          )}
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 min-h-[44px] py-2 rounded-lg border border-slate-700 text-base font-medium text-slate-300 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={submitting || !typeKey}
            className="flex-1 min-h-[44px] py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-base font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1929]"
          >
            {submitting ? "Submitting…" : "Submit Task"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function AiTaskScheduler() {
  const [spec, setSpec]           = useState<AtsSpec | null>(null);
  const [taskTypes, setTaskTypes] = useState<TaskType[]>([]);
  const [tasks, setTasks]         = useState<Task[]>([]);
  const [load, setLoad]           = useState<LoadReport | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [showSubmit, setShowSubmit] = useState(false);
  const [toast, setToast]         = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("");

  const base = getApiBase();

  const fetchAll = useCallback(async () => {
    try {
      const [specR, ttR, tasksR, loadR] = await Promise.all([
        fetch(`${base}/api/ats/spec`,       { credentials: "include" }).then(r => r.json()),
        fetch(`${base}/api/ats/task-types`, { credentials: "include" }).then(r => r.json()),
        fetch(`${base}/api/ats/tasks${statusFilter ? `?status=${statusFilter}` : ""}`,
              { credentials: "include" }).then(r => r.json()),
        fetch(`${base}/api/ats/load`,       { credentials: "include" }).then(r => r.json()),
      ]);
      if (specR.protocol) setSpec(specR);
      setTaskTypes(ttR.taskTypes ?? []);
      setTasks(tasksR.tasks ?? []);
      setLoad(loadR.agents ? loadR : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [base, statusFilter]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  async function runMonitor() {
    try {
      const r = await fetch(`${base}/api/ats/monitor`, {
        method: "POST", credentials: "include",
      });
      const d = await r.json();
      setToast(`Deadline monitor: ${d.overdueMarked ?? 0} tasks marked overdue`);
      setTimeout(() => setToast(null), 3500);
      fetchAll();
    } catch { setToast("Monitor failed"); setTimeout(() => setToast(null), 2500); }
  }

  async function dispatchTask(taskId: number) {
    try {
      const r = await fetch(`${base}/api/ats/tasks/${taskId}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Dispatch failed");
      setToast(`Task ${taskId} dispatched → ${d.agentId}`);
      setTimeout(() => setToast(null), 3500);
      fetchAll();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Dispatch failed");
      setTimeout(() => setToast(null), 3000);
    }
  }

  const summary = load?.taskSummary;

  return (
    <>
      <SiteMeta title="AI Task Scheduler — GP-#2325–#2334" description="Monitor and dispatch sovereign AI workloads across the Pi fleet." />

      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-900/90 border border-emerald-500/40 text-emerald-300 text-sm px-4 py-2.5 rounded-lg shadow-xl">
          {toast}
        </div>
      )}

      {/* Submit modal */}
      {showSubmit && taskTypes.length > 0 && (
        <SubmitTaskModal
          taskTypes={taskTypes}
          onClose={() => setShowSubmit(false)}
          onSubmit={(result) => {
            const r = result as { taskId: number; status: string };
            setShowSubmit(false);
            setToast(`Task ${r.taskId} submitted — ${r.status}`);
            setTimeout(() => setToast(null), 3500);
            fetchAll();
          }}
        />
      )}

      <div className="min-h-screen bg-[#070e1a] text-white p-6 md:p-8">
        {/* Header */}
        <div className="max-w-7xl mx-auto">
          <div className="flex items-start justify-between mb-8 flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <Link href="/sovereign-governance" className="text-slate-500 hover:text-slate-300 text-sm">
                  ← Sovereign Governance
                </Link>
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                AI Task Scheduler
              </h1>
              <p className="text-slate-400 text-sm mt-0.5">
                {spec?.invention ?? "GP-#2325–#2334"} · {spec?.patent ?? "GP-NP-141"} · Priority-Queue Pi Fleet Dispatch
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={runMonitor}
                className="px-4 py-2 min-h-[44px] rounded-lg border border-amber-500/30 text-amber-300 text-sm font-medium hover:bg-amber-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                ⏱ Run Deadline Monitor
              </button>
              <button
                onClick={() => setShowSubmit(true)}
                className="px-4 py-2 min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070e1a]"
              >
                + Submit Task
              </button>
              <button
                onClick={fetchAll}
                aria-label="Refresh tasks"
                className="px-4 py-2 min-h-[44px] rounded-lg border border-slate-700 text-slate-300 text-sm font-medium hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
              >
                ↻
              </button>
            </div>
          </div>

          {loading && (
            <div className="text-center py-20 text-slate-500">Loading scheduler…</div>
          )}
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-4 mb-6">
              <p className="text-red-300 text-sm">{error}</p>
            </div>
          )}

          {!loading && (
            <>
              {/* Task Summary Stats */}
              {summary && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-8">
                  {[
                    { label: "Queued",      val: summary.queued,      color: "text-slate-300" },
                    { label: "Scheduled",   val: summary.scheduled,   color: "text-blue-300" },
                    { label: "In Progress", val: summary.in_progress, color: "text-amber-300" },
                    { label: "Completed",   val: summary.completed,   color: "text-emerald-300" },
                    { label: "Failed",      val: summary.failed,      color: "text-red-300" },
                    { label: "Overdue",     val: summary.overdue,     color: "text-red-400" },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 text-center">
                      <div className={`text-2xl font-bold ${color}`}>{val ?? 0}</div>
                      <div className="text-xs text-slate-500 mt-1">{label}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-8">
                {/* Pi Fleet Load */}
                <div className="xl:col-span-1 bg-slate-800/30 border border-slate-700/40 rounded-xl p-5">
                  <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
                    <span className="text-teal-400">⚡</span> Pi Fleet Load
                    <span className="text-xs font-normal text-slate-500 ml-auto">ATSH · GP-#2332</span>
                  </h2>
                  {load && load.agents.length === 0 && (
                    <div className="text-center py-8">
                      <p className="text-slate-500 text-sm">No active Pi agents</p>
                      <p className="text-slate-600 text-xs mt-1">Register a Pi via LAP to begin scheduling</p>
                      <Link href="/local-agent-protocol" className="inline-block mt-3 text-xs text-blue-400 hover:text-blue-300">
                        → Open Local Agent Protocol
                      </Link>
                    </div>
                  )}
                  <div className="space-y-3">
                    {(load?.agents ?? []).map(a => (
                      <div key={a.agentId} className="bg-slate-900/50 border border-slate-700/30 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-mono text-xs text-slate-200 truncate">{a.agentName}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                            a.status === "live" ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"
                          }`}>
                            {a.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-400">
                          <span>Active: <span className="text-white font-medium">{a.activeTasks}</span></span>
                          <span>Done: <span className="text-emerald-300 font-medium">{a.completedTasks}</span></span>
                          <span className="text-slate-600">Load: {a.loadScore}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {a.capabilities.slice(0, 4).map(c => (
                            <span key={c} className="text-[9px] bg-slate-700/60 px-1 py-0.5 rounded text-slate-400">{c}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Task Types */}
                <div className="xl:col-span-2 bg-slate-800/30 border border-slate-700/40 rounded-xl p-5">
                  <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
                    <span className="text-blue-400">🗂</span> Registered Task Types
                    <span className="text-xs font-normal text-slate-500 ml-auto">ATSA · GP-#2325</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {taskTypes.map(tt => (
                      <div key={tt.type_key} className="bg-slate-900/50 border border-slate-700/30 rounded-lg p-3">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <span className="text-sm font-medium text-slate-200 leading-tight">{tt.display_name}</span>
                          <PriorityBadge p={tt.priority} />
                        </div>
                        <p className="text-xs text-slate-500 mb-2 leading-relaxed">{tt.description}</p>
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className="bg-teal-500/10 text-teal-400 px-1.5 py-0.5 rounded border border-teal-500/20">{tt.capability}</span>
                          {tt.deadline_minutes && (
                            <span className="text-amber-400">⏱ {tt.deadline_minutes}m</span>
                          )}
                          <span className="text-slate-600 font-mono">{tt.type_key}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Task Queue */}
              <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/40">
                  <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <span className="text-violet-400">📋</span> Task Queue
                    <span className="text-xs font-normal text-slate-500 ml-2">ATSB+ATSD · GP-#2326–#2328</span>
                  </h2>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-300"
                  >
                    <option value="">All statuses</option>
                    {["queued","scheduled","dispatched","in-progress","completed","failed","overdue"].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                {tasks.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-slate-500 text-sm">No tasks in queue</p>
                    <button
                      onClick={() => setShowSubmit(true)}
                      className="mt-3 text-xs text-blue-400 hover:text-blue-300"
                    >
                      + Submit your first task
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-700/40 text-xs text-slate-500">
                          <th className="text-left px-5 py-3 font-medium">ID</th>
                          <th className="text-left px-4 py-3 font-medium">Title</th>
                          <th className="text-left px-4 py-3 font-medium">Priority</th>
                          <th className="text-left px-4 py-3 font-medium">Status</th>
                          <th className="text-left px-4 py-3 font-medium">Agent</th>
                          <th className="text-left px-4 py-3 font-medium">Progress</th>
                          <th className="text-left px-4 py-3 font-medium">Deadline</th>
                          <th className="text-right px-5 py-3 font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/20">
                        {tasks.map(t => (
                          <tr key={t.id} className="hover:bg-slate-800/30 transition-colors">
                            <td className="px-5 py-3 font-mono text-xs text-slate-400">#{t.id}</td>
                            <td className="px-4 py-3">
                              <div className="text-slate-200 font-medium text-sm leading-tight">{t.title}</div>
                              <div className="text-[10px] text-slate-600 font-mono mt-0.5">{t.type_key}</div>
                            </td>
                            <td className="px-4 py-3"><PriorityBadge p={t.priority} /></td>
                            <td className="px-4 py-3"><StatusBadge s={t.status} /></td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-400 max-w-[120px] truncate">
                              {t.assigned_agent ?? <span className="text-slate-600">unassigned</span>}
                            </td>
                            <td className="px-4 py-3">
                              {t.progress_pct != null ? (
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-blue-500 rounded-full"
                                      style={{ width: `${t.progress_pct}%` }}
                                    />
                                  </div>
                                  <span className="text-xs text-slate-400">{t.progress_pct}%</span>
                                </div>
                              ) : (
                                <span className="text-slate-600 text-xs">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-400">
                              {t.deadline_at ? (
                                <span className={new Date(t.deadline_at) < new Date() ? "text-red-400" : ""}>
                                  {ts(t.deadline_at)}
                                </span>
                              ) : "—"}
                            </td>
                            <td className="px-5 py-3 text-right">
                              {["queued", "scheduled"].includes(t.status) && (
                                <button
                                  onClick={() => dispatchTask(t.id)}
                                  className="text-xs px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-600/40"
                                >
                                  Dispatch
                                </button>
                              )}
                              {t.status === "completed" && (
                                <a
                                  href={`${base}/api/ats/receipt/${t.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs px-2.5 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-600/40"
                                >
                                  Receipt
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Module Inventory */}
              {spec && (
                <div className="mt-8 bg-slate-800/30 border border-slate-700/40 rounded-xl p-5">
                  <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
                    <span className="text-slate-400">📑</span> Invention Inventory
                    <span className="text-xs font-normal text-slate-500 ml-2">{spec.invention} · {spec.patent}</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {spec.modules.map(m => (
                      <div key={m.id} className="bg-slate-900/60 border border-slate-700/30 rounded-lg p-3">
                        <div className="text-xs font-mono text-blue-400 mb-0.5">{m.id}</div>
                        <div className="text-xs font-medium text-slate-200 leading-tight mb-1">{m.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{m.gp}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex gap-3 flex-wrap text-xs text-slate-500">
                    {spec.compliance?.map((c: string) => (
                      <span key={c} className="bg-slate-800 border border-slate-700 px-2 py-0.5 rounded font-mono">{c}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Nav links */}
              <div className="mt-6 flex flex-wrap gap-3 text-xs">
                {[
                  { href: "/local-agent-protocol",  label: "← Local Agent Protocol" },
                  { href: "/sovereign-governance",   label: "Sovereign Governance →" },
                  { href: "/lan-network-analyst",    label: "LAN Network Analyst" },
                  { href: "/local-action-guard",     label: "Local Action Guard" },
                ].map(({ href, label }) => (
                  <Link key={href} href={href} className="text-slate-500 hover:text-slate-300">
                    {label}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
