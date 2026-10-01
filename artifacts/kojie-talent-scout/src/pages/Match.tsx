import { useState, useRef, useEffect } from "react";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import { PatentBadge } from "@/components/PatentBadge";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { KojieLogo } from "@/components/Logo";
import SiteMeta from "@/components/SiteMeta";
import { Upload, ArrowRight, CheckCircle2, AlertCircle, Loader2, Briefcase, RefreshCw, ExternalLink, Send, ShieldAlert, Zap, Clock } from "lucide-react";
import {
  getMyResume,
  uploadMyResume,
  matchMyResume,
  matchMyResumeJobs,
  submitMyResumeForJob,
  applyMyResumeToScout,
  type UserResume,
  type ResumeMatchResponse,
  type ResumeScoutMatch,
  type JobMatchResponse,
  type JobBoardMatch,
} from "@/lib/api";

// Public candidate page: upload a resume, see which open scouts your
// background actually matches. No auth, no sign-up — same guest session
// token the rest of the talent-scout artifact uses so a candidate can
// come back and find their previous match without making an account.
//
// This is the reverse-direction surface for the bidirectional matching
// engine. The recruiter-side equivalent (upload one resume against ONE
// scout) lives in /app/scouts/:id; this surface scores ONE resume
// against ALL visible scouts in a single call.
export default function Match() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [resume, setResume] = useState<UserResume | null>(null);
  const [match, setMatch] = useState<ResumeMatchResponse | null>(null);
  const [jobs, setJobs] = useState<JobMatchResponse | null>(null);
  const [jobsBusy, setJobsBusy] = useState<"idle" | "loading">("idle");
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "loading" | "uploading" | "matching">("loading");
  const [error, setError] = useState<string | null>(null);

  // Kick off the public job-board match alongside the in-house scout match.
  // It's a separate network call (different ranking engine, different data
  // sources, different failure modes) so we don't want one to gate the other.
  async function loadJobs() {
    setJobsError(null);
    setJobsBusy("loading");
    try {
      const j = await matchMyResumeJobs();
      setJobs(j);
    } catch (err: any) {
      setJobsError(err?.message ?? String(err));
    } finally {
      setJobsBusy("idle");
    }
  }

  // On mount: if this guest session already has a primary resume, fetch
  // it + auto-run the match so the page comes up populated for a returner.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await getMyResume();
        if (cancelled) return;
        if (r.resume) {
          setResume(r.resume);
          setBusy("matching");
          const m = await matchMyResume();
          if (!cancelled) {
            setMatch(m);
            void loadJobs();
          }
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.message ?? String(err));
      } finally {
        if (!cancelled) setBusy("idle");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function handleFile(file: File) {
    setError(null);
    // Client-side size guard — the API now caps resume uploads at 20 MB
    // (parser cost protection). Catching it here gives a friendly inline
    // message instead of a server 400 after the user has already waited
    // through the base64 encode + upload of an oversized file.
    if (file.size > 20 * 1024 * 1024) {
      setError("Resume is larger than 20 MB. Please upload a smaller PDF, DOCX, or Markdown file.");
      return;
    }
    setBusy("uploading");
    try {
      const up = await uploadMyResume(file);
      if (!up.resume) throw new Error("upload returned no resume");
      setResume(up.resume);
      setBusy("matching");
      const m = await matchMyResume();
      setMatch(m);
      void loadJobs();
    } catch (err: any) {
      setError(err?.message ?? String(err));
    } finally {
      setBusy("idle");
    }
  }

  async function rerunMatch() {
    setError(null);
    setBusy("matching");
    try {
      const m = await matchMyResume();
      setMatch(m);
      void loadJobs();
    } catch (err: any) {
      setError(err?.message ?? String(err));
    } finally {
      setBusy("idle");
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title="Find Roles That Match Your Resume — Kojie Talent Scout"
        description="Upload your resume and see which active nuclear, decommissioning, instrumentation, and ICS-cyber scouts your background actually matches. Free, no sign-up — bidirectional AI matching."
        path="/match"
        keywords="resume match, nuclear engineering jobs, MARSSIM resume, DCGL resume, talent matching, AI resume scoring, decommissioning jobs"
      />

      {/* Nav (mirrors Home.tsx so the visual language matches) */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/">
            <KojieLogo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/jobs" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Browse jobs
            </Link>
            <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-24 pb-16 px-6">
        <div className="max-w-4xl mx-auto">
          {/* Hero */}
          <div className="text-center mb-10">
            <h1 className="text-4xl md:text-5xl font-display font-bold mb-4">
              Which roles actually <span className="gold-text italic">fit you?</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Upload your resume once. We score it against every active scout in
              our catalog — same engine our recruiters use to qualify
              candidates, just pointed the other direction.
            </p>
            <div className="mt-6 max-w-xl mx-auto text-left">
              <PatentBadge scope="Covers the explainable BEM-rubric matching method that powers this engine. Patent record held off-site; status reflects actual filing stage." />
            </div>
          </div>

          {/* Upload card */}
          <section className="glass-panel rounded-xl p-6 mb-8 border border-border" data-testid="upload-card">
            {!resume && busy !== "loading" && (
              <div
                className="flex flex-col items-center justify-center text-center border-2 border-dashed border-border rounded-lg p-10 cursor-pointer hover:border-primary/60 transition-colors"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFile(f);
                }}
                data-testid="dropzone"
              >
                <Upload className="w-10 h-10 text-muted-foreground mb-3" />
                <div className="font-medium mb-1">Drop your resume here, or click to browse</div>
                <div className="text-sm text-muted-foreground">PDF, DOCX, or Markdown · up to 20 MB</div>
              </div>
            )}

            {busy === "loading" && (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Checking for a previous upload…
              </div>
            )}

            {resume && (
              <div className="flex items-center justify-between flex-wrap gap-4" data-testid="resume-card">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-primary shrink-0" />
                  <div>
                    <div className="font-medium" data-testid="resume-filename">{resume.filename}</div>
                    <div className="text-sm text-muted-foreground">
                      {resume.parsed?.fullName ?? "(name not extracted)"} ·
                      {resume.parsed?.currentTitle ? ` ${resume.parsed.currentTitle}` : " (title not extracted)"}
                      {resume.parsed?.totalYears ? ` · ${resume.parsed.totalYears}y experience` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={rerunMatch}
                    disabled={busy !== "idle"}
                    data-testid="rerun-match"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Re-score
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy !== "idle"}
                    data-testid="replace-resume"
                  >
                    Replace
                  </Button>
                </div>
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = ""; // allow re-selecting the same file
              }}
              data-testid="file-input"
            />

            {(busy === "uploading" || busy === "matching") && (
              <div className="mt-4 flex items-center text-sm text-muted-foreground" data-testid="busy-indicator">
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                {busy === "uploading" ? "Parsing your resume…" : "Scoring against every scout…"}
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-start gap-2 text-sm text-destructive border border-destructive/40 rounded-md p-3" data-testid="error-banner">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <div>{error}</div>
              </div>
            )}
          </section>

          {/* Skill chips — quick confidence signal that the parse worked */}
          {resume?.parsed?.skills?.length ? (
            <section className="mb-8">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                Skills we extracted
              </div>
              <div className="flex flex-wrap gap-1.5">
                {resume.parsed.skills.slice(0, 16).map((s) => (
                  <span key={s} className="px-2 py-0.5 text-xs rounded-full bg-muted text-muted-foreground border border-border">
                    {s}
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          {/* Results */}
          {match && (
            <section data-testid="match-results">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-2xl font-display font-semibold">
                  Your top scout matches
                </h2>
                <div className="text-sm text-muted-foreground">
                  Scored {match.matches.length} of {match.totalScouts} active scouts
                  {match.truncated ? " (truncated)" : ""}
                </div>
              </div>

              {match.matches.length === 0 ? (
                <div className="text-center text-muted-foreground py-10 border border-dashed border-border rounded-lg">
                  No scouts are visible to your session yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {match.matches.slice(0, 12).map((m, i) => (
                    <MatchRow key={m.scoutId} rank={i + 1} match={m} />
                  ))}
                </div>
              )}

              <div className="mt-8 text-center text-sm text-muted-foreground">
                Want a recruiter to actually reach out about a specific role?{" "}
                <Link href="/sign-in" className="text-primary hover:underline">
                  Sign in
                </Link>{" "}
                to apply directly or see scout details.
              </div>
            </section>
          )}

          {/* Public job-board matches (USAJobs + Adzuna + Jooble, nuclear-only) */}
          {resume && (
            <MatchJobBoardCard
              jobs={jobs}
              busy={jobsBusy === "loading"}
              error={jobsError}
              onRetry={loadJobs}
            />
          )}
        </div>
      </main>
      <footer className="bg-background border-t border-border py-8 px-6">
        <div className="flex justify-center"><SdvosbBadge /></div>
      </footer>
    </div>
  );
}

// Top-3 public job-board card. Sits underneath the in-house scout list on
// /match. Distinct visual treatment (External link icon, source badge) so
// the candidate understands these are real outside postings — clicking
// "Submit" emails their resume to our recruiter inbox tagged with the
// posting, NOT to the job board directly. The "Open posting" link goes
// to the board.
function MatchJobBoardCard({
  jobs, busy, error, onRetry,
}: {
  jobs: JobMatchResponse | null;
  busy: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <section className="mt-12" data-testid="jobboard-section">
      <div className="flex items-baseline justify-between mb-4">
        <h2 className="text-2xl font-display font-semibold">
          Public nuclear postings matching you
        </h2>
        <div className="text-sm text-muted-foreground">
          USAJobs · Adzuna · Jooble
        </div>
      </div>
      <p className="text-xs text-muted-foreground -mt-2 mb-4">
        Fit is deterministic keyword overlap between signals extracted from the posting and your parsed resume plus resume text. These are suggestions to review; no application is sent unless you choose to submit.
      </p>

      {busy && (
        <div className="flex items-center justify-center py-10 text-muted-foreground" data-testid="jobboard-busy">
          <Loader2 className="w-5 h-5 animate-spin mr-2" />
          Searching real nuclear job boards for your fit…
        </div>
      )}

      {error && !busy && (
        <div className="flex items-start gap-2 text-sm text-destructive border border-destructive/40 rounded-md p-3" data-testid="jobboard-error">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>
        </div>
      )}

      {!busy && !error && jobs && (
        <>
          {jobs.safety && jobs.safety.verdict !== "safe" && (
            <div className="mb-3 flex items-start gap-2 text-xs text-amber-300 border border-amber-400/30 bg-amber-400/10 rounded-md p-3" data-testid="jobboard-safety">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                Our document-safety scan flagged this resume as <strong>{jobs.safety.verdict}</strong>
                {jobs.safety.reason ? ` (${jobs.safety.reason})` : ""}.
                We're still showing matches, but a human will review before any recruiter outreach.
              </div>
            </div>
          )}

          {jobs.outOfDomain && (
            <div className="text-sm text-muted-foreground border border-dashed border-border rounded-lg p-6 text-center" data-testid="jobboard-out-of-domain">
              {jobs.outOfDomainReason ?? "Your resume doesn't read as nuclear-domain experience, so we didn't search the boards. This page is scoped strictly to nuclear D&D, health physics, and related roles."}
            </div>
          )}

          {!jobs.outOfDomain && jobs.matches.length === 0 && (
            <div className="text-sm text-muted-foreground border border-dashed border-border rounded-lg p-6 text-center" data-testid="jobboard-empty">
              No live postings matched your background today. Try again later — public nuclear posting volume varies.
            </div>
          )}

          {!jobs.outOfDomain && jobs.matches.length > 0 && (
            <div className="space-y-3" data-testid="jobboard-list">
              {jobs.matches.slice(0, 3).map((m, i) => (
                <JobBoardRow key={m.jobKey} rank={i + 1} job={m} />
              ))}
              <div className="text-xs text-muted-foreground text-center mt-3" data-testid="jobboard-queries">
                Searched for: {jobs.queries.join(" · ")}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function JobBoardRow({ rank, job }: { rank: number; job: JobBoardMatch }) {
  // Local submit state — independent per card so submitting one doesn't
  // disable the others. `confirming` is a single-click → confirm step
  // (no native confirm() dialog because mobile users would lose context).
  const [phase, setPhase] = useState<"idle" | "confirming" | "submitting" | "submitted" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const band =
    job.fit.score >= 50 ? "text-green-500 border-green-500/40 bg-green-500/10" :
    job.fit.score >= 25 ? "text-amber-400 border-amber-400/40 bg-amber-400/10" :
    "text-muted-foreground border-border bg-muted";
  const sourceLabel = job.source === "usajobs" ? "USAJobs" : job.source === "adzuna" ? "Adzuna" : "Jooble";

  async function doSubmit() {
    setPhase("submitting");
    setMsg(null);
    try {
      const r = await submitMyResumeForJob(job);
      setPhase("submitted");
      setMsg(r.alreadySubmitted
        ? "You already submitted to this posting — we won't send a duplicate."
        : r.application.status === "emailed"
          ? "Sent. Our recruiter will review your match and reach out."
          : "Recorded. Outbound email is queued.");
    } catch (err: any) {
      setPhase("error");
      setMsg(err?.message ?? String(err));
    }
  }

  return (
    <div className="glass-panel rounded-lg border border-border p-4" data-testid={`jobboard-row-${rank}`}>
      <div className="flex items-start gap-4">
        <div className="text-xs text-muted-foreground w-6 text-right pt-1">{rank}</div>
        <div className={`px-2.5 py-1 rounded-md border text-sm font-semibold tabular-nums ${band}`} data-testid={`jobboard-score-${rank}`}>
          {job.fit.score}%
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium" data-testid={`jobboard-title-${rank}`}>{job.title}</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {job.companyName ?? "Unknown employer"}
            {job.location ? ` · ${job.location}` : ""}
            {` · `}<span className="uppercase tracking-wider">{sourceLabel}</span>
          </div>
          {job.descriptionSnippet && (
            <div className="text-xs text-muted-foreground mt-2 line-clamp-2">{job.descriptionSnippet}</div>
          )}
          {job.fit.matched.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {job.fit.matched.slice(0, 6).map((t) => (
                <span key={t} className="px-2 py-0.5 text-xs rounded-full bg-green-500/10 text-green-400 border border-green-500/30">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 mt-3 pl-12 flex-wrap">
        <a
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground transition-colors"
          data-testid={`jobboard-open-${rank}`}
        >
          <ExternalLink className="w-3.5 h-3.5 mr-1" />
          Open posting
        </a>
        <div className="flex-1" />
        {phase === "idle" && (
          <Button size="sm" onClick={() => setPhase("confirming")} data-testid={`jobboard-submit-${rank}`}>
            <Send className="w-3.5 h-3.5 mr-1.5" />
            Submit my resume for this position
          </Button>
        )}
        {phase === "confirming" && (
          <div className="flex items-center gap-2" data-testid={`jobboard-confirm-${rank}`}>
            <span className="text-xs text-muted-foreground">Email your resume to our recruiter for this role?</span>
            <Button size="sm" variant="outline" onClick={() => setPhase("idle")}>Cancel</Button>
            <Button size="sm" onClick={doSubmit}>Confirm</Button>
          </div>
        )}
        {phase === "submitting" && (
          <div className="text-xs text-muted-foreground flex items-center" data-testid={`jobboard-submitting-${rank}`}>
            <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            Sending…
          </div>
        )}
        {phase === "submitted" && (
          <div className="text-xs text-green-400 flex items-center" data-testid={`jobboard-submitted-${rank}`}>
            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
            {msg}
          </div>
        )}
        {phase === "error" && (
          <div className="text-xs text-destructive flex items-center gap-2" data-testid={`jobboard-row-error-${rank}`}>
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{msg}</span>
            <Button size="sm" variant="outline" onClick={() => setPhase("idle")}>Retry</Button>
          </div>
        )}
      </div>
    </div>
  );
}

function MatchRow({ rank, match }: { rank: number; match: ResumeScoutMatch }) {
  const [open, setOpen] = useState(false);
  // Apply flow phases — mirrors JobBoardRow so the UX feels consistent
  // between in-house scouts and external job-board postings.
  //   idle → confirming → submitting → submitted | error
  // confirming is where the "fast-track me" toggle + urgency copy lives.
  const [phase, setPhase] = useState<"idle" | "confirming" | "submitting" | "submitted" | "error">("idle");
  const [fastTrack, setFastTrack] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const denom = match.tags.length || 1;
  // Color band — green ≥ 50, amber 25-49, slate < 25. Demo-safe (no inline jsx confusion).
  const band =
    match.fit.score >= 50 ? "text-green-500 border-green-500/40 bg-green-500/10" :
    match.fit.score >= 25 ? "text-amber-400 border-amber-400/40 bg-amber-400/10" :
    "text-muted-foreground border-border bg-muted";

  async function doApply() {
    setPhase("submitting");
    setMsg(null);
    try {
      const r = await applyMyResumeToScout(match.scoutId, { interested: fastTrack });
      setPhase("submitted");
      setMsg(r.alreadyApplied
        ? (fastTrack
            ? "Updated — fast-track flag set on this scout. Visible to the recruiter on next review."
            : "You already applied to this scout. Your file is up to date.")
        : (fastTrack
            ? "Applied with fast-track. Your flag is visible to the recruiter on this scout."
            : "Applied. Your resume is on this scout's pipeline."));
    } catch (err: any) {
      setPhase("error");
      setMsg(err?.message ?? String(err));
    }
  }

  return (
    <div className="glass-panel rounded-lg border border-border overflow-hidden" data-testid={`match-row-${rank}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full p-4 flex items-center gap-4 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="text-xs text-muted-foreground w-6 text-right">{rank}</div>
        <div className={`px-2.5 py-1 rounded-md border text-sm font-semibold tabular-nums ${band}`} data-testid={`match-score-${rank}`}>
          {match.fit.score}%
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate">{match.roleTitle ?? match.name}</div>
          <div className="text-xs text-muted-foreground truncate">
            {match.fit.matched.length}/{denom} required tags matched · {match.name}
          </div>
        </div>
        <Briefcase className="w-4 h-4 text-muted-foreground shrink-0" />
        <ArrowRight className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
      </button>

      {open && (
        <div className="border-t border-border p-4 bg-muted/20 space-y-3 text-sm" data-testid={`match-detail-${rank}`}>
          {match.fit.matched.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Where you match</div>
              <div className="flex flex-wrap gap-1">
                {match.fit.matched.map((t) => (
                  <span key={t} className="px-2 py-0.5 text-xs rounded-full bg-green-500/10 text-green-400 border border-green-500/30">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
          {match.fit.missing.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Gaps in your resume</div>
              <div className="flex flex-wrap gap-1">
                {match.fit.missing.slice(0, 30).map((t) => (
                  <span key={t} className="px-2 py-0.5 text-xs rounded-full bg-muted text-muted-foreground border border-border">
                    {t}
                  </span>
                ))}
                {match.fit.missing.length > 30 && (
                  <span className="px-2 py-0.5 text-xs text-muted-foreground">
                    +{match.fit.missing.length - 30} more
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Apply CTA — quick-qualify flow. No text required: the optional
              "fast-track me" toggle lets a candidate signal high interest
              with one tap, even when their fit score isn't 100%. The
              urgency framing in `confirming` is honest — no fabricated
              queue position, just a real review-cadence cue. */}
          <div className="pt-2 border-t border-border/60">
            {phase === "idle" && (
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  One click — no form, no cover letter
                </div>
                <div className="flex-1" />
                <Button
                  size="sm"
                  onClick={() => setPhase("confirming")}
                  data-testid={`match-apply-${rank}`}
                >
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  Apply with my resume
                </Button>
              </div>
            )}

            {phase === "confirming" && (
              <div className="space-y-3" data-testid={`match-confirm-${rank}`}>
                <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                  <div className="flex items-start gap-2">
                    <Zap className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-medium mb-0.5">One tap to land in this scout's pipeline.</div>
                      <div>Your resume attaches directly to this scout — no application form, no cover letter. Apply once; you can update your interest later.</div>
                    </div>
                  </div>
                </div>

                <label
                  className={`flex items-start gap-3 rounded-md border p-3 cursor-pointer transition-colors ${
                    fastTrack
                      ? "border-primary/60 bg-primary/10"
                      : "border-border hover:border-primary/40 hover:bg-muted/40"
                  }`}
                  data-testid={`match-fasttrack-toggle-${rank}`}
                >
                  <input
                    type="checkbox"
                    checked={fastTrack}
                    onChange={(e) => setFastTrack(e.target.checked)}
                    className="mt-0.5 accent-primary"
                  />
                  <div className="flex-1">
                    <div className="text-sm font-medium flex items-center gap-1.5">
                      <Zap className={`w-3.5 h-3.5 ${fastTrack ? "text-primary" : "text-muted-foreground"}`} />
                      I'm a strong fit — fast-track me
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Sets a "fast-track" flag on your application that the recruiter sees alongside your resume. A signal you'll move quickly — not a guarantee of priority.
                    </div>
                  </div>
                </label>

                <div className="flex items-center gap-2 justify-end">
                  <Button size="sm" variant="outline" onClick={() => { setPhase("idle"); setFastTrack(false); }}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={doApply} data-testid={`match-apply-confirm-${rank}`}>
                    <Send className="w-3.5 h-3.5 mr-1.5" />
                    {fastTrack ? "Send fast-tracked" : "Send application"}
                  </Button>
                </div>
              </div>
            )}

            {phase === "submitting" && (
              <div className="text-xs text-muted-foreground flex items-center" data-testid={`match-submitting-${rank}`}>
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                Sending your resume…
              </div>
            )}

            {phase === "submitted" && (
              <div className="text-xs text-green-400 flex items-start gap-1.5" data-testid={`match-submitted-${rank}`}>
                <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{msg}</span>
              </div>
            )}

            {phase === "error" && (
              <div className="text-xs text-destructive flex items-center gap-2" data-testid={`match-apply-error-${rank}`}>
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{msg}</span>
                <Button size="sm" variant="outline" onClick={() => setPhase("confirming")}>Retry</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
