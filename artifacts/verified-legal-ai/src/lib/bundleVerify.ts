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

/**
 * A payload is a multi-run AUDIT PACK when it is an object carrying an array of
 * `runs`. Mirrors isAuditPack in public/verify-bundle.html so the in-app panel
 * routes a dropped file the SAME way the standalone verifier does: a pack goes
 * to the pack contract gate; anything else is a single bundle (or simply not a
 * recognizable export).
 */
export function isAuditPack(payload: unknown): boolean {
  return (
    !!payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    Array.isArray((payload as { runs?: unknown }).runs)
  );
}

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

/**
 * A payload is a BARE bundle (`{ root, leaves, leafPrefix, nodePrefix, … }`)
 * dropped in WITHOUT the `{ scheme, bundle }` export wrapper — exactly the shape
 * the standalone verifier accepts through verify()'s `payload.bundle ?? payload`
 * fallback (public/verify-bundle.html). It is an object that is neither a
 * multi-run pack (no `runs`) nor a wrapped single-bundle envelope (no `bundle`),
 * yet carries its own root and a non-empty `leaves` array — the minimum verify()
 * requires (it throws on a missing root or empty leaves). Recognizing it lets the
 * in-app panel verify the SAME bare files the standalone tool does instead of
 * misrouting them to the audit-pack gate and refusing with "missing the `runs`
 * array".
 */
export function isBareBundle(payload: unknown): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const p = payload as { runs?: unknown; bundle?: unknown; root?: unknown; leaves?: unknown };
  if (Array.isArray(p.runs)) return false;
  if (p.bundle && typeof p.bundle === "object" && !Array.isArray(p.bundle)) return false;
  return !!p.root && Array.isArray(p.leaves) && p.leaves.length > 0;
}

/**
 * Contract gate for a SINGLE-bundle download (`{ scheme, bundle, … }`), applied
 * BEFORE verifyBundle() runs so a structurally broken single-bundle file is
 * refused rather than leaning on verifyBundle()'s implicit defaults (or a
 * missing chain scheme) and quietly passing for the wrong reason. Mirrors the
 * static verifiers' singleEnvelopeContractError (public/verify-bundle.html and
 * scripts/verify-bundle.mjs) — same checks, same strings — so the in-app
 * verifier reaches the SAME accept/reject verdict on a damaged single bundle.
 * Returns a clear reason string when the envelope is unfit to verify, or null
 * when it is well-formed.
 */
export function singleEnvelopeContractError(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Not a recognizable single-bundle download: expected a JSON object envelope ({ scheme, bundle, … }).";
  }
  const p = payload as { bundle?: unknown; scheme?: unknown };
  if (!p.bundle || typeof p.bundle !== "object" || Array.isArray(p.bundle)) {
    return "Not a recognizable single-bundle download: missing the `bundle` object.";
  }
  const scheme = p.scheme;
  if (!scheme || typeof scheme !== "object" || Array.isArray(scheme)) {
    return (
      "Refusing to verify: this download is missing its commitment `scheme` block. " +
      "Without it the chain prefix and genesis sentinel can only be guessed from hardcoded " +
      "defaults, which would mask scheme drift. Re-download the bundle."
    );
  }
  const s = scheme as { chainPrefix?: unknown; genesis?: unknown };
  if (typeof s.chainPrefix !== "string" || typeof s.genesis !== "string") {
    return (
      "Refusing to verify: this download's `scheme` block is incomplete (missing chainPrefix " +
      "and/or genesis). Re-download the bundle."
    );
  }
  return null;
}

/**
 * Contract gate for a multi-run AUDIT PACK download (`{ scheme, runs: [...] }`).
 * A damaged pack — a non-object payload, a missing/non-array `runs` list, an
 * EMPTY `runs` list (which would otherwise verify VACUOUSLY: "every run verified"
 * over zero runs proves nothing), or a missing/incomplete commitment `scheme` —
 * is rejected here BEFORE verifyAuditPack() runs, so a structurally broken pack
 * can never lean on the hardcoded scheme fallback or an empty-set pass and
 * quietly succeed for the wrong reason. Returns a clear reason string when the
 * pack is unfit to verify, or null when it is well-formed. Mirrors the static
 * verifiers' packEnvelopeContractError (scripts/verify-bundle.mjs and
 * public/verify-bundle.html) — same checks, same strings — so the in-app
 * verifier reaches the SAME accept/reject verdict on a damaged pack.
 */
export function packEnvelopeContractError(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Not a recognizable audit-pack download: expected a JSON object envelope ({ scheme, runs: […] }).";
  }
  const p = payload as { runs?: unknown; scheme?: unknown };
  if (!Array.isArray(p.runs)) {
    return "Not a recognizable audit-pack download: missing the `runs` array.";
  }
  if (p.runs.length === 0) {
    return (
      "Refusing to verify: this audit pack contains no runs. An empty pack would " +
      'vacuously "pass" (every run verified, over zero runs), which proves nothing. ' +
      "Re-download the pack."
    );
  }
  const scheme = p.scheme;
  if (!scheme || typeof scheme !== "object" || Array.isArray(scheme)) {
    return (
      "Refusing to verify: this audit pack is missing its commitment `scheme` block. " +
      "Without it the chain prefix and genesis sentinel can only be guessed from hardcoded " +
      "defaults, which would mask scheme drift. Re-download the pack."
    );
  }
  const s = scheme as { chainPrefix?: unknown; genesis?: unknown };
  if (typeof s.chainPrefix !== "string" || typeof s.genesis !== "string") {
    return (
      "Refusing to verify: this audit pack's `scheme` block is incomplete (missing chainPrefix " +
      "and/or genesis). Re-download the pack."
    );
  }
  return null;
}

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
