// ─── Verified Legal AI — Verifiable Compliance Bundle (Invention #11) ─────────
//
// Ties the six independent per-run compliance artifacts into ONE cryptographic
// object so a firm can (a) prove nothing was altered after the fact, (b) disclose
// a subset to a regulator without revealing privileged content, and (c) prove the
// whole sequence of runs over time was not reordered or deleted.
//
//   1. Merkle COMMITMENT — a single root over six domain-separated, labeled
//      leaves: input hash, output hash, grounding hash, LCRA chain head,
//      confidence certificate, regulatory-evidence map. Change any artifact and
//      the root changes.
//   2. SELECTIVE DISCLOSURE — a Merkle inclusion proof reveals the confidence
//      certificate + regulatory map (with their sibling HASHES only) so a
//      regulator can verify those two leaves against the root WITHOUT seeing the
//      privileged question / answer / corpus-grounding leaves.
//   3. CROSS-RUN TRANSPARENCY CHAIN — each run's root chains to the prior run's
//      root, so inserting, deleting, or reordering whole runs is detectable.
//
// HONESTY (non-negotiable):
//   • Merkle trees and hash chains are CLASSICAL primitives. The novelty here is
//     strictly the COMBINATION — binding a formally-proved confidence certificate
//     (#08/#09) + citation round-trip attestation (#07) + regulatory-control
//     mapping into one selectively-disclosable, cross-run-chained governance
//     object. We never claim the primitives themselves are novel.
//   • Concurrent runs are SERIALIZED at the chain head: recordRun binds each
//     run's prevRoot under a Postgres advisory lock, so the persisted chain is
//     globally append-only (linear) and cannot fork even under simultaneous
//     writers. It remains tamper-EVIDENT, not tamper-proof — it is only as strong
//     as the underlying store's WORM properties. It detects alteration; it does
//     not prevent a store owner with write access from rewriting history.
//   • Binding rests on SHA-256 collision-resistance (the explicit hypothesis of
//     the Isabelle/HOL proof in formal/LegalVerify/Compliance_Bundle_Properties.thy).
//
// Formal proofs: formal/LegalVerify/Compliance_Bundle_Properties.thy (Invention #11)
// Public marker: Patent application filed 2026-07-07. Live production: bundle on every VerificationResult.

import { sha256, canonicalJson } from "./legalVerifyLedger.js";
import { createZip } from "./zipArchive.js";
import {
  VERIFY_BUNDLE_HTML,
  VERIFY_BUNDLE_MJS,
  VERIFY_BUNDLE_HTML_SHA256,
  VERIFY_BUNDLE_MJS_SHA256,
} from "./legalVerifyVerifierAssets.generated.js";
import {
  VERIFIER_HASHES_KEY_ID,
  VERIFIER_HASHES_SIGNATURE_B64,
  VERIFIER_HASHES_PUBLIC_KEY_PEM,
} from "./legalVerifyVerifierSignature.generated.js";
import { buildVerifierHashesSigningMessage } from "./legalVerifyVerifierSigning.js";

export const BUNDLE_VERSION = "vcb-1";

// Domain-separation prefixes. The NUL byte keeps a leaf preimage from ever
// colliding with a node preimage (second-preimage hardening). Node children are
// fixed-length 64-hex strings, so their concatenation is unambiguous.
export const LEAF_PREFIX = "VCB-LEAF-v1\u0000";
export const NODE_PREFIX = "VCB-NODE-v1\u0000";
export const CHAIN_PREFIX = "VCB-CHAIN-v1\u0000";

export type BundleLeafLabel =
  | "input"
  | "output"
  | "grounding"
  | "lcra-head"
  | "confidence-cert"
  | "regulatory-map";

// Canonical leaf ORDER. The tree is built in exactly this order; changing it is
// a breaking change to the commitment scheme.
export const LEAF_ORDER: BundleLeafLabel[] = [
  "input",
  "output",
  "grounding",
  "lcra-head",
  "confidence-cert",
  "regulatory-map",
];

// Which leaves are safe to disclose to a third party without revealing
// privileged matter content. The selective-disclosure demo reveals exactly
// these; the rest stay hidden (their leaf HASHES still appear as proof siblings,
// but those are already one-way hashes, never plaintext).
const DISCLOSABLE: BundleLeafLabel[] = ["confidence-cert", "regulatory-map"];

