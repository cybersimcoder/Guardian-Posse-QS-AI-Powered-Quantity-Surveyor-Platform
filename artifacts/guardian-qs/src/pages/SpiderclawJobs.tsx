import { useState, useEffect, useCallback } from "react";
import { spiderclawRequest } from "@/lib/spiderclaw-request";
import { SpiderclawOperatorGuide } from "@/components/SpiderclawOperatorGuide";
import { isOfflineHub } from "@/lib/hubUrl";

interface Job {
  id: number; name: string; schedule_type: string; schedule_config: Record<string, number>;
  prompt: string; model: string | null; enabled: boolean;
  last_run_at: string | null; next_run_at: string | null;
  run_count: number; created_at: string;
}

interface JobRun {
  id: number; started_at: string; completed_at: string | null;
  output: string | null; output_hash: string | null;
  status: string; token_count: number;
}

const SCHEDULE_OPTIONS = [
  { value: "interval_minutes", label: "Every N minutes" },
  { value: "daily", label: "Daily at time" },
  { value: "weekly", label: "Weekly on day" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function fmt(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function SpiderclawJobs() {
  const local = isOfflineHub();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [runs, setRuns] = useState<{ [jobId: number]: JobRun[] }>({});
  const [expandedJob, setExpandedJob] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [scheduleType, setScheduleType] = useState("interval_minutes");
  const [minutes, setMinutes] = useState(60);
  const [hour, setHour] = useState(9);
  const [minute, setMinute] = useState(0);
  const [weekday, setWeekday] = useState(1);
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    if (!local) return;
    try { setJobs(await spiderclawRequest<Job[]>("/jobs")); setError(null); }
    catch (cause) { setJobs([]); setError((cause as Error).message); }
  }, [local]);

  useEffect(() => { loadJobs(); }, [loadJobs]);
  useEffect(() => {
    if (!local || expandedJob === null) return;
    const timer = setInterval(() => void loadRuns(expandedJob), 3_000);
    return () => clearInterval(timer);
  }, [expandedJob, local]);

  function buildConfig(): Record<string, number> {
    if (scheduleType === "interval_minutes") return { minutes };
    if (scheduleType === "daily") return { hour, minute };
    return { weekday, hour, minute };
  }

  async function createJob() {
    if (!name.trim() || !prompt.trim()) return;
    setCreating(true); setError(null);
    try {
      await spiderclawRequest("/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(), schedule_type: scheduleType,
          schedule_config: buildConfig(),
          prompt: prompt.trim(), model: model.trim() || null,
        }),
      });
      setName(""); setPrompt(""); setModel("");
      loadJobs();
    } catch (e) { setError((e as Error).message); }
    finally { setCreating(false); }
  }

  async function toggleJob(id: number, enabled: boolean) {
    try { await spiderclawRequest(`/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    }); await loadJobs(); } catch (cause) { setError((cause as Error).message); }
  }

  async function deleteJob(id: number) {
    if (!window.confirm("Delete this local job and its run history? This cannot be undone.")) return;
    try { await spiderclawRequest(`/jobs/${id}`, { method: "DELETE" });
    setRuns(prev => { const n = { ...prev }; delete n[id]; return n; });
    await loadJobs(); } catch (cause) { setError((cause as Error).message); }
  }

  async function runNow(id: number) {
    try {
      await spiderclawRequest(`/jobs/${id}/run-now`, { method: "POST" });
      setExpandedJob(id); await loadRuns(id); await loadJobs();
    } catch (cause) { setError((cause as Error).message); }
  }

  async function loadRuns(id: number) {
    try { const data = await spiderclawRequest<JobRun[]>(`/jobs/${id}/runs`); setRuns(prev => ({ ...prev, [id]: data })); }
    catch (cause) { setError((cause as Error).message); }
  }

  async function toggleExpand(id: number) {
    if (expandedJob === id) { setExpandedJob(null); return; }
    setExpandedJob(id);
    if (!runs[id]) await loadRuns(id);
  }

  const statusColor: Record<string, string> = {
    completed: "text-green-400", running: "text-yellow-400", failed: "text-red-400",
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-10">
      <div>
        <h1 className="text-2xl font-bold">Scheduled AI Jobs</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Recurring AI analysis on the installed Hub. A verified local session is required. Stored result hashes are not signatures or automatic evidence acceptance.
        </p>
      </div>
      <SpiderclawOperatorGuide area="jobs" />
      {!local && <p role="status" className="rounded border border-amber-600/40 p-4">Cloud instructions only. Open this page on your installed Hub to create or execute jobs.</p>}

      {error && <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-sm px-4 py-3 rounded">{error}</div>}

      {/* ── Create job ── */}
      <section className="border border-border rounded p-5 space-y-4" hidden={!local}>
        <h2 className="text-base font-semibold">New Job</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <input className="bg-background border border-border rounded px-3 py-2 text-sm" placeholder="Job name" value={name} onChange={e => setName(e.target.value)} />
          <input className="bg-background border border-border rounded px-3 py-2 text-sm" placeholder="Model (blank = default)" value={model} onChange={e => setModel(e.target.value)} />
        </div>

        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Schedule</label>
            <select className="bg-background border border-border rounded px-3 py-2 text-sm" value={scheduleType} onChange={e => setScheduleType(e.target.value)}>
              {SCHEDULE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {scheduleType === "interval_minutes" && (
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Every</label>
              <div className="flex items-center gap-1">
                <input type="number" min={5} max={10080} className="w-20 bg-background border border-border rounded px-2 py-2 text-sm" value={minutes} onChange={e => setMinutes(+e.target.value)} />
                <span className="text-sm text-muted-foreground">min</span>
              </div>
            </div>
          )}
          {(scheduleType === "daily" || scheduleType === "weekly") && (
            <>
              {scheduleType === "weekly" && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Weekday</label>
                  <select className="bg-background border border-border rounded px-3 py-2 text-sm" value={weekday} onChange={e => setWeekday(+e.target.value)}>
                    {WEEKDAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Time</label>
                <div className="flex items-center gap-1">
                  <input type="number" min={0} max={23} className="w-14 bg-background border border-border rounded px-2 py-2 text-sm" value={hour} onChange={e => setHour(+e.target.value)} />
                  <span className="text-muted-foreground">:</span>
                  <input type="number" min={0} max={59} className="w-14 bg-background border border-border rounded px-2 py-2 text-sm" value={minute} onChange={e => setMinute(+e.target.value)} />
                </div>
              </div>
            </>
          )}
        </div>

        <textarea className="w-full bg-background border border-border rounded px-3 py-2 text-sm h-24 resize-none" placeholder="Prompt to run on schedule…" value={prompt} onChange={e => setPrompt(e.target.value)} />

        <button className="bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50" onClick={createJob} disabled={creating || !name.trim() || !prompt.trim()}>
          {creating ? "Creating…" : "Create disabled job"}
        </button>
      </section>

      {/* ── Job list ── */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold border-b border-border pb-2">
          Jobs <span className="text-muted-foreground font-normal text-sm">({jobs.length})</span>
        </h2>
        {jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No jobs yet.</p>
        ) : jobs.map(job => (
          <div key={job.id} className="border border-border rounded">
            <div className="flex items-center justify-between px-4 py-3 gap-4 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm">{job.name}</span>
                  <span className={`text-xs px-2 py-0.5 rounded ${job.enabled ? "bg-green-500/10 text-green-400" : "bg-muted text-muted-foreground"}`}>
                    {job.enabled ? "enabled" : "paused"}
                  </span>
                  {job.model && <span className="text-xs text-muted-foreground font-mono">{job.model}</span>}
                  <span className="text-xs text-muted-foreground">{job.run_count} run{job.run_count !== 1 ? "s" : ""}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">{job.prompt}</p>
                <p className="text-xs text-muted-foreground">Next: {fmt(job.next_run_at)} · Last: {fmt(job.last_run_at)}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button className="text-xs border border-border px-2 py-1 rounded hover:bg-muted" onClick={() => runNow(job.id)}>Run now</button>
                <button className="text-xs border border-border px-2 py-1 rounded hover:bg-muted" onClick={() => toggleJob(job.id, !job.enabled)}>
                  {job.enabled ? "Pause" : "Enable"}
                </button>
                <button className="text-xs border border-border px-2 py-1 rounded hover:bg-muted" onClick={() => toggleExpand(job.id)}>
                  {expandedJob === job.id ? "Hide runs" : "Runs"}
                </button>
                <button className="text-xs text-red-400 hover:text-red-300 px-1" onClick={() => deleteJob(job.id)}>×</button>
              </div>
            </div>

            {expandedJob === job.id && (
              <div className="border-t border-border px-4 py-3 space-y-2 bg-background/40">
                {!runs[job.id]?.length ? (
                  <p className="text-xs text-muted-foreground">No runs yet.</p>
                ) : runs[job.id].map(run => (
                  <div key={run.id} className="text-xs space-y-1 border-b border-border/40 pb-2 last:border-0">
                    <div className="flex items-center gap-3">
                      <span className={statusColor[run.status] ?? "text-muted-foreground"}>{run.status}</span>
                      <span className="text-muted-foreground">{fmt(run.started_at)}</span>
                      {run.token_count > 0 && <span className="text-muted-foreground">{run.token_count} tok</span>}
                      {run.output_hash && <span className="font-mono text-muted-foreground/60">#{run.output_hash}</span>}
                    </div>
                    {run.output && <p className="text-muted-foreground leading-relaxed line-clamp-3">{run.output}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
