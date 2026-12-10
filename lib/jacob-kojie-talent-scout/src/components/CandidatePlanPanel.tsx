import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth";
import {
  decidePlan, generatePlan, planRevision, getPlans, getScoutPriorities, getTimeline, ownerKey, patchMilestone, planKeys,
  type CandidatePlan, type Milestone, type ScoutPriority,
} from "@/lib/recruiting-forward-plan";
import { bg, border, btnPrimary, btnSecondary, gold, inpStyle, muted, teal } from "@/lib/jobsShared";

type Target = { candidateKey: string; scoutId: number; name: string; priority?: ScoutPriority | null };

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function MilestoneRow({ plan, m, owner, target }: { plan: CandidatePlan; m: Milestone; owner: string; target: Target }) {
  const qc = useQueryClient();
  const [date, setDate] = useState(day(m.proposedDueAt));
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState(m.notes ?? "");
  const [noteDirty, setNoteDirty] = useState(false);
  useEffect(() => { if (!noteDirty) setNote(m.notes ?? ""); }, [m.notes, noteDirty]);
  // Only adopt server value when the user has no in-progress edit.
  useEffect(() => { if (!dirty) setDate(day(m.proposedDueAt)); }, [m.proposedDueAt, dirty]);
  // Revision the draft was started against; saves never silently use a newer one.
  const base = useRef<{ planId: string; generation?: number; version: number } | null>(null);
  const anyDirty = dirty || noteDirty;
  if (anyDirty && !base.current) base.current = { planId: plan.id, generation: plan.generation, version: planRevision(plan) };
  if (!anyDirty) base.current = null;
  const conflict = anyDirty && base.current != null && (base.current.planId !== plan.id || base.current.generation !== plan.generation || base.current.version !== planRevision(plan));
  const discard = () => { setDirty(false); setNoteDirty(false); setDate(day(m.proposedDueAt)); setNote(m.notes ?? ""); base.current = null; setErr(""); };
  const mut = useMutation({
    mutationFn: (input: { state?: Milestone["state"]; proposedDueAt?: string | null; notes?: string | null }) => {
      const isDraft = input.proposedDueAt !== undefined || input.notes !== undefined;
      if (isDraft && conflict) return Promise.reject(new Error("This plan changed after you started editing."));
      return patchMilestone(plan.id, m.id, { generation: base.current?.generation ?? plan.generation, revision: isDraft && base.current ? base.current.version : planRevision(plan), ...input });
    },
    onSuccess: () => { setErr(""); setDirty(false); setNoteDirty(false); void qc.invalidateQueries({ queryKey: planKeys.all(owner) }); },
    onError: (e: Error) => setErr(e.message),
  });
  const stale = plan.status === "stale";
  const blocked = conflict;
  return (
    <li data-testid={`milestone-${m.id}`} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: 10, background: bg, display: "grid", gap: 4 }}>
      <div style={{ fontWeight: 600, fontSize: 13 }}>{m.what}</div>
      <div style={{ fontSize: 12, color: muted }}>Why: {m.why}</div>
      <div style={{ fontSize: 11, color: muted }}>Your action: {m.ownerAction}. Evidence: {m.evidenceRefs.join(", ") || "none cited"}.</div>
      <div style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap" }}>
        <label style={{ fontSize: 11, color: muted }}>Proposed date (estimate)
          <input data-testid={`input-date-${m.id}`} type="date" value={date} disabled={stale || mut.isPending} onChange={(e) => { setDate(e.target.value); setDirty(true); }} style={{ ...inpStyle, display: "block", marginTop: 3 }} />
        </label>
        <button data-testid={`button-save-date-${m.id}`} disabled={!dirty || stale || blocked || mut.isPending} onClick={() => mut.mutate({ proposedDueAt: date ? new Date(`${date}T12:00:00Z`).toISOString() : null })} style={btnSecondary}>Save date (resets approval)</button>
        <span style={{ fontSize: 11, color: teal }}>State: {m.state}</span>
        {m.state === "proposed" && <button data-testid={`button-accept-${m.id}`} disabled={stale || mut.isPending} onClick={() => mut.mutate({ state: "accepted" })} style={btnSecondary}>Accept</button>}
        {m.state === "accepted" && <button data-testid={`button-complete-${m.id}`} disabled={stale || mut.isPending} onClick={() => mut.mutate({ state: "completed" })} style={btnSecondary}>Mark done (records only)</button>}
        {(m.state === "proposed" || m.state === "accepted") && <button data-testid={`button-cancel-${m.id}`} disabled={stale || mut.isPending} onClick={() => mut.mutate({ state: "cancelled" })} style={btnSecondary}>Cancel</button>}
      </div>
      {m.notes && !noteDirty && <div data-testid={`saved-note-${m.id}`} style={{ fontSize: 12 }}>Saved note: {m.notes}</div>}
      <label style={{ fontSize: 11, color: muted }}>Note
        <textarea data-testid={`input-note-${m.id}`} value={note} rows={2} maxLength={1000} disabled={stale || mut.isPending} onChange={(e) => { setNote(e.target.value); setNoteDirty(true); }} style={{ ...inpStyle, display: "block", marginTop: 3, width: "100%" }} />
      </label>
      <div><button data-testid={`button-save-note-${m.id}`} disabled={!noteDirty || stale || blocked || mut.isPending} onClick={() => mut.mutate({ notes: note.trim() ? note.trim() : null })} style={btnSecondary}>Save note (resets approval)</button></div>
      {conflict && <div role="alert" data-testid={`conflict-${m.id}`} style={{ color: gold, fontSize: 12 }}>This plan changed (now generation {plan.generation ?? "n/a"}, revision {planRevision(plan)}) after you started editing at revision {base.current?.version}. Your draft is kept but cannot be saved over the newer changes. Review the current values, then discard your draft and re-enter it. <button data-testid={`button-discard-${m.id}`} onClick={discard} style={btnSecondary}>Discard my draft</button></div>}
      {err && <div role="alert" style={{ color: "#fca5a5", fontSize: 12 }}>{err} <button onClick={() => void qc.invalidateQueries({ queryKey: planKeys.all(owner) })} style={btnSecondary}>Reload plan</button> {err.toLowerCase().includes("stale") || err.toLowerCase().includes("changed") ? <button onClick={discard} style={btnSecondary}>Discard my draft</button> : null}</div>}
      <span hidden>{target.name}</span>
    </li>
  );
}

