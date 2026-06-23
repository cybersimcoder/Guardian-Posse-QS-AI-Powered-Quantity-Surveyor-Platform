// ─── Client-side Verifiable Compliance Bundle verification (Invention #11) ────
//
// Re-derives a selective-disclosure inclusion proof entirely in the browser,
// using the SAME pure, dependency-free SHA-256 the server uses. The server never
// has to be trusted for the verdict: the regulator's browser recomputes the leaf
// hash from the disclosed (label, value), folds it up through the supplied proof
// siblings, and checks the result equals the committed root.
//
// Domain-separation prefixes travel in the bundle payload (leafPrefix/nodePrefix)
// so the client can never drift from the server's scheme. Tampering with a
// disclosed leaf value changes its leaf hash and the fold no longer reaches the
// root — which is exactly what the tamper toggle in the demo shows.

import { sha256hex } from "@workspace/verigate-contract";
import type { DisclosureProof, VerifiableBundle } from "./api";

export function leafHashOf(leafPrefix: string, label: string, value: string): string {
  return sha256hex(`${leafPrefix}${label}\u0000${value}`);
}

export function nodeHashOf(nodePrefix: string, left: string, right: string): string {
  return sha256hex(`${nodePrefix}${left}${right}`);
}

/**
 * Verify a single disclosed leaf against the bundle root. Recomputes the leaf
 * hash from (label, value) — so a tampered `value` is caught here — then folds
 * the proof siblings and compares to `root`.
 */
export function verifyDisclosure(
  bundle: Pick<VerifiableBundle, "leafPrefix" | "nodePrefix" | "root">,
  disclosure: DisclosureProof,
): boolean {
  const recomputed = leafHashOf(bundle.leafPrefix, disclosure.label, disclosure.value);
  if (recomputed !== disclosure.leafHash) return false;
  let acc = recomputed;
  for (const step of disclosure.proof) {
    acc =
      step.position === "left"
        ? nodeHashOf(bundle.nodePrefix, step.hash, acc)
        : nodeHashOf(bundle.nodePrefix, acc, step.hash);
  }
  return acc === bundle.root;
}
