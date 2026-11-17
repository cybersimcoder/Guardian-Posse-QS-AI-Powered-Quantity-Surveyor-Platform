import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { decideGuardianGovernorProposal, listGuardianGovernorProposals, listProjects,
  type GuardianGovernorProposal } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { ScopedActionDialog } from "./ScopedActionDialog";
import { useGovernorReminders } from "./useGovernorReminders";

/** A compact front end to the existing project-locked Governor, not a new authority. */
export function GovernorApprovalAttention() {
  const auth = useAuth();
  const owner = `${auth.authSource}:${auth.userId ?? "none"}:${auth.apiSessionEpoch ?? 0}`;
  const currentOwner = useRef(owner); currentOwner.current = owner;
  const enabled = auth.authSource === "clerk" && !!auth.userId && auth.isSignedIn && auth.apiSessionStatus === "ready";
  const [expanded, setExpanded] = useState(false);
  const [expansionOwner, setExpansionOwner] = useState(owner);
  const [projectId, setProjectId] = useState<number>();
  const [selected, setSelected] = useState<{ proposal: GuardianGovernorProposal; owner: string; projectId: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reminderPreference, setReminderPreference] = useState<{ owner: string; on: boolean }>({ owner, on: false });
  const remindersOptedIn = reminderPreference.owner === owner && reminderPreference.on;
  const remindersEnabled = remindersOptedIn && enabled;
  const sessionInvalid = auth.authSource !== "clerk" || !auth.userId ||
    !auth.isSignedIn || auth.apiSessionStatus === "error";
  const activeProject = useRef(projectId);
  useEffect(() => { setSelected(null); setProjectId(undefined); setNotice(null); setExpanded(false); }, [owner]);
  // "loading" also means an ordinary token refresh, not a new session.
  // Pause reminders while verification is pending without losing the opt-in.
  useEffect(() => { setReminderPreference({ owner, on: false }); }, [sessionInvalid, owner]);
  async function send<T>(operation: (options: RequestInit) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const requestedOwner = owner;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    const timer = setTimeout(cancel, 15000);
    try {
      const token = await auth.getApiToken?.();
      if (!token || currentOwner.current !== requestedOwner || controller.signal.aborted) throw Error("current_session_required");
      return await operation({ credentials: "omit", cache: "no-store",
        headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
    } finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); }
  }
  const projects = useQuery({
    queryKey: ["approval-attention-projects", owner], enabled,
    queryFn: ({ signal }) => send(options => listProjects(options), signal), staleTime: 30000, retry: false,
  });
  const choices = projects.data ?? [];
  const effectiveProject = projectId ?? choices[0]?.id;
  activeProject.current = effectiveProject;
  const proposals = useQuery({
    queryKey: ["approval-attention-proposals", owner, effectiveProject],
    enabled: enabled && !!effectiveProject,
    queryFn: ({ signal }) => send(options => listGuardianGovernorProposals({ projectId: effectiveProject! }, options), signal),
    refetchInterval: 15000, staleTime: 5000, retry: false,
  });
  const verified = enabled && projects.isSuccess && !projects.isError && proposals.isSuccess &&
    !proposals.isError && proposals.data?.ok === true && proposals.data.canApprove === true;
  const { reminders, dismiss } = useGovernorReminders({
    account: `${auth.authSource}:${auth.userId ?? "none"}`,
    scope: `${owner}:${effectiveProject}`, projectId: effectiveProject,
    enabled: remindersEnabled, verified, updatedAt: proposals.dataUpdatedAt,
    paused: remindersOptedIn && !sessionInvalid && auth.apiSessionStatus === "loading",
    proposals: proposals.data?.proposals ?? [],
  });
  const pending = (enabled && !proposals.isError ? proposals.data?.proposals ?? [] : []).filter(p =>
    p.state === "pending" && p.approvalRequired && !p.approvalGranted &&
    Date.parse(p.leaseExpiresAt) > Date.now());
  async function decide(decision: "approve" | "deny") {
    if (!selected || selected.owner !== currentOwner.current ||
        selected.projectId !== activeProject.current) throw Error("review_changed");
    const snapshot = selected;
    try {
      const result = await send(options => decideGuardianGovernorProposal({
        projectId: snapshot.projectId, proposalId: snapshot.proposal.proposalId, decision,
        expectedPayloadHash: snapshot.proposal.payloadHash, expectedPolicyDigest: snapshot.proposal.policyDigest,
      }, options));
      if (snapshot.owner !== currentOwner.current || snapshot.projectId !== activeProject.current) return;
      if (!result.ok || result.proposalId !== snapshot.proposal.proposalId || result.decision !== decision ||
          !Number.isSafeInteger(result.receiptId) || result.receiptId <= 0) throw Error("receipt_unconfirmed");
      setNotice(`${decision === "approve" ? "Approval" : "Denial"} recorded. Primary receipt #${result.receiptId}. Approval is not execution.`);
      await proposals.refetch();
    } catch {
      if (snapshot.owner === currentOwner.current && snapshot.projectId === activeProject.current) {
        setNotice("Decision outcome is unconfirmed. Refresh proposal status and receipts before retrying.");
        void proposals.refetch();
      }
      throw Error("decision_outcome_unconfirmed");
    }
  }
  if (auth.authSource !== "clerk" || !auth.isSignedIn) return null;
  return <section className="text-xs" aria-label="Human approval attention">
    <button type="button" onClick={() => { setExpansionOwner(owner); setExpanded(v => !v); }}
      aria-expanded={expanded} className="rounded border border-amber-400/40 px-3 py-1.5 font-mono text-amber-300">
      {pending.length ? `${proposals.data?.canApprove ? "Needs your approval" : "Awaiting authorized approver"} (${pending.length})` : "Approval attention"}
    </button>
    {reminders.length > 0 && <div role="status" aria-label="Approval expiry reminders"
      className="mt-2 max-w-xl rounded border border-amber-400/40 p-3 space-y-2">
      {reminders.map(p => <div key={`${p.projectId}:${p.proposalId}:${p.leaseId}`}>
        <p>Approval request {p.proposalId} in project {p.projectId} expires at {new Date(p.leaseExpiresAt).toLocaleTimeString()}.</p>
        <button type="button" className="mr-3 underline" onClick={() => { setExpansionOwner(owner); setExpanded(true); }}>View approval requests</button>
        <button type="button" className="underline" onClick={() => dismiss(p)}>Dismiss reminder</button>
      </div>)}
      <p>Reminder only. No lease extension or action execution.</p>
    </div>}
    {expanded && expansionOwner === owner && <div className="mt-2 max-w-xl rounded border border-border bg-card p-3 space-y-3">
      <p>Review exact proposed actions with your verified account. No approver-email form or blanket permission is needed.</p>
      <label className="block">Project
        <select aria-label="Approval project" value={effectiveProject ?? ""}
          onChange={event => { setSelected(null); setNotice(null); setProjectId(Number(event.target.value)); }}
          className="ml-2 max-w-full rounded border border-border bg-background p-1">
          {!choices.length && <option value="">No accessible project loaded</option>}
          {choices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="block">
        <input type="checkbox" checked={remindersOptedIn} disabled={!enabled}
          onChange={event => setReminderPreference({ owner, on: event.target.checked })} />
        {" "}Remind me before approval requests expire
      </label>
      <p>Optional, in-app only, for this session and selected project. One reminder per request lease in its final two minutes, only when this verified account can approve. No external messages.</p>
      {remindersEnabled && !verified && <p role="status">Reminders paused until current approval access and request status can be verified.</p>}
      {(projects.isError || proposals.isError) && <p role="alert">Could not read owned project approvals. Check your API session and project access.</p>}
      <button type="button" disabled={!enabled} onClick={() => { void projects.refetch(); if (effectiveProject) void proposals.refetch(); }} className="underline">Refresh approval status</button>
      {!enabled && <p role="status">Connect your API session before reading or reviewing approvals.</p>}
      {enabled && projects.isSuccess && proposals.isSuccess && !pending.length && <p>No active request awaiting approval in this project.</p>}
      {pending.map(p => <div key={p.proposalId} className="rounded border border-border p-2">
        <p className="font-medium">{p.action} · {p.toolId}</p>
        <p>Agent {p.agentId} · policy {p.policyVersion} · expires {new Date(p.leaseExpiresAt).toLocaleString()}</p>
        {proposals.data?.canApprove
          ? <button type="button" disabled={!enabled} className="mt-2 underline" onClick={() => setSelected({ proposal: p, owner, projectId: effectiveProject! })}>Review proposed action</button>
          : <p>An authorized approver must sign in. This session does not grant approval rights.</p>}
      </div>)}
      {notice && <p role="status">{notice}</p>}
    </div>}
    {selected?.owner === owner && selected.projectId === effectiveProject && <ScopedActionDialog open onClose={() => setSelected(null)}
      bindingKey={`${owner}:${effectiveProject}:${selected.proposal.proposalId}:${selected.proposal.payloadHash}:${selected.proposal.policyDigest}`}
      expiresAt={Date.parse(selected.proposal.leaseExpiresAt)}
      title="Approve this exact proposed action?"
      description={`The current project policy requires human review. ${selected.proposal.action} by ${selected.proposal.agentId}. Approval allows only the policy-bound action; it is not a safety or compliance certification.`}
      onAllow={() => decide("approve")} onDeny={() => decide("deny")}
      details={{ Project: String(selected.projectId), Approver: auth.userEmail,
        Tool: selected.proposal.toolId, Action: selected.proposal.action,
        Scope: "This project and the reviewed payload only. Current adapters have no external I/O, native service or device authority.",
        Payload: JSON.stringify(selected.proposal.payload, null, 2) ?? "Unavailable; close and refresh the request.",
        "Payload digest": selected.proposal.payloadHash, "Policy digest": selected.proposal.policyDigest,
        "Request": selected.proposal.proposalId, Expiry: selected.proposal.leaseExpiresAt }} />}
  </section>;
}
