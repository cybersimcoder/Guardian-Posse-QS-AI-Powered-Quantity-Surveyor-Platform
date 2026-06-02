import { describe, it, expect } from "vitest";
import {
  applyConfidenceCaps,
  deriveVerdict,
  clampConfidence,
  finalize,
  computeReplayDiff,
  isReplayStable,
  explainReplayDiff,
  confidenceLabel,
  gateMathSummary,
  thresholdContractText,
  VERDICT_THRESHOLDS,
  CONFIDENCE_CAPS,
  CONFIDENCE_REPLAY_TOLERANCE,
  ENGINE_VERSION,
  MODEL_ID,
  DRAFT_PROMPT_VERSION,
  VERIFY_PROMPT_VERSION,
  REQUIRED_AGENT_IDS,
  type AgentReport,
  type AgentStatus,
  type Citation,
  type ReplayDiffOriginal,
  type ReplayDiffCandidate,
} from "./legalVerifyContract.js";

// ── Fixtures ───────────────────────────────────────────────────────────────
function agent(id: string, status: AgentStatus): AgentReport {
  return { id, name: id, role: "test", status, summary: "", findings: [] };
}

function passingAgents(): AgentReport[] {
  return [agent("citation", "pass"), agent("good-law", "pass"), agent("adversarial", "pass"), agent("provenance", "pass")];
}

function citation(authority: string, treatment: string): Citation {
  return { authority, type: "case", treatment, pinpoint: "" };
}

// ── clampConfidence ──────────────────────────────────────────────────────────
describe("clampConfidence", () => {
  it("rounds and clamps into [0, 100]", () => {
    expect(clampConfidence(72.4)).toBe(72);
    expect(clampConfidence(72.6)).toBe(73);
    expect(clampConfidence(-5)).toBe(0);
    expect(clampConfidence(140)).toBe(100);
  });

  it("treats non-numeric / NaN as 0 instead of producing NaN", () => {
    expect(clampConfidence(NaN)).toBe(0);
    expect(clampConfidence(Number("not-a-number"))).toBe(0);
    // @ts-expect-error — defensive: route may pass through unparsed values
    expect(clampConfidence(undefined)).toBe(0);
  });
});

// ── applyConfidenceCaps ──────────────────────────────────────────────────────
describe("applyConfidenceCaps", () => {
  it("leaves confidence untouched when no defect is caught", () => {
    expect(applyConfidenceCaps(95, passingAgents(), [citation("Smith v. Jones", "Good law")])).toBe(95);
  });

  it("caps at ON_AGENT_FAIL when any agent failed", () => {
    const agents = [agent("citation", "fail"), agent("good-law", "pass")];
    expect(applyConfidenceCaps(99, agents, [])).toBe(CONFIDENCE_CAPS.ON_AGENT_FAIL);
  });

  it("does not raise confidence below the cap (cap is a ceiling, not a floor)", () => {
    const agents = [agent("citation", "fail")];
    expect(applyConfidenceCaps(40, agents, [])).toBe(40);
  });

  it("caps at ON_BAD_LAW when a cited authority is no longer good law", () => {
    const cites = [citation("Old v. Case", "overruled by Newer v. Case")];
    expect(applyConfidenceCaps(99, passingAgents(), cites)).toBe(CONFIDENCE_CAPS.ON_BAD_LAW);
  });

  it("applies the lower of the two caps when both a fail and bad-law occur", () => {
    const agents = [agent("citation", "fail")];
    const cites = [citation("Old v. Case", "vacated")];
    // ON_BAD_LAW (80) < ON_AGENT_FAIL (84) → 80 wins
    expect(applyConfidenceCaps(99, agents, cites)).toBe(Math.min(CONFIDENCE_CAPS.ON_AGENT_FAIL, CONFIDENCE_CAPS.ON_BAD_LAW));
  });

  it("detects bad-law treatment case-insensitively across the contract vocabulary", () => {
    for (const t of ["OVERRULED", "Reversed", "vacated", "set aside", "superseded", "repealed", "abrogated", "depublished"]) {
      expect(applyConfidenceCaps(99, passingAgents(), [citation("x", t)])).toBe(CONFIDENCE_CAPS.ON_BAD_LAW);
    }
  });
});

