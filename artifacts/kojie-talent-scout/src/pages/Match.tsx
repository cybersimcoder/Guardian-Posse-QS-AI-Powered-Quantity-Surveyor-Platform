import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { KojieLogo } from "@/components/Logo";
import SiteMeta from "@/components/SiteMeta";
import { Upload, ArrowRight, CheckCircle2, AlertCircle, Loader2, Briefcase, RefreshCw } from "lucide-react";
import {
  getMyResume,
  uploadMyResume,
  matchMyResume,
  type UserResume,
  type ResumeMatchResponse,
  type ResumeScoutMatch,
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
  const [busy, setBusy] = useState<"idle" | "loading" | "uploading" | "matching">("loading");
  const [error, setError] = useState<string | null>(null);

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
          if (!cancelled) setMatch(m);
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
    setBusy("uploading");
    try {
      const up = await uploadMyResume(file);
      if (!up.resume) throw new Error("upload returned no resume");
      setResume(up.resume);
      setBusy("matching");
      const m = await matchMyResume();
      setMatch(m);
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
            <Link href="/auth" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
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
                <div className="text-sm text-muted-foreground">PDF, DOCX, or Markdown · up to 50 MB</div>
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
                <Link href="/auth" className="text-primary hover:underline">
                  Sign in
                </Link>{" "}
                to apply directly or see scout details.
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function MatchRow({ rank, match }: { rank: number; match: ResumeScoutMatch }) {
  const [open, setOpen] = useState(false);
  const denom = match.tags.length || 1;
  // Color band — green ≥ 50, amber 25-49, slate < 25. Demo-safe (no inline jsx confusion).
  const band =
    match.fit.score >= 50 ? "text-green-500 border-green-500/40 bg-green-500/10" :
    match.fit.score >= 25 ? "text-amber-400 border-amber-400/40 bg-amber-400/10" :
    "text-muted-foreground border-border bg-muted";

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
        </div>
      )}
    </div>
  );
}
