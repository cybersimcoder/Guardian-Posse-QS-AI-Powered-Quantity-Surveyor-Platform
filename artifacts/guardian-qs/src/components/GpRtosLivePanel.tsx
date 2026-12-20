import { useCallback, useEffect, useState } from "react";
import { Activity, Cpu, Play, RefreshCw } from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const GP_RTOS_LIVE_GATES: readonly ReadinessGateStep[] = [
  {
    id: "rtos-status-reachable",
    label: "GP_RTOS Hub API reachable",
    requirement: "GET /api/gp-rtos/status responds with ok: true from the POSIX proof runtime.",
    evidenceSource: "GET /api/gp-rtos/status",
    fieldKey: "rtosStatusOk",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "scheduler-tasks-loaded",
    label: "Scheduler tasks registered",
    requirement: "GET /api/gp-rtos/tasks returns at least one registered GP_RTOS task.",
    evidenceSource: "GET /api/gp-rtos/tasks",
    fieldKey: "taskCount",
    unmetValue: 0,
    metValue: 4,
  },
  {
    id: "dispatch-crta-receipt",
    label: "CRTA dispatch receipt verified",
    requirement: "POST /api/gp-rtos/dispatch completes with a recorded CRTA hash receipt.",
    evidenceSource: "POST /api/gp-rtos/dispatch",
    fieldKey: "crtaHashPresent",
    unmetValue: false,
    metValue: true,
  },
];

interface GpRtosStatus {
  ok: boolean;
  version: string;
  inventionFamily?: string;
  uptimeHuman?: string;
  taskCount: number;
  readyTasks: number;
  runningTasks: number;
  totalDispatches: number;
  hostArch?: string;
  hostCpus?: number;
  serverTime?: string;
}

interface GpRtosTask {
  id: string;
  name: string;
  priority: number;
  state: string;
  wcetUs?: number;
  domain?: string;
}

interface DispatchReceipt {
  ok?: boolean;
  taskId?: string;
  dispatchedAt?: string;
  latencyUs?: number;
  crtaHash?: string;
  error?: string;
}

