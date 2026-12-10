import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isLocalOperatorAccessEnabled } from "@workspace/api-client-react";
import {
  listOfflineRecruitingTasks, createOfflineRecruitingTask, reviewOfflineRecruitingTask,
  cancelOfflineRecruitingTask, type RecruitingKind, type RecruitingTask,
} from "@/lib/offline-recruiting";

export const QUERY_KEY = ["offline-recruiting"];
const MAX_RESUME = 60000;
const MAX_JOB = 30000;
const SHAPES: Record<RecruitingKind, Record<string, unknown>> = {
  resume: { firstName: "", lastName: "", email: "", phone: "", title: "", skills: [], summary: "" },
  match: { matchedSkills: [], missingSkills: [], assessment: "" },
  outreach: { subject: "", body: "" },
};
const isStrings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
export function validateResult(kind: RecruitingKind, v: unknown): string | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return "Result must be a JSON object.";
  const o = v as Record<string, unknown>;
  for (const [k, tpl] of Object.entries(SHAPES[kind])) {
    if (Array.isArray(tpl) ? !isStrings(o[k]) : typeof o[k] !== "string") return `Field "${k}" must be ${Array.isArray(tpl) ? "an array of strings" : "a string"}.`;
  }
  return null;
}
export function summarize(t: RecruitingTask): string {
  const r = t.result as any;
  if (!r) return "No result yet.";
  if (t.kind === "resume") return `${r.firstName ?? ""} ${r.lastName ?? ""} - ${r.title ?? ""} - ${(r.skills ?? []).length} skills`;
  if (t.kind === "match") return `${(r.matchedSkills ?? []).length} matched, ${(r.missingSkills ?? []).length} missing`;
  return `Draft subject: ${r.subject ?? ""} (unsent)`;
}

function ReviewEditor({ task, onDone }: { task: RecruitingTask; onDone: () => void }) {
  const [text, setText] = useState(JSON.stringify(task.result, null, 2));
  const [err, setErr] = useState<string | null>(null);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (r: Record<string, unknown>) => reviewOfflineRecruitingTask(task.id, r),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: QUERY_KEY }); onDone(); },
    onError: (e: Error) => setErr(e.message),
  });
  const approve = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { setErr("Result is not valid JSON."); return; }
    const v = validateResult(task.kind, parsed);
    if (v) { setErr(v); return; }
    setErr(null);
    m.mutate(parsed as Record<string, unknown>);
  };
  return (
    <div className="space-y-2">
      <textarea data-testid={`editor-result-${task.id}`} className="w-full min-h-48 border border-border/40 bg-background p-2 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} />
      {err && <p role="alert" data-testid={`error-review-${task.id}`} className="font-mono text-xs text-red-400">{err}</p>}
      <button data-testid={`button-approve-${task.id}`} disabled={m.isPending} onClick={approve} className="border border-primary px-3 py-1 font-mono text-xs">
        {m.isPending ? "Approving" : "Approve reviewed result"}
      </button>
    </div>
  );
}