export function TimelineSection({ candidateKey, scoutId }: { candidateKey: string; scoutId: number | null }) {
  const owner = ownerKey();
  const tlQ = useQuery({ queryKey: planKeys.timeline(owner, candidateKey, scoutId), queryFn: ({ signal }) => getTimeline(candidateKey, scoutId, signal), staleTime: 15_000, refetchInterval: 60_000, retry: 1 });
  return (
    <div data-testid="timeline-section">
      <h4 style={{ margin: "0 0 4px", fontSize: 13 }}>Actual history</h4>
      {tlQ.isPending ? <div role="status" style={{ color: muted, fontSize: 12 }}>Loading history…</div>
        : tlQ.error ? <div role="alert" style={{ color: "#fca5a5", fontSize: 12 }}>History unavailable. <button onClick={() => void tlQ.refetch()} style={btnSecondary}>Retry</button></div>
        : tlQ.data && (
          <>
            <div data-testid="timeline-current" style={{ fontSize: 12, color: muted, marginBottom: 4 }}>
              {tlQ.data.currentPipeline ? `Current stage: ${tlQ.data.currentPipeline.stage}` : "Not currently in the pipeline"} · as of {new Date(tlQ.data.asOf).toLocaleString()}
            </div>
            {tlQ.data.events.length === 0 ? <div style={{ color: muted, fontSize: 12 }}>No recorded transitions yet. History is not backfilled.</div> : (
              <ol data-testid="timeline" style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
                {tlQ.data.events.map((e) => (
                  <li key={e.id}>{new Date(e.occurredAt).toLocaleString()} · {e.kind === "stage" ? `stage ${e.from ?? "none"} to ${e.to}` : e.kind === "message_sent" ? "message sent" : "reply received"}{e.subject ? ` ("${e.subject}")` : ""}{e.actor ? ` by ${e.actor}` : ""}</li>
                ))}
                {tlQ.data.truncated && <li style={{ color: gold }}>History truncated.</li>}
              </ol>
            )}
          </>
        )}
    </div>
  );
}

