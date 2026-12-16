import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth";
import { decidePriority, getScoutPriorities, ownerKey, planKeys, type Decision, type ScoutPriority } from "@/lib/recruiting-forward-plan";
import { bg, border, btnPrimary, btnSecondary, card, gold, muted, teal } from "@/lib/jobsShared";
import { CandidatePlanPanel } from "@/components/CandidatePlanPanel";

const FIT_BASIS: Record<string, string> = {
  candidate_upload: "Scored from candidate-uploaded resume",
  retained_application_snapshot: "Scored from retained application snapshot",
  stored_sourced_profile_score: "Stored score from sourced profile (not a resume)",
};
const RESUME: Record<string, string> = {
  available: "Resume on file",
  profile_only: "Profile only: discovered contact, no resume",
  unavailable: "Resume unavailable: not retained, invalid, or unlinked",
  unusable: "Resume has no usable content",
};

const RESUME_STATE: Record<string, string> = {
  available: "usable resume retained",
  missing: "resume not retained",
  invalid: "retained resume failed integrity validation",
  unusable: "retained resume has no usable content",
};
const REASON: Record<string, string> = {
  candidate_self_application_not_recruiter_prospect: "The candidate applied for themselves; this is not a recruiter prospect.",
  personal_resume_not_recruiter_prospect: "This is your own personal resume; it is never a prospect.",
  missing_retained_snapshot: "No retained snapshot exists.",
  invalid_retained_snapshot: "The retained snapshot is invalid.",
  unusable_retained_snapshot: "The retained snapshot has no usable content.",
};
const label = (map: Record<string, string>, k: string) => map[k] ?? k.replace(/_/g, " ");

function ExcludedPanel({ data }: { data: import("@/lib/recruiting-forward-plan").ScoutPrioritiesResponse }) {
  const excluded = data.excludedApplications ?? [];
  const apps = data.applications ?? [];
  const ex = data.coverage.excludedSelfApplications;
  const primary = data.primaryResume;
  if (!excluded.length && !apps.length && !primary) return null;
  return (
    <div data-testid="excluded-records" style={{ marginTop: 10, borderTop: `1px solid ${border}`, paddingTop: 10 }}>
      <h3 style={{ fontSize: 14, margin: "0 0 4px" }}>Excluded from prospects</h3>
      <p style={{ color: muted, fontSize: 11, margin: "0 0 6px" }}>
        These are self-applications and your own resume. They are shown for transparency and never enter scout priorities, plans or outreach.
      </p>
      {ex && <div data-testid="text-excluded-coverage" style={{ color: muted, fontSize: 11, marginBottom: 6 }}>
        {ex.candidateJobApplications} candidate job application(s), {ex.scoutApplications} scout self-application(s), personal resume: {label({ available: "usable", unusable: "no usable content", missing: "not uploaded" }, ex.primaryResume)}.
      </div>}
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: muted }}>
        {primary && (
          <li data-testid="excluded-primary-resume">Your personal resume ({label({ available: "usable", unusable: "no usable content", missing: "not uploaded" }, primary.resumeState)}){primary.updatedAt ? `, updated ${new Date(primary.updatedAt).toLocaleDateString()}` : ""}. {primary.exclusionReason ? label(REASON, primary.exclusionReason) : "It is never a prospect."}</li>
        )}
        {excluded.map((r) => "origin" in r && r.origin === "scout_self_application" ? (
          <li key={r.candidateKey} data-testid={`excluded-${r.candidateKey}`}>Scout self-application #{r.applicationId} (scout {r.scoutId}): {label(RESUME_STATE, r.resumeState)}. {label(REASON, r.exclusionReason)}</li>
        ) : (
          <li key={r.candidateKey} data-testid={`excluded-${r.candidateKey}`}>{(r as import("@/lib/recruiting-forward-plan").ApplicationRecord).candidateName || "Unnamed applicant"} applied for {(r as import("@/lib/recruiting-forward-plan").ApplicationRecord).jobTitle || "a role"}: {label(RESUME_STATE, r.resumeState)}. {label(REASON, r.exclusionReason)}</li>
        ))}
      </ul>
    </div>
  );
}

