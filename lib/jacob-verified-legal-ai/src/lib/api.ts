// API base resolution mirrors the sibling artifacts: in production the
// api-server router answers under /api/; in development the workspace proxy
// forwards /api-server/api/ to the backend artifact.
export const API_BASE = import.meta.env.PROD
  ? "/api/"
  : import.meta.env.BASE_URL.replace("/verified-legal-ai/", "/api-server/api/");

export type AgentStatus = "pass" | "flag" | "fail";

export interface AgentReport {
  id: string;
  name: string;
  role: string;
  status: AgentStatus;
  summary: string;
  findings: string[];
}

export interface Citation {
  authority: string;
  type: string;
  treatment: string;
  pinpoint: string;
  grounded?: boolean;
}

export type Verdict = "verified" | "caveated" | "abstained";

export interface GroundingPassage {
  title: string;
  citation: string | null;
  jurisdiction: string | null;
  authorityType: string | null;
  goodLawStatus: string;
  sectionRef: string;
  excerpt: string;
}

export interface Grounding {
  used: boolean;
  passageCount: number;
  passages: GroundingPassage[];
}

export interface CalibrationInfo {
  applied: boolean;
  basis: string;
}

export interface VerdictThresholds {
  ABSTAIN_BELOW: number;
  CAVEAT_BELOW: number;
}

/** Status of a regulatory evidence item for a given run. */
export type EvidenceStatus =
  | "evidenced"       // run artifact directly satisfies the requirement
  | "partial"         // technical control present; non-technical obligation remains
  | "requires-human"  // record produced; professional judgment required
  | "not-applicable";

/** A single regulatory evidence annotation computed from a live run. */
export interface RegulatoryEvidenceItem {
  framework: string;
  ruleId: string;
  requirement: string;
  status: EvidenceStatus;
  /** Plain-English description of what this run produced as evidence. */
  evidence: string;
  /** Which audit field(s) are the machine-readable proof. */
  runArtifact: string;
}

/** A single LCRA citation attestation link (Invention #07). */
export interface LcraAttestationLink {
  tag: string;
  citationText: string;
  docId: string;
  contentHash: string;
  position: number;
  prevTag?: string;
  chained: boolean;
}

/** Canonical label of a Verifiable Compliance Bundle leaf (Invention #11). */
export type BundleLeafLabel =
  | "input"
  | "output"
  | "grounding"
  | "lcra-head"
  | "confidence-cert"
  | "regulatory-map";

/** One labeled leaf in the per-run Merkle compliance commitment. */
export interface BundleLeaf {
  label: BundleLeafLabel;
  value: string;
  leafHash: string;
  /** True iff disclosable to a third party without revealing privileged content. */
  disclosable: boolean;
}

export interface InclusionStep {
  hash: string;
  position: "left" | "right";
}

/** A selective-disclosure inclusion proof for one disclosable leaf. */
export interface DisclosureProof {
  label: BundleLeafLabel;
  value: string;
  leafHash: string;
  proof: InclusionStep[];
}

/**
 * Verifiable Compliance Bundle (Invention #11 — Patent application filed 2026-07-07).
 * Merkle commitment over the six per-run compliance leaves, with
 * selective-disclosure proofs and the cross-run transparency-chain link.
 * Novelty = the COMBINATION; Merkle trees and hash chains are classical.
 * Single-writer, tamper-EVIDENT (not tamper-proof).
 */
export interface VerifiableBundle {
  version: string;
  leafPrefix: string;
  nodePrefix: string;
  root: string;
  leaves: BundleLeaf[];
  prevRoot: string | null;
  chainedHead: string;
  disclosure: DisclosureProof[];
}

// ── Assurance Case (Invention #12) ───────────────────────────────────────────

/** GSN node kind. */
export type GsnType =
  | "goal"
  | "strategy"
  | "solution"
  | "context"
  | "assumption"
  | "justification";

/** SACM-aligned role of a node. */
export type SacmType =
  | "Claim"
  | "ArgumentReasoning"
  | "ArtifactReference"
  | "AssertedContext"
  | "AssertedAssumption"
  | "AssertedJustification";

/** Honest grounding ladder of a node. */
export type NodeStatus = "proved" | "attested" | "self-asserted";

