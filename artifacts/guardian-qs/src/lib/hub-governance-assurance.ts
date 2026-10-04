import {
  canonicalGovernance, parseGovernanceEvidence, verifyGovernanceChain,
} from "./hub-governance-telemetry";

export async function checkGovernanceSnapshot(
  raw: unknown,
  scope: { projectId: number; localOwnerId?: string; checkedAt?: string },
) {
  const evidence = parseGovernanceEvidence(raw, scope.projectId, scope.localOwnerId);
  const chain = await verifyGovernanceChain(evidence);
  let evidenceSha256: string | null = null;
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalGovernance(raw)));
    evidenceSha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  const assurance = {
    format: "gp.hub.governance-assurance.v1" as const,
    identityDomain: scope.localOwnerId ? "platform" as const : "clerk" as const,
    projectId: scope.projectId,
    checkedAt: scope.checkedAt ?? new Date().toISOString(),
    status: !evidenceSha256 || chain.status === "unavailable" ? "unavailable" as const :
      chain.status === "invalid" ? "invalid" as const :
        chain.status === "empty" ? "empty" as const : "consistent" as const,
    evidenceSha256,
    chainStatus: chain.status,
    receiptsChecked: chain.checked,
    automaticActions: ["server-authorized-evidence-read", "schema-and-scope-verification", "sha256", "chain-verification"],
    systemChanges: "human-approval-required" as const,
    coverage: scope.localOwnerId ? "local-project-registration-only" as const : "governor-v1-evidence-only" as const,
    signature: "NOT_PROVIDED" as const,
    nativeAcceptance: "NOT_VERIFIED" as const,
    disclaimer: "Authenticated snapshot and unkeyed hash consistency only; not signing, enforcement, certification or all-application coverage.",
  };
  return { evidence, chain, assurance };
}