export interface BundleLeaf {
  label: BundleLeafLabel;
  /** The leaf VALUE — always a hash/tag, never plaintext content. */
  value: string;
  /** Domain-separated hash of (label, value): the Merkle leaf node. */
  leafHash: string;
  /** True iff this leaf may be disclosed without revealing privileged content. */
  disclosable: boolean;
}

export interface InclusionStep {
  hash: string;
  position: "left" | "right";
}

export interface DisclosureProof {
  label: BundleLeafLabel;
  value: string;
  leafHash: string;
  proof: InclusionStep[];
}

export interface VerifiableBundle {
  version: string;
  leafPrefix: string;
  nodePrefix: string;
  /** Merkle root over all six leaves in LEAF_ORDER. */
  root: string;
  leaves: BundleLeaf[];
  /** Root of the immediately preceding run, or null for the genesis run. */
  prevRoot: string | null;
  /** sha256(CHAIN_PREFIX || (prevRoot ?? GENESIS) || root) — the chained head. */
  chainedHead: string;
  /**
   * Pre-computed selective-disclosure proofs for the disclosable leaves
   * (confidence certificate + regulatory map). Each verifies against `root`
   * using only sibling hashes — the privileged leaves are never revealed.
   */
  disclosure: DisclosureProof[];
}

// ── Hashing primitives (domain-separated) ─────────────────────────────────────

export function leafHashOf(label: BundleLeafLabel, value: string): string {
  return sha256(`${LEAF_PREFIX}${label}\u0000${value}`);
}

export function nodeHashOf(left: string, right: string): string {
  return sha256(`${NODE_PREFIX}${left}${right}`);
}

export function chainHeadOf(prevRoot: string | null, root: string): string {
  return sha256(`${CHAIN_PREFIX}${prevRoot ?? "GENESIS"}\u0000${root}`);
}

// ── Merkle tree (promote-odd, no duplication) ─────────────────────────────────
// When a level has an odd count, the lone node is PROMOTED unchanged to the next
// level rather than duplicated. Duplication (Bitcoin-style) admits the classic
// CVE-2012-2459 ambiguity; promotion does not.

function buildLevels(leafHashes: string[]): string[][] {
  if (leafHashes.length === 0) return [[sha256(`${NODE_PREFIX}EMPTY`)]];
  const levels: string[][] = [leafHashes];
  let cur = leafHashes;
  while (cur.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < cur.length; i += 2) {
      if (i + 1 < cur.length) next.push(nodeHashOf(cur[i], cur[i + 1]));
      else next.push(cur[i]); // promote the lone node
    }
    levels.push(next);
    cur = next;
  }
  return levels;
}

export function merkleRoot(leafHashes: string[]): string {
  const levels = buildLevels(leafHashes);
  return levels[levels.length - 1][0];
}

export function inclusionProof(leafHashes: string[], index: number): InclusionStep[] {
  const levels = buildLevels(leafHashes);
  const proof: InclusionStep[] = [];
  let idx = index;
  for (let level = 0; level < levels.length - 1; level++) {
    const nodes = levels[level];
    const isRight = idx % 2 === 1;
    const sibIdx = isRight ? idx - 1 : idx + 1;
    if (sibIdx < nodes.length) {
      proof.push({ hash: nodes[sibIdx], position: isRight ? "left" : "right" });
    }
    // No sibling ⟹ this node was promoted; the fold simply skips this level.
    idx = Math.floor(idx / 2);
  }
  return proof;
}

/** Fold a leaf hash up through its proof and compare to the expected root. */
export function verifyInclusion(leafHash: string, proof: InclusionStep[], root: string): boolean {
  let acc = leafHash;
  for (const step of proof) {
    acc = step.position === "left" ? nodeHashOf(step.hash, acc) : nodeHashOf(acc, step.hash);
  }
  return acc === root;
}

// ── Bundle construction ───────────────────────────────────────────────────────

export interface BundleSource {
  inputHash: string;
  outputHash: string;
  groundingHash: string | null;
  lcraChain: { tag: string }[];
  rawConfidence: number;
  confidence: number;
  calibrationApplied: string;
  verdict: string;
  regulatoryEvidence: unknown;
}

// Sentinels for absent artifacts keep every leaf value a fixed-shape hash/tag,
// so an absent grounding leaf is still a well-defined, distinct commitment.
const GROUNDING_ABSENT = sha256(`${LEAF_PREFIX}grounding:absent`);
const LCRA_ABSENT = sha256(`${LEAF_PREFIX}lcra:absent`);

