// ─── Verified Legal AI — Assurance Case (Invention #12) ──────────────────────
//
// Builds a per-run, machine-readable ASSURANCE CASE: an explicit
// claim → argument → evidence graph (GSN / SACM-aligned) over a single
// Verified Legal AI run. Each leaf of the argument is grounded in either a
// machine-checked Isabelle/HOL theorem (#07/#08/#09/#11) or a cryptographic
// artifact this run actually produced, and the whole argument graph is folded
// into ONE domain-separated digest that is BOUND to the run's #11 Verifiable
// Compliance Bundle root. Editing any node — or swapping in a different
// evidence bundle — changes the case root, so the argument cannot be silently
// rewritten or re-pointed at evidence from a different run.
//
//   • CLAIM/ARGUMENT/EVIDENCE GRAPH — GSN goals/strategies/solutions
//     (+context/assumption/justification), each carrying a SACM-aligned role.
//   • PER-NODE GROUNDING — every node declares its status:
//       proved        — backed by a sorry-free Isabelle/HOL theorem
//       attested      — backed by a cryptographic artifact computed this run
//       self-asserted — an authored / process claim, no formal or crypto backing
//   • CRYPTOGRAPHIC BINDING — the node digests are folded (domain-separated,
//     same SHA-256 scheme as #11) over a seed derived from the bundle root, so
//     the case root binds BOTH the argument structure AND its evidence bundle.
//   • CALIBRATED CONFIDENCE — the confidence pillar carries the run's actual
//     calibrated confidence (#08/#09); the case never invents a number.
//
// HONESTY (non-negotiable):
//   • ARCOS is a DARPA research PROGRAM / METHODOLOGY (Automated Rapid
//     Certification Of Software) and an open tooling ecosystem (RACK, SACM/GSN).
//     This is "ARCOS-methodology-aligned" — it is NOT an "ARCOS certification",
//     not a DO-178C / safety credit, and ARCOS issues no pass/fail certificate.
//   • "GSN/SACM-aligned" means the structure follows those notations. It is NOT
//     a conformance certification against the OMG SACM or GSN Community Standard.
//   • SHA-256 and hash folds are CLASSICAL primitives. The claimed novelty is
//     strictly the COMBINATION: an assurance-case argument graph × per-leaf
//     cryptographic binding × per-node formal-theorem grounding × calibrated-
//     confidence propagation, bound to the #11 evidence bundle.
//   • Single-writer, tamper-EVIDENT (not tamper-proof). Binding rests on the
//     SHA-256 collision-resistance hypothesis stated in
//     formal/LegalVerify/Assurance_Case_Properties.thy (Invention #12).
//
// Formal proofs: formal/LegalVerify/Assurance_Case_Properties.thy (#12)
// Public marker: Patent application filed 2026-07-07. Live production: assuranceCase on every VerificationResult.

import { sha256 } from "./legalVerifyLedger.js";
import type { VerifiableBundle, BundleLeafLabel } from "./legalVerifyBundle.js";

export const AC_VERSION = "ac-1";

// Domain-separation prefixes. The NUL byte keeps a node preimage from colliding
// with a fold preimage; fold operands are fixed-length 64-hex digests, so their
// concatenation is unambiguous (the same hardening as the #11 bundle scheme).
export const NODE_PREFIX = "AC-NODE-v1\u0000";
export const FOLD_PREFIX = "AC-FOLD-v1\u0000";
export const SEED_PREFIX = "AC-SEED-v1\u0000";

export type GsnType =
  | "goal"
  | "strategy"
  | "solution"
  | "context"
  | "assumption"
  | "justification";

export type SacmType =
  | "Claim"
  | "ArgumentReasoning"
  | "ArtifactReference"
  | "AssertedContext"
  | "AssertedAssumption"
  | "AssertedJustification";

/** How a node is backed — the honest grounding ladder. */
export type NodeStatus = "proved" | "attested" | "self-asserted";

