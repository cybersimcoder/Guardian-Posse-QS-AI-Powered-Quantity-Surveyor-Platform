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

// ── Human-readable replay explanation (pure) ──────────────────────────────────
// Turns the structured ReplayDiff into plain-language labels a reviewer can read
// without parsing raw booleans. Every diff field maps to an explanation, the
// gating fields (those isReplayStable() keys on) are marked, and when a replay
// is unstable the PRIMARY reason is surfaced. This reuses isReplayStable() for
// the stable/unstable decision so there is no duplicated stability logic here.
export interface ReplayDiffFieldExplanation {
  /** Stable identifier for the diff field. */
  key: string;
  /** Short human-readable label. */
  label: string;
  /** Whether this signal matched. */
  ok: boolean;
  /** True iff this signal is part of the stability gate (isReplayStable). */
  gating: boolean;
  /** Plain-language explanation of the current state of this signal. */
  explanation: string;
}

export interface ReplayDiffExplanation {
  stable: boolean;
  /** Top-level status line; includes the primary reason when unstable. */
  status: string;
  /** Primary reason the replay is unstable, or null when stable. */
  primaryReason: string | null;
  /** Per-field plain-language explanations (gating fields first). */
  fields: ReplayDiffFieldExplanation[];
}

function fmtGroundedSet(ids: string[]): string {
  return ids.length > 0 ? ids.join(", ") : "none";
}

// Priority-ordered primary reason. Order mirrors the stability gate so the most
// consequential drift is reported first. Only ever called for unstable diffs.
function primaryUnstableReason(diff: ReplayDiff): string {
  if (!diff.verdictMatch) return "verdict changed";
  if (!diff.groundedCitationSetMatch) return "grounded authorities changed";
  if (!diff.confidenceWithinTolerance)
    return `confidence drifted ${diff.confidenceDelta}% (tolerance ±${diff.tolerance}%)`;
  if (!diff.engineVersionMatch) return "engine version changed";
  if (!diff.modelMatch) return "model changed";
  if (!diff.promptVersionMatch) return "prompt version changed";
  return "drift detected";
}

