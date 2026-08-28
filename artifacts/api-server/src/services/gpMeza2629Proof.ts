import { nc2DecodeStrict, nc2Encode } from "../lib/embeddedCodec.js";
import {
  candidateBindingDigest,
  MEZA2629_GENESIS,
  MEZA2629_HONESTY,
  type EvidenceBundle,
  type EvidenceEvent,
  type MezaDecision,
  ProcessEvidenceLog,
  sha256,
  verifyEvidenceBundle,
} from "./gpMeza2629Shared.js";

export type FrameMode = "lossless" | "lossy";

export type SyntheticFrame = {
  index: number;
  windowIndex: number;
  ptsUs: number;
  keyframe: boolean;
  sourcePayloadDigest: string;
  decodedPayloadDigest: string;
  encodedDigest: string;
  encodedBytes: number;
  codebookDigest: string;
  codeword: string;
  captureContextDigest: string;
  frameCommitment: string;
  exactFrameRecovery: boolean;
};

type ProofResult<T> = {
  decision: MezaDecision;
  receipt: EvidenceEvent | null;
  bundle: EvidenceBundle;
  detail: T;
};

const FRAME_WINDOW_SIZE = 4;
const GOP_SIZE = 8;
const MAX_FRAMES = 64;
const HEX_DIGEST = /^[a-f0-9]{64}$/;

const isAccepted = (result: { decision: MezaDecision }): boolean =>
  result.decision === "ACCEPTED";

function isDigest(value: unknown): value is string {
  return typeof value === "string" && HEX_DIGEST.test(value);
}

function framePayload(seed: string, index: number): Buffer {
  const body = sha256(`${seed}|synthetic-linac-frame|${index}`);
  return Buffer.from(
    `GP-MEZA-SYNTHETIC-LINAC|${seed}|frame=${index}|content=${body}`,
    "utf8",
  );
}

function makeCodebook(seed: string): {
  digest: string;
  entries: readonly string[];
} {
  const entries = ["frame-index", "pts-us", "payload-digest", "window-index", "gop"];
  return {
    digest: sha256({ seed, revision: "synthetic-linac-codebook/v1", entries }),
    entries,
  };
}

export function captureContextDigest(
  seed: string,
  mode: FrameMode,
  frameCount: number,
): string {
  return sha256({
    schema: "gp-meza-26-capture-context/v1",
    docket: "GP-MEZA-26",
    candidateBindingDigest: candidateBindingDigest("GP-MEZA-26"),
    seed,
    mode,
    frameCount,
    frameWindowSize: FRAME_WINDOW_SIZE,
    gopSize: GOP_SIZE,
  });
}

function frameCommitment(frame: {
  index: number;
  windowIndex: number;
  ptsUs: number;
  keyframe: boolean;
  decodedPayloadDigest: string;
  codebookDigest: string;
  codeword: string;
  captureContextDigest: string;
  predecessorDigest: string;
}): string {
  return sha256(frame);
}