export function CandidatePlanPanel({ priority, target: t }: { priority?: ScoutPriority; target?: Target }) {
  const session = useSession();
  const owner = ownerKey(); void session;
  const target: Target = t ?? { candidateKey: priority!.candidateKey, scoutId: priority!.scout.id, name: priority!.candidate.fullName, priority };
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const plansQ = useQuery({ queryKey: planKeys.plans(owner, target.candidateKey, target.scoutId), queryFn: ({ signal }) => getPlans(target.candidateKey, target.scoutId, signal), staleTime: 15_000, refetchInterval: 60_000, retry: 1 });
  const refresh = () => qc.invalidateQueries({ queryKey: planKeys.all(owner) });
  const gen = useMutation({
    mutationFn: () => generatePlan(target.candidateKey, { scoutId: target.scoutId, priorityId: target.priority!.priorityId, evidenceHash: target.priority!.evidenceHash }),
    onSuccess: () => { setErr(""); void refresh(); },
    onError: (e: Error & { code?: string }) => setErr(e.code === "plan_provider_unavailable" ? "The AI plan provider is unavailable. No plan was created; try again later." : e.message),
  });
  const dec = useMutation({
    mutationFn: (v: { plan: CandidatePlan; decision: "approved" | "rejected" | "revision_requested" }) => decidePlan(v.plan.id, { decision: v.decision, generation: v.plan.generation, revision: planRevision(v.plan), evidenceHash: plansQ.data?.evidenceHash ?? v.plan.evidenceHash }),
    onSuccess: () => { setErr(""); void refresh(); },
    onError: (e: Error) => setErr(e.message),
  });
  const canGenerate = !!target.priority && target.priority.decision?.decision === "pursue" && target.priority.decision.evidenceHash === target.priority.evidenceHash && target.priority.linked;
  const plans = plansQ.data?.plans ?? [];
  // Newest immutable generation wins; revision is only meaningful within one generation.
  const latest = plans.length ? plans.reduce((a, b) => ((b.generation ?? b.version) > (a.generation ?? a.version) || ((b.generation ?? b.version) === (a.generation ?? a.version) && planRevision(b) > planRevision(a)) ? b : a)) : null;
  return (
    <div data-testid="plan-panel" style={{ borderTop: `1px solid ${border}`, paddingTop: 10, display: "grid", gap: 10 }}>
      <div style={{ fontSize: 12, color: muted }}>AI-generated what/why plan for {target.name}. Dates are proposed estimates you can edit. Approving a plan never sends a message or changes a stage.</div>
      {plansQ.isPending ? <div role="status" style={{ color: muted }}>Loading plan…</div>
        : plansQ.error ? <div role="alert" style={{ color: "#fca5a5" }}>Could not load plans: {(plansQ.error as Error).message} <button onClick={() => void plansQ.refetch()} style={btnSecondary}>Retry</button></div>
        : (
          <>
            {!latest && <div style={{ color: muted, fontSize: 12 }}>No plan yet.{!canGenerate && " Record a current pursue decision in Morning Brief to generate one."}</div>}
            {canGenerate && <div><button data-testid="button-generate-plan" disabled={gen.isPending} onClick={() => gen.mutate()} style={btnPrimary}>{gen.isPending ? "Generating…" : latest ? "Generate a new plan" : "Generate forward plan"}</button></div>}
            {latest && (
              <div data-testid={`plan-${latest.id}`} style={{ display: "grid", gap: 8 }}>
                <div style={{ fontSize: 12 }}>
                  <strong data-testid="plan-header">Plan generation {latest.generation ?? "n/a"} · revision {planRevision(latest)}</strong> · <span data-testid="plan-status" style={{ color: latest.status === "stale" ? gold : teal }}>{latest.status.replace("_", " ")}</span>
                  {latest.decision && <span style={{ color: muted }}> · {latest.decision.decision.replace("_", " ")} by {latest.decision.actor}</span>}
                </div>
                {latest.status === "stale" && <div role="alert" style={{ color: gold, fontSize: 12 }}>Source evidence changed. This plan is stale and its earlier approval no longer applies. Generate a new version.</div>}
                <div style={{ fontSize: 13 }}>{latest.rationale}</div>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
                  {latest.milestones.map((m) => <MilestoneRow key={m.id} plan={latest} m={m} owner={owner} target={target} />)}
                </ul>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button data-testid="button-approve-plan" disabled={latest.status !== "proposed" || dec.isPending} onClick={() => dec.mutate({ plan: latest, decision: "approved" })} style={btnPrimary}>Approve plan</button>
                  <button data-testid="button-revise-plan" disabled={latest.status === "stale" || dec.isPending} onClick={() => dec.mutate({ plan: latest, decision: "revision_requested" })} style={btnSecondary}>Request revision</button>
                  <button data-testid="button-reject-plan" disabled={latest.status === "stale" || dec.isPending} onClick={() => dec.mutate({ plan: latest, decision: "rejected" })} style={btnSecondary}>Reject</button>
                </div>
              </div>
            )}
            {plans.length > 1 && <div style={{ fontSize: 11, color: muted }}>{plans.length - 1} earlier plan row(s) kept for history.</div>}
          </>
        )}
      {err && <div role="alert" data-testid="plan-error" style={{ color: "#fca5a5", fontSize: 12 }}>{err}</div>}
      <TimelineSection candidateKey={target.candidateKey} scoutId={target.scoutId} />
    </div>
  );
}