// ── deriveVerdict ────────────────────────────────────────────────────────────
describe("deriveVerdict", () => {
  it("abstains strictly below ABSTAIN_BELOW", () => {
    expect(deriveVerdict(VERDICT_THRESHOLDS.ABSTAIN_BELOW - 1, passingAgents(), [])).toBe("abstained");
  });

  it("is caveated at exactly ABSTAIN_BELOW (boundary is inclusive of caveated)", () => {
    expect(deriveVerdict(VERDICT_THRESHOLDS.ABSTAIN_BELOW, passingAgents(), [])).toBe("caveated");
  });

  it("is caveated just below CAVEAT_BELOW even with all agents passing", () => {
    expect(deriveVerdict(VERDICT_THRESHOLDS.CAVEAT_BELOW - 1, passingAgents(), [])).toBe("caveated");
  });

  it("is verified at/above CAVEAT_BELOW with all agents passing and good law", () => {
    expect(deriveVerdict(VERDICT_THRESHOLDS.CAVEAT_BELOW, passingAgents(), [citation("x", "Good law")])).toBe("verified");
    expect(deriveVerdict(100, passingAgents(), [])).toBe("verified");
  });

  it("downgrades a high-confidence answer to caveated when any agent is non-passing", () => {
    const agents = [agent("citation", "flag"), ...passingAgents().slice(1)];
    expect(deriveVerdict(95, agents, [])).toBe("caveated");
  });

  it("downgrades a high-confidence answer to caveated when a citation is bad law", () => {
    expect(deriveVerdict(95, passingAgents(), [citation("Old", "overruled")])).toBe("caveated");
  });
});

// ── confidenceLabel ──────────────────────────────────────────────────────────
describe("confidenceLabel", () => {
  it("maps confidence bands to labels at the contract thresholds", () => {
    expect(confidenceLabel(VERDICT_THRESHOLDS.CAVEAT_BELOW)).toBe("High");
    expect(confidenceLabel(70)).toBe("Moderate");
    expect(confidenceLabel(VERDICT_THRESHOLDS.ABSTAIN_BELOW)).toContain("Low");
    expect(confidenceLabel(VERDICT_THRESHOLDS.ABSTAIN_BELOW - 1)).toContain("Abstain");
  });
});

// ── finalize ─────────────────────────────────────────────────────────────────
describe("finalize", () => {
  const baseMeta = {
    source: "ai" as const,
    question: "Is X enforceable?",
    jurisdiction: "California",
    passes: ["draft", "verify"],
  };

  it("clamps confidence, derives the verdict, and stamps the matching label", () => {
    const result = finalize(
      {
        draftThesis: "draft",
        verifiedAnswer: "answer",
        confidence: 90.6,
        agents: passingAgents(),
        citations: [citation("x", "Good law")],
        caveats: [],
        provenance: ["base line"],
        rawConfidence: 90,
        calibration: { applied: false, basis: "uncalibrated" },
      },
      baseMeta,
    );
    expect(result.confidence).toBe(91);
    expect(result.verdict).toBe("verified");
    expect(result.confidenceLabel).toBe("High");
  });

  it("appends a bad-law caveat exactly once and downgrades the verdict", () => {
    const result = finalize(
      {
        draftThesis: "draft",
        verifiedAnswer: "answer",
        confidence: 95,
        agents: passingAgents(),
        citations: [citation("Old v. Case", "overruled by Newer")],
        caveats: [],
        provenance: [],
        rawConfidence: 95,
        calibration: { applied: false, basis: "uncalibrated" },
      },
      baseMeta,
    );
    expect(result.verdict).toBe("caveated");
    const badLawCaveats = result.caveats.filter((c) => /no longer good law/i.test(c));
    expect(badLawCaveats).toHaveLength(1);
    expect(badLawCaveats[0]).toContain("Old v. Case");
  });

  it("does not duplicate a bad-law caveat that the caller already supplied", () => {
    const result = finalize(
      {
        draftThesis: "draft",
        verifiedAnswer: "answer",
        confidence: 95,
        agents: passingAgents(),
        citations: [citation("Old v. Case", "vacated")],
        caveats: ["Some no-longer-good-law authority was excluded."],
        provenance: [],
        rawConfidence: 95,
        calibration: { applied: false, basis: "uncalibrated" },
      },
      baseMeta,
    );
    const badLawCaveats = result.caveats.filter((c) => /no-longer-good-law/i.test(c));
    expect(badLawCaveats).toHaveLength(1);
  });

  it("records a reconciliation provenance line that reflects the calibration state", () => {
    const calibrated = finalize(
      {
        draftThesis: "d",
        verifiedAnswer: "a",
        confidence: 70,
        agents: passingAgents(),
        citations: [],
        caveats: [],
        provenance: [],
        rawConfidence: 88,
        calibration: { applied: true, basis: "Platt fit (golden set, n=24)" },
      },
      baseMeta,
    );
    const line = calibrated.provenance.at(-1)!;
    expect(line).toContain("confidence calibrated");
    expect(line).toContain("raw 88%");
    expect(line).toContain("70%");

    const uncalibrated = finalize(
      {
        draftThesis: "d",
        verifiedAnswer: "a",
        confidence: 88,
        agents: passingAgents(),
        citations: [],
        caveats: [],
        provenance: [],
        rawConfidence: 88,
        calibration: { applied: false, basis: "uncalibrated" },
      },
      baseMeta,
    );
    expect(uncalibrated.provenance.at(-1)!).toContain("confidence uncalibrated");
  });

  it("defaults jurisdiction and grounding when not provided", () => {
    const result = finalize(
      {
        draftThesis: "d",
        verifiedAnswer: "a",
        confidence: 90,
        agents: passingAgents(),
        citations: [],
        caveats: [],
        provenance: [],
        rawConfidence: 90,
        calibration: { applied: false, basis: "uncalibrated" },
      },
      { ...baseMeta, jurisdiction: "" },
    );
    expect(result.jurisdiction).toBe("United States (general)");
    expect(result.grounding).toEqual({ used: false, passageCount: 0, passages: [] });
  });
});