export function createSyntheticFrames(
  seed: string,
  mode: FrameMode = "lossless",
  frameCount = 24,
): SyntheticFrame[] {
  if (!seed.trim()) throw new Error("synthetic proof seed is required");
  if (!Number.isInteger(frameCount) || frameCount < 4 || frameCount > MAX_FRAMES) {
    throw new Error(`frameCount must be an integer between 4 and ${MAX_FRAMES}`);
  }

  const codebook = makeCodebook(seed);
  const contextDigest = captureContextDigest(seed, mode, frameCount);
  const frames: SyntheticFrame[] = [];
  let predecessorDigest = MEZA2629_GENESIS;

  for (let index = 0; index < frameCount; index++) {
    const source = framePayload(seed, index);
    const sourcePayloadDigest = sha256(source);
    // The embedded NC2 codec operates on strings. Base64 preserves the exact
    // synthetic bytes through the existing Nucleus-compatible bridge.
    const encoded = nc2Encode(source.toString("base64"));
    const decoded = nc2DecodeStrict(encoded.compressed, { maxOutputBytes: 256 * 1024 });
    const decodedBytes = Buffer.from(decoded.data, "base64");
    if (!decodedBytes.equals(source)) {
      throw new Error(`Nucleus-compatible round trip failed for frame ${index}`);
    }

    // Lossy mode is intentionally a visible boundary case. It uses the same
    // codec path, then records a deterministic transformed payload instead of
    // mislabeling it as byte-exact evidence.
    if (mode === "lossy" && index % 3 === 1) {
      decodedBytes[decodedBytes.length - 1] ^= 0x01;
    }
    const decodedPayloadDigest = sha256(decodedBytes);
    const codeword = sha256({
      codebookDigest: codebook.digest,
      frameIndex: index,
      payloadDigest: decodedPayloadDigest,
    }).slice(0, 8);
    const current = {
      index,
      windowIndex: Math.floor(index / FRAME_WINDOW_SIZE),
      ptsUs: index * 33_333,
      keyframe: index % GOP_SIZE === 0,
      decodedPayloadDigest,
      codebookDigest: codebook.digest,
      codeword,
      captureContextDigest: contextDigest,
      predecessorDigest,
    };
    const commitment = frameCommitment(current);
    const frame: SyntheticFrame = {
      index,
      windowIndex: current.windowIndex,
      ptsUs: current.ptsUs,
      keyframe: current.keyframe,
      sourcePayloadDigest,
      decodedPayloadDigest,
      encodedDigest: sha256(Buffer.from(encoded.compressed, "base64")),
      encodedBytes: encoded.compressedBytes,
      codebookDigest: codebook.digest,
      codeword,
      captureContextDigest: contextDigest,
      frameCommitment: commitment,
      exactFrameRecovery: sourcePayloadDigest === decodedPayloadDigest,
    };
    frames.push(frame);
    predecessorDigest = commitment;
  }
  return frames;
}

export type FrameIntegrityDetail = {
  frameCount: number;
  windowCount: number;
  acceptedWindows: number[];
  rejectedWindows: number[];
  reasons: string[];
  exactFrameRecovery: boolean;
  windowDigests: Array<{
    windowIndex: number;
    frameIndexes: number[];
    digest: string;
    decision: MezaDecision;
  }>;
};

