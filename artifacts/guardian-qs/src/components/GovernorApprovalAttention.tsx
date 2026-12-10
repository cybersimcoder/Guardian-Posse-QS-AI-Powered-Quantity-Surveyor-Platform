import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { decideGuardianGovernorProposal, listGuardianGovernorProposals, listGuardianGovernorAttention,
  type GuardianGovernorAttentionItem } from "@workspace/api-client-react";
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
  const [cursors, setCursors] = useState([0]);
  const [selected, setSelected] = useState<{ item: GuardianGovernorAttentionItem; owner: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reminderPreference, setReminderPreference] = useState<{ owner: string; on: boolean }>({ owner, on: false });
  const remindersOptedIn = reminderPreference.owner === owner && reminderPreference.on;
  const sessionInvalid = auth.authSource !== "clerk" || !auth.userId ||
    !auth.isSignedIn || auth.apiSessionStatus === "error";
  const activeReview = useRef(selected); activeReview.current = selected;
  useEffect(() => { setSelected(null); setCursors([0]); setNotice(null); setExpanded(false); }, [owner]);
  // A transient token renewal pauses reminders without dropping the session opt-in.
  useEffect(() => { setReminderPreference({ owner, on: false }); }, [sessionInvalid, owner]);
  async function send<T>(operation: (options: RequestInit) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const requestedOwner = owner;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    let rejectAborted!: () => void;
    const aborted = new Promise<never>((_resolve, reject) => {
      rejectAborted = () => reject(Error("approval_request_aborted"));
      controller.signal.addEventListener("abort", rejectAborted, { once: true });
    });
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    const timer = setTimeout(cancel, 15000);
    try {
      return await Promise.race([aborted, (async () => {
        const token = await auth.getApiToken?.();
        if (!token || currentOwner.current !== requestedOwner || controller.signal.aborted) throw Error("current_session_required");
        return operation({ credentials: "omit", cache: "no-store",
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
      })()]);
    } finally {
      clearTimeout(timer); signal?.removeEventListener("abort", cancel);
      controller.signal.removeEventListener("abort", rejectAborted);
    }
  }
  const summary = useQuery({
    queryKey: ["approval-attention-summary", owner, cursors.at(-1)], enabled,
    queryFn: ({ signal }) => send(options => listGuardianGovernorAttention({ after: cursors.at(-1), limit: 20 }, options), signal),
    refetchInterval: 15000, refetchIntervalInBackground: false, staleTime: 5000, retry: false, gcTime: 0,
  });
  const proposals = useQuery({
    queryKey: ["approval-attention-proposals", owner, selected?.item.projectId],
    enabled: enabled && selected?.owner === owner,
    queryFn: ({ signal }) => send(options => listGuardianGovernorProposals({ projectId: selected!.item.projectId }, options), signal),
    refetchInterval: 15000, refetchIntervalInBackground: false, staleTime: 0, retry: false, gcTime: 0,
  });
  const pending = (enabled && !summary.isError ? summary.data?.items ?? [] : []).filter(p =>
    Date.parse(p.leaseExpiresAt) > Date.now());
  const reminderVerified = enabled && summary.isSuccess && summary.data.ok && summary.data.canApprove;
  const { reminders, dismiss } = useGovernorReminders({
    account: `${auth.authSource}:${auth.userId ?? "none"}`,
    scope: `${owner}:${cursors.at(-1)}`,
    enabled: remindersOptedIn && enabled,
    verified: reminderVerified,
    updatedAt: summary.dataUpdatedAt,
    paused: remindersOptedIn && !sessionInvalid && auth.apiSessionStatus === "loading",
    // Attention only returns active, approval-required requests without a valid approval.
    proposals: pending.map(p => ({ ...p, state: "pending", approvalRequired: true })),
  });
  const proposal = proposals.data?.proposals.find(p =>
    p.projectId === selected?.item.projectId && p.proposalId === selected.item.proposalId &&
    p.payloadHash === selected.item.payloadHash && p.policyDigest === selected.item.policyDigest &&
    p.policyVersion === selected.item.policyVersion && p.leaseId === selected.item.leaseId &&
    p.leaseExpiresAt === selected.item.leaseExpiresAt && p.state === "pending" &&
    p.approvalRequired && !p.approvalGranted && Date.parse(p.leaseExpiresAt) > Date.now());
  const reviewAllowed = enabled && selected?.owner === owner && !!proposal &&
    pending.some(p => p.id === selected?.item.id) &&
    !summary.isError && summary.data?.canApprove && !proposals.isError && proposals.data?.canApprove;
  async function decide(decision: "approve" | "deny") {
    if (!selected || !reviewAllowed || !proposal || selected.owner !== currentOwner.current ||
        selected !== activeReview.current) throw Error("review_changed");
    const snapshot = selected;
    try {
      const result = await send(options => decideGuardianGovernorProposal({
        projectId: snapshot.item.projectId, proposalId: proposal.proposalId, decision,
        expectedPayloadHash: proposal.payloadHash, expectedPolicyDigest: proposal.policyDigest,
      }, options));
      if (snapshot.owner !== currentOwner.current || snapshot !== activeReview.current) return;
      if (!result.ok || result.proposalId !== proposal.proposalId || result.decision !== decision ||
          !Number.isSafeInteger(result.receiptId) || result.receiptId <= 0) throw Error("receipt_unconfirmed");
      setNotice(`${decision === "approve" ? "Approval" : "Denial"} recorded. Primary receipt #${result.receiptId}. Approval is not execution.`);
      setSelected(null);
      await summary.refetch();
    } catch {
      if (snapshot.owner === currentOwner.current && snapshot === activeReview.current) {
        setNotice("Decision outcome is unconfirmed. Refresh proposal status and receipts before retrying.");
        setSelected(null);
        void summary.refetch();
        void proposals.refetch();
      }
      throw Error("decision_outcome_unconfirmed");
    }
  }
  if (auth.authSource !== "clerk" || !auth.isSignedIn) return null;
  return <section className="text-xs" aria-label="Human approval attention">
    <button type="button" onClick={() => { setExpansionOwner(owner); setExpanded(v => !v); }}
      aria-expanded={expanded} className="rounded border border-amber-400/40 px-3 py-1.5 font-mono text-amber-300">
      {pending.length ? `${summary.data?.canApprove ? "Needs your approval" : "Awaiting authorized approver"} (${pending.length}${summary.data?.nextCursor != null ? "+" : ""})` : "Approval attention"}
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
      <p>Across accessible projects · up to 20 requests per page · refreshes every 15 seconds while visible.</p>
      <label className="block">
        <input type="checkbox" checked={remindersOptedIn} disabled={!enabled}
          onChange={event => setReminderPreference({ owner, on: event.target.checked })} />
        {" "}Remind me before approval requests expire
      </label>
      <p>Optional, in-app only, for requests on the current page. Each lease can trigger one reminder in its final two minutes, only while this account can approve.</p>
      {remindersOptedIn && enabled && !reminderVerified && <p role="status">Reminders paused until current approval access and request status can be verified.</p>}
      {(summary.isError || (selected && proposals.isError)) && <p role="alert">Could not read project approvals. Check your API session and project access.</p>}
      <button type="button" disabled={!enabled || summary.isFetching} onClick={() => { setSelected(null); setCursors([0]); void summary.refetch(); }} className="underline">Refresh approval status</button>
      {!enabled && <p role="status">Connect your API session before reading or reviewing approvals.</p>}
      {enabled && summary.isPending && <p role="status">Loading approval requests…</p>}
      {enabled && summary.isSuccess && !pending.length && <p>No active request awaiting approval on this page.</p>}
      {pending.map(p => <div key={p.id} className="rounded border border-border p-2">
        <p className="font-medium">{p.projectName} · project {p.projectId}</p>
        <p className="font-medium">{p.action} · {p.toolId}</p>
        <p>Agent {p.agentId} · policy {p.policyVersion} · expires {new Date(p.leaseExpiresAt).toLocaleString()}</p>
        {summary.data?.canApprove
          ? <button type="button" disabled={!enabled} className="mt-2 underline" onClick={() => { setNotice(null); setSelected({ item: p, owner }); }}>Review proposed action</button>
          : <p>An authorized approver must sign in. This session does not grant approval rights.</p>}
      </div>)}
      <div className="flex gap-3">
        <button type="button" className="underline" disabled={cursors.length === 1 || summary.isFetching} onClick={() => { setSelected(null); setCursors(v => v.slice(0, -1)); }}>Previous page</button>
        <button type="button" className="underline" disabled={!enabled || summary.isError || summary.isFetching || summary.data?.nextCursor == null} onClick={() => {
          const nextCursor = summary.data?.nextCursor;
          if (nextCursor != null) { setSelected(null); setCursors(v => [...v, nextCursor]); }
        }}>Next page</button>
      </div>
      {selected && proposals.isPending && <p role="status">Loading this project's exact proposal for review…</p>}
      {selected && proposals.isSuccess && !reviewAllowed && <p role="status">Request or access changed. Close and refresh approval status before reviewing again.</p>}
      {notice && <p role="status">{notice}</p>}
    </div>}
    {reviewAllowed && selected && proposal && <ScopedActionDialog open onClose={() => setSelected(null)}
      bindingKey={`${owner}:${proposal.projectId}:${proposal.proposalId}:${proposal.payloadHash}:${proposal.policyDigest}:${proposal.leaseId}`}
      expiresAt={Date.parse(proposal.leaseExpiresAt)}
      title="Approve this exact proposed action?"
      description={`The current project policy requires human review. ${proposal.action} by ${proposal.agentId}. Approval allows only the policy-bound action; it is not a safety or compliance certification.`}
      onAllow={() => decide("approve")} onDeny={() => decide("deny")}
      details={{ Project: `${selected.item.projectName} (${proposal.projectId})`, Approver: auth.userEmail,
        Tool: proposal.toolId, Action: proposal.action,
        Scope: "This project and the reviewed payload only. Current adapters have no external I/O, native service or device authority.",
        Payload: JSON.stringify(proposal.payload, null, 2) ?? "Unavailable; close and refresh the request.",
        "Payload digest": proposal.payloadHash, "Policy digest": proposal.policyDigest,
        Policy: String(proposal.policyVersion), Lease: proposal.leaseId,
        "Request": proposal.proposalId, Expiry: proposal.leaseExpiresAt }} />}
  </section>;
}
