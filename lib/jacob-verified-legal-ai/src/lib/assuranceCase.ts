// ─── Client-side Assurance Case verification + export (Invention #12) ─────────
//
// Re-derives the assurance-case root entirely in the browser using the SAME
// pure, dependency-free SHA-256 the server uses, so the regulator never has to
// trust the server for the verdict: the browser recomputes each node digest from
// the node's content, folds them over a seed derived from the bound #11 bundle
// root, and checks the result equals the published case root. Editing any node —
// or pointing the case at a different evidence bundle — breaks the fold.
//
// The domain-separation prefixes travel in the case payload (nodePrefix /
// foldPrefix / seedPrefix) so the client can never drift from the server scheme.
//
// Exports are honest re-shapings of the SAME committed graph: a GSN view
// (goals/strategies/solutions + supportedBy/inContextOf edges) and a
// SACM-aligned view (Claim / ArgumentReasoning / ArtifactReference). Neither is
// a conformance-certified SACM/GSN document — they are notation-aligned views.

import { sha256hex } from "@workspace/verigate-contract";
import type { AssuranceCase, AssuranceNode } from "./api";

/** Reproduce the server's NUL-joined node preimage, byte-for-byte. */
function nodePreimage(n: AssuranceNode): string {
  return [
    n.id,
    n.gsnType,
    n.sacmType,
    n.status,
    n.evidenceHash ?? "-",
    n.confidence === null ? "-" : String(n.confidence),
    n.supportedBy.join(","),
    n.inContextOf.join(","),
    n.statement,
    n.basis,
  ].join("\u0000");
}

export function nodeDigestOf(nodePrefix: string, n: AssuranceNode): string {
  return sha256hex(`${nodePrefix}${nodePreimage(n)}`);
}

export function caseRootOf(
  ac: Pick<AssuranceCase, "nodePrefix" | "foldPrefix" | "seedPrefix" | "boundBundleRoot">,
  nodes: AssuranceNode[],
): string {
  let acc = sha256hex(`${ac.seedPrefix}${ac.boundBundleRoot}`);
  for (const n of nodes) {
    acc = sha256hex(`${ac.foldPrefix}${acc}${nodeDigestOf(ac.nodePrefix, n)}`);
  }
  return acc;
}

export interface VerifyResult {
  ok: boolean;
  /** First node whose stored digest does not match its content, if any. */
  badNodeId: string | null;
  /** True iff every node digest matches AND the fold reproduces the root. */
  rootMatches: boolean;
}

/**
 * Verify the whole case: every node's stored digest must match its content, and
 * the fold over those digests (seeded from the bound bundle root) must reproduce
 * the published root.
 */
export function verifyAssuranceCase(ac: AssuranceCase): VerifyResult {
  let badNodeId: string | null = null;
  for (const n of ac.nodes) {
    if (nodeDigestOf(ac.nodePrefix, n) !== n.digest) {
      badNodeId = n.id;
      break;
    }
  }
  const rootMatches = caseRootOf(ac, ac.nodes) === ac.root;
  return { ok: badNodeId === null && rootMatches, badNodeId, rootMatches };
}

// ── Exports (notation-aligned views over the committed graph) ─────────────────

export function exportGSN(ac: AssuranceCase): string {
  return JSON.stringify(
    {
      format: "GSN-aligned-json",
      note: "Goal Structuring Notation-aligned view. Notation alignment only — NOT a GSN Community Standard conformance certification.",
      caseRoot: ac.root,
      boundBundleRoot: ac.boundBundleRoot,
      calibratedConfidence: ac.calibratedConfidence,
      nodes: ac.nodes.map((n) => ({
        id: n.id,
        type: n.gsnType,
        statement: n.statement,
        status: n.status,
        basis: n.basis,
        evidenceHash: n.evidenceHash,
        confidence: n.confidence,
        supportedBy: n.supportedBy,
        inContextOf: n.inContextOf,
        digest: n.digest,
      })),
    },
    null,
    2,
  );
}

export function exportSACM(ac: AssuranceCase): string {
  return JSON.stringify(
    {
      format: "SACM-aligned-json",
      note: "OMG Structured Assurance Case Metamodel-aligned view. Notation alignment only — NOT an OMG SACM conformance certification.",
      caseRoot: ac.root,
      boundBundleRoot: ac.boundBundleRoot,
      assertedInferences: ac.nodes
        .filter((n) => n.supportedBy.length > 0)
        .map((n) => ({ source: n.id, targets: n.supportedBy })),
      assertedContexts: ac.nodes
        .filter((n) => n.inContextOf.length > 0)
        .map((n) => ({ source: n.id, targets: n.inContextOf })),
      assertions: ac.nodes.map((n) => ({
        id: n.id,
        sacmType: n.sacmType,
        gsnType: n.gsnType,
        content: n.statement,
        status: n.status,
        groundedIn: n.basis,
        artifactHash: n.evidenceHash,
        confidence: n.confidence,
        digest: n.digest,
      })),
    },
    null,
    2,
  );
}

export function downloadJson(filename: string, json: string): void {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