/** One node in the per-run claim→argument→evidence graph. */
export interface AssuranceNode {
  id: string;
  gsnType: GsnType;
  sacmType: SacmType;
  statement: string;
  status: NodeStatus;
  basis: string;
  evidenceHash: string | null;
  confidence: number | null;
  supportedBy: string[];
  inContextOf: string[];
  digest: string;
}

/**
 * Assurance Case (Invention #12 — Patent application filed 2026-07-07).
 * Per-run GSN/SACM-aligned claim→argument→evidence graph; each node grounded in
 * a machine-checked theorem (#07/#08/#09/#11) or a cryptographic artifact, with
 * the whole argument folded into one digest BOUND to the #11 bundle root.
 * ARCOS-methodology-aligned (NOT an ARCOS certification); novelty = COMBINATION;
 * classical primitives; single-writer, tamper-EVIDENT.
 */
export interface AssuranceCase {
  version: string;
  nodePrefix: string;
  foldPrefix: string;
  seedPrefix: string;
  standard: string;
  methodology: string;
  boundBundleRoot: string;
  root: string;
  calibratedConfidence: number;
  nodes: AssuranceNode[];
}

export interface RunAudit {
  runId: string;
  persisted: boolean;
  engineVersion: string;
  model: string;
  promptVersions: { draft: string; verify: string };
  temperatures: { draft: number | null; verify: number | null };
  rawConfidence: number;
  calibratedConfidence: number;
  calibrationApplied: string;
  inputHash: string;
  outputHash: string;
  groundingHash: string | null;
  passageCount: number;
  citationCount: number;
  groundedCitationCount: number;
  latencyMs: number;
  thresholds: VerdictThresholds;
  thresholdContract: string;
  /** LCRA citation attestation chain — Patent application filed 2026-06-22 (#07) */
  lcraChain?: LcraAttestationLink[];
  /** Regulatory evidence — ABA Rules + NIST AI RMF 1.0 + EU AI Act per-run annotations */
  regulatoryEvidence?: RegulatoryEvidenceItem[];
  /** Verifiable Compliance Bundle — Merkle commitment + selective disclosure + chain (#11) */
  bundle?: VerifiableBundle | null;
  /** Assurance Case — GSN/SACM-aligned argument graph bound to the #11 bundle (#12) */
  assuranceCase?: AssuranceCase | null;
}

export interface VerificationResult {
  source: "ai" | "curated";
  question: string;
  jurisdiction: string;
  draftThesis: string;
  verifiedAnswer: string;
  confidence: number;
  confidenceLabel: string;
  rawConfidence: number;
  calibration: CalibrationInfo;
  verdict: Verdict;
  passes: string[];
  agents: AgentReport[];
  citations: Citation[];
  caveats: string[];
  provenance: string[];
  grounding: Grounding;
  audit?: RunAudit;
}

export interface SeedScenario {
  key: string;
  label: string;
  jurisdiction: string;
}

