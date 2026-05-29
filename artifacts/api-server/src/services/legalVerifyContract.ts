// ─── Verified Legal AI — verification contract (pure, no I/O) ────────────────
//
// The single source of truth for what the two-pass verification engine PROMISES
// and how it scores itself. Centralizing this here turns the previously
// implicit, scattered thresholds into a named, documented, testable contract:
//
//   • pinned engine config (model id, prompt versions, sampling temperatures)
//   • the verdict threshold contract (confidence + agent-status → verdict)
//   • the deterministic reconciliation rules (confidence caps, bad-law handling)
//   • the replay tolerance band
//
// Nothing here touches the DB, the network, or the clock — so it can be unit-
// tested and re-used by the engine, the replay endpoint, and the eval harness
// without side effects.

// ── Pinned engine config ─────────────────────────────────────────────────────
// Bump ENGINE_VERSION whenever the reconciliation logic changes; bump the prompt
// versions whenever a prompt template changes. A stored ledger record carries
// these so a replay can detect "this run predates the current engine."
export const ENGINE_VERSION = "1.0.0";
export const MODEL_ID = "gemini-2.5-flash";
export const DRAFT_PROMPT_VERSION = "draft-v1";
export const VERIFY_PROMPT_VERSION = "verify-v1";
export const DRAFT_TEMPERATURE = 0.7;
export const VERIFY_TEMPERATURE = 0.3;

// ── Verdict threshold contract ────────────────────────────────────────────────
// The verification LAYER — not the model — has the final say on the verdict.
// These are the only knobs; deriveVerdict() below is the whole contract.
export const VERDICT_THRESHOLDS = {
  /** Final confidence < this ⇒ "abstained" (insufficient verified support). */
  ABSTAIN_BELOW: 50,
  /** Final confidence < this ⇒ at best "caveated"; >= this can reach "verified". */
  CAVEAT_BELOW: 85,
} as const;

// Confidence the deterministic layer will allow a live (source="ai") run to keep
// once a defect was caught. A caught defect means the draft was wrong — that is
// the system working, but it is NOT grounds to present "certain".
export const CONFIDENCE_CAPS = {
  /** Any agent returned "fail" (a draft claim rested on unsupported citation). */
  ON_AGENT_FAIL: 84,
  /** A cited authority is no longer good law. */
  ON_BAD_LAW: 80,
} as const;

// Replay stability: how far the replayed confidence may drift from the stored
// run before we flag the run as unstable. The model is stochastic, so some
// drift is expected; this bounds "how much is too much".
export const CONFIDENCE_REPLAY_TOLERANCE = 12;

// Treatment language that marks a cited authority as no longer good law.
export const BAD_LAW = /overrul|reversed|vacat|set aside|superseded|inoperative|repealed|abrogat|depublish/i;

// The verification contract requires all four named agents. A partial audit must
// never be presented as verified.
export const REQUIRED_AGENT_IDS = ["citation", "good-law", "adversarial", "provenance"] as const;

// ── Types ─────────────────────────────────────────────────────────────────────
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

/** What the deterministic layer recorded about confidence calibration. */
export interface CalibrationInfo {
  /** True iff a trustworthy Platt fit was applied (else confidence is raw). */
  applied: boolean;
  /** Human-readable basis, e.g. "Platt fit (golden set, n=24)" or "uncalibrated". */
  basis: string;
}

export interface VerificationResult {
  source: "ai" | "curated";
  question: string;
  jurisdiction: string;
  draftThesis: string;
  verifiedAnswer: string;
  confidence: number;
  confidenceLabel: string;
  verdict: Verdict;
  passes: string[];
  agents: AgentReport[];
  citations: Citation[];
  caveats: string[];
  provenance: string[];
  grounding: Grounding;
  /** Model self-report after caps, before calibration. */
  rawConfidence: number;
  calibration: CalibrationInfo;
}

export interface DraftResult {
  draftThesis: string;
  naiveAnswer: string;
  candidateCitations: { authority: string; type: string; proposition: string }[];
}

// ── Confidence label ──────────────────────────────────────────────────────────
export function confidenceLabel(c: number): string {
  if (c >= VERDICT_THRESHOLDS.CAVEAT_BELOW) return "High";
  if (c >= 70) return "Moderate";
  if (c >= VERDICT_THRESHOLDS.ABSTAIN_BELOW) return "Low — treat as a lead, not an answer";
  return "Abstain — insufficient verified support";
}