export function runFrameWindowIntegrity(
  frames: readonly SyntheticFrame[],
  binding: string,
  log = new ProcessEvidenceLog("GP-MEZA-26"),
  expectedCaptureContextDigest?: string,
): ProofResult<FrameIntegrityDetail> {
  const acceptedWindows: number[] = [];
  const rejectedWindows: number[] = [];
  const reasons: string[] = [];
  const windowDigests: FrameIntegrityDetail["windowDigests"] = [];
  const grouped = new Map<number, SyntheticFrame[]>();

  for (const frame of frames) {
    const group = grouped.get(frame.windowIndex) ?? [];
    group.push(frame);
    grouped.set(frame.windowIndex, group);
  }

  let previousFrame: SyntheticFrame | undefined;
  if (!isDigest(expectedCaptureContextDigest)) {
    reasons.push("CAPTURE_CONTEXT_ANCHOR_MISSING");
  }
  for (const [windowIndex, windowFrames] of grouped) {
    const windowReasons: string[] = [];
    windowFrames.forEach((frame, ordinal) => {
      const expectedIndex =
        (windowIndex * FRAME_WINDOW_SIZE) + ordinal;
      if (frame.index !== expectedIndex) {
        windowReasons.push(
          `FRAME_WINDOW_SEQUENCE_MISMATCH:${frame.index}:expected:${expectedIndex}`,
        );
      }
      if (!isDigest(frame.sourcePayloadDigest) || !isDigest(frame.decodedPayloadDigest)) {
        windowReasons.push(`FRAME_PAYLOAD_DIGEST_INVALID:${frame.index}`);
      }
      if (frame.sourcePayloadDigest !== frame.decodedPayloadDigest) {
        windowReasons.push(`FRAME_IDENTITY_NOT_PRESERVED:${frame.index}`);
      }
      if (frame.captureContextDigest !== expectedCaptureContextDigest) {
        windowReasons.push(`CAPTURE_CONTEXT_MISMATCH:${frame.index}`);
      }
      const expectedPredecessor = previousFrame?.frameCommitment ?? MEZA2629_GENESIS;
      const actualCommitment = frameCommitment({
        index: frame.index,
        windowIndex: frame.windowIndex,
        ptsUs: frame.ptsUs,
        keyframe: frame.keyframe,
        decodedPayloadDigest: frame.decodedPayloadDigest,
        codebookDigest: frame.codebookDigest,
        codeword: frame.codeword,
        captureContextDigest: frame.captureContextDigest,
        predecessorDigest: expectedPredecessor,
      });
      if (frame.index > 0 && frame.frameCommitment !== actualCommitment) {
        windowReasons.push(`FRAME_COMMITMENT_MISMATCH:${frame.index}`);
      }
      if (frame.index === 0 && frame.frameCommitment !== actualCommitment) {
        windowReasons.push(`FRAME_COMMITMENT_MISMATCH:${frame.index}`);
      }
      if (previousFrame && frame.index <= previousFrame.index) {
        windowReasons.push(`FRAME_REORDER_OR_REPLAY:${frame.index}`);
      }
      previousFrame = frame;
    });

    const digest = sha256({
      docket: "GP-MEZA-26",
      binding,
      windowIndex,
      frames: windowFrames.map((frame) => ({
        index: frame.index,
        ptsUs: frame.ptsUs,
        frameCommitment: frame.frameCommitment,
        predecessorDigest: frame.index === 0
          ? MEZA2629_GENESIS
          : frames[frame.index - 1]?.frameCommitment ?? null,
      })),
    });
    const accepted =
      isDigest(expectedCaptureContextDigest) &&
      binding === candidateBindingDigest("GP-MEZA-26") &&
      windowReasons.length === 0;
    const decision: MezaDecision = accepted ? "ACCEPTED" : "DENIED";
    if (accepted) acceptedWindows.push(windowIndex);
    else {
      rejectedWindows.push(windowIndex);
      reasons.push(...windowReasons);
      if (binding !== candidateBindingDigest("GP-MEZA-26")) {
        reasons.push("FRAME_WINDOW_BINDING_MISMATCH");
      }
    }
    windowDigests.push({
      windowIndex,
      frameIndexes: windowFrames.map((frame) => frame.index),
      digest,
      decision,
    });
    log.append(
      decision,
      { windowIndex, frameIndexes: windowFrames.map((frame) => frame.index), reasons: windowReasons },
      {
        window: digest,
        firstFrame: windowFrames[0]?.frameCommitment ?? MEZA2629_GENESIS,
        lastFrame: windowFrames.at(-1)?.frameCommitment ?? MEZA2629_GENESIS,
      },
      ["MEZA-26-FRAME-WINDOW"],
    );
  }

  const exactFrameRecovery = frames.every((frame) => frame.exactFrameRecovery);
  if (!exactFrameRecovery && reasons.length === 0) {
    reasons.push("FRAME_IDENTITY_NOT_PRESERVED_LOSSY_PATH");
  }
  const decision: MezaDecision =
    rejectedWindows.length > 0
      ? "DENIED"
      : exactFrameRecovery
        ? "ACCEPTED"
        : "DEGRADED";
  return {
    decision,
    receipt: log.bundle().events.at(-1) ?? null,
    bundle: log.bundle(),
    detail: {
      frameCount: frames.length,
      windowCount: grouped.size,
      acceptedWindows,
      rejectedWindows,
      reasons,
      exactFrameRecovery,
      windowDigests,
    },
  };
}

export type RecoveryDetail = {
  latencyBudgetMs: number;
  observedLatencyMs: number;
  measurementBasis: "deterministic-host-simulation";
  gapIndexes: number[];
  selectedKeyframe: number | null;
  dependencyWindow: number[];
  continuityRestored: boolean;
  sourceFramesAvailable: number;
  reason: string | null;
};