export async function fetchScenarios(): Promise<SeedScenario[]> {
  try {
    const res = await fetch(`${API_BASE}legal-verify/scenarios`, {
      credentials: "include",
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.scenarios) ? data.scenarios : [];
  } catch {
    return [];
  }
}

export async function runVerification(
  question: string,
  jurisdiction: string,
  forceCurated = false,
  engine: "gemini" | "consensus" = "gemini",
): Promise<VerificationResult> {
  const res = await fetch(`${API_BASE}legal-verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ question, jurisdiction, forceCurated, engine }),
  });
  if (res.status === 401) {
    throw new Error("Please sign in to run the demo.");
  }
  if (!res.ok) {
    let msg = "Verification request failed.";
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.json();
}

// ── Knowledgebase (legal corpus) admin client ────────────────────────────────
export interface CorpusDoc {
  id: number;
  slug: string;
  title: string;
  citation: string | null;
  authorityType: string | null;
  jurisdiction: string | null;
  court: string | null;
  effectiveDate: string | null;
  goodLawStatus: string;
  sourceUrl: string | null;
  charCount: number | null;
  // Ingestion receipt signals (auditable integrity + quality).
  contentHash: string | null;
  citationCount: number | null;
  structureCoverage: number | null;
  qualityScore: number | null;
  createdAt: string;
  sectionCount: number;
}

// Per-document quality sub-scores returned by the ingestion receipt.
export interface QualitySignals {
  qualityScore: number;
  structureCoverage: number;
  chunkSizeHealth: number;
  retrievability: number;
  citationCount: number;
  treatmentFlag: boolean;
  treatmentTerms: string[];
}

export interface IngestionReceipt {
  ok: true;
  id: number;
  slug: string;
  sections: number;
  charCount: number;
  contentHash: string;
  signals: QualitySignals;
}

export interface CorpusUploadInput {
  title: string;
  body: string;
  citation?: string;
  authorityType?: string;
  jurisdiction?: string;
  court?: string;
  effectiveDate?: string;
  goodLawStatus?: "good" | "questioned" | "bad";
  sourceUrl?: string;
  sourceFilename?: string;
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (body?.error) return body.error;
  } catch {
    /* ignore */
  }
  return fallback;
}

export async function listCorpus(): Promise<CorpusDoc[]> {
  const res = await fetch(`${API_BASE}legal-corpus`, { credentials: "include" });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to manage the knowledgebase.");
  if (!res.ok) throw new Error(await parseError(res, "Failed to load knowledgebase."));
  const data = await res.json();
  return Array.isArray(data?.docs) ? data.docs : [];
}

export async function uploadCorpusDoc(
  input: CorpusUploadInput,
): Promise<IngestionReceipt> {
  const res = await fetch(`${API_BASE}legal-corpus`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to manage the knowledgebase.");
  if (!res.ok) throw new Error(await parseError(res, "Upload failed."));
  return res.json();
}

export async function deleteCorpusDoc(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}legal-corpus/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to manage the knowledgebase.");
  if (!res.ok) throw new Error(await parseError(res, "Delete failed."));
}

// ── Verification run ledger (admin replay dashboard) ──────────────────────────

// Last-known replay outcome for a run, surfaced as a list badge. Computed
// server-side by diffing the run against its most recent replay (reuses the
// same stability contract as the replay endpoint). Runs never replayed are
// reported as "not_replayed".
export interface RunStability {
  state: "stable" | "unstable" | "not_replayed";
  primaryReason: string | null;
  replayRunId: string | null;
  replayedAt: string | null;
}

export interface RunSummary {
  runId: string;
  source: "ai" | "curated";
  replayOf: string | null;
  question: string;
  jurisdiction: string | null;
  engineVersion: string;
  verdict: Verdict;
  confidence: number;
  rawConfidence: number;
  calibrationApplied: string;
  passageCount: number;
  groundedCitationCount: number;
  latencyMs: number;
  createdAt: string;
  stability: RunStability;
}

export interface RunDetail extends Omit<RunSummary, "stability"> {
  stability?: RunStability;
  inputHash: string;
  modelId: string;
  draftPromptVersion: string;
  verifyPromptVersion: string;
  draftTemperature: number | null;
  verifyTemperature: number | null;
  retrievedPassages: unknown;
  groundingHash: string | null;
  rawDraft: unknown;
  rawVerify: unknown;
  citationCount: number;
  groundedCitations: string[] | null;
  outputHash: string;
  bundleRoot: string | null;
  createdBy: string | null;
}

export interface ReplayDiff {
  verdictMatch: boolean;
  groundedCitationCountMatch: boolean;
  groundedCitationSetMatch: boolean;
  confidenceDelta: number;
  confidenceWithinTolerance: boolean;
  tolerance: number;
  engineVersionMatch: boolean;
  modelMatch: boolean;
  temperatureMatch: boolean;
  promptVersionMatch: boolean;
  inputHashMatch: boolean;
  groundingHashMatch: boolean;
  outputHashMatch: boolean;
  originalGroundedCitations: string[];
  replayGroundedCitations: string[];
}

export interface ReplayDiffFieldExplanation {
  key: string;
  label: string;
  ok: boolean;
  gating: boolean;
  explanation: string;
}

export interface ReplayDiffExplanation {
  stable: boolean;
  status: string;
  primaryReason: string | null;
  fields: ReplayDiffFieldExplanation[];
}

export interface ReplaySide {
  runId: string;
  verdict: Verdict;
  confidence: number;
  rawConfidence: number;
  groundedCitationCount: number;
  engineVersion: string;
  createdAt?: string;
  persisted?: boolean;
  audit?: RunAudit;
}

export interface ReplayResult {
  stable: boolean;
  diff: ReplayDiff;
  explanation: ReplayDiffExplanation;
  original: ReplaySide;
  replay: ReplaySide;
}

export interface ListRunsOpts {
  limit?: number;
  q?: string;
  verdict?: string;
  source?: string;
}

export async function listRuns(opts: ListRunsOpts | number = 50): Promise<{ runs: RunSummary[]; engineVersion: string }> {
  const filter: ListRunsOpts = typeof opts === "number" ? { limit: opts } : opts;
  const params = new URLSearchParams();
  if (filter.limit)   params.set("limit",   String(filter.limit));
  if (filter.q)       params.set("q",       filter.q);
  if (filter.verdict) params.set("verdict", filter.verdict);
  if (filter.source)  params.set("source",  filter.source);
  const res = await fetch(`${API_BASE}legal-verify/runs?${params}`, { credentials: "include" });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to view the run ledger.");
  if (!res.ok) throw new Error(await parseError(res, "Failed to load runs."));
  const data = await res.json();
  return { runs: Array.isArray(data?.runs) ? data.runs : [], engineVersion: data?.engineVersion ?? "" };
}

export async function getRunDetail(runId: string): Promise<RunDetail> {
  const res = await fetch(`${API_BASE}legal-verify/runs/${encodeURIComponent(runId)}`, { credentials: "include" });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to view the run ledger.");
  if (res.status === 404) throw new Error("Run not found.");
  if (!res.ok) throw new Error(await parseError(res, "Failed to load run."));
  const data = await res.json();
  return data.run as RunDetail;
}

// Outcome of the batch "replay all stale runs" action. A run is stale when it
// has never been replayed, or its latest replay is older than the threshold.
export interface ReplayStaleItem {
  runId: string;
  question: string;
  stable: boolean | null;
  primaryReason: string | null;
  replayRunId: string | null;
  persisted: boolean;
  error: string | null;
}

export interface ReplayStaleResult {
  thresholdHours: number;
  scanned: number;
  staleFound: number;
  replayed: number;
  failed: number;
  skippedDueToCap: number;
  newlyUnstable: number;
  results: ReplayStaleItem[];
}

export async function replayStaleRuns(): Promise<ReplayStaleResult> {
  const res = await fetch(`${API_BASE}legal-verify/replay-stale`, {
    method: "POST",
    credentials: "include",
  });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to replay runs.");
  if (res.status === 503) throw new Error("Live model unavailable; cannot replay.");
  if (!res.ok) throw new Error(await parseError(res, "Batch replay failed."));
  return res.json();
}

// Fetch the multi-run AUDIT PACK (admin) as a .zip archive and trigger a browser
// download. The archive bundles every persisted run's full compliance bundle (in
// chain order) TOGETHER WITH the two zero-dependency offline verifiers
// (verify-bundle.html + verify-bundle.mjs) and a README — so an auditor verifies
// offline with zero repo access (each bundle verifies + the sequence chain-walks
// for contiguity). The run count is read from a response header (the body is now
// binary). Returns the run count for a UI confirmation.
export async function downloadAuditPack(limit = 100): Promise<number> {
  const res = await fetch(`${API_BASE}legal-verify/audit-pack?limit=${limit}`, {
    credentials: "include",
  });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to export the audit pack.");
  if (!res.ok) throw new Error(await parseError(res, "Failed to build audit pack."));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const named = /filename="?([^"]+)"?/.exec(disposition)?.[1];
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  a.href = url;
  a.download = named ?? `compliance-audit-pack-${stamp}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  const count = Number.parseInt(res.headers.get("X-Audit-Pack-Run-Count") ?? "", 10);
  return Number.isFinite(count) ? count : 0;
}

export async function replayRun(runId: string): Promise<ReplayResult> {
  const res = await fetch(`${API_BASE}legal-verify/replay/${encodeURIComponent(runId)}`, {
    method: "POST",
    credentials: "include",
  });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to replay runs.");
  if (res.status === 404) throw new Error("Run not found.");
  if (!res.ok) throw new Error(await parseError(res, "Replay failed."));
  return res.json();
}

export interface CmmcEvidenceImportResult {
  ok: true;
  source: {
    platform: "verigate";
    runId: string;
    verdict: Verdict;
    engineVersion: string;
    bundleRoot: string;
    chainedHead: string;
  };
  evidenceArtifactId: string;
  evidenceLinkId: number;
  evidenceLinkState: string;
  controlId: string;
  reviewRequired: true;
  practiceStatusChanged: false;
}

export async function importRunToCmmcEvidence(
  runId: string,
  controlId: string,
): Promise<CmmcEvidenceImportResult> {
  const res = await fetch(`${API_BASE}otcomply/intelligence/evidence/import/verigate-run`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runId, controlId }),
  });
  if (res.status === 401) throw new Error("Please sign in.");
  if (res.status === 403) throw new Error("Admin access required to project evidence.");
  if (!res.ok) throw new Error(await parseError(res, "Evidence projection failed."));
  return res.json();
}