function leafValue(label: BundleLeafLabel, src: BundleSource): string {
  switch (label) {
    case "input":
      return src.inputHash;
    case "output":
      return src.outputHash;
    case "grounding":
      return src.groundingHash ?? GROUNDING_ABSENT;
    case "lcra-head":
      return src.lcraChain.length > 0 ? src.lcraChain[src.lcraChain.length - 1].tag : LCRA_ABSENT;
    case "confidence-cert":
      return sha256(
        canonicalJson({
          rawConfidence: src.rawConfidence,
          calibratedConfidence: src.confidence,
          calibrationApplied: src.calibrationApplied,
          verdict: src.verdict,
        }),
      );
    case "regulatory-map":
      return sha256(canonicalJson(src.regulatoryEvidence ?? []));
  }
}

/** Build the full verifiable bundle for a run, chained to `prevRoot`. */
export function buildBundle(src: BundleSource, prevRoot: string | null): VerifiableBundle {
  const leaves: BundleLeaf[] = LEAF_ORDER.map((label) => {
    const value = leafValue(label, src);
    return {
      label,
      value,
      leafHash: leafHashOf(label, value),
      disclosable: DISCLOSABLE.includes(label),
    };
  });

  const leafHashes = leaves.map((l) => l.leafHash);
  const root = merkleRoot(leafHashes);

  const disclosure: DisclosureProof[] = leaves
    .map((leaf, i) => ({ leaf, i }))
    .filter(({ leaf }) => leaf.disclosable)
    .map(({ leaf, i }) => ({
      label: leaf.label,
      value: leaf.value,
      leafHash: leaf.leafHash,
      proof: inclusionProof(leafHashes, i),
    }));

  return {
    version: BUNDLE_VERSION,
    leafPrefix: LEAF_PREFIX,
    nodePrefix: NODE_PREFIX,
    root,
    leaves,
    prevRoot,
    chainedHead: chainHeadOf(prevRoot, root),
    disclosure,
  };
}

// ── Multi-run audit pack (the "Download audit pack" envelope) ─────────────────
//
// The single self-describing JSON document the admin audit-pack download route
// emits: every persisted run's full bundle, in chain order (genesis→head), plus
// the COMPLETE commitment scheme so the offline verifier never hardcodes any
// prefix. Building it here (not inline in the route) keeps the emitted envelope
// — its format tag, run-wrapper shape, and scheme block — in ONE place the
// offline-verifier round-trip test can drive the exact server output through.

export const AUDIT_PACK_FORMAT = "verified-legal-ai/compliance-audit-pack";
export const AUDIT_PACK_FORMAT_VERSION = "1";
// The genesis sentinel folded into chainHeadOf when prevRoot is null. Published
// in the pack's scheme so the verifier re-derives the genesis head identically.
export const AUDIT_PACK_GENESIS = "GENESIS";
// The pack JSON's file name inside the downloaded .zip archive. The two embedded
// verifiers sit next to it, so the documented commands reference it by this name.
export const AUDIT_PACK_JSON_FILENAME = "compliance-audit-pack.json";
export const AUDIT_PACK_HOW_TO_VERIFY =
  `This archive contains the audit pack (${AUDIT_PACK_JSON_FILENAME}) plus the two ` +
  "zero-dependency offline verifiers shipped alongside it — no repo access needed. " +
  `Open verify-bundle.html in any browser (offline) and load ${AUDIT_PACK_JSON_FILENAME}, ` +
  `or run: node verify-bundle.mjs ${AUDIT_PACK_JSON_FILENAME}. Both recompute all ` +
  "leaf/node/chain hashes locally, verify every run's bundle, and chain-walk the run " +
  "sequence for contiguity — with no server calls.";

// The stable, public path (under the api-server) where the CANONICAL sha256
// hashes of the two offline verifiers are published, independent of any
// downloaded archive. The download route overrides this with the absolute URL
// derived from the request so an auditor can fetch it directly over HTTPS.
export const VERIFIER_HASHES_PATH = "/api/legal-verify/verifier-hashes";

