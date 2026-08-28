import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  candidateBindingDigest,
  MEZA2629_FILING_INPUTS,
  ProcessEvidenceLog,
  sha256,
  verifyEvidenceBundle,
} from "./gpMeza2629Shared.js";
import {
  createSyntheticFrames,
  runEvidenceDecode,
  runFrameWindowIntegrity,
  runKeyframeRecovery,
  runMeza2629Proof,
  runOutcomeCompiler,
} from "./gpMeza2629Proof.js";

const now = () => 1_704_067_200_000;

describe("GP-MEZA-26 through GP-MEZA-29 proof plane", () => {
  it("binds the exact immutable application and drawing bytes", () => {
    for (const filing of Object.values(MEZA2629_FILING_INPUTS)) {
      expect(
        createHash("sha256")
          .update(readFileSync(resolve(process.cwd(), "../..", filing.applicationSourcePath)))
          .digest("hex"),
      ).toBe(filing.applicationSha256);
      expect(
        createHash("sha256")
          .update(readFileSync(resolve(process.cwd(), "../..", filing.drawingSourcePath)))
          .digest("hex"),
      ).toBe(filing.drawingSha256);
    }
  });

  it("proves exact synthetic frame recovery through codeword and Nucleus-compatible processing", () => {
    const report = runMeza2629Proof({ seed: "exact-round-trip", mode: "lossless" });
    expect(report.exactFrameRecovery).toBe(true);
    expect(report.invariants.losslessRoundTrip).toBe(true);
    expect(report.stages["GP-MEZA-26"].decision).toBe("ACCEPTED");
    expect(report.stages["GP-MEZA-27"].detail.continuityRestored).toBe(true);
    expect(report.stages["GP-MEZA-28"].detail.quality).toBe("BYTE_EXACT");
    expect(report.stages["GP-MEZA-29"].decision).toBe("ACCEPTED");
    expect(JSON.stringify(report)).not.toContain("GP-MEZA-SYNTHETIC-LINAC|");
  });

  it("labels lossy output as degraded and never as exact frame recovery", () => {
    const report = runMeza2629Proof({ seed: "lossy-boundary", mode: "lossy" });
    expect(report.exactFrameRecovery).toBe(false);
    expect(report.invariants.lossyBoundary).toBe(true);
    expect(report.stages["GP-MEZA-26"].decision).not.toBe("ACCEPTED");
    expect(report.stages["GP-MEZA-28"].detail.quality).toBe("NON_EQUIVALENT_LOSSY");
    expect(report.stages["GP-MEZA-29"].decision).toBe("UNRESOLVED");
  });

  it("detects alteration, deletion, reordering, replay, and coding-context mismatch", () => {
    const binding = candidateBindingDigest("GP-MEZA-26");
    const clean = createSyntheticFrames("adversarial-frame-window");

    const altered = structuredClone(clean);
    altered[3]!.decodedPayloadDigest = sha256("altered");
    expect(runFrameWindowIntegrity(altered, binding, undefined, clean[0]!.captureContextDigest).detail.reasons.join("|")).toContain(
      "FRAME_COMMITMENT_MISMATCH",
    );

    const deleted = clean.filter((frame) => frame.index !== 2);
    expect(runFrameWindowIntegrity(deleted, binding, undefined, clean[0]!.captureContextDigest).detail.reasons.join("|")).toContain(
      "FRAME_WINDOW_SEQUENCE_MISMATCH",
    );

    const reordered = structuredClone(clean);
    [reordered[1], reordered[2]] = [reordered[2]!, reordered[1]!];
    expect(runFrameWindowIntegrity(reordered, binding, undefined, clean[0]!.captureContextDigest).detail.reasons.join("|")).toContain(
      "FRAME_REORDER_OR_REPLAY",
    );

    const replayed = structuredClone(clean);
    replayed[2] = structuredClone(replayed[1]!);
    expect(runFrameWindowIntegrity(replayed, binding, undefined, clean[0]!.captureContextDigest).decision).toBe("DENIED");

    const wrongContext = structuredClone(clean);
    wrongContext[4]!.windowIndex = 9;
    expect(runFrameWindowIntegrity(wrongContext, binding, undefined, clean[0]!.captureContextDigest).decision).toBe("DENIED");

    const alternateContext = createSyntheticFrames("valid-but-wrong-capture-context");
    expect(
      runFrameWindowIntegrity(
        alternateContext,
        binding,
        undefined,
        clean[0]!.captureContextDigest,
      ).detail.reasons.join("|"),
    ).toContain("CAPTURE_CONTEXT_MISMATCH");
  });

  it("reports exact replay gaps and fails closed when a source frame is unavailable", () => {
    const frames = createSyntheticFrames("recovery");
    const integrity = runFrameWindowIntegrity(
      frames,
      candidateBindingDigest("GP-MEZA-26"),
      undefined,
      frames[0]!.captureContextDigest,
    );
    const recovery = runKeyframeRecovery(
      frames,
      integrity,
      candidateBindingDigest("GP-MEZA-27"),
      new ProcessEvidenceLog("GP-MEZA-27", now),
      {
        gapIndexes: [10, 11],
        availableIndexes: frames.map((frame) => frame.index).filter((index) => index !== 11),
      },
    );
    expect(recovery.detail.gapIndexes).toEqual([10, 11]);
    expect(recovery.detail.continuityRestored).toBe(false);
    expect(recovery.decision).toBe("DEFERRED");
    expect(recovery.detail.reason).toContain("REPLAY_GAP_UNAVAILABLE:11");
    expect(recovery.detail.sourceFramesAvailable).toBe(1);
  });

  it("preserves deferred and degraded decode states under declared ceilings", () => {
    const frames = createSyntheticFrames("resource-ceiling");
    const integrity = runFrameWindowIntegrity(
      frames,
      candidateBindingDigest("GP-MEZA-26"),
      undefined,
      frames[0]!.captureContextDigest,
    );
    const recovery = runKeyframeRecovery(
      frames,
      integrity,
      candidateBindingDigest("GP-MEZA-27"),
    );
    const deferred = runEvidenceDecode(
      frames,
      recovery,
      candidateBindingDigest("GP-MEZA-28"),
      undefined,
      { maxWorkItems: 4 },
    );
    expect(deferred.decision).toBe("DEFERRED");
    expect(deferred.detail.deferredIndexes.length).toBe(frames.length - 4);
    expect(deferred.detail.complete).toBe(false);
  });

  it("keeps unsupported security paths unresolved unless a concrete observation is supplied", () => {
    const base = runMeza2629Proof({ seed: "security-boundary" });
    expect(base.stages["GP-MEZA-29"].detail.unresolvedPaths).toContain(
      "cybersecurity-posture-not-established-by-video-proof",
    );

    const frames = createSyntheticFrames("security-linked");
    const integrity = runFrameWindowIntegrity(
      frames,
      candidateBindingDigest("GP-MEZA-26"),
      undefined,
      frames[0]!.captureContextDigest,
    );
    const recovery = runKeyframeRecovery(frames, integrity, candidateBindingDigest("GP-MEZA-27"));
    const decode = runEvidenceDecode(frames, recovery, candidateBindingDigest("GP-MEZA-28"));
    const observationDigest = sha256("concrete-security-observation");
    const observationLog = new ProcessEvidenceLog("GP-MEZA-29", now);
    observationLog.append(
      "ACCEPTED",
      { scope: "synthetic transport replay decision", controlDecision: "BLOCKED" },
      { observation: observationDigest },
      ["VERIFIED-SECURITY-OBSERVATION"],
    );
    const linked = runOutcomeCompiler(
      integrity,
      recovery,
      decode,
      candidateBindingDigest("GP-MEZA-29"),
      undefined,
      {
        observationDigest,
        scope: "synthetic transport replay decision",
        controlDecision: "BLOCKED",
        evidenceBundle: observationLog.bundle(),
      },
    );
    expect(linked.detail.securityLink?.controlDecision).toBe("BLOCKED");
    expect(linked.detail.edges.some((edge) => edge.type === "OBSERVED_WITH")).toBe(true);
  });

  it("detects tamper, deletion, reordering, wrong docket, and anchor truncation", () => {
    const log = new ProcessEvidenceLog("GP-MEZA-26", now);
    log.append("ACCEPTED", { index: 1 }, { frame: sha256("one") });
    log.append("DENIED", { index: 2 }, { frame: sha256("two") });
    const bundle = log.bundle();
    expect(verifyEvidenceBundle(bundle, { headHash: bundle.headHash, count: 2 }).valid).toBe(true);
    expect(verifyEvidenceBundle({ ...bundle, events: [...bundle.events].reverse() }).valid).toBe(false);
    expect(verifyEvidenceBundle({ ...bundle, events: [bundle.events[1]!] }).valid).toBe(false);
    expect(verifyEvidenceBundle({ ...bundle, docket: "GP-MEZA-27" }).valid).toBe(false);
    expect(verifyEvidenceBundle(bundle, { headHash: bundle.headHash, count: 3 }).valid).toBe(false);
  });
});