// ── computeReplayDiff / isReplayStable ───────────────────────────────────────
describe("computeReplayDiff + isReplayStable", () => {
  const original: ReplayDiffOriginal = {
    verdict: "verified",
    confidence: 88,
    groundedCitations: ["cal-bus-prof-16600", "ryan-v-ftc"],
    groundedCitationCount: 2,
    engineVersion: ENGINE_VERSION,
    modelId: MODEL_ID,
    draftTemperature: 0.7,
    verifyTemperature: 0.3,
    draftPromptVersion: DRAFT_PROMPT_VERSION,
    verifyPromptVersion: VERIFY_PROMPT_VERSION,
    groundingHash: "gh-1",
    outputHash: "oh-1",
  };

  function candidate(overrides: Partial<ReplayDiffCandidate> = {}): ReplayDiffCandidate {
    return {
      verdict: "verified",
      confidence: 88,
      groundedCitations: ["cal-bus-prof-16600", "ryan-v-ftc"],
      groundedCitationCount: 2,
      engineVersion: ENGINE_VERSION,
      modelId: MODEL_ID,
      draftTemperature: 0.7,
      verifyTemperature: 0.3,
      groundingHash: "gh-1",
      outputHash: "oh-1",
      ...overrides,
    };
  }

  it("reports a fully matching replay as stable", () => {
    const diff = computeReplayDiff(original, candidate(), true);
    expect(diff.groundedCitationSetMatch).toBe(true);
    expect(diff.groundedCitationCountMatch).toBe(true);
    expect(diff.confidenceDelta).toBe(0);
    expect(diff.confidenceWithinTolerance).toBe(true);
    expect(isReplayStable(diff)).toBe(true);
  });

  // The bug class the set-comparison fix addresses: grounded-citation MEMBERSHIP
  // changed but the COUNT stayed equal. A count-only check would call this stable.
  it("flags the replay UNSTABLE when the grounded-citation set differs at equal count", () => {
    const diff = computeReplayDiff(
      original,
      candidate({ groundedCitations: ["cal-bus-prof-16600", "different-authority"] }),
      true,
    );
    expect(diff.groundedCitationCountMatch).toBe(true); // count is identical…
    expect(diff.groundedCitationSetMatch).toBe(false); // …but the SET diverged
    expect(isReplayStable(diff)).toBe(false);
  });

  it("ignores grounded-citation ordering (set semantics, not list equality)", () => {
    const diff = computeReplayDiff(
      original,
      candidate({ groundedCitations: ["ryan-v-ftc", "cal-bus-prof-16600"] }),
      true,
    );
    expect(diff.groundedCitationSetMatch).toBe(true);
    expect(isReplayStable(diff)).toBe(true);
  });

  it("treats a missing/non-array stored grounded-citation list as the empty set", () => {
    const diff = computeReplayDiff(
      { ...original, groundedCitations: undefined },
      candidate({ groundedCitations: [], groundedCitationCount: 0 }),
      true,
    );
    expect(diff.originalGroundedCitations).toEqual([]);
    expect(diff.groundedCitationSetMatch).toBe(true);
  });

  it("flags confidence drift beyond tolerance as unstable but keeps it stable at the boundary", () => {
    const atBoundary = computeReplayDiff(
      original,
      candidate({ confidence: original.confidence - CONFIDENCE_REPLAY_TOLERANCE }),
      true,
    );
    expect(atBoundary.confidenceDelta).toBe(CONFIDENCE_REPLAY_TOLERANCE);
    expect(atBoundary.confidenceWithinTolerance).toBe(true);
    expect(isReplayStable(atBoundary)).toBe(true);

    const beyond = computeReplayDiff(
      original,
      candidate({ confidence: original.confidence - CONFIDENCE_REPLAY_TOLERANCE - 1 }),
      true,
    );
    expect(beyond.confidenceWithinTolerance).toBe(false);
    expect(isReplayStable(beyond)).toBe(false);
  });

  it("flags a verdict change as unstable", () => {
    const diff = computeReplayDiff(original, candidate({ verdict: "caveated" }), true);
    expect(diff.verdictMatch).toBe(false);
    expect(isReplayStable(diff)).toBe(false);
  });

  it("flags engine, model, and prompt drift as unstable", () => {
    expect(isReplayStable(computeReplayDiff(original, candidate({ engineVersion: "9.9.9" }), true))).toBe(false);
    expect(isReplayStable(computeReplayDiff(original, candidate({ modelId: "other-model" }), true))).toBe(false);
    expect(
      isReplayStable(computeReplayDiff({ ...original, draftPromptVersion: "draft-v0" }, candidate(), true)),
    ).toBe(false);
  });

  it("reports count, temperature, hash, and input-hash drift in the diff WITHOUT gating stability on them", () => {
    const diff = computeReplayDiff(
      original,
      candidate({
        groundedCitations: ["cal-bus-prof-16600", "ryan-v-ftc", "extra"],
        groundedCitationCount: 3,
        verifyTemperature: 0.9,
        groundingHash: "gh-2",
        outputHash: "oh-2",
      }),
      false,
    );
    expect(diff.groundedCitationCountMatch).toBe(false);
    expect(diff.temperatureMatch).toBe(false);
    expect(diff.groundingHashMatch).toBe(false);
    expect(diff.outputHashMatch).toBe(false);
    expect(diff.inputHashMatch).toBe(false);
    // …but stability already fails here because the grounded SET also diverged.
    expect(diff.groundedCitationSetMatch).toBe(false);
    expect(isReplayStable(diff)).toBe(false);
  });
});