export function runKeyframeRecovery(
  frames: readonly SyntheticFrame[],
  frameIntegrity: ProofResult<FrameIntegrityDetail>,
  binding: string,
  log = new ProcessEvidenceLog("GP-MEZA-27"),
  options: { gapIndexes?: number[]; latencyBudgetMs?: number; availableIndexes?: number[] } = {},
): ProofResult<RecoveryDetail> {
  const gapIndexes = [...(options.gapIndexes ?? [10, 11])].sort((a, b) => a - b);
  const available = new Set(options.availableIndexes ?? frames.map((frame) => frame.index));
  const gapStart = gapIndexes[0] ?? 0;
  const candidate = [...frames]
    .filter((frame) => frame.keyframe && frame.index <= gapStart && available.has(frame.index))
    .at(-1);
  const selectedKeyframe = candidate?.index ?? null;
  const dependencyWindow = selectedKeyframe === null
    ? []
    : frames
        .filter((frame) => frame.index >= selectedKeyframe && frame.index <= (gapIndexes.at(-1) ?? gapStart))
        .map((frame) => frame.index);
  const missing = gapIndexes.filter((index) => !available.has(index));
  const sourceFramesAvailable = gapIndexes.filter((index) =>
    available.has(index) && frames.some((frame) => frame.index === index),
  ).length;
  const latencyBudgetMs = options.latencyBudgetMs ?? 8;
  const observedLatencyMs = Number((0.35 + dependencyWindow.length * 0.41).toFixed(2));
  const continuityRestored =
    missing.length === 0 &&
    selectedKeyframe !== null &&
    dependencyWindow.length >= gapIndexes.length + 1 &&
    frameIntegrity.decision === "ACCEPTED";
  const reason = !binding || binding !== candidateBindingDigest("GP-MEZA-27")
    ? "RECOVERY_BINDING_MISMATCH"
    : frameIntegrity.decision !== "ACCEPTED"
      ? "UPSTREAM_FRAME_WINDOW_NOT_ACCEPTED"
      : selectedKeyframe === null
        ? "NO_INTEGRITY_CONSTRAINED_KEYFRAME"
        : missing.length > 0
          ? `REPLAY_GAP_UNAVAILABLE:${missing.join(",")}`
          : observedLatencyMs > latencyBudgetMs
            ? "RECOVERY_LATENCY_BUDGET_EXCEEDED"
            : null;
  const decision: MezaDecision =
    reason === null && continuityRestored
      ? "ACCEPTED"
      : reason?.startsWith("UPSTREAM") || reason?.startsWith("RECOVERY_BINDING")
        ? "DEGRADED"
        : "DEFERRED";
  const detail = {
    latencyBudgetMs,
    observedLatencyMs,
    measurementBasis: "deterministic-host-simulation" as const,
    gapIndexes,
    selectedKeyframe,
    dependencyWindow,
    continuityRestored,
    sourceFramesAvailable,
    reason,
  };
  const receipt = log.append(
    decision,
    { ...detail, upstreamDecision: frameIntegrity.decision },
    {
      gap: sha256(gapIndexes),
      dependency: sha256(dependencyWindow),
      upstream: frameIntegrity.receipt?.eventHash ?? MEZA2629_GENESIS,
    },
    ["MEZA-27-RECOVERY"],
  );
  return { decision, receipt, bundle: log.bundle(), detail };
}

export type DecodeWorkItem = {
  index: number;
  priority: number;
  status: "DECODED" | "DEFERRED" | "DEGRADED";
  reason: string | null;
};

export type DecodeDetail = {
  resourceCeiling: { maxWorkItems: number; maxMemoryBytes: number };
  priorityMap: Record<string, number>;
  queue: DecodeWorkItem[];
  complete: boolean;
  deferredIndexes: number[];
  degradedIndexes: number[];
  estimatedMemoryBytes: number;
  quality: "BYTE_EXACT" | "NON_EQUIVALENT_LOSSY";
};