export interface AssuranceNode {
  /** Stable identifier (also part of the digest preimage). */
  id: string;
  gsnType: GsnType;
  sacmType: SacmType;
  /** The claim / strategy / context text. */
  statement: string;
  status: NodeStatus;
  /** What backs this node: theorem id(s), artifact field + hash, or process note. */
  basis: string;
  /** The evidence artifact this node commits to (a hash/tag/root), or null. */
  evidenceHash: string | null;
  /** Calibrated confidence on this node, when it IS a confidence claim; else null. */
  confidence: number | null;
  /** GSN "supported by" edges (sub-goals / strategies / solutions). */
  supportedBy: string[];
  /** GSN "in context of" edges (context / assumption / justification). */
  inContextOf: string[];
  /** Domain-separated digest of this node's content — recomputable by the client. */
  digest: string;
}

export interface AssuranceCase {
  version: string;
  nodePrefix: string;
  foldPrefix: string;
  seedPrefix: string;
  /** Honest framing of the notation alignment. */
  standard: string;
  /** Honest framing of the ARCOS-methodology alignment. */
  methodology: string;
  /** The #11 bundle root this case is cryptographically bound to. */
  boundBundleRoot: string;
  /** Fold over the node digests, seeded from the bound bundle root. */
  root: string;
  /** The run's calibrated confidence (#08/#09) — never invented here. */
  calibratedConfidence: number;
  nodes: AssuranceNode[];
}

export interface AssuranceSource {
  runId: string;
  jurisdiction: string;
  engineVersion: string;
  modelId: string;
  source: "ai" | "curated";
  verdict: string;
  rawConfidence: number;
  confidence: number;
  calibrationApplied: string;
  citationCount: number;
  groundedCitationCount: number;
  regulatoryItemCount: number;
  /** The #11 bundle is the evidence this case argues over and binds to. */
  bundle: VerifiableBundle;
}

const STANDARD_LABEL =
  "GSN / SACM-aligned (notation alignment only — not OMG SACM or GSN Community Standard conformance-certified)";
const METHODOLOGY_LABEL =
  "ARCOS-methodology-aligned (DARPA Automated Rapid Certification Of Software methodology + RACK/SACM/GSN open tooling). Not an ARCOS certification; ARCOS issues no pass/fail credit.";

// ── Digest scheme ─────────────────────────────────────────────────────────────
// The node preimage is a fixed-order, NUL-joined string of the node's stable
// fields, so the BROWSER can reproduce it byte-for-byte without a canonical-JSON
// dependency. The fold mirrors the #11 chain: seed from the bound bundle root,
// then absorb each node digest in canonical order.

