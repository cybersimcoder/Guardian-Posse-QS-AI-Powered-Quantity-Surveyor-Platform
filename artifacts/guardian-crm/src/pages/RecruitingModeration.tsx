import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, RefreshCw, ExternalLink } from "lucide-react";

function getApiBase() {
  return (import.meta.env.VITE_API_BASE as string) ?? "";
}
function apiHeaders(): Record<string, string> {
  return { "Content-Type": "application/json" };
}

type Job = {
  id: number;
  title: string;
  department?: string | null;
  location?: string | null;
  workType?: string | null;
  employmentType?: string | null;
  description?: string | null;
  requirements?: string | null;
  applyUrl?: string | null;
  postedBy?: string | null;
  status?: string | null;
  moderationStatus: "pending" | "approved" | "rejected";
  moderatedBy?: string | null;
  moderatedAt?: string | null;
  moderationNote?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

type Filter = "pending" | "approved" | "rejected" | "all";

export default function RecruitingModeration() {
  const [filter, setFilter] = useState<Filter>("pending");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const API_BASE = getApiBase();

  const reload = async (f: Filter = filter) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/jobs?moderation=${f}`, { headers: apiHeaders() });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error((body as any).error || `HTTP ${r.status}`);
      }
      const d = await r.json();
      setJobs(Array.isArray(d) ? d : []);
    } catch (e: any) {
      setError(e?.message || "Failed to load");
      setJobs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(filter); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filter]);

  const decide = async (job: Job, decision: "approved" | "rejected") => {
    const note = decision === "rejected"
      ? (window.prompt("Optional rejection note (visible to admins only):") ?? "")
      : "";
    setBusyId(job.id);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/jobs/${job.id}/moderate`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ decision, note }),
      });
      if (!r.ok) {
        const b = await r.json().catch(() => ({}));
        throw new Error((b as any).error || `HTTP ${r.status}`);
      }
      await reload(filter);
    } catch (e: any) {
      alert(`Failed: ${e?.message || "unknown"}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] tracking-[0.18em] text-amber-400/90 font-mono mb-1">RECRUITING &amp; TALENT</div>
          <h1 className="text-2xl font-bold text-foreground">Job Posting Moderation</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Approve or reject postings submitted from the public Kojie.works recruiting tool.
            Only approved postings show on the public job board.
          </p>
        </div>
        <button
          onClick={() => reload(filter)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/60 text-sm hover:bg-white/5 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {(["pending", "approved", "rejected", "all"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wide border transition-colors ${
              filter === f
                ? "border-emerald-400/60 text-emerald-300 bg-emerald-400/10"
                : "border-border/60 text-muted-foreground hover:text-foreground hover:bg-white/5"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/5 text-sm text-red-300">
          {error === "admin_required"
            ? "You need to be signed in as an admin to use this page."
            : error}
        </div>
      )}

      {loading && <div className="text-sm text-muted-foreground">Loading…</div>}
      {!loading && jobs.length === 0 && !error && (
        <div className="p-8 text-center text-muted-foreground border border-dashed border-border/60 rounded-lg text-sm">
          No {filter === "all" ? "" : filter} postings.
        </div>
      )}

      <div className="grid gap-3">
        {jobs.map((j) => {
          const m = j.moderationStatus;
          const badgeCls = m === "approved"
            ? "border-emerald-400/40 text-emerald-300 bg-emerald-400/10"
            : m === "rejected"
              ? "border-red-400/40 text-red-300 bg-red-400/10"
              : "border-amber-400/40 text-amber-300 bg-amber-400/10";
          return (
            <div key={j.id} className="p-4 rounded-lg border border-border/60 bg-card/50">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border ${badgeCls}`}>
                      {m}
                    </span>
                    <h2 className="font-semibold text-foreground">{j.title}</h2>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {[j.department, j.location, j.workType, j.employmentType].filter(Boolean).join(" · ")}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground/70 mt-1">
                    Submitted by <span className="text-foreground/70">{j.postedBy || "(unknown)"}</span>
                    {j.createdAt && ` · ${new Date(j.createdAt).toLocaleString()}`}
                  </div>
                  {j.applyUrl && (
                    <a href={j.applyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-emerald-400 mt-2 hover:underline">
                      Apply URL <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {j.description && (
                    <p className="text-sm text-foreground/80 mt-2 whitespace-pre-wrap line-clamp-6">{j.description}</p>
                  )}
                  {j.requirements && (
                    <div className="mt-2">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground/70 mb-1">Requirements</div>
                      <p className="text-sm text-foreground/80 whitespace-pre-wrap line-clamp-4">{j.requirements}</p>
                    </div>
                  )}
                  {j.moderatedBy && (
                    <div className="text-[11px] font-mono text-muted-foreground/70 mt-2">
                      Last moderated by {j.moderatedBy}
                      {j.moderatedAt && ` · ${new Date(j.moderatedAt).toLocaleString()}`}
                      {j.moderationNote && ` — "${j.moderationNote}"`}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  {m !== "approved" && (
                    <button
                      onClick={() => decide(j, "approved")}
                      disabled={busyId === j.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {m !== "rejected" && (
                    <button
                      onClick={() => decide(j, "rejected")}
                      disabled={busyId === j.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-300 border border-red-400/40 hover:bg-red-500/20 disabled:opacity-50 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
