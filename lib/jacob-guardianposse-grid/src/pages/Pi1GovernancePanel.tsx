import { effectiveSignedStatus, type SignedFleet, type SignedFleetNode } from "./signedFleet";
import type { SignedNodeIdentity } from "./PiFleetDashboard";

export interface Pi1GovernanceTrail {
  nodeId: string | null;
  assignment: {
    confirmed: boolean;
    nodeId: string;
    keyId: string;
    operatorLabel: string;
    assignedBy: string;
    assignedAt: string;
    assignmentDigest: string;
  } | null;
  policyEvaluation: {
    status: string;
    mode: string;
    source: string;
    receiptHash: string;
    updatedAt: string;
  } | null;
  governanceDecision: {
    status: string;
    targetId: string;
    action: string;
    mode: string;
    reason: string;
    receiptHash: string;
    decidedAt: string;
  } | null;
  humanReview: {
    status: string;
    reviewer: string;
    reason: string;
    reviewedAt: string;
    receiptHash: string;
  } | null;
  actionOutcome: {
    status: string;
    latestEpochSeq: number;
    reportedMode: string | null;
    policyReceiptHashAcked: string | null;
    nucleusCompressed: boolean;
    receiptHash: string | null;
    verifiedAt: string | null;
  } | null;
}

interface Props {
  fleet: SignedFleet | undefined;
  identities: SignedNodeIdentity[];
  loading: boolean;
  error: Error | null;
  identityError: Error | null;
  trail?: Pi1GovernanceTrail | null;
}

export function pi1GovernanceNodes(
  fleet: SignedFleet | undefined,
  identities: SignedNodeIdentity[],
): SignedFleetNode[] {
  if (!fleet) return [];
  const sovereignIds = new Set(identities.filter(identity => identity.role === "sovereign").map(identity => identity.nodeId));
  return fleet.nodes.filter(node => {
    const nodeId = node.nodeId.toLowerCase();
    // Naming conventions are not signed role evidence.
    if (node.role === "pentest" || /pi[-_]?2\b|pentest/.test(nodeId)) return false;
    return node.role === "sovereign" || (node.role === null && sovereignIds.has(node.nodeId));
  });
}