function Row({ p, owner }: { p: ScoutPriority; owner: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const m = useMutation({
    mutationFn: (d: Decision) => decidePriority(p.priorityId, d, p.evidenceHash),
    onSuccess: () => { setErr(""); void qc.invalidateQueries({ queryKey: planKeys.all(owner) }); },
    onError: (e: Error) => setErr(e.message),
  });
  const pursued = p.decision?.decision === "pursue";
  return (
    <li data-testid={`priority-${p.priorityId}`} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: 12, background: bg, display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div>
          <strong>{p.candidate.fullName}</strong>
          <span style={{ color: muted, fontSize: 12 }}> · {[p.candidate.title, p.candidate.companyName, p.candidate.location].filter(Boolean).join(" · ") || "No profile details"}</span>
        </div>
        <span data-testid={`fit-${p.priorityId}`} style={{ fontSize: 12, color: p.fit ? teal : muted }}>
          {p.fit ? `Fit ${p.fit.score}` : "No fit score"}
        </span>
      </div>
      <div style={{ fontSize: 11, color: p.resumeState === "available" ? teal : gold }}>{RESUME[p.resumeState] ?? String(p.resumeState).replace(/_/g, " ")}{!p.linked && " · not linked to a unique contact; plans unavailable"}</div>
      {p.fit && (
        <div style={{ fontSize: 11, color: muted }}>
          {FIT_BASIS[p.fit.basis]}. Matched: {p.fit.matched.slice(0, 12).join(", ") || "none"}{p.fit.matched.length > 12 ? ` (+${p.fit.matched.length - 12} more)` : ""}. Missing: {p.fit.missing.slice(0, 12).join(", ") || "none"}{p.fit.missing.length > 12 ? ` (+${p.fit.missing.length - 12} more)` : ""}.
        </div>
      )}
      <div style={{ fontSize: 11, color: muted }}>
        Sources: {p.sources.map((s) => `${s.kind.replace(/_/g, " ")} (${s.basis.replace(/_/g, " ")}, ${new Date(s.capturedAt).toLocaleDateString()})`).join("; ") || "none"}
      </div>
      <div style={{ fontSize: 11, color: muted }}>
        {p.decision ? `Priority decision: ${p.decision.decision} by ${p.decision.actor} on ${new Date(p.decision.decidedAt).toLocaleDateString()}${p.decision.evidenceHash !== p.evidenceHash ? " (evidence changed since; decide again)" : ""}` : "No priority decision yet"}
        . This decision is separate from exact-draft outreach review.
      </div>
      <div role="group" aria-label={`Priority decision for ${p.candidate.fullName}`} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(["pursue", "defer", "dismiss"] as Decision[]).map((d) => (
          <button key={d} data-testid={`button-${d}-${p.priorityId}`} disabled={m.isPending} aria-pressed={p.decision?.decision === d && p.decision.evidenceHash === p.evidenceHash}
            onClick={() => m.mutate(d)} style={d === "pursue" ? btnPrimary : btnSecondary}>{d[0].toUpperCase() + d.slice(1)}</button>
        ))}
        {pursued && p.linked && <button data-testid={`button-plan-${p.priorityId}`} onClick={() => setOpen(!open)} style={btnSecondary}>{open ? "Hide forward plan" : "Forward plan"}</button>}
      </div>
      {err && <div role="alert" style={{ color: "#fca5a5", fontSize: 12 }}>{err}</div>}
      {open && pursued && p.linked && <CandidatePlanPanel priority={p} />}
    </li>
  );
}

export function ScoutPriorityBoard() {
  const session = useSession();
  const owner = ownerKey(); void session;
  const q = useQuery({
    queryKey: planKeys.board(owner),
    queryFn: ({ signal }) => getScoutPriorities(signal),
    staleTime: 30_000, refetchInterval: 60_000, retry: 1,
  });
  return (
    <section aria-label="Findings by scout" data-testid="section-scout-priorities" style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 16, marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ color: teal, fontSize: 16, margin: 0 }}>1. Findings by scout, then your priority review</h2>
        <button onClick={() => void q.refetch()} disabled={q.isFetching} style={btnSecondary} data-testid="button-refresh-priorities">Refresh findings</button>
      </div>
      <p style={{ color: muted, fontSize: 11, margin: "5px 0 12px" }}>
        Pursue, defer or dismiss each finding. A forward plan can only be generated after a current pursue decision. Nothing here sends outreach or moves a stage.
      </p>
      {q.isPending ? <div role="status" style={{ color: muted }}>Loading scout findings…</div>
        : q.error ? (
          <div role="alert" style={{ color: "#fca5a5" }}>
            {(q.error as { status?: number }).status === 403 ? "You do not have permission to view scout findings." : `Could not load findings: ${(q.error as Error).message}`}{" "}
            <button onClick={() => void q.refetch()} style={btnSecondary}>Retry</button>
          </div>
        ) : q.data && (
          <>
            <div style={{ color: muted, fontSize: 11, marginBottom: 8 }} data-testid="text-coverage">
              {q.data.coverage.scouts} scouts · {q.data.coverage.findings} findings · {q.data.coverage.priorities} candidates to review
              {q.data.truncated && <strong style={{ color: gold }}> · List truncated; not every finding is shown.</strong>}
            </div>
            {q.data.coverage.retainedApplications && (
              <div data-testid="text-app-coverage" style={{ color: muted, fontSize: 11, marginBottom: 8 }}>
                Retained applications: {q.data.coverage.retainedApplications.checked} checked, {q.data.coverage.retainedApplications.available} usable, {q.data.coverage.retainedApplications.missing} not retained, {q.data.coverage.retainedApplications.invalid} invalid, {q.data.coverage.retainedApplications.unusable ?? 0} unusable, {q.data.coverage.retainedApplications.excluded ?? 0} excluded as self-applications.
              </div>
            )}
            {q.data.scouts.length === 0 ? <div style={{ color: muted, fontSize: 12 }}>No active scouts with findings yet.</div> : q.data.scouts.map((s) => (
              <div key={s.id} data-testid={`scout-group-${s.id}`} style={{ marginBottom: 14 }}>
                <h3 style={{ fontSize: 14, margin: "0 0 6px" }}>{s.name} <span style={{ color: muted, fontWeight: 400 }}>· {s.roleTitle}</span></h3>
                {s.priorities.length === 0 ? <div style={{ color: muted, fontSize: 12 }}>No findings for this scout.</div> : (
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
                    {s.priorities.map((p) => <Row key={p.priorityId} p={p} owner={owner} />)}
                  </ul>
                )}
              </div>
            ))}
            <ExcludedPanel data={q.data} />
          </>
        )}
    </section>
  );
}