export function runEvidenceDecode(
  frames: readonly SyntheticFrame[],
  recovery: ProofResult<RecoveryDetail>,
  binding: string,
  log = new ProcessEvidenceLog("GP-MEZA-28"),
  options: { maxWorkItems?: number; maxMemoryBytes?: number } = {},
): ProofResult<DecodeDetail> {
  const maxWorkItems = options.maxWorkItems ?? frames.length;
  const maxMemoryBytes = options.maxMemoryBytes ?? 256 * 1024;
  const priorityMap = { keyframe: 100, recovery: 90, ordinary: 40 };
  const estimatedMemoryBytes = frames.reduce((sum, frame) => sum + frame.encodedBytes, 0);
  const ranked = [...frames].sort((a, b) => {
    const priority = (frame: SyntheticFrame) =>
      frame.keyframe ? priorityMap.keyframe : recovery.detail.gapIndexes.includes(frame.index)
        ? priorityMap.recovery
        : priorityMap.ordinary;
    return priority(b) - priority(a) || a.index - b.index;
  });
  const canWork = binding === candidateBindingDigest("GP-MEZA-28") &&
    recovery.decision === "ACCEPTED" &&
    estimatedMemoryBytes <= maxMemoryBytes;
  const allowed = new Set(
    canWork ? ranked.slice(0, Math.min(maxWorkItems, ranked.length)).map((frame) => frame.index) : [],
  );
  const queue = frames.map((frame) => {
    const isLossy = !frame.exactFrameRecovery;
    const deferred = !allowed.has(frame.index);
    return {
      index: frame.index,
      priority: frame.keyframe ? priorityMap.keyframe : recovery.detail.gapIndexes.includes(frame.index)
        ? priorityMap.recovery
        : priorityMap.ordinary,
      status: deferred ? "DEFERRED" : isLossy ? "DEGRADED" : "DECODED",
      reason: deferred
        ? estimatedMemoryBytes > maxMemoryBytes
          ? "RESOURCE_MEMORY_CEILING"
          : recovery.decision !== "ACCEPTED"
            ? "UPSTREAM_RECOVERY_NOT_ACCEPTED"
            : "RESOURCE_WORK_ITEM_CEILING"
        : isLossy
          ? "LOSSY_FRAME_NOT_BYTE_EQUIVALENT"
          : null,
    } satisfies DecodeWorkItem;
  });
  const deferredIndexes = queue.filter((item) => item.status === "DEFERRED").map((item) => item.index);
  const degradedIndexes = queue.filter((item) => item.status === "DEGRADED").map((item) => item.index);
  const complete = deferredIndexes.length === 0 && degradedIndexes.length === 0;
  const decision: MezaDecision =
    complete && canWork
      ? "ACCEPTED"
      : deferredIndexes.length > 0
        ? "DEFERRED"
        : "DEGRADED";
  const receipt = log.append(
    decision,
    { resourceCeiling: { maxWorkItems, maxMemoryBytes }, queue },
    {
      encodedStream: sha256(frames.map((frame) => frame.encodedDigest)),
      queue: sha256(queue),
      upstream: recovery.receipt?.eventHash ?? MEZA2629_GENESIS,
    },
    ["MEZA-28-DECODE"],
  );
  return {
    decision,
    receipt,
    bundle: log.bundle(),
    detail: {
      resourceCeiling: { maxWorkItems, maxMemoryBytes },
      priorityMap,
      queue,
      complete,
      deferredIndexes,
      degradedIndexes,
      estimatedMemoryBytes,
      quality: frames.some((frame) => !frame.exactFrameRecovery)
        ? "NON_EQUIVALENT_LOSSY"
        : "BYTE_EXACT",
    },
  };
}

export type GraphNode = {
  id: string;
  type: "concept" | "constraint" | "mechanism" | "outcome" | "observation";
  label: string;
  evidenceDigest: string;
};

export type GraphEdge = {
  from: string;
  to: string;
  type: "CONSTRAINS" | "ENABLES" | "PRODUCES" | "OBSERVED_WITH";
  status: "SUPPORTED" | "UNRESOLVED";
  evidenceDigest: string | null;
};

export type SecurityObservation = {
  observationDigest: string;
  scope: string;
  controlDecision: "OBSERVED" | "BLOCKED" | "DEFERRED";
  evidenceBundle: EvidenceBundle;
};

export type OutcomeDetail = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  unresolvedPaths: string[];
  securityLink: SecurityObservation | null;
};