export function GpRtosLivePanel() {
  const apiBase = getApiBase();
  const [status, setStatus] = useState<GpRtosStatus | null>(null);
  const [tasks, setTasks] = useState<GpRtosTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<DispatchReceipt | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statusRes, tasksRes] = await Promise.all([
        fetch(`${apiBase}/api/gp-rtos/status`, { headers: apiHeaders() }),
        fetch(`${apiBase}/api/gp-rtos/tasks`, { headers: apiHeaders() }),
      ]);
      if (!statusRes.ok) throw new Error(`GP_RTOS status returned HTTP ${statusRes.status}`);
      const statusJson = (await statusRes.json()) as GpRtosStatus;
      setStatus(statusJson);
      if (tasksRes.ok) {
        const tasksJson = await tasksRes.json();
        const list = Array.isArray(tasksJson) ? tasksJson : Array.isArray(tasksJson?.tasks) ? tasksJson.tasks : [];
        setTasks(list);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to reach GP_RTOS Hub API");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void load();
  }, [load]);

  const dispatchTask = async (taskId: string) => {
    setDispatchingId(taskId);
    setLastReceipt(null);
    try {
      const res = await fetch(`${apiBase}/api/gp-rtos/dispatch`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, payload: { source: "hub-runtime-panel" } }),
      });
      const body = (await res.json()) as DispatchReceipt;
      if (!res.ok) {
        setLastReceipt({ ok: false, taskId, error: body.error ?? `HTTP ${res.status}` });
      } else {
        setLastReceipt({ ...body, ok: true, taskId });
        await load();
      }
    } catch (e) {
      setLastReceipt({ ok: false, taskId, error: e instanceof Error ? e.message : "Dispatch failed" });
    } finally {
      setDispatchingId(null);
    }
  };

  return (
    <section
      aria-label="Live GP_RTOS Hub Runtime"
      data-testid="gp-rtos-live-panel"
      className="rounded-xl border border-indigo-900/60 bg-[#060c1a] p-5 space-y-4 text-slate-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Cpu className="h-4 w-4 text-[#D4FF00]" />
          <h2 className="text-sm font-bold tracking-wide">Live GP_RTOS Hub Runtime</h2>
          <span className="rounded border border-cyan-700/60 bg-cyan-950/40 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
            POSIX PROOF RUNTIME · NOT BARE-METAL
          </span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded border border-rose-800/60 bg-rose-950/30 p-2.5 text-xs text-rose-200">
          {error}
        </p>
      )}

      {status && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-mono text-[10px] uppercase text-slate-400">Version</div>
            <div className="mt-1 font-bold text-[#D4FF00]">{status.version}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">Host: {status.hostArch ?? "x64"} · {status.hostCpus ?? 1} CPU</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-mono text-[10px] uppercase text-slate-400">Ready Tasks</div>
            <div className="mt-1 font-bold text-emerald-300">{status.readyTasks} / {status.taskCount}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">Running: {status.runningTasks}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-mono text-[10px] uppercase text-slate-400">Total Dispatches</div>
            <div className="mt-1 font-bold text-cyan-300" data-testid="gp-rtos-dispatch-count">{status.totalDispatches}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">Uptime: {status.uptimeHuman ?? "live"}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-mono text-[10px] uppercase text-slate-400">Qualification</div>
            <div className="mt-1 font-bold text-amber-300">POSIX Host</div>
            <div className="mt-0.5 text-[10px] text-slate-400">Target Pi / MCU: proposed</div>
          </div>
        </div>
      )}

      {lastReceipt && (
        <div
          data-testid="gp-rtos-dispatch-receipt"
          className={`rounded-lg border p-2.5 text-xs ${
            lastReceipt.ok
              ? "border-emerald-800/60 bg-emerald-950/30 text-emerald-200"
              : "border-rose-800/60 bg-rose-950/30 text-rose-200"
          }`}
        >
          {lastReceipt.ok ? (
            <span className="flex flex-wrap items-center gap-2">
              <Activity className="h-3.5 w-3.5" />
              Dispatched <span className="font-mono">{lastReceipt.taskId}</span>
              {typeof lastReceipt.latencyUs === "number" && ` · ${lastReceipt.latencyUs} µs`}
              {lastReceipt.crtaHash && <span className="font-mono">· {lastReceipt.crtaHash.slice(0, 14)}…</span>}
            </span>
          ) : (
            <span>Dispatch failed for {lastReceipt.taskId}: {lastReceipt.error}</span>
          )}
        </div>
      )}

      {tasks.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-3">Task ID</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Priority</th>
                <th className="py-2 pr-3">State</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {tasks.slice(0, 6).map((task) => (
                <tr key={task.id}>
                  <td className="py-2 pr-3 font-mono text-[11px] text-cyan-300">{task.id}</td>
                  <td className="py-2 pr-3 text-slate-200">{task.name}</td>
                  <td className="py-2 pr-3 font-mono text-slate-400">P{task.priority}</td>
                  <td className="py-2 pr-3">
                    <span className="rounded border border-emerald-800/50 bg-emerald-950/30 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      {task.state}
                    </span>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      disabled={dispatchingId === task.id}
                      onClick={() => void dispatchTask(task.id)}
                      className="inline-flex items-center gap-1 rounded border border-indigo-700/60 bg-indigo-950/40 px-2 py-0.5 text-[11px] text-indigo-200 hover:bg-indigo-900/50 disabled:opacity-50"
                    >
                      <Play className="h-2.5 w-2.5" />
                      {dispatchingId === task.id ? "Running" : "Dispatch"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ReadinessGateSwitch
        id="gp-rtos-live"
        kind="NOT_READY"
        subject="GP_RTOS Hub Runtime"
        gates={GP_RTOS_LIVE_GATES}
      />
    </section>
  );
}