// A short plain-text guide placed at the root of the archive so an auditor who
// unzips it knows exactly what each file is, how to verify offline, AND how to
// confirm the bundled verifiers themselves were not doctored — by cross-checking
// their sha256 against the canonical hashes published at an independent URL.
export function auditPackReadme(opts: { verifierHashesUrl?: string } = {}): string {
  const url = opts.verifierHashesUrl ?? VERIFIER_HASHES_PATH;
  return (
    "Verified Legal AI — Compliance Audit Pack\n" +
    "=========================================\n\n" +
    "This archive lets an outside auditor re-verify every recorded verification\n" +
    "run ENTIRELY OFFLINE — no repo access and no network calls.\n\n" +
    "Contents:\n" +
    `  • ${AUDIT_PACK_JSON_FILENAME}  — every persisted run's full Verifiable\n` +
    "      Compliance Bundle, in chain order (genesis -> head), plus the complete\n" +
    "      commitment scheme (leaf/node/chain prefixes + genesis sentinel).\n" +
    "  • verify-bundle.html             — open in any browser (offline) and load the\n" +
    "      JSON file above. Zero dependencies, no network.\n" +
    "  • verify-bundle.mjs              — a zero-dependency Node CLI verifier.\n\n" +
    "DON'T TRUST THE BUNDLED VERIFIER — CHECK IT FIRST:\n" +
    "  A careful auditor should confirm the two verifiers in this archive are the\n" +
    "  canonical, unmodified ones — not a copy doctored to always report PASS.\n" +
    "  The canonical sha256 hashes are published independently (served live,\n" +
    "  separate from this download) at:\n" +
    `    ${url}\n` +
    "  Fetch that URL over HTTPS and confirm it lists EXACTLY these hashes:\n" +
    `    verify-bundle.html  sha256 ${VERIFY_BUNDLE_HTML_SHA256}\n` +
    `    verify-bundle.mjs   sha256 ${VERIFY_BUNDLE_MJS_SHA256}\n` +
    "  Then recompute the hashes of the files in THIS archive and compare:\n" +
    "    shasum -a 256 verify-bundle.html verify-bundle.mjs    (macOS / Linux)\n" +
    "    sha256sum verify-bundle.html verify-bundle.mjs        (Linux)\n" +
    "    certutil -hashfile verify-bundle.html SHA256          (Windows)\n" +
    "    certutil -hashfile verify-bundle.mjs SHA256           (Windows)\n" +
    "  All three must agree: published URL == this README == your own recompute.\n" +
    "  If any differ, do NOT trust a PASS from the bundled verifier.\n\n" +
    "OPTIONAL — VERIFY THE SIGNATURE (stronger than the hashes alone):\n" +
    "  The published hash list above is also covered by a detached ed25519\n" +
    "  signature, so an attacker who controls the live surface cannot quietly\n" +
    "  swap a doctored verifier AND matching hashes without ALSO forging the\n" +
    "  signature. The signing public key is published in version control and at:\n" +
    "    repo:   artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem\n" +
    "    served: /verified-legal-ai/verifier-signing-key.pub.pem\n" +
    `    key id (sha256 of SPKI DER): ${VERIFIER_HASHES_KEY_ID}\n` +
    "  The verifier-hashes URL above returns `signature.signature` (base64),\n" +
    "  `signature.signedMessage` (the exact signed bytes) and `signature.publicKeyPem`.\n" +
    "  Verify offline with Node (built-in crypto only), trusting the\n" +
    "  version-controlled public key rather than the one in the response:\n" +
    "    node -e \"const c=require('crypto'),fs=require('fs');\" \\\n" +
    "      -e \"const r=JSON.parse(fs.readFileSync('resp.json'));\" \\\n" +
    "      -e \"const k=c.createPublicKey(fs.readFileSync('verifier-signing-key.pub.pem'));\" \\\n" +
    "      -e \"const ok=c.verify(null,Buffer.from(r.signature.signedMessage),k,Buffer.from(r.signature.signature,'base64'));\" \\\n" +
    "      -e \"process.exit(ok?0:1)\"\n" +
    `    Expected signature (base64): ${VERIFIER_HASHES_SIGNATURE_B64}\n` +
    "  HONESTY: the signature is generated at codegen/build time; the private key\n" +
    "  lives only in the development/build environment, never in production runtime,\n" +
    "  so a compromised production server cannot re-sign. The guarantee rests on\n" +
    "  you trusting the version-controlled public key above.\n\n" +
    "Verify in a browser:\n" +
    "  1. Open verify-bundle.html (double-click; it runs locally, no server).\n" +
    `  2. Load ${AUDIT_PACK_JSON_FILENAME} when prompted.\n\n` +
    "Verify on the command line (Node 18+):\n" +
    `  node verify-bundle.mjs ${AUDIT_PACK_JSON_FILENAME}\n` +
    "  Exit code 0 = verified, 1 = verification failed, 2 = usage/parse error.\n\n" +
    "Both verifiers recompute every leaf, node and chain hash locally, verify each\n" +
    "run's Merkle root and selective-disclosure proofs, and chain-walk the run\n" +
    "sequence for contiguity (so an inserted, deleted, or reordered run is caught).\n\n" +
    "HONESTY: the chain is single-writer and tamper-EVIDENT, not tamper-proof. The\n" +
    "pack proves the internal consistency of the runs it contains; it does not prove\n" +
    "completeness against a store owner who can rewrite history.\n"
  );
}