function Workspace() {
  const qc = useQueryClient();
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<RecruitingKind>("resume");
  const [resumeText, setResumeText] = useState("");
  const [jobText, setJobText] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const needsJob = kind !== "resume";

  const q = useQuery({ queryKey: QUERY_KEY, queryFn: listOfflineRecruitingTasks, refetchInterval: 15000 });
  const refresh = () => qc.invalidateQueries({ queryKey: QUERY_KEY });
  const create = useMutation({
    mutationFn: createOfflineRecruitingTask,
    onSuccess: async () => { setLabel(""); setResumeText(""); setJobText(""); await refresh(); },
    onError: (e: Error) => setFormErr(e.message),
  });
  const cancel = useMutation({ mutationFn: cancelOfflineRecruitingTask, onSuccess: refresh });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return setFormErr("Label is required.");
    if (!resumeText.trim()) return setFormErr("Resume text is required.");
    if (resumeText.length > MAX_RESUME) return setFormErr(`Resume text is limited to ${MAX_RESUME} characters.`);
    if (needsJob && !jobText.trim()) return setFormErr("Job text is required for match and outreach.");
    if (needsJob && jobText.length > MAX_JOB) return setFormErr(`Job text is limited to ${MAX_JOB} characters.`);
    setFormErr(null);
    create.mutate({ kind, label: label.trim(), resumeText, jobText: needsJob ? jobText : "" });
  };

  const tasks = q.data ?? [];
  return (
    <div className="space-y-6 p-4 font-mono">
      <header>
        <h1 className="text-xl">Offline Recruiting</h1>
        <p className="text-xs text-muted-foreground">Resumes and drafts stay on this Mac. Queue a task here, run it in the native LSOA app, then review it. Nothing is sent, sourced from the cloud, or hired automatically. Profiles are recruiting task records and are not added to Contacts.</p>
      </header>
      <form onSubmit={submit} className="space-y-2 border border-border/40 p-3" data-testid="form-recruiting">
        <input data-testid="input-label" aria-label="Label" placeholder="Label" className="w-full border border-border/40 bg-background p-2 text-sm" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select data-testid="select-kind" aria-label="Kind" className="border border-border/40 bg-background p-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as RecruitingKind)}>
          <option value="resume">Resume extraction</option>
          <option value="match">Role match</option>
          <option value="outreach">Outreach draft</option>
        </select>
        <textarea data-testid="input-resume-text" aria-label="Resume text" placeholder="Resume text" maxLength={MAX_RESUME} className="w-full min-h-32 border border-border/40 bg-background p-2 text-sm" value={resumeText} onChange={(e) => setResumeText(e.target.value)} />
        <p className="text-xs text-muted-foreground">{resumeText.length}/{MAX_RESUME}</p>
        {needsJob && (<>
          <textarea data-testid="input-job-text" aria-label="Job text" placeholder="Job text" maxLength={MAX_JOB} className="w-full min-h-24 border border-border/40 bg-background p-2 text-sm" value={jobText} onChange={(e) => setJobText(e.target.value)} />
          <p className="text-xs text-muted-foreground">{jobText.length}/{MAX_JOB}</p>
        </>)}
        {formErr && <p role="alert" data-testid="error-form" className="text-xs text-red-400">{formErr}</p>}
        <button data-testid="button-queue" type="submit" disabled={create.isPending} className="border border-primary px-3 py-1 text-xs">{create.isPending ? "Queuing" : "Queue task"}</button>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm">Tasks</h2>
          <button data-testid="button-refresh" onClick={() => void q.refetch()} className="border border-border/40 px-2 py-1 text-xs">Refresh</button>
        </div>
        {q.isLoading && <p data-testid="status-loading" className="text-xs">Loading local tasks...</p>}
        {q.isError && (
          <div role="alert" data-testid="error-list" className="text-xs text-red-400">
            {(q.error as Error).message} <button className="underline" data-testid="button-retry" onClick={() => void q.refetch()}>Retry</button>
          </div>
        )}
        {!q.isLoading && !q.isError && tasks.length === 0 && <p data-testid="empty-tasks" className="text-xs text-muted-foreground">No recruiting tasks yet. Queue one above.</p>}
        {tasks.map((t) => (
          <article key={t.id} data-testid={`card-task-${t.id}`} className="space-y-2 border border-border/40 p-3 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{t.label}</strong>
              <span data-testid={`status-task-${t.id}`}>{t.kind} / {t.status}</span>
            </div>
            <p className="text-muted-foreground">{summarize(t)}</p>
            {t.status === "needs_review" && <p>Saved in the local CRM. Awaiting your review.</p>}
            {t.status === "queued" && <p>Waiting for you to run it from the native LSOA app.</p>}
            {t.status === "running" && <p>Cancel revokes this task's CRM save lease; it does not prove that local inference has stopped. Use the LSOA governance stop control to stop the running action.</p>}
            {t.error && <p className="text-red-400" data-testid={`error-task-${t.id}`}>{t.error}</p>}
            <div className="flex gap-2">
              {t.result && <button data-testid={`button-open-${t.id}`} className="border border-border/40 px-2 py-1" onClick={() => setOpenId(openId === t.id ? null : t.id)}>{t.status === "needs_review" ? "Review" : "View"}</button>}
              {(t.status === "queued" || t.status === "running" || t.status === "needs_review") && (
                <button data-testid={`button-cancel-${t.id}`} disabled={cancel.isPending} className="border border-border/40 px-2 py-1" onClick={() => cancel.mutate(t.id)}>Cancel</button>
              )}
            </div>
            {openId === t.id && t.result && (t.status === "needs_review"
              ? <ReviewEditor task={t} onDone={() => setOpenId(null)} />
              : <pre data-testid={`text-result-${t.id}`} className="overflow-auto bg-background p-2">{JSON.stringify(t.result, null, 2)}</pre>)}
          </article>
        ))}
        {cancel.isError && <p role="alert" className="text-xs text-red-400">{(cancel.error as Error).message}</p>}
      </section>
    </div>
  );
}

export default function OfflineRecruiting() {
  if (!isLocalOperatorAccessEnabled()) {
    return (
      <div className="p-4 font-mono" data-testid="local-only-notice">
        <h1 className="text-xl">Offline Recruiting</h1>
        <p className="mt-2 text-sm">Offline recruiting is available only in the local-Mac operator CRM, opened from this Mac over loopback. This session is not one, so no recruiting data has been requested.</p>
      </div>
    );
  }
  return <Workspace />;
}