function ageLabel(timestamp: string | null): string {
  if (!timestamp) return "Unavailable";
  const ageMs = Date.now() - Date.parse(timestamp);
  if (!Number.isFinite(ageMs) || ageMs < 0) return "Unknown";
  const minutes = Math.floor(ageMs / 60_000);
  return minutes < 1 ? "Less than 1 minute ago" : `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
}

function Stage({ title, value, detail }: { title: string; value: string; detail?: string }) {
  return (
    <li className="rounded-lg border border-border/30 bg-background/40 p-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{title}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
      {detail && <div className="mt-1 break-all text-[11px] text-muted-foreground">{detail}</div>}
    </li>
  );
}

function GovernanceStages({ trail }: { trail?: Pi1GovernanceTrail | null }) {
  const pol = trail?.policyEvaluation ?? null;
  const dec = trail?.governanceDecision ?? null;
  const rev = trail?.humanReview ?? null;
  const out = trail?.actionOutcome ?? null;
  return (
    <>
      <Stage
        title="Governance decision"
        value={dec ? `${dec.action} · mode ${dec.mode.toUpperCase()}` : "Unavailable"}
        detail={dec ? `Target ${dec.targetId} · ${dec.reason || "Operator decision recorded"} · SHA-256 ${dec.receiptHash.slice(0, 16)}…` : "No decision record is exposed by this telemetry API."}
      />
      <Stage
        title="Policy evaluation"
        value={pol ? `Active · ${pol.mode.toUpperCase()} (${pol.source})` : "Unavailable"}
        detail={pol ? `Updated ${pol.updatedAt} · SHA-256 ${pol.receiptHash.slice(0, 16)}…` : "No policy evaluation record is exposed by this telemetry API."}
      />
      <Stage
        title="Human review"
        value={rev ? `Attested by ${rev.reviewer}` : "Unavailable"}
        detail={rev ? `${rev.reason || "Operator review recorded"} · ${rev.reviewedAt}` : "No human approval record is exposed by this telemetry API."}
      />
      <Stage
        title="Action / outcome"
        value={out ? (out.status === "converged" ? `Converged · Pi 1 confirmed ${out.reportedMode?.toUpperCase()}` : out.status === "pending_convergence" ? `Pending · Pi 1 reported ${out.reportedMode?.toUpperCase()}` : "Receipt observed · no mode ack yet") : "Unavailable"}
        detail={out ? `Epoch ${out.latestEpochSeq} · Nucleus NC2 ${out.nucleusCompressed ? "active" : "inactive"}${out.receiptHash ? ` · SHA-256 ${out.receiptHash.slice(0, 16)}…` : ""}` : "No governed action or outcome record is exposed by this telemetry API."}
      />
    </>
  );
}

export function Pi1GovernancePanel({ fleet, identities, loading, error, identityError, trail }: Props) {
  const nodes = pi1GovernanceNodes(fleet, identities);
  const unavailableReason = error?.message ?? identityError?.message;
  const operatorAssigned = trail?.assignment?.confirmed === true;

  return (
    <section aria-labelledby="pi1-governance-title" className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.035] p-5">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 id="pi1-governance-title" className="text-base font-bold">Sovereign Pi telemetry evidence trail</h2>
        <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase ${operatorAssigned ? "border-emerald-500/35 text-emerald-300" : "border-cyan-500/30 text-cyan-300"}`}>
          {operatorAssigned ? `Operator-bound Pi 1 · ${trail?.assignment?.operatorLabel}` : "Pi 1 assignment unconfirmed"}
        </span>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Owner-scoped signed sovereign-role telemetry shows receipt delivery through this dashboard. The role is reported by the signed device, not an operator-bound Pi 1 assignment. It does not establish a governance decision or full end-to-end verification.
      </p>

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">Loading owner-scoped signed evidence…</p>
      ) : unavailableReason ? (
        <p role="alert" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-200">
          Signed Pi 1 evidence unavailable; no receipt, identity, or chain conclusion can be made. {unavailableReason}
        </p>
      ) : nodes.length === 0 ? (
        <p className="mb-4 rounded-lg border border-border/30 p-3 text-sm text-muted-foreground">
           No sovereign-role signed identity or receipt is present in the owner-scoped response. Pentest-role records are excluded. A node name alone cannot identify Pi 1.
        </p>
      ) : null}

      {unavailableReason ? (
        <ol className="grid gap-2 sm:grid-cols-2">
          <Stage title="1 · Pi signed receipt" value="Unavailable · API read failed" />
          <Stage title="2 · Hub acceptance" value="Unavailable · API read failed" />
          <Stage title="Receipt freshness" value="Unknown" />
          <Stage title="Verified identity" value="Unavailable · API read failed" />
          <Stage title="Receipt chain" value="Unavailable · API read failed" />
          <Stage title="3 · Dashboard visibility" value="Unavailable · API read failed" />
          <GovernanceStages trail={null} />
        </ol>
      ) : nodes.length === 0 ? (
        <ol className="grid gap-2 sm:grid-cols-2">
          <Stage title="1 · Pi signed receipt" value="Unavailable · no verified sovereign-role receipt" />
          <Stage title="2 · Hub acceptance" value="Unavailable" />
          <Stage title="Receipt freshness" value="Unknown" />
          <Stage title="Verified identity" value="Unavailable" />
          <Stage title="Receipt chain" value="Unavailable" />
          <Stage title="3 · Dashboard visibility" value="No receipt visible" />
          <GovernanceStages trail={trail} />
        </ol>
      ) : (
      <div className="space-y-4">
        {nodes.map(node => {
          const hasReceipt = Boolean(node.receiptHash && node.lastVerifiedAt && node.keyId);
          const freshness = fleet && hasReceipt
            ? effectiveSignedStatus(node, fleet.freshnessSeconds, Date.now(), fleet.capturedAt)
            : node.status;
          const fresh = freshness === "online";
           const identityVerified = hasReceipt && identities.some(identity =>
             identity.nodeId === node.nodeId && identity.role === "sovereign");
          const hashDetail = node.receiptHash ? `SHA-256 ${node.receiptHash}` : undefined;
          return (
            <article key={node.nodeId} data-testid="pi1-governance-node" className="rounded-xl border border-border/25 bg-card/20 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <code className="break-all text-xs text-cyan-200">{node.nodeId}</code>
                <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${fresh ? "border-emerald-500/30 text-emerald-300" : "border-amber-500/30 text-amber-300"}`}>
                  {fresh ? "Fresh receipt" : hasReceipt ? "Stale receipt" : "No signed receipt"}
                </span>
              </div>
              <ol className="grid gap-2 sm:grid-cols-2">
                <Stage
                  title="1 · Pi signed receipt"
                  value={hasReceipt ? "Present · Ed25519 verified by Hub" : "Unavailable · no verified receipt"}
                  detail={hasReceipt ? `Sequence ${node.epochSeq ?? "unavailable"} · ${hashDetail}` : "No signed receipt evidence is available."}
                />
                <Stage
                  title="2 · Hub acceptance"
                  value={hasReceipt ? "Accepted by Hub" : "Unavailable"}
                  detail={hasReceipt
                    ? `Received ${ageLabel(node.lastReceivedAt)} · issued ${node.lastIssuedAt ? new Date(node.lastIssuedAt).toISOString() : "time unavailable"}`
                    : "No Hub-accepted signed receipt is available."}
                />
                <Stage
                  title="Receipt freshness"
                  value={hasReceipt ? (fresh ? "Fresh" : "Stale / not currently online") : "Unavailable"}
                  detail={hasReceipt && node.lastVerifiedAt ? `Verified ${ageLabel(node.lastVerifiedAt)} · limit ${fleet?.freshnessSeconds ?? "unknown"} seconds` : undefined}
                />
                <Stage
                  title="Verified identity"
                   value={identityVerified ? "Enrolled key · device-reported sovereign role" : "Unavailable"}
                   detail={identityVerified ? `Hub-reported receipt key ID ${node.keyId} · Pi 1 assignment not operator-verified` : "No matching sovereign-role record and verified receipt."}
                />
                <Stage
                  title="Receipt chain"
                  value={hasReceipt ? "Hub-accepted verified chain receipt" : "Unavailable"}
                  detail={hasReceipt ? "The Hub accepted this receipt only after signature, sequence, and previous-hash checks. Full chain history is not shown here." : "No chain-verifiable receipt is available."}
                />
                <Stage
                  title="3 · Dashboard visibility"
                  value={hasReceipt ? "Visible in this owner-scoped dashboard" : "No receipt visible"}
                  detail={fleet?.capturedAt ? `API snapshot ${new Date(fleet.capturedAt).toISOString()}` : undefined}
                />
                <GovernanceStages trail={trail} />
              </ol>
            </article>
          );
        })}
      </div>
      )}
      <p className="mt-3 text-[10px] text-muted-foreground">
        Evidence is limited to the API response. A Hub-accepted receipt is not proof of a policy decision, human approval, or completed action.
      </p>
    </section>
  );
}