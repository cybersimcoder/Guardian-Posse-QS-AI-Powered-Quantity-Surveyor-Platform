import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Download, Loader2, Star, Trash2, Upload, ExternalLink } from "lucide-react";
import { uploadMyResume, uploadScoutResume } from "@/lib/api";
import {
  APPLICATION_STATUSES, careerKeys, createCareerApplication, deleteCareerApplication, downloadCareerOriginal,
  getCareerOverview, getCareerResume, setPrimaryCareerResume, updateCareerApplication,
  type ApplicationStatus, type CareerApplication, type CareerKpis, type CareerMatch, type CareerResumeDetail,
} from "@/lib/careerApi";

const STALE = 30_000;
const refreshWorkspace = (qc: ReturnType<typeof useQueryClient>) => Promise.all(
  [["career"], ["my-resume"], ["scout-resumes"], ["vault"]].map(queryKey => qc.invalidateQueries({ queryKey })),
);
const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

function Kpis({ k }: { k: CareerKpis }) {
  const items: [string, number][] = [["Tracked", k.trackedJobs], ["Applied", k.applied], ["Interviews", k.interviews], ["Offers", k.offers]];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" data-testid="career-kpis">
      {items.map(([l, v]) => (
        <div key={l} className="rounded-lg border border-border bg-card p-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{l}</div>
          <div className="text-xl font-display font-semibold tabular-nums">{v}</div>
        </div>
      ))}
      <div className="rounded-lg border border-dashed border-border p-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Portal submissions</div>
        <div className="text-xl font-display font-semibold tabular-nums">{k.portalSubmissions}</div>
        <div className="text-[10px] text-muted-foreground">counted separately</div>
      </div>
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive flex items-center gap-2">
      <AlertCircle className="w-4 h-4 shrink-0" /><span className="flex-1">{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="underline">Retry</button>}
    </div>
  );
}