// ── Verdict derivation ────────────────────────────────────────────────────────
// Semantics: an agent "fail" means a defect in the UNTRUSTED DRAFT was caught
// and corrected — that is the system working, NOT a reason to abstain.
// Abstention is driven by genuine LOW CONFIDENCE in the corrected answer.
export function deriveVerdict(confidence: number, agents: AgentReport[], citations: Citation[]): Verdict {
  if (confidence < VERDICT_THRESHOLDS.ABSTAIN_BELOW) return "abstained";
  if (confidence < VERDICT_THRESHOLDS.CAVEAT_BELOW) return "caveated";
  const unresolved = agents.some((a) => a.status !== "pass");
  const badLaw = citations.some((c) => BAD_LAW.test(c.treatment));
  return unresolved || badLaw ? "caveated" : "verified";
}

// ── Deterministic confidence caps (live runs only) ────────────────────────────
// Applied to the model's raw self-report BEFORE calibration. Curated fixtures
// are hand-tuned and internally consistent, so they are never re-capped.
export function applyConfidenceCaps(
  rawConfidence: number,
  agents: AgentReport[],
  citations: Citation[],
): number {
  let c = clampConfidence(rawConfidence);
  const failCount = agents.filter((a) => a.status === "fail").length;
  const badLaw = citations.some((x) => BAD_LAW.test(x.treatment));
  if (failCount > 0) c = Math.min(c, CONFIDENCE_CAPS.ON_AGENT_FAIL);
  if (badLaw) c = Math.min(c, CONFIDENCE_CAPS.ON_BAD_LAW);
  return clampConfidence(c);
}

export function clampConfidence(n: number): number {
  return Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
}

// ── Finalize ──────────────────────────────────────────────────────────────────
// Assembles the user-facing result from a (already capped + calibrated)
// confidence. Adds the bad-law caveat, derives the verdict, appends the
// reconciliation provenance line, and stamps the label.
export function finalize(
  base: {
    draftThesis: string;
    verifiedAnswer: string;
    /** FINAL confidence: capped + calibrated for live runs; hand-tuned for curated. */
    confidence: number;
    agents: AgentReport[];
    citations: Citation[];
    caveats: string[];
    provenance: string[];
    rawConfidence: number;
    calibration: CalibrationInfo;
  },
  meta: {
    source: "ai" | "curated";
    question: string;
    jurisdiction: string;
    passes: string[];
    grounding?: Grounding;
  },
): VerificationResult {
  const failCount = base.agents.filter((a) => a.status === "fail").length;
  const flagCount = base.agents.filter((a) => a.status === "flag").length;
  const badLawCites = base.citations.filter((c) => BAD_LAW.test(c.treatment));
  const confidence = clampConfidence(base.confidence);

  const caveats = [...base.caveats];
  if (badLawCites.length > 0 && !caveats.some((c) => /no-longer-good-law/i.test(c))) {
    caveats.push(
      `Authority no longer good law was excluded from the basis: ${badLawCites.map((c) => c.authority).join("; ")}.`,
    );
  }

  const verdict = deriveVerdict(confidence, base.agents, base.citations);
  const calibNote = base.calibration.applied
    ? `confidence calibrated (${base.calibration.basis}; raw ${base.rawConfidence}% → ${confidence}%)`
    : `confidence uncalibrated (${base.calibration.basis})`;
  const provenance = [
    ...base.provenance,
    `Reconciliation layer: ${failCount} failed, ${flagCount} flagged, ${badLawCites.length} no-longer-good-law; ${calibNote}; final confidence ${confidence}% → ${verdict}.`,
  ];

  return {
    source: meta.source,
    question: meta.question,
    jurisdiction: meta.jurisdiction || "United States (general)",
    draftThesis: base.draftThesis,
    verifiedAnswer: base.verifiedAnswer,
    confidence,
    confidenceLabel: confidenceLabel(confidence),
    verdict,
    passes: meta.passes,
    agents: base.agents,
    citations: base.citations,
    caveats,
    provenance,
    grounding: meta.grounding ?? { used: false, passageCount: 0, passages: [] },
    rawConfidence: clampConfidence(base.rawConfidence),
    calibration: base.calibration,
  };
}