/** A persisted run carrying its full bundle — the row shape listRunsWithBundles returns. */
export interface AuditPackRow {
  runId: string;
  source: string;
  question: string | null;
  jurisdiction: string | null;
  verdict: string | null;
  createdAt: Date | string | null;
  bundle: VerifiableBundle;
}

/** One run as it appears in the emitted audit pack (createdAt normalized to ISO). */
export interface AuditPackRun {
  runId: string;
  source: string;
  question: string | null;
  jurisdiction: string | null;
  verdict: string | null;
  createdAt: string | null;
  bundle: VerifiableBundle;
}

export interface AuditPack {
  format: string;
  formatVersion: string;
  exportedAt: string;
  engineVersion: string;
  runCount: number;
  scheme: { leafPrefix: string; nodePrefix: string; chainPrefix: string; genesis: string };
  howToVerify: string;
  runs: AuditPackRun[];
}

/**
 * Assemble the multi-run audit-pack export envelope from rows that already carry
 * a parsed bundle (oldest-first, in chain order). This is the SINGLE emitter the
 * download route uses; the offline-verifier round-trip test drives this exact
 * output through verify-bundle.html so emitter/verifier scheme drift fails loudly.
 */
export function buildAuditPack(
  rows: AuditPackRow[],
  opts: { engineVersion: string; exportedAt?: string },
): AuditPack {
  const runs: AuditPackRun[] = rows.map((r) => ({
    runId: r.runId,
    source: r.source,
    question: r.question,
    jurisdiction: r.jurisdiction,
    verdict: r.verdict,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
    bundle: r.bundle,
  }));
  return {
    format: AUDIT_PACK_FORMAT,
    formatVersion: AUDIT_PACK_FORMAT_VERSION,
    exportedAt: opts.exportedAt ?? new Date().toISOString(),
    engineVersion: opts.engineVersion,
    runCount: runs.length,
    // Full commitment scheme so the offline verifier never hardcodes anything.
    scheme: {
      leafPrefix: LEAF_PREFIX,
      nodePrefix: NODE_PREFIX,
      chainPrefix: CHAIN_PREFIX,
      genesis: AUDIT_PACK_GENESIS,
    },
    howToVerify: AUDIT_PACK_HOW_TO_VERIFY,
    runs,
  };
}

/**
 * Package an audit pack into a downloadable .zip that ships the two offline
 * verifiers ALONGSIDE the pack JSON, so an auditor can verify with zero repo
 * access and zero network calls. The archive contains exactly the files the
 * pack's howToVerify text references:
 *   • compliance-audit-pack.json — the pack itself (pretty-printed)
 *   • verify-bundle.html         — the in-browser verifier
 *   • verify-bundle.mjs          — the zero-dependency Node CLI verifier
 *   • README.txt                 — what each file is and how to verify offline
 *
 * The verifier contents are EMBEDDED at build time (legalVerifyVerifierAssets.
 * generated.ts) rather than read from the sibling artifact at runtime, so the
 * archive is correct regardless of bundling or deployment file layout. A drift
 * test keeps the embedded copies byte-identical to their source of truth.
 */
export function buildAuditPackArchive(
  pack: AuditPack,
  opts: { date?: Date; verifierHashesUrl?: string } = {},
): Buffer {
  return createZip(
    [
      { name: AUDIT_PACK_JSON_FILENAME, data: JSON.stringify(pack, null, 2) },
      { name: "verify-bundle.html", data: VERIFY_BUNDLE_HTML },
      { name: "verify-bundle.mjs", data: VERIFY_BUNDLE_MJS },
      { name: "README.txt", data: auditPackReadme({ verifierHashesUrl: opts.verifierHashesUrl }) },
    ],
    { date: opts.date },
  );
}
