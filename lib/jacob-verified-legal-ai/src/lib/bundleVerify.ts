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
// The file-intake detectors (what KIND of file an auditor dropped, plus the
// single-bundle / audit-pack contract gates) are authored ONCE in the canonical,
// dependency-free module below. The standalone offline verifiers inline that same
// block via codegen; this bundled in-app lib imports it directly and re-exports it
// so every existing import site keeps working. Edit bundleIntake.shared.js, then
// re-run `pnpm --filter @workspace/api-server run gen:verifier-assets`.
import {
  isAuditPack,
  isBareBundle,
  singleEnvelopeContractError,
  packEnvelopeContractError,
} from "./bundleIntake.shared.js";

export { isAuditPack, isBareBundle, singleEnvelopeContractError, packEnvelopeContractError };

// Cross-run transparency-chain scheme. These mirror the server's CHAIN_PREFIX /
// GENESIS sentinel (see api-server/src/services/legalVerifyBundle.ts). They are
// part of the published commitment scheme, so they also travel inside the
// downloadable bundle envelope (see bundleExport.ts) — an offline verifier never
// has to hardcode them.
export const CHAIN_PREFIX = "VCB-CHAIN-v1\u0000";
export const CHAIN_GENESIS = "GENESIS";

export function leafHashOf(leafPrefix: string, label: string, value: string): string {
  return sha256hex(`${leafPrefix}${label}\u0000${value}`);
}

export function nodeHashOf(nodePrefix: string, left: string, right: string): string {
  return sha256hex(`${nodePrefix}${left}${right}`);
}

export function chainHeadOf(
  chainPrefix: string,
  genesis: string,
  prevRoot: string | null,
  root: string,
): string {
  return sha256hex(`${chainPrefix}${prevRoot ?? genesis}\u0000${root}`);
}

/**
 * Rebuild the Merkle root from an ordered list of leaf hashes using the SAME
 * promote-odd scheme as the server (a lone node is promoted unchanged, never
 * duplicated — avoids the CVE-2012-2459 ambiguity).
 */
export function merkleRootOf(nodePrefix: string, leafHashes: string[]): string {
  if (leafHashes.length === 0) return sha256hex(`${nodePrefix}EMPTY`);
  let cur = leafHashes;
  while (cur.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < cur.length; i += 2) {
      if (i + 1 < cur.length) next.push(nodeHashOf(nodePrefix, cur[i], cur[i + 1]));
      else next.push(cur[i]);
    }
    cur = next;
  }
  return cur[0];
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

export interface BundleCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface BundleVerifyReport {
  ok: boolean;
  checks: BundleCheck[];
}

/**
 * Full offline verification of a bundle with no server calls. Recomputes every
 * leaf hash from its (label, value), rebuilds the Merkle root, re-folds each
 * selective-disclosure proof, and re-derives the cross-run chained head. The
 * same routine powers the in-app panel and the standalone verifier.
 */
export function verifyBundle(
  bundle: VerifiableBundle,
  chain?: { chainPrefix: string; genesis: string },
): BundleVerifyReport {
  const checks: BundleCheck[] = [];

  // 1. Every leaf hash recomputes from its (label, value).
  const recomputedHashes = bundle.leaves.map((l) =>
    leafHashOf(bundle.leafPrefix, l.label, l.value),
  );
  const leafMismatches = bundle.leaves.filter(
    (l, i) => recomputedHashes[i] !== l.leafHash,
  );
  checks.push({
    id: "leaves",
    label: "Leaf hashes recompute",
    ok: leafMismatches.length === 0,
    detail:
      leafMismatches.length === 0
        ? `All ${bundle.leaves.length} leaf hashes match their (label, value).`
        : `Mismatch on: ${leafMismatches.map((l) => l.label).join(", ")}.`,
  });

  // 2. Rebuilding the Merkle root from the leaf hashes equals the published root.
  const rebuiltRoot = merkleRootOf(bundle.nodePrefix, bundle.leaves.map((l) => l.leafHash));
  checks.push({
    id: "root",
    label: "Merkle root rebuilds",
    ok: rebuiltRoot === bundle.root,
    detail:
      rebuiltRoot === bundle.root
        ? "Rebuilt root equals the published root."
        : "Rebuilt root does not match the published root.",
  });

  // 3. Each selective-disclosure proof folds to the root.
  const badProofs = bundle.disclosure.filter((d) => !verifyDisclosure(bundle, d));
  checks.push({
    id: "disclosure",
    label: "Disclosure proofs fold to root",
    ok: badProofs.length === 0,
    detail:
      bundle.disclosure.length === 0
        ? "No selective-disclosure proofs in this bundle."
        : badProofs.length === 0
          ? `All ${bundle.disclosure.length} disclosed leaves fold to the root.`
          : `Failed: ${badProofs.map((d) => d.label).join(", ")}.`,
  });

  // 4. Cross-run chained head re-derives (only when the chain scheme is known).
  if (chain) {
    const rederived = chainHeadOf(chain.chainPrefix, chain.genesis, bundle.prevRoot, bundle.root);
    checks.push({
      id: "chain",
      label: "Chained head re-derives",
      ok: rederived === bundle.chainedHead,
      detail:
        rederived === bundle.chainedHead
          ? bundle.prevRoot
            ? "Chained head binds this root to the previous run's root."
            : "Chained head binds this genesis root."
          : "Chained head does not re-derive from prevRoot + root.",
    });
  }

  return { ok: checks.every((c) => c.ok), checks };
}