// ── Replay stability diff (pure) ──────────────────────────────────────────────
// The replay endpoint re-runs a stored question under its pinned config and asks
// "is this still the same answer?". The model is stochastic, so we do NOT expect
// bit-identical output — we expect the VERDICT and the GROUNDED-CITATION SET to
// be stable and the confidence to stay within tolerance. Centralizing the diff
// here (instead of inline in the route) makes the stability contract unit-
// testable with no HTTP/DB/model. inputHashMatch is supplied by the caller
// because it depends on the engine's hashing (which is outside this pure layer).
export interface ReplayDiffOriginal {
  verdict: string;
  confidence: number;
  groundedCitations: unknown;
  groundedCitationCount: number;
  engineVersion: string;
  modelId: string;
  draftTemperature: number | null;
  verifyTemperature: number | null;
  draftPromptVersion: string;
  verifyPromptVersion: string;
  groundingHash: string | null;
  outputHash: string;
}

export interface ReplayDiffCandidate {
  verdict: string;
  confidence: number;
  groundedCitations: string[];
  groundedCitationCount: number;
  engineVersion: string;
  modelId: string;
  draftTemperature: number | null;
  verifyTemperature: number | null;
  groundingHash: string | null;
  outputHash: string;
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

export function computeReplayDiff(
  original: ReplayDiffOriginal,
  replay: ReplayDiffCandidate,
  inputHashMatch: boolean,
): ReplayDiff {
  // Grounded-citation SET — the most meaningful stability signal. We compare the
  // normalized identifier SET (not just the count), so a run where grounded
  // membership changed but the count happened to stay equal is flagged unstable.
  const origSet = new Set<string>(Array.isArray(original.groundedCitations) ? (original.groundedCitations as string[]) : []);
  const replaySet = new Set<string>(replay.groundedCitations);
  const groundedCitationSetMatch = origSet.size === replaySet.size && [...origSet].every((id) => replaySet.has(id));

  const origGrounded = Number(original.groundedCitationCount ?? 0);
  const replayGrounded = replay.groundedCitationCount;
  const confidenceDelta = Math.abs(Number(original.confidence) - replay.confidence);

  return {
    verdictMatch: original.verdict === replay.verdict,
    groundedCitationCountMatch: origGrounded === replayGrounded,
    groundedCitationSetMatch,
    confidenceDelta,
    confidenceWithinTolerance: confidenceDelta <= CONFIDENCE_REPLAY_TOLERANCE,
    tolerance: CONFIDENCE_REPLAY_TOLERANCE,
    engineVersionMatch: original.engineVersion === replay.engineVersion,
    modelMatch: original.modelId === replay.modelId,
    temperatureMatch:
      (original.draftTemperature ?? null) === (replay.draftTemperature ?? null) &&
      (original.verifyTemperature ?? null) === (replay.verifyTemperature ?? null),
    // Prompt text is not stored historically, so a version drift means the
    // replay is NOT a strict reproduction — surface it rather than hide it.
    promptVersionMatch:
      original.draftPromptVersion === DRAFT_PROMPT_VERSION && original.verifyPromptVersion === VERIFY_PROMPT_VERSION,
    inputHashMatch,
    groundingHashMatch: (original.groundingHash ?? null) === (replay.groundingHash ?? null),
    outputHashMatch: original.outputHash === replay.outputHash,
    originalGroundedCitations: [...origSet],
    replayGroundedCitations: [...replaySet],
  };
}

// A replay is "stable" when the meaningful signals agree: same verdict, same
// grounded-citation SET, confidence within tolerance, and the run was reproduced
// under matching engine/model/prompt config. Count match and hash match are
// reported in the diff but deliberately NOT part of the stability gate.
export function isReplayStable(diff: ReplayDiff): boolean {
  return (
    diff.verdictMatch &&
    diff.groundedCitationSetMatch &&
    diff.confidenceWithinTolerance &&
    diff.engineVersionMatch &&
    diff.modelMatch &&
    diff.promptVersionMatch
  );
}

// ── Human-readable threshold contract (surfaced in the UI audit panel) ────────
export function thresholdContractText(): string {
  const { ABSTAIN_BELOW, CAVEAT_BELOW } = VERDICT_THRESHOLDS;
  return [
    `Confidence < ${ABSTAIN_BELOW}% → abstained (insufficient verified support).`,
    `${ABSTAIN_BELOW}–${CAVEAT_BELOW - 1}% → verified with caveats.`,
    `≥ ${CAVEAT_BELOW}% → verified, unless any agent is non-passing or a cited authority is no longer good law (then caveated).`,
    `Live runs are capped at ${CONFIDENCE_CAPS.ON_AGENT_FAIL}% when a draft defect is caught and ${CONFIDENCE_CAPS.ON_BAD_LAW}% when bad-law is cited, before calibration.`,
  ].join(" ");
}