// ── explainReplayDiff ────────────────────────────────────────────────────────
describe("explainReplayDiff", () => {
  const original: ReplayDiffOriginal = {
    verdict: "verified",
    confidence: 88,
    groundedCitations: ["cal-bus-prof-16600", "ryan-v-ftc"],
    groundedCitationCount: 2,
    engineVersion: ENGINE_VERSION,
    modelId: MODEL_ID,
    draftTemperature: 0.7,
    verifyTemperature: 0.3,
    draftPromptVersion: DRAFT_PROMPT_VERSION,
    verifyPromptVersion: VERIFY_PROMPT_VERSION,
    groundingHash: "gh-1",
    outputHash: "oh-1",
  };

  function candidate(overrides: Partial<ReplayDiffCandidate> = {}): ReplayDiffCandidate {
    return {
      verdict: "verified",
      confidence: 88,
      groundedCitations: ["cal-bus-prof-16600", "ryan-v-ftc"],
      groundedCitationCount: 2,
      engineVersion: ENGINE_VERSION,
      modelId: MODEL_ID,
      draftTemperature: 0.7,
      verifyTemperature: 0.3,
      groundingHash: "gh-1",
      outputHash: "oh-1",
      ...overrides,
    };
  }

  it("agrees with isReplayStable and surfaces no reason when stable", () => {
    const diff = computeReplayDiff(original, candidate(), true);
    const ex = explainReplayDiff(diff);
    expect(ex.stable).toBe(true);
    expect(ex.primaryReason).toBeNull();
    expect(ex.status).toContain("Stable");
  });

  it("maps every diff field to a human-readable explanation", () => {
    const diff = computeReplayDiff(original, candidate(), true);
    const ex = explainReplayDiff(diff);
    const keys = ex.fields.map((f) => f.key);
    expect(keys).toEqual([
      "verdict",
      "groundedCitationSet",
      "confidence",
      "engineVersion",
      "model",
      "promptVersion",
      "groundedCitationCount",
      "temperature",
      "inputHash",
      "groundingHash",
      "outputHash",
    ]);
    for (const f of ex.fields) {
      expect(f.label.length).toBeGreaterThan(0);
      expect(f.explanation.length).toBeGreaterThan(0);
    }
  });

  it("marks exactly the gating fields that isReplayStable keys on", () => {
    const ex = explainReplayDiff(computeReplayDiff(original, candidate(), true));
    const gating = ex.fields.filter((f) => f.gating).map((f) => f.key);
    expect(gating).toEqual(["verdict", "groundedCitationSet", "confidence", "engineVersion", "model", "promptVersion"]);
  });

  it("reports a changed grounded-citation set as the primary reason", () => {
    const diff = computeReplayDiff(original, candidate({ groundedCitations: ["cal-bus-prof-16600", "other"] }), true);
    const ex = explainReplayDiff(diff);
    expect(ex.stable).toBe(false);
    expect(ex.primaryReason).toBe("grounded authorities changed");
    expect(ex.status).toBe("Unstable — grounded authorities changed");
  });

  it("reports confidence drift with the magnitude when that is the sole failure", () => {
    const delta = CONFIDENCE_REPLAY_TOLERANCE + 6;
    const diff = computeReplayDiff(original, candidate({ confidence: original.confidence - delta }), true);
    const ex = explainReplayDiff(diff);
    expect(ex.stable).toBe(false);
    expect(ex.primaryReason).toBe(`confidence drifted ${delta}% (tolerance ±${CONFIDENCE_REPLAY_TOLERANCE}%)`);
  });

  it("prioritizes a verdict change over other concurrent drift", () => {
    const diff = computeReplayDiff(
      original,
      candidate({ verdict: "caveated", confidence: 0, groundedCitations: ["x"] }),
      true,
    );
    const ex = explainReplayDiff(diff);
    expect(ex.primaryReason).toBe("verdict changed");
  });
});