function TrackerForm({ resumeKey, match, onDone }: { resumeKey: string; match: CareerMatch; onDone: () => void }) {
  const qc = useQueryClient();
  const app = match.application;
  const [status, setStatus] = useState<ApplicationStatus>(app?.status ?? "shortlisted");
  const [notes, setNotes] = useState(app?.notes ?? "");
  const [appliedAt, setAppliedAt] = useState(app?.appliedAt ? app.appliedAt.slice(0, 10) : "");
  const [confirmDel, setConfirmDel] = useState(false);
  const done = () => { refreshWorkspace(qc); onDone(); };
  const iso = appliedAt ? new Date(`${appliedAt}T00:00:00Z`).toISOString() : null;
  const save = useMutation({
    mutationFn: () => app
      ? updateCareerApplication(app.id, { status, notes, appliedAt: iso })
      : createCareerApplication(resumeKey, { jobId: match.jobId, status, notes, appliedAt: iso }),
    onSuccess: done,
  });
  const del = useMutation({ mutationFn: () => deleteCareerApplication(app!.id), onSuccess: done });
  const id = `trk-${match.jobId}`;
  return (
    <form className="mt-2 grid gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2"
      onSubmit={(e) => { e.preventDefault(); save.mutate(); }} aria-label={`Tracker for ${match.title}`}>
      <p className="sm:col-span-2 text-[11px] text-muted-foreground">Records your own tracking only. Nothing is submitted to an employer and no email is sent.</p>
      <label className="text-xs" htmlFor={`${id}-s`}>Status
        <select id={`${id}-s`} value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
          className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm">
          {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <label className="text-xs" htmlFor={`${id}-d`}>Applied on
        <input id={`${id}-d`} type="date" value={appliedAt} onChange={(e) => setAppliedAt(e.target.value)}
          className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm" />
      </label>
      <label className="text-xs sm:col-span-2" htmlFor={`${id}-n`}>Notes
        <textarea id={`${id}-n`} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
          className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm" />
      </label>
      {(save.error || del.error) && <div className="sm:col-span-2"><ErrorBox message={msg(save.error ?? del.error)} /></div>}
      <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={save.isPending} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60">
          {save.isPending ? "Saving…" : app ? "Save changes" : "Start tracking"}
        </button>
        <button type="button" onClick={onDone} className="rounded-md border border-border px-3 py-1.5 text-xs">Cancel</button>
        {app && !confirmDel && (
          <button type="button" onClick={() => setConfirmDel(true)} className="ml-auto inline-flex items-center gap-1 text-xs text-destructive">
            <Trash2 className="w-3 h-3" />Delete tracker
          </button>
        )}
        {app && confirmDel && (
          <span className="ml-auto flex items-center gap-2 text-xs" role="alertdialog" aria-label="Confirm delete tracker">
            Delete this tracker entry? The job and resume are untouched.
            <button type="button" disabled={del.isPending} onClick={() => del.mutate()} className="rounded-md bg-destructive px-2 py-1 text-destructive-foreground">Confirm delete</button>
            <button type="button" onClick={() => setConfirmDel(false)} className="underline">Keep</button>
          </span>
        )}
      </div>
    </form>
  );
}

function MatchRow({ m, resumeKey, best }: { m: CareerMatch; resumeKey: string; best?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3" data-testid={`match-${m.jobId}`}>
      <div className="flex items-start gap-3">
        <span className="shrink-0 rounded border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-semibold tabular-nums text-primary">{m.score}%</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{m.title}</div>
          <div className="text-xs text-muted-foreground">{[m.companyName, m.location, m.visibility === "owned" ? "Your posting" : "Public posting"].filter(Boolean).join(" · ")}</div>
          <div className="mt-1 text-xs text-emerald-400">Matched: {m.matched.join(", ") || "none"}</div>
          {m.missing.length > 0 && <div className="text-xs text-muted-foreground">Gaps: {m.missing.slice(0, 12).join(", ")}</div>}
          {best && <div className="text-[11px] text-[#f2a900]">Best version: {best}</div>}
          {m.application && <div className="mt-1 text-[11px] font-mono uppercase text-[#f2a900]">Tracked: {m.application.status}</div>}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
            className="rounded-md border border-border px-2 py-1 text-xs">{m.application ? "Edit tracker" : "Track"}</button>
          {m.applyUrl && <a href={m.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><ExternalLink className="w-3 h-3" />Posting</a>}
        </div>
      </div>
      {open && <TrackerForm resumeKey={resumeKey} match={m} onDone={() => setOpen(false)} />}
    </li>
  );
}

function ResumePanel({ resumeKey, onSwitch }: { resumeKey: string; onSwitch: (k: string) => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: careerKeys.resume(resumeKey), queryFn: () => getCareerResume(resumeKey), staleTime: STALE });
  const [unapplied, setUnapplied] = useState(false);
  const [min, setMin] = useState(0);
  const [best, setBest] = useState<Record<number, string> | null>(null);
  const [comparing, setComparing] = useState(false);
  const [cmpErr, setCmpErr] = useState<string | null>(null);
  const [dlErr, setDlErr] = useState<string | null>(null);
  const primary = useMutation({ mutationFn: () => setPrimaryCareerResume(resumeKey), onSuccess: () => refreshWorkspace(qc) });

  const d = q.data;
  const matches = useMemo(() => (d?.matches ?? []).filter((m) => m.score >= min && (!unapplied || !m.application)).sort((a, b) => b.score - a.score), [d, min, unapplied]);

  async function compare(detail: CareerResumeDetail) {
    setComparing(true); setCmpErr(null);
    try {
      const all = await Promise.all(detail.versions.map((v) => qc.fetchQuery({ queryKey: careerKeys.resume(v.key), queryFn: () => getCareerResume(v.key), staleTime: STALE })));
      const out: Record<number, { s: number; f: string }> = {};
      for (const r of all) for (const m of r.matches) if (!out[m.jobId] || m.score > out[m.jobId].s) out[m.jobId] = { s: m.score, f: r.resume.filename };
      setBest(Object.fromEntries(Object.entries(out).map(([k, v]) => [Number(k), `${v.f} (${v.s}%)`])));
    } catch (e) { setCmpErr(msg(e)); } finally { setComparing(false); }
  }

  if (q.isLoading) return <div role="status" className="space-y-2" aria-label="Loading resume">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-muted/50" />)}</div>;
  if (q.error || !d) return <ErrorBox message={msg(q.error)} onRetry={() => q.refetch()} />;
  const r = d.resume;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{r.filename}</div>
          <div className="text-xs text-muted-foreground">{d.candidateName} · {r.skills.slice(0, 8).join(", ") || "no parsed skills"}</div>
        </div>
        {r.originalAvailable && (
          <button type="button" onClick={() => { setDlErr(null); downloadCareerOriginal(r.key, r.filename).catch((e) => setDlErr(msg(e))); }}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"><Download className="w-3 h-3" />Original</button>
        )}
        {r.source === "personal" && !r.primary && (
          <button type="button" disabled={primary.isPending} onClick={() => primary.mutate()}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"><Star className="w-3 h-3" />Make primary</button>
        )}
        {r.primary && <span className="text-[10px] font-mono uppercase text-[#f2a900]">Primary</span>}
      </div>
      {dlErr && <ErrorBox message={dlErr} />}
      {primary.error && <ErrorBox message={msg(primary.error)} />}
      <Kpis k={d.kpis} />

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={unapplied} onChange={(e) => setUnapplied(e.target.checked)} />Unapplied only</label>
        <label className="text-xs">Min fit {min}%
          <input type="range" min={0} max={100} step={5} value={min} onChange={(e) => setMin(Number(e.target.value))} className="block w-36" aria-label="Minimum fit score" />
        </label>
        {d.versions.length > 1 && (
          <button type="button" disabled={comparing} onClick={() => compare(d)} className="ml-auto rounded-md border border-border px-2 py-1 text-xs">
            {comparing ? "Comparing…" : `Compare ${d.versions.length} versions`}
          </button>
        )}
      </div>
      {cmpErr && <ErrorBox message={cmpErr} />}
      <div className="text-[10px] font-mono text-muted-foreground">Scanned {d.scannedJobs} postings · ranked best fit first · keyword scoring, review suggestions only</div>
      {matches.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {d.matches.length === 0 ? "No open posting shares a recognized signal with this resume." : "No jobs pass the current filters."}
        </div>
      ) : (
        <ul className="divide-y divide-border">{matches.map((m) => <MatchRow key={m.jobId} m={m} resumeKey={r.key} best={best?.[m.jobId]} />)}</ul>
      )}
      {d.versions.length > 1 && (
        <div className="text-xs text-muted-foreground">Other versions: {d.versions.filter((v) => v.key !== r.key).map((v) => (
          <button key={v.key} type="button" onClick={() => onSwitch(v.key)} className="mr-2 underline">{v.filename}</button>))}</div>
      )}
      {d.applications.length > 0 && <TrackerList apps={d.applications} />}
    </div>
  );
}