export function runOutcomeCompiler(
  frameIntegrity: ProofResult<FrameIntegrityDetail>,
  recovery: ProofResult<RecoveryDetail>,
  decode: ProofResult<DecodeDetail>,
  binding: string,
  log = new ProcessEvidenceLog("GP-MEZA-29"),
  securityObservation?: SecurityObservation,
): ProofResult<OutcomeDetail> {
  const frameEvidence = frameIntegrity.receipt?.eventHash ?? MEZA2629_GENESIS;
  const recoveryEvidence = recovery.receipt?.eventHash ?? MEZA2629_GENESIS;
  const decodeEvidence = decode.receipt?.eventHash ?? MEZA2629_GENESIS;
  const nodes: GraphNode[] = [
    { id: "concept:synthetic-linac-frame", type: "concept", label: "synthetic Linac frame", evidenceDigest: frameEvidence },
    { id: "constraint:frame-window", type: "constraint", label: "ordered frame window", evidenceDigest: frameEvidence },
    { id: "mechanism:keyframe-recovery", type: "mechanism", label: "bounded keyframe recovery", evidenceDigest: recoveryEvidence },
    { id: "mechanism:resource-decode", type: "mechanism", label: "resource-constrained decode", evidenceDigest: decodeEvidence },
    { id: "outcome:technical-result", type: "outcome", label: "technical video result", evidenceDigest: decodeEvidence },
  ];
  const edges: GraphEdge[] = [
    {
      from: "concept:synthetic-linac-frame",
      to: "constraint:frame-window",
      type: "CONSTRAINS",
      status: isAccepted(frameIntegrity) ? "SUPPORTED" : "UNRESOLVED",
      evidenceDigest: frameIntegrity.receipt?.eventHash ?? null,
    },
    {
      from: "constraint:frame-window",
      to: "mechanism:keyframe-recovery",
      type: "ENABLES",
      status: isAccepted(recovery) ? "SUPPORTED" : "UNRESOLVED",
      evidenceDigest: recovery.receipt?.eventHash ?? null,
    },
    {
      from: "mechanism:keyframe-recovery",
      to: "mechanism:resource-decode",
      type: "ENABLES",
      status: isAccepted(decode) ? "SUPPORTED" : "UNRESOLVED",
      evidenceDigest: decode.receipt?.eventHash ?? null,
    },
    {
      from: "mechanism:resource-decode",
      to: "outcome:technical-result",
      type: "PRODUCES",
      status: isAccepted(decode) ? "SUPPORTED" : "UNRESOLVED",
      evidenceDigest: decode.receipt?.eventHash ?? null,
    },
  ];
  const unresolvedPaths: string[] = [];
  if (!isAccepted(frameIntegrity)) unresolvedPaths.push("frame-window-integrity");
  if (!isAccepted(recovery)) unresolvedPaths.push("keyframe-recovery-continuity");
  if (!isAccepted(decode)) unresolvedPaths.push("resource-constrained-decode");
  if (!securityObservation) {
    unresolvedPaths.push("cybersecurity-posture-not-established-by-video-proof");
  } else {
    const observationReceipt = securityObservation.evidenceBundle.events.at(-1);
    const observationVerified =
      verifyEvidenceBundle(securityObservation.evidenceBundle).valid &&
      observationReceipt?.artifactDigests.observation === securityObservation.observationDigest &&
      observationReceipt?.inputDigest === sha256({
        scope: securityObservation.scope,
        controlDecision: securityObservation.controlDecision,
      });
    if (
      observationVerified &&
      isDigest(securityObservation.observationDigest) &&
      securityObservation.scope.trim()
    ) {
      const observationId = "observation:cybersecurity";
      nodes.push({
        id: observationId,
        type: "observation",
        label: `scoped cybersecurity observation (${securityObservation.scope.trim().slice(0, 96)})`,
        evidenceDigest: securityObservation.observationDigest,
      });
      edges.push({
        from: "outcome:technical-result",
        to: observationId,
        type: "OBSERVED_WITH",
        status: "SUPPORTED",
        evidenceDigest: securityObservation.observationDigest,
      });
    } else {
      unresolvedPaths.push("cybersecurity-observation-not-verified");
    }
  }
  const validBinding = binding === candidateBindingDigest("GP-MEZA-29");
  const decision: MezaDecision =
    validBinding && isAccepted(frameIntegrity) && isAccepted(recovery) && isAccepted(decode)
      ? "ACCEPTED"
      : "UNRESOLVED";
  const detail = { nodes, edges, unresolvedPaths, securityLink: securityObservation ?? null };
  const receipt = log.append(
    decision,
    { detail, upstream: [frameEvidence, recoveryEvidence, decodeEvidence] },
    {
      graph: sha256(detail),
      frame: frameEvidence,
      recovery: recoveryEvidence,
      decode: decodeEvidence,
      ...(securityObservation && isDigest(securityObservation.observationDigest)
        ? { securityObservation: securityObservation.observationDigest }
        : {}),
    },
    ["MEZA-29-OUTCOME-GRAPH"],
  );
  return { decision, receipt, bundle: log.bundle(), detail };
}