// ── gateMathSummary ──────────────────────────────────────────────────────────
describe("gateMathSummary", () => {
  const summary = gateMathSummary();

  it("ties thresholds, caps, tolerance, and version to the engine constants", () => {
    expect(summary.engineVersion).toBe(ENGINE_VERSION);
    expect(summary.thresholds.abstainBelow).toBe(VERDICT_THRESHOLDS.ABSTAIN_BELOW);
    expect(summary.thresholds.caveatBelow).toBe(VERDICT_THRESHOLDS.CAVEAT_BELOW);
    expect(summary.caps.onAgentFail).toBe(CONFIDENCE_CAPS.ON_AGENT_FAIL);
    expect(summary.caps.onBadLaw).toBe(CONFIDENCE_CAPS.ON_BAD_LAW);
    expect(summary.replayTolerance).toBe(CONFIDENCE_REPLAY_TOLERANCE);
    expect(summary.requiredAgents).toEqual(REQUIRED_AGENT_IDS);
  });

  it("exposes the five gate stages in order with non-empty intent and rule", () => {
    expect(summary.stages.map((s) => s.id)).toEqual([
      "quorum",
      "caps",
      "calibration",
      "verdict",
      "stability",
    ]);
    for (const stage of summary.stages) {
      expect(stage.title.length).toBeGreaterThan(0);
      expect(stage.intent.length).toBeGreaterThan(0);
      expect(stage.rule.length).toBeGreaterThan(0);
    }
  });

  it("documents what is deliberately withheld, each with a reason", () => {
    const items = summary.withheld.map((w) => w.item.toLowerCase()).join(" ");
    expect(items).toContain("prompt");
    expect(items).toContain("calibration");
    expect(items).toContain("retrieval");
    for (const w of summary.withheld) expect(w.why.length).toBeGreaterThan(0);
  });

  it("reuses the one-line threshold contract", () => {
    expect(summary.thresholdContract).toBe(thresholdContractText());
  });

  it("does not leak the actual numeric thresholds being self-contradictory", () => {
    // The verdict stage rule must mention both decision boundaries verbatim.
    const verdict = summary.stages.find((s) => s.id === "verdict")!;
    expect(verdict.rule).toContain(String(VERDICT_THRESHOLDS.ABSTAIN_BELOW));
    expect(verdict.rule).toContain(String(VERDICT_THRESHOLDS.CAVEAT_BELOW));
  });
});