// ── Gate-math contract (public) ───────────────────────────────────────────────
// The single source of truth for the "math behind the gate" explainer, served
// from the backend so the docs can never drift from the running thresholds.
export interface GateMathStage {
  id: string;
  title: string;
  intent: string;
  rule: string;
}

export interface GateMathWithheld {
  item: string;
  why: string;
}

export interface GateMathSummary {
  engineVersion: string;
  thresholds: { abstainBelow: number; caveatBelow: number };
  caps: { onAgentFail: number; onBadLaw: number };
  replayTolerance: number;
  requiredAgents: string[];
  stages: GateMathStage[];
  withheld: GateMathWithheld[];
  thresholdContract: string;
}

export async function fetchGateContract(): Promise<GateMathSummary> {
  const res = await fetch(`${API_BASE}legal-verify/contract`, { credentials: "include" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load the gate contract."));
  const data = await res.json();
  return data.summary as GateMathSummary;
}

export interface VerifierHash {
  file: string;
  sha256: string;
  bytes: number;
}

export interface VerifierHashesSignature {
  algorithm: string;
  keyId: string;
  publicKeyPem: string;
  publicKeyUrl: string;
  signature: string;
  signedMessage: string;
  signedMessageSpec: string;
}

export interface VerifierHashes {
  format: string;
  formatVersion: string;
  algorithm: string;
  note: string;
  verifiers: VerifierHash[];
  /** Detached ed25519 signature over the canonical hash list (added later — optional for back-compat). */
  signature?: VerifierHashesSignature;
}

// The absolute, shareable URL of the canonical verifier-hashes surface — the
// link an auditor can fetch directly (and the one cited in the audit-pack
// README). Resolved against the page origin so it works in dev and prod.
export const VERIFIER_HASHES_URL = new URL(
  `${API_BASE}legal-verify/verifier-hashes`,
  window.location.origin,
).toString();

function isValidVerifierHashes(d: unknown): d is VerifierHashes {
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  if (typeof o.format !== "string" || o.format.length === 0) return false;
  if (typeof o.algorithm !== "string" || o.algorithm.length === 0) return false;
  if (!Array.isArray(o.verifiers) || o.verifiers.length === 0) return false;
  return o.verifiers.every((v) => {
    if (!v || typeof v !== "object") return false;
    const f = v as Record<string, unknown>;
    return (
      typeof f.file === "string" &&
      f.file.length > 0 &&
      typeof f.sha256 === "string" &&
      /^[0-9a-f]{64}$/i.test(f.sha256) &&
      typeof f.bytes === "number"
    );
  });
}

export async function fetchVerifierHashes(): Promise<VerifierHashes> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}legal-verify/verifier-hashes`, { credentials: "include" });
  } catch {
    throw new Error(
      "Could not reach the canonical verifier-hashes surface (network/connection failure).",
    );
  }
  if (!res.ok) {
    throw new Error(
      await parseError(
        res,
        `The verifier-hashes surface returned an error (HTTP ${res.status}).`,
      ),
    );
  }
  let parsed: unknown;
  try {
    parsed = await res.json();
  } catch {
    throw new Error("The verifier-hashes surface returned a response that is not valid JSON.");
  }
  if (!isValidVerifierHashes(parsed)) {
    throw new Error(
      "The verifier-hashes surface returned an unexpected shape (missing format, algorithm, or verifier hashes).",
    );
  }
  return parsed;
}