export function explainReplayDiff(diff: ReplayDiff): ReplayDiffExplanation {
  const fields: ReplayDiffFieldExplanation[] = [
    // ── Gating signals (drive stable/unstable) ──
    {
      key: "verdict",
      label: "Verdict",
      ok: diff.verdictMatch,
      gating: true,
      explanation: diff.verdictMatch
        ? "The replay reached the same verdict."
        : "The replay reached a different verdict.",
    },
    {
      key: "groundedCitationSet",
      label: "Grounded authorities",
      ok: diff.groundedCitationSetMatch,
      gating: true,
      explanation: diff.groundedCitationSetMatch
        ? "The replay grounded to the same set of authorities."
        : `The grounded authorities changed (original: ${fmtGroundedSet(diff.originalGroundedCitations)}; replay: ${fmtGroundedSet(diff.replayGroundedCitations)}).`,
    },
    {
      key: "confidence",
      label: "Confidence drift",
      ok: diff.confidenceWithinTolerance,
      gating: true,
      explanation: diff.confidenceWithinTolerance
        ? `Confidence drifted ${diff.confidenceDelta}%, within the ±${diff.tolerance}% tolerance.`
        : `Confidence drifted ${diff.confidenceDelta}%, beyond the ±${diff.tolerance}% tolerance.`,
    },
    {
      key: "engineVersion",
      label: "Engine version",
      ok: diff.engineVersionMatch,
      gating: true,
      explanation: diff.engineVersionMatch
        ? "Replayed under the same engine version."
        : "The engine version changed since the original run, so this is not a strict reproduction.",
    },
    {
      key: "model",
      label: "Model",
      ok: diff.modelMatch,
      gating: true,
      explanation: diff.modelMatch
        ? "Replayed against the same model."
        : "A different model produced the replay.",
    },
    {
      key: "promptVersion",
      label: "Prompt version",
      ok: diff.promptVersionMatch,
      gating: true,
      explanation: diff.promptVersionMatch
        ? "Replayed with the same prompt versions."
        : "Prompt text is not stored historically — a version drift means this is not a strict reproduction.",
    },
    // ── Reported-only signals (NOT part of the stability gate) ──
    {
      key: "groundedCitationCount",
      label: "Grounded-citation count",
      ok: diff.groundedCitationCountMatch,
      gating: false,
      explanation: diff.groundedCitationCountMatch
        ? "The number of grounded authorities matched."
        : "The number of grounded authorities differed (reported, not a stability gate).",
    },
    {
      key: "temperature",
      label: "Sampling temperature",
      ok: diff.temperatureMatch,
      gating: false,
      explanation: diff.temperatureMatch
        ? "Sampling temperatures matched."
        : "Sampling temperatures differed (reported, not a stability gate).",
    },
    {
      key: "inputHash",
      label: "Input hash",
      ok: diff.inputHashMatch,
      gating: false,
      explanation: diff.inputHashMatch
        ? "The replay used an identical question and jurisdiction input."
        : "The input hash differed (reported, not a stability gate).",
    },
    {
      key: "groundingHash",
      label: "Grounding snapshot",
      ok: diff.groundingHashMatch,
      gating: false,
      explanation: diff.groundingHashMatch
        ? "The retrieved grounding snapshot was identical."
        : "The grounding snapshot differed (reported, not a stability gate).",
    },
    {
      key: "outputHash",
      label: "Output hash",
      ok: diff.outputHashMatch,
      gating: false,
      explanation: diff.outputHashMatch
        ? "The output was byte-for-byte identical."
        : "The output was not byte-for-byte identical — expected for a stochastic model (reported, not a stability gate).",
    },
  ];

  const stable = isReplayStable(diff);
  const primaryReason = stable ? null : primaryUnstableReason(diff);
  const status = stable ? "Stable — reproduced within tolerance" : `Unstable — ${primaryReason}`;
  return { stable, status, primaryReason, fields };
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

// ── Public gate-math summary (intent, not secrets) ────────────────────────────
// A structured, presentable description of HOW the verification gate scores
// itself, assembled from the same constants the engine actually enforces — so
// the documentation can never drift from the running thresholds. This is meant
// for the public "math behind the gate" explainer. It conveys the INTENT and
// the exact decision boundaries (which are not secret — a verdict you can't
// reason about can't be trusted) while deliberately WITHHOLDING the proprietary
// internals (prompt templates, calibration coefficients, retrieval tuning).
export interface GateMathStage {
  /** Stable identifier. */
  id: string;
  /** Short stage title. */
  title: string;
  /** What this stage does and the trust property it provides. */
  intent: string;
  /** The concrete rule, with the exact numbers the engine enforces. */
  rule: string;
}

export interface GateMathSummary {
  engineVersion: string;
  thresholds: { abstainBelow: number; caveatBelow: number };
  caps: { onAgentFail: number; onBadLaw: number };
  replayTolerance: number;
  requiredAgents: readonly string[];
  /** Ordered description of each guard the answer passes through. */
  stages: GateMathStage[];
  /** What we deliberately do not expose, each with the reason. */
  withheld: { item: string; why: string }[];
  /** One-line plain-language threshold contract (reused from above). */
  thresholdContract: string;
}

export function gateMathSummary(): GateMathSummary {
  const { ABSTAIN_BELOW, CAVEAT_BELOW } = VERDICT_THRESHOLDS;
  const { ON_AGENT_FAIL, ON_BAD_LAW } = CONFIDENCE_CAPS;
  return {
    engineVersion: ENGINE_VERSION,
    thresholds: { abstainBelow: ABSTAIN_BELOW, caveatBelow: CAVEAT_BELOW },
    caps: { onAgentFail: ON_AGENT_FAIL, onBadLaw: ON_BAD_LAW },
    replayTolerance: CONFIDENCE_REPLAY_TOLERANCE,
    requiredAgents: REQUIRED_AGENT_IDS,
    stages: [
      {
        id: "quorum",
        title: "Agent quorum",
        intent:
          "No answer is scored until all four independent agents have reported. A partial audit is never presented as verified — missing scrutiny is treated as scrutiny that failed.",
        rule: `All ${REQUIRED_AGENT_IDS.length} agents (${REQUIRED_AGENT_IDS.join(", ")}) must return a report before a verdict is computed.`,
      },
      {
        id: "caps",
        title: "Deterministic confidence caps",
        intent:
          "The model's self-reported confidence is never taken at face value when a defect was caught. A caught defect means the draft was wrong — that is the system working, not grounds to claim certainty.",
        rule: `On any agent "fail", live confidence is capped at ${ON_AGENT_FAIL}%. If a cited authority is no longer good law, it is capped at ${ON_BAD_LAW}%. Caps apply before calibration.`,
      },
      {
        id: "calibration",
        title: "Confidence calibration",
        intent:
          "A self-report is not a probability. Confidence is mapped through a calibrator fitted on a labeled eval set, so the number means \"estimated probability the verdict is correct.\" When no trustworthy fit exists we do not fake precision — we pass the raw number through and label it uncalibrated.",
        rule: "Platt scaling fitted offline against the golden eval set (outcome = did the verdict match expected). Applied only when the fit clears a minimum-sample heuristic; otherwise reported as uncalibrated.",
      },
      {
        id: "verdict",
        title: "Verdict thresholds",
        intent:
          "The verification layer — not the model — has the final say. Abstention is driven by genuine low confidence in the corrected answer, not by the mere presence of a caught defect.",
        rule: `< ${ABSTAIN_BELOW}% → abstained. ${ABSTAIN_BELOW}–${CAVEAT_BELOW - 1}% → caveated. ≥ ${CAVEAT_BELOW}% → verified, unless any agent is non-passing or a cited authority is no longer good law (then caveated).`,
      },
      {
        id: "stability",
        title: "Replay stability",
        intent:
          "A stochastic model is held to a measurable bar. Every run is re-runnable under its pinned config; we don't demand bit-identical output, we demand the meaningful signals hold.",
        rule: `A replay is "stable" when the verdict matches, the grounded-authority SET matches, confidence drifts ≤ ${CONFIDENCE_REPLAY_TOLERANCE}%, and engine/model/prompt versions match.`,
      },
    ],
    withheld: [
      {
        item: "Prompt templates",
        why: "The drafting and agent prompts are the engineered core; we version them (and detect version drift on replay) but do not publish their text.",
      },
      {
        item: "Calibration coefficients",
        why: "The fitted Platt parameters are derived from our private eval set; we publish what the calibration MEANS and when it applies, not the fitted numbers.",
      },
      {
        item: "Retrieval tuning",
        why: "Chunking bounds, ranking, and jurisdiction-boost weights are surfaced as behavior (recall-first OR retrieval, soft jurisdiction boost) without the exact constants.",
      },
    ],
    thresholdContract: thresholdContractText(),
  };
}