export type Meza2629ProofOptions = {
  seed?: string;
  mode?: FrameMode;
  frameCount?: number;
  gapIndexes?: number[];
  maxWorkItems?: number;
  maxMemoryBytes?: number;
  securityObservation?: SecurityObservation;
  clock?: () => number;
};

export function runMeza2629Proof(options: Meza2629ProofOptions = {}) {
  const seed = options.seed ?? "linac-meza-2629-demo";
  const mode = options.mode ?? "lossless";
  const frameCount = options.frameCount ?? 24;
  const frames = createSyntheticFrames(seed, mode, frameCount);
  const frameIntegrity = runFrameWindowIntegrity(
    frames,
    candidateBindingDigest("GP-MEZA-26"),
    new ProcessEvidenceLog("GP-MEZA-26", options.clock),
    captureContextDigest(seed, mode, frameCount),
  );
  const recovery = runKeyframeRecovery(
    frames,
    frameIntegrity,
    candidateBindingDigest("GP-MEZA-27"),
    new ProcessEvidenceLog("GP-MEZA-27", options.clock),
    { gapIndexes: options.gapIndexes },
  );
  const decode = runEvidenceDecode(
    frames,
    recovery,
    candidateBindingDigest("GP-MEZA-28"),
    new ProcessEvidenceLog("GP-MEZA-28", options.clock),
    {
      maxWorkItems: options.maxWorkItems ?? frameCount,
      maxMemoryBytes: options.maxMemoryBytes ?? 256 * 1024,
    },
  );
  const outcome = runOutcomeCompiler(
    frameIntegrity,
    recovery,
    decode,
    candidateBindingDigest("GP-MEZA-29"),
    new ProcessEvidenceLog("GP-MEZA-29", options.clock),
    options.securityObservation,
  );
  const stages = {
    "GP-MEZA-26": frameIntegrity,
    "GP-MEZA-27": recovery,
    "GP-MEZA-28": decode,
    "GP-MEZA-29": outcome,
  } as const;
  const body = {
    schema: "gp-meza-26-29-proof/v1" as const,
    seed,
    mode,
    frameCount,
    codebookDigest: frames[0]?.codebookDigest ?? null,
    exactFrameRecovery: frames.every((frame) => frame.exactFrameRecovery),
    stages,
    pipeline: {
      sourceFrameDigests: frames.map((frame) => frame.sourcePayloadDigest),
      encodedFrameDigests: frames.map((frame) => frame.encodedDigest),
      decodedFrameDigests: frames.map((frame) => frame.decodedPayloadDigest),
      codewordDigests: frames.map((frame) => sha256(frame.codeword)),
      rawFramesReturned: false,
      keysReturned: false,
    },
    invariants: {
      losslessRoundTrip:
        mode === "lossless" &&
        frames.every((frame) => frame.exactFrameRecovery) &&
        decode.detail.quality === "BYTE_EXACT",
      lossyBoundary:
        mode === "lossy" &&
        frames.some((frame) => !frame.exactFrameRecovery) &&
        decode.detail.quality === "NON_EQUIVALENT_LOSSY",
      frameWindowReceipt: frameIntegrity.receipt !== null,
      recoveryGapReported: recovery.detail.gapIndexes.length > 0,
      recoveryTimingBounded: recovery.detail.observedLatencyMs <= recovery.detail.latencyBudgetMs,
      decodeStateHonest:
        decode.decision === "ACCEPTED"
          ? decode.detail.deferredIndexes.length === 0 && decode.detail.degradedIndexes.length === 0
          : true,
      unresolvedCybersecurityWithoutObservation:
        !options.securityObservation &&
        outcome.detail.unresolvedPaths.includes("cybersecurity-posture-not-established-by-video-proof"),
    },
    honesty: MEZA2629_HONESTY,
  };
  return {
    ...body,
    recordHash: sha256(body),
  };
}