function TrackerList({ apps }: { apps: CareerApplication[] }) {
  return (
    <div>
      <h4 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Recorded applications</h4>
      <ul className="text-xs space-y-1">{apps.map((a) => (
        <li key={a.id} className="flex justify-between gap-2"><span className="truncate">{a.jobTitle}{a.companyName ? ` · ${a.companyName}` : ""}</span><span className="font-mono uppercase">{a.status}</span></li>))}</ul>
    </div>
  );
}

export interface CandidateCareerWorkspaceProps {
  scoutId?: number | null;
  initialResumeKey?: string | null;
  personal?: boolean;
}

export function CandidateCareerWorkspace({ scoutId, initialResumeKey, personal }: CandidateCareerWorkspaceProps) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: careerKeys.overview(scoutId), queryFn: () => getCareerOverview(scoutId), staleTime: STALE });
  const [candKey, setCandKey] = useState<string | null>(null);
  const [resumeKey, setResumeKey] = useState<string | null>(initialResumeKey ?? null);
  const [mode, setMode] = useState<"candidates" | "personal">(personal ? "personal" : "candidates");

  // Scout or mode changes discard selection so stale matches/forms never leak.
  useEffect(() => { setCandKey(null); setResumeKey(initialResumeKey ?? null); }, [scoutId, initialResumeKey]);
  useEffect(() => { setMode(personal ? "personal" : "candidates"); }, [personal]);

  const data = q.data;
  const cand = data?.candidates.find((c) => c.candidateKey === candKey)
    ?? data?.candidates.find((c) => c.resumes.some((r) => r.key === resumeKey)) ?? null;
  const resumes = mode === "personal" ? data?.personalResumes ?? [] : cand?.resumes ?? [];
  const activeKey = resumes.some((r) => r.key === resumeKey) ? resumeKey : resumes[0]?.key ?? null;

  const upload = useMutation({
    mutationFn: async (file: File): Promise<unknown> => mode === "personal" ? uploadMyResume(file) : uploadScoutResume(scoutId as number, file, cand!.contactId),
    onSuccess: () => refreshWorkspace(qc),
  });
  const canUpload = mode === "personal" || (!!scoutId && !!cand);

  return (
    <section className="mb-6 rounded-xl border border-border bg-card/60 p-4" aria-label="Candidate career workspace" data-testid="career-workspace">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-lg font-display font-semibold mr-auto">Candidate career workspace</h2>
        <div role="tablist" className="flex rounded-md border border-border overflow-hidden text-xs">
          {(["candidates", "personal"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => { setMode(m); setResumeKey(null); }}
              className={`px-3 py-1.5 ${mode === m ? "bg-primary/15 text-primary" : "text-muted-foreground"}`}>
              {m === "candidates" ? "Recruiter prospects" : "My own resumes"}
            </button>
          ))}
        </div>
      </div>
      {q.isLoading ? <div role="status" className="h-24 animate-pulse rounded-lg bg-muted/50" aria-label="Loading career data" />
        : q.error ? <ErrorBox message={msg(q.error)} onRetry={() => q.refetch()} />
        : (
          <div className="space-y-4">
            {mode === "candidates" && (
              data!.candidates.length === 0
                ? <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No candidate resumes yet{scoutId ? " for this scout" : ""}. Upload one to a scout to start.</div>
                : <label className="block text-xs">Candidate
                    <select value={cand?.candidateKey ?? ""} onChange={(e) => { setCandKey(e.target.value); setResumeKey(null); }}
                      className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm">
                      <option value="" disabled>Select a candidate</option>
                      {data!.candidates.map((c) => <option key={c.candidateKey} value={c.candidateKey}>{c.name}{c.email ? ` · ${c.email}` : ""} ({c.resumes.length})</option>)}
                    </select>
                  </label>
            )}
            {mode === "personal" && <p className="text-xs text-muted-foreground">Your own resumes are kept separate from recruiter prospects.</p>}
            {resumes.length > 0 && (
              <label className="block text-xs">Resume version
                <select value={activeKey ?? ""} onChange={(e) => setResumeKey(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm">
                  {resumes.map((r) => <option key={r.key} value={r.key}>{r.filename}{r.primary ? " (primary)" : ""}</option>)}
                </select>
              </label>
            )}
            {mode === "personal" && resumes.length === 0 && <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No personal resumes uploaded.</div>}
            {canUpload && (
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs">
                {upload.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                {mode === "personal" ? "Upload personal resume" : `Upload another resume for ${cand?.name}`}
                <input type="file" className="sr-only" accept=".pdf,.doc,.docx,.txt" disabled={upload.isPending}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
              </label>
            )}
            {upload.error && <ErrorBox message={msg(upload.error)} />}
            {activeKey && <ResumePanel key={activeKey} resumeKey={activeKey} onSwitch={setResumeKey} />}
          </div>
        )}
    </section>
  );
}

export default CandidateCareerWorkspace;