/** One run inside a multi-run audit pack export. */
export interface AuditPackRun {
  runId?: string | null;
  source?: string | null;
  bundle: VerifiableBundle;
}

/** A multi-run audit pack: an ordered (genesis→head) list of run bundles. */
export interface AuditPack {
  scheme?: { chainPrefix: string; genesis: string };
  runs: AuditPackRun[];
}

// isAuditPack is imported from ./bundleIntake.shared.js and re-exported above.

/**
 * A payload looks like a SINGLE-bundle download (`{ format?, scheme?, bundle }`)
 * rather than a multi-run audit pack: an object that carries a `bundle` object
 * and no `runs` array. It is a VALID export, just the wrong shape for the
 * audit-pack panel — recognizing it lets the panel give a precise "this is a
 * single bundle, not an audit pack" message instead of the misleading generic
 * "missing the `runs` array" refusal.
 */
export function isSingleBundleEnvelope(payload: unknown): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const p = payload as { runs?: unknown; bundle?: unknown };
  if (Array.isArray(p.runs)) return false;
  return !!p.bundle && typeof p.bundle === "object" && !Array.isArray(p.bundle);
}

// isBareBundle, singleEnvelopeContractError, and packEnvelopeContractError are
// imported from the canonical ./bundleIntake.shared.js and re-exported above — the
// SAME source the standalone verifiers inline, so the three can no longer drift.

export interface AuditPackRunReport {
  runId: string | null;
  source: string | null;
  report: BundleVerifyReport;
}

export interface ChainLinkCheck {
  index: number;
  ok: boolean;
  detail: string;
}

export interface AuditPackVerifyReport {
  ok: boolean;
  runReports: AuditPackRunReport[];
  linkChecks: ChainLinkCheck[];
  contiguous: boolean;
}

/**
 * Full offline verification of a multi-run audit pack: every run's bundle
 * verifies on its own (leaves, root, disclosure, chained head), AND the run
 * sequence chain-walks contiguously — run[i].prevRoot === run[i-1].root, and the
 * genesis run carries a null prevRoot. Contiguity gaps (a deleted, inserted, or
 * reordered run) are surfaced per-step rather than hidden. Mirrors the standalone
 * verifiers (verify-bundle.html / scripts/verify-bundle.mjs).
 */
export function verifyAuditPack(pack: AuditPack): AuditPackVerifyReport {
  const chain = pack.scheme
    ? { chainPrefix: pack.scheme.chainPrefix, genesis: pack.scheme.genesis }
    : { chainPrefix: CHAIN_PREFIX, genesis: CHAIN_GENESIS };
  const runs = pack.runs ?? [];

  const runReports: AuditPackRunReport[] = runs.map((r) => ({
    runId: r.runId ?? null,
    source: r.source ?? null,
    report: verifyBundle(r.bundle, chain),
  }));

  const linkChecks: ChainLinkCheck[] = runs.map((r, i) => {
    const cur = r.bundle;
    if (i === 0) {
      const ok = (cur.prevRoot ?? null) === null;
      return {
        index: i,
        ok,
        detail: ok ? "Genesis run has no previous root." : "First run is not a genesis run (prevRoot is set).",
      };
    }
    const prev = runs[i - 1].bundle;
    const ok = (cur.prevRoot ?? null) === prev.root;
    return {
      index: i,
      ok,
      detail: ok
        ? "prevRoot matches the previous run's root."
        : "prevRoot does not match the previous run's root — sequence is not contiguous.",
    };
  });

  const allBundlesOk = runReports.every((r) => r.report.ok);
  const contiguous = linkChecks.every((c) => c.ok);
  return { ok: allBundlesOk && contiguous, runReports, linkChecks, contiguous };
}