export type PickerTarget = { contactId: number; name: string; stage: string; sequenceId: number | null };

// Server keys are "contact:N" (bare N is also accepted); compare on the number.
export const contactKeyId = (key: string) => key.replace(/^contact:/, "");

// Plan/timeline access for any owned contact. Actual history never depends on
// scout linkage or AI-plan availability. Planning only uses scouts the board
// already authorizes for this candidate; nothing is invented.
export function CandidatePlanPicker({ target }: { target: PickerTarget }) {
  const owner = ownerKey();
  const key = `contact:${target.contactId}`;
  const boardQ = useQuery({ queryKey: planKeys.board(owner), queryFn: ({ signal }) => getScoutPriorities(signal), staleTime: 30_000, retry: 1 });
  const [picked, setPicked] = useState<number | null>(null);
  const matches = (boardQ.data?.scouts ?? []).flatMap((s) => s.priorities.filter((p) => contactKeyId(p.candidateKey) === String(target.contactId)));
  const scoutId = target.sequenceId ?? picked;
  const priority = matches.find((p) => p.scout.id === scoutId) ?? null;
  if (scoutId != null) {
    return (
      <div style={{ display: "grid", gap: 8 }}>
        {target.sequenceId == null && <div><button onClick={() => setPicked(null)} style={btnSecondary} data-testid="button-change-scout">Change scout</button></div>}
        {boardQ.isPending && <div role="status" style={{ color: muted, fontSize: 12 }}>Resolving current priority decision…</div>}
        {boardQ.error && <div role="alert" style={{ color: "#fca5a5", fontSize: 12 }}>Could not load the current priority, so plan generation is unavailable. <button onClick={() => void boardQ.refetch()} style={btnSecondary}>Retry</button></div>}
        {!boardQ.isPending && !boardQ.error && !priority && <div data-testid="no-current-priority" style={{ color: muted, fontSize: 12 }}>This scout has no current finding for this candidate, so a plan cannot be generated. Existing plans and history are shown.</div>}
        <CandidatePlanPanel target={{ candidateKey: key, scoutId, name: target.name, priority }} />
      </div>
    );
  }
  let planArea: React.ReactNode;
  if (boardQ.isPending) planArea = <div role="status" style={{ color: muted }}>Checking scouts linked to this candidate…</div>;
  else if (boardQ.error) planArea = <div role="alert" style={{ color: "#fca5a5" }}>Could not check scout links: {(boardQ.error as Error).message} <button onClick={() => void boardQ.refetch()} style={btnSecondary}>Retry</button></div>;
  else if (matches.length === 0) planArea = <div data-testid="no-linked-scout" style={{ color: muted, fontSize: 12 }}>No scout is linked to this candidate, so an AI forward plan cannot be generated. Stage history below is still shown. Add the candidate through a scout finding to enable planning.</div>;
  else planArea = (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, color: muted }}>This pipeline row has no scout. Choose one of the scouts that already lists this candidate:</div>
      {matches.map((p) => <button key={p.priorityId} data-testid={`button-choose-scout-${p.scout.id}`} onClick={() => setPicked(p.scout.id)} style={btnSecondary}>{p.scout.name} · {p.scout.roleTitle}</button>)}
    </div>
  );
  return <div style={{ display: "grid", gap: 12 }}>{planArea}<TimelineSection candidateKey={key} scoutId={null} /></div>;
}