function nodePreimage(n: Omit<AssuranceNode, "digest">): string {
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

export function nodeDigestOf(n: Omit<AssuranceNode, "digest">): string {
  return sha256(`${NODE_PREFIX}${nodePreimage(n)}`);
}

/** Seed the fold from the bound evidence-bundle root (the binding to #11). */
export function caseSeedOf(boundBundleRoot: string): string {
  return sha256(`${SEED_PREFIX}${boundBundleRoot}`);
}

/** Absorb one node digest into the running accumulator. */
export function foldNode(acc: string, nodeDigest: string): string {
  return sha256(`${FOLD_PREFIX}${acc}${nodeDigest}`);
}

/** Fold the ordered node digests over the bundle-root seed → the case root. */
export function caseRootOf(boundBundleRoot: string, nodeDigests: string[]): string {
  let acc = caseSeedOf(boundBundleRoot);
  for (const d of nodeDigests) acc = foldNode(acc, d);
  return acc;
}

// ── Graph construction ────────────────────────────────────────────────────────

function leafValueOf(bundle: VerifiableBundle, label: BundleLeafLabel): string {
  const leaf = bundle.leaves.find((l) => l.label === label);
  return leaf ? leaf.value : "ABSENT";
}

/**
 * Build the per-run assurance case. Deterministic in the source: the same run
 * facts and the same bundle always produce the same node graph and the same
 * root, so the case is reproducible and the binding to the bundle is exact.
 */
export function buildAssuranceCase(src: AssuranceSource): AssuranceCase {
  const lcraHead = leafValueOf(src.bundle, "lcra-head");
  const confCert = leafValueOf(src.bundle, "confidence-cert");
  const regMap = leafValueOf(src.bundle, "regulatory-map");
  const bundleRoot = src.bundle.root;

  const grounded = src.groundedCitationCount;
  const lcraStmt =
    grounded > 0
      ? `All ${grounded} grounded citation${grounded === 1 ? "" : "s"} in this run are round-trip bound to the corpus content they were verified against.`
      : `No citation in this run grounded to the corpus, so the LCRA head is the explicit absent sentinel (the binding property holds vacuously).`;

  // Declared in canonical order; this order also fixes the fold sequence.
  const raw: Omit<AssuranceNode, "digest">[] = [
    {
      id: "G0",
      gsnType: "goal",
      sacmType: "Claim",
      statement: `Run ${src.runId} produced a ${src.verdict} answer whose governance evidence is integral, calibration-sound, cryptographically bound, and regulator-mappable.`,
      status: "self-asserted",
      basis:
        "Top-level assurance claim — an argument, not a single proof. Decomposed by strategy S0 into four pillars, each separately grounded below.",
      evidenceHash: null,
      confidence: null,
      supportedBy: ["S0"],
      inContextOf: ["C0", "A0", "J0"],
    },
    {
      id: "C0",
      gsnType: "context",
      sacmType: "AssertedContext",
      statement: `Run context — jurisdiction: ${src.jurisdiction || "United States (general)"}; engine: ${src.engineVersion}; model: ${src.modelId}; source: ${src.source}; verdict: ${src.verdict}.`,
      status: "self-asserted",
      basis:
        "Declared run metadata. The input/output of this run are separately committed in the #11 bundle (input/output leaves).",
      evidenceHash: null,
      confidence: null,
      supportedBy: [],
      inContextOf: [],
    },
    {
      id: "A0",
      gsnType: "assumption",
      sacmType: "AssertedAssumption",
      statement:
        "SHA-256 is collision-resistant and HMAC is a secure PRF (the explicit hypotheses under which the #07/#11/#12 theorems are stated).",
      status: "self-asserted",
      basis:
        "Standard cryptographic hardness assumption. The formal proofs are stated relative to it; they do not prove the hardness of SHA-256 itself.",
      evidenceHash: null,
      confidence: null,
      supportedBy: [],
      inContextOf: [],
    },
    {
      id: "J0",
      gsnType: "justification",
      sacmType: "AssertedJustification",
      statement:
        "This case is ARCOS-methodology-aligned and GSN/SACM-aligned: a machine-readable assurance case consumable by ARCOS-class evidence-curation tooling. It is NOT an ARCOS certification, a DO-178C credit, or a SACM/GSN conformance certification.",
      status: "self-asserted",
      basis:
        "Methodology-alignment statement. ARCOS (DARPA) issues no certificate; SACM/GSN alignment is notational, not conformance-certified.",
      evidenceHash: null,
      confidence: null,
      supportedBy: [],
      inContextOf: [],
    },
    {
      id: "S0",
      gsnType: "strategy",
      sacmType: "ArgumentReasoning",
      statement:
        "Argue over four independent assurance pillars — citation integrity, confidence soundness, evidence binding, and regulatory mapping — all committed under this run's single #11 Merkle bundle root.",
      status: "attested",
      basis:
        "formal/LegalVerify/Compliance_Bundle_Properties.thy: bundle_binding (the four pillars are bound under one root). Evidence = the #11 bundle root.",
      evidenceHash: bundleRoot,
      confidence: null,
      supportedBy: ["G1", "G2", "G3", "G4"],
      inContextOf: [],
    },
    // Pillar 1 — citation integrity (#07 LCRA)
    {
      id: "G1",
      gsnType: "goal",
      sacmType: "Claim",
      statement: lcraStmt,
      status: "proved",
      basis:
        "formal/LegalVerify/LCRA_Properties.thy: lcra_chain_link_correct, lcra_drift_detectable (Invention #07).",
      evidenceHash: lcraHead,
      confidence: null,
      supportedBy: ["Sn1"],
      inContextOf: [],
    },
    {
      id: "Sn1",
      gsnType: "solution",
      sacmType: "ArtifactReference",
      statement: "LCRA attestation-chain head committed as the bundle's lcra-head leaf.",
      status: "proved",
      basis:
        "Evidence = lcra-head leaf value (HMAC tag chain). Theorems: lcra_chain_link_correct, lcra_drift_detectable (#07).",
      evidenceHash: lcraHead,
      confidence: null,
      supportedBy: [],
      inContextOf: [],
    },
    // Pillar 2 — confidence soundness (#08/#09)
    {
      id: "G2",
      gsnType: "goal",
      sacmType: "Claim",
      statement: `The reported calibrated confidence (${src.confidence}, raw ${src.rawConfidence}) is calibration-sound: bounded in [0,100], monotone, and conservative (never raises a capped score).`,
      status: "proved",
      basis:
        "formal/LegalVerify/Calibration_Properties.thy: platt_monotone, cap_conservative, pipeline_bounded (#08); formal/Calibration_Certification.thy: cert_pipeline_valid, domain_cert_instance (#09).",
      evidenceHash: confCert,
      confidence: src.confidence,
      supportedBy: ["Sn2"],
      inContextOf: [],
    },
    {
      id: "Sn2",
      gsnType: "solution",
      sacmType: "ArtifactReference",
      statement: `Confidence certificate committed as the bundle's confidence-cert leaf (calibration: ${src.calibrationApplied}).`,
      status: "proved",
      basis:
        "Evidence = confidence-cert leaf value. Theorems: pipeline_bounded, platt_monotone, cap_conservative (#08); cert_pipeline_valid (#09).",
      evidenceHash: confCert,
      confidence: src.confidence,
      supportedBy: [],
      inContextOf: [],
    },
    // Pillar 3 — evidence binding (#11)
    {
      id: "G3",
      gsnType: "goal",
      sacmType: "Claim",
      statement:
        "The six compliance artifacts are bound under one Merkle root with selective disclosure, and this run cannot be silently edited, dropped, or reordered within the run chain.",
      status: "proved",
      basis:
        "formal/LegalVerify/Compliance_Bundle_Properties.thy: bundle_binding, cert_disclosure_sound, chain_reorder_detectable (Invention #11).",
      evidenceHash: bundleRoot,
      confidence: null,
      supportedBy: ["Sn3"],
      inContextOf: [],
    },
    {
      id: "Sn3",
      gsnType: "solution",
      sacmType: "ArtifactReference",
      statement: `Verifiable Compliance Bundle root + chained head (prevRoot ${src.bundle.prevRoot ?? "GENESIS"}).`,
      status: "proved",
      basis:
        "Evidence = bundle root + chainedHead. Theorems: bundle_binding, chain_reorder_detectable (#11).",
      evidenceHash: src.bundle.chainedHead,
      confidence: null,
      supportedBy: [],
      inContextOf: [],
    },
    // Pillar 4 — regulatory mapping (deterministic artifact; authored adequacy)
    {
      id: "G4",
      gsnType: "goal",
      sacmType: "Claim",
      statement: `This run's evidence is mapped to ${src.regulatoryItemCount} ABA Model Rules / NIST AI RMF 1.0 / EU AI Act requirement annotation${src.regulatoryItemCount === 1 ? "" : "s"}.`,
      status: "self-asserted",
      basis:
        "The map is deterministic and hash-committed (attested), but the ADEQUACY/completeness of the framework mapping is authored, not certified — hence self-asserted.",
      evidenceHash: regMap,
      confidence: null,
      supportedBy: ["Sn4"],
      inContextOf: [],
    },
    {
      id: "Sn4",
      gsnType: "solution",
      sacmType: "ArtifactReference",
      statement: "Regulatory-evidence map committed as the bundle's regulatory-map leaf.",
      status: "attested",
      basis:
        "Evidence = regulatory-map leaf value. The hash attests the map is exactly this run's; framework adequacy is self-asserted (see G4).",
      evidenceHash: regMap,
      confidence: null,
      supportedBy: [],
      inContextOf: [],
    },
  ];

  const nodes: AssuranceNode[] = raw.map((n) => ({ ...n, digest: nodeDigestOf(n) }));
  const root = caseRootOf(bundleRoot, nodes.map((n) => n.digest));

  return {
    version: AC_VERSION,
    nodePrefix: NODE_PREFIX,
    foldPrefix: FOLD_PREFIX,
    seedPrefix: SEED_PREFIX,
    standard: STANDARD_LABEL,
    methodology: METHODOLOGY_LABEL,
    boundBundleRoot: bundleRoot,
    root,
    calibratedConfidence: src.confidence,
    nodes,
  };
}

/** Server-side re-derivation, mirroring the browser verifier. */
export function verifyAssuranceCase(ac: AssuranceCase): boolean {
  for (const n of ac.nodes) {
    const { digest, ...rest } = n;
    if (nodeDigestOf(rest) !== digest) return false;
  }
  return caseRootOf(ac.boundBundleRoot, ac.nodes.map((n) => n.digest)) === ac.root;
}
