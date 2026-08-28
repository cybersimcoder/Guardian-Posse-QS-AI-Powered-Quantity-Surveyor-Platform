import {
  ApwrWearLevelTable,
  QVQCodebook,
  createTrpState,
  gcq,
  pqaAttest,
  rqaAttest,
  trpProcess,
  type Quaternion,
} from "@workspace/nucleus-pcm";
import {
  bytesToHex,
  hmacSha256hex,
  rotorCrtaSign,
  rotorCrtaVerify,
  sha256hex,
} from "@workspace/verigate-contract";
import { NUCLEUS_DEMO_KEY_HEX } from "./nucleusCodec";

export type CapabilityStatus = "LIVE" | "ADVISORY" | "UNAVAILABLE";

export interface IntegratedStage {
  id: "QVQ" | "GCQ" | "APWR" | "ROTOR_CRTA" | "TRP" | "PQA" | "RQA" | "PCM_TARGET";
  invention: string;
  status: CapabilityStatus;
  verdict: string;
  committedFields: Record<string, string | number | boolean>;
  boundary: string;
  previousStageTag: string;
  stageTag: string;
}

export interface IntegratedNucleusReceipt {
  protocol: "gp-governed-adaptive-telemetry-v1";
  fixtureHash: string;
  originalBytes: number;
  paddedBytes: number;
  paddingAlgorithm: string;
  paddedFixtureHash: string;
  runId: string;
  codebookId: "nucleus-gcq-integrated-v1";
  codebookVersion: string;
  sequence: 0;
  previousTag: "genesis";
  finalTag: string;
  chainContinuity: boolean;
  admitted: boolean;
  reconstruction: {
    rawBytes: number;
    reconstructedBytes: number;
    byteIdentical: boolean;
    compressedBytes: number;
  };
  stages: IntegratedStage[];
  legalBoundary: string;
}

const strToHex = (value: string) => bytesToHex(new TextEncoder().encode(value));

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function fixtureBytes(text: string): Uint8Array {
  const source = new TextEncoder().encode(text);
  if (source.length === 0) throw new Error("Integrated run requires a non-empty fixture.");
  const length = Math.max(128, Math.ceil(source.length / 128) * 128);
  return Uint8Array.from({ length }, (_, index) => source[index % source.length]!);
}

function fixtureQuaternions(bytes: Uint8Array): Quaternion[] {
  const quaternions: Quaternion[] = [];
  for (let index = 0; index < bytes.length; index += 4) {
    const components = [0, 1, 2, 3].map(offset => ((bytes[(index + offset) % bytes.length]! / 255) * 2) - 1);
    const norm = Math.hypot(...components) || 1;
    quaternions.push(components.map(value => value / norm) as unknown as Quaternion);
  }
  return quaternions;
}

function hammingDistance(a: Uint8Array, b: Uint8Array): number {
  let distance = 0;
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    let value = a[index]! ^ b[index]!;
    while (value) {
      distance += value & 1;
      value >>>= 1;
    }
  }
  return distance;
}

export function runIntegratedNucleusPipeline(text: string): IntegratedNucleusReceipt {
  const original = new TextEncoder().encode(text);
  const raw = fixtureBytes(text);
  const fixtureHash = sha256hex(bytesToHex(original));
  const paddedFixtureHash = sha256hex(bytesToHex(raw));
  const paddingAlgorithm = "repeat-source-to-next-128-bytes-v1";
  const quaternions = fixtureQuaternions(raw);

  const qvq = new QVQCodebook(
    { codebookSize: 4, maxIterations: 12, seed: "gp-integrated-qvq-v1" },
    quaternions.slice(0, 4),
  );
  const qvqFit = qvq.fit(quaternions);
  const qvqResults = quaternions.map(quaternion => qvq.quantize(quaternion));
  const qvqResult = qvqResults[0]!;

  // Explicit #35 → #34 adapter: each binary vector carries the QVQ index plus
  // one source byte from the same quaternion sample.
  const adapted = Uint8Array.from(
    qvqResults.flatMap((result, index) => [result.codebookIndex, raw[index * 4]!]),
  );
  const trainingBlocks: Uint8Array[] = Array.from(
    { length: adapted.length / 2 },
    (_, index) => adapted.slice(index * 2, index * 2 + 2),
  );
  const gcqResult = gcq(trainingBlocks, {
    codebookSize: 4,
    patternBits: 16,
    maxIterations: 20,
    seed: "gp-integrated-gcq-v1",
  });
  const codebookManifest = {
    protocol: "gp-binary-gcq-manifest-v1",
    representativesHex: gcqResult.codebook.map(entry => bytesToHex(entry)),
    vectorLengthBits: 16,
    representativeCount: gcqResult.codebook.length,
    metric: "hamming",
    assignmentTiePolicy: "lowest-index",
    updateTiePolicy: "bitwise-majority-tie-to-zero",
    emptyClusterPolicy: "reseed-with-globally-worst-covered-training-block",
    trainingAlgorithm: "shared-gcq",
    trainingAlgorithmVersion: 1,
    seed: "gp-integrated-gcq-v1",
    maxIterations: 20,
    observedIterations: gcqResult.iterations,
    converged: gcqResult.converged,
  };
  const codebookVersion = sha256hex(strToHex(canonical(codebookManifest)));

  const indices = trainingBlocks.map(block => {
    let bestIndex = 0;
    let bestDistance = Infinity;
    gcqResult.codebook.forEach((entry, index) => {
      const distance = hammingDistance(block, entry);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    return bestIndex;
  });
  const reconstructed = Uint8Array.from(indices.flatMap(index => [...gcqResult.codebook[index]!]));
  const compressedBytes = Math.ceil(indices.length * 2 / 8);

  const apwr = new ApwrWearLevelTable({
    codebookSize: 4,
    imbalanceThreshold: 1.25,
    epochLength: indices.length,
  });
  indices.forEach(index => apwr.recordAccess(index));
  const swaps = apwr.runEpoch();
  const apwrStats = apwr.getStats();
  const physicalCodebook = gcqResult.codebook.map(entry => Uint8Array.from(entry));
  const applicableSwaps = swaps.filter(([a, b]) =>
    a >= 0 && b >= 0 && a < physicalCodebook.length && b < physicalCodebook.length
  );
  ApwrWearLevelTable.applySwaps(physicalCodebook, applicableSwaps);
  const physicalBytes = new Uint8Array(physicalCodebook.reduce((sum, entry) => sum + entry.length, 0));
  let physicalOffset = 0;
  for (const entry of physicalCodebook) {
    physicalBytes.set(entry, physicalOffset);
    physicalOffset += entry.length;
  }
  const mappingDigest = sha256hex(bytesToHex(physicalBytes));

  const rotor = qvqResult.zq[0] === 1 && qvqResult.zq.slice(1).every(value => value === 0)
    ? quaternions.find(value => Math.abs(value[0] - 1) > 1e-6) ?? [0.5, 0.5, 0.5, 0.5]
    : qvqResult.zq;
  const rotorSigned = rotorCrtaSign(
    NUCLEUS_DEMO_KEY_HEX,
    rotor,
    raw,
    0,
    "genesis",
  );
  const rotorVerified = rotorCrtaVerify(NUCLEUS_DEMO_KEY_HEX, rotorSigned.input, rotorSigned.tag);

  const trpConfig = {
    tauMs: 500,
    beta: 0.75,
    thetaScene: 0.15,
    losslessEpsilon: 127,
    codebookSize: 32,
  };
  const trpState = createTrpState(trpConfig);
  trpProcess(adapted, 1_000, trpState, trpConfig);
  const trp = trpProcess(reconstructed, 1_033, trpState, trpConfig);
  if (trp.verdict === "REJECTED" || trp.verdict === "SCENE_CUT") {
    throw new Error(`Temporal admission did not produce a measurable reconstruction: ${trp.verdict}`);
  }
  const measuredReconstruction = reconstructed;

  const frameHash = sha256hex(bytesToHex(measuredReconstruction));
  const pqa = pqaAttest(
    adapted,
    measuredReconstruction,
    8,
    adapted.length / 8,
    NUCLEUS_DEMO_KEY_HEX,
    rotorSigned.tag,
    frameHash,
    0,
    hmacSha256hex,
    strToHex,
  );
  const rqa = rqaAttest(
    adapted.length,
    compressedBytes,
    pqa.psnrDb,
    pqa.ssimScore,
    NUCLEUS_DEMO_KEY_HEX,
    pqa.pqaTag,
    0,
    hmacSha256hex,
    strToHex,
  );

  const unchainedStages: Array<Omit<IntegratedStage, "previousStageTag" | "stageTag">> = [
    {
      id: "QVQ", invention: "#35", status: "LIVE",
      verdict: qvqFit.converged ? "CONVERGED" : "ITERATION_LIMIT",
      committedFields: {
        codebookIndex: qvqResult.codebookIndex,
        adaptedBytes: adapted.length,
        geodesicDistanceMicrorad: Math.round(qvqResult.geodesicDist * 1_000_000),
        entropyMicronat: Math.round(qvqResult.softEntropy * 1_000_000),
      },
      boundary: "Pure TypeScript manifold adapter; no outer autograd training or tenant corpus.",
    },
    {
      id: "GCQ", invention: "#34", status: "LIVE",
      verdict: gcqResult.converged ? "CONVERGED" : "ITERATION_LIMIT",
      committedFields: {
        codebookId: "nucleus-gcq-integrated-v1",
        codebookVersion,
        iterations: gcqResult.iterations,
        finalDistortion: gcqResult.finalDistortion,
        vectorLengthBits: codebookManifest.vectorLengthBits,
        representativeCount: codebookManifest.representativeCount,
        metric: codebookManifest.metric,
        assignmentTiePolicy: codebookManifest.assignmentTiePolicy,
        updateTiePolicy: codebookManifest.updateTiePolicy,
        emptyClusterPolicy: codebookManifest.emptyClusterPolicy,
        trainingAlgorithmVersion: codebookManifest.trainingAlgorithmVersion,
        seed: codebookManifest.seed,
        maxIterations: codebookManifest.maxIterations,
      },
      boundary: "Binary-lattice training and deterministic codebook digest run on this fixture.",
    },
    {
      id: "APWR", invention: "#36", status: "ADVISORY",
      verdict: swaps.length > 0 ? "SIMULATED_SWAP_SCHEDULED" : "NO_SWAP_REQUIRED",
      committedFields: {
        treeDepth: apwrStats.treeDepth,
        swapCount: swaps.length,
        applicableSwapCount: applicableSwaps.length,
        outOfRangeSwapCount: swaps.length - applicableSwaps.length,
        imbalanceMilli: Math.round(apwrStats.imbalanceRatio * 1_000),
        mappingDigest,
      },
      boundary: "The live algorithm produces a logical swap schedule; no physical PCM writes are asserted.",
    },
    {
      id: "ROTOR_CRTA", invention: "#37", status: "LIVE",
      verdict: rotorVerified ? "CHAIN_VERIFIED" : "CHAIN_REJECTED",
      committedFields: {
        protocol: "rotor-crta-f32le-v1",
        rotorHex: rotorSigned.input.rotorHex,
        sourceHash: rotorSigned.input.sourceHash,
        priorTag: "genesis",
        tag: rotorSigned.tag,
      },
      boundary: "Uses a public demonstration key; it proves deterministic field binding, not actor identity.",
    },
    {
      id: "TRP", invention: "#38", status: "LIVE",
      verdict: trp.verdict,
      committedFields: {
        phiMillionths: Math.round(trp.phi * 1_000_000),
        linf: trp.linf,
        epsilon: trpConfig.losslessEpsilon,
        sceneCut: trp.sceneCut,
        patternIndex: trp.patternIdx,
      },
      boundary: "Deterministic byte-frame residual gate; source-level proof files are not executed here.",
    },
    {
      id: "PQA", invention: "#39", status: "LIVE",
      verdict: pqa.verdict,
      committedFields: {
        psnrInt: Number.isFinite(pqa.psnrDb) ? Math.round(pqa.psnrDb * 100) : 999_999,
        ssimInt: Math.round(pqa.ssimScore * 10_000),
        tag: pqa.pqaTag,
      },
      boundary: "Metrics describe this reference/reconstruction pair only.",
    },
    {
      id: "RQA", invention: "#40", status: "LIVE",
      verdict: rqa.verdict,
      committedFields: {
        rawBytes: adapted.length,
        compressedBytes,
        ratioInt: rqa.ratioInt,
        psnrFloorInt: Math.round(rqa.psnrFloorDb * 100),
        priorTag: pqa.pqaTag,
        tag: rqa.rqaTag,
      },
      boundary: "Compressed size is the deterministic two-bit GCQ index stream; no universal ratio claim.",
    },
    {
      id: "PCM_TARGET", invention: "#36", status: "UNAVAILABLE",
      verdict: "NO_TARGET_EVIDENCE",
      committedFields: { hardwareWritesObserved: 0, targetReceiptPresent: false },
      boundary: "Browser execution cannot validate PCM endurance, physical remapping, or on-target activation.",
    },
  ];

  let predecessor = "genesis";
  const stages: IntegratedStage[] = unchainedStages.map(stage => {
    const material = canonical({
      protocol: "gp-governed-adaptive-telemetry-v1",
      fixtureHash,
      originalBytes: original.length,
      paddedBytes: raw.length,
      paddingAlgorithm,
      paddedFixtureHash,
      sequence: 0,
      previousStageTag: predecessor,
      stage,
    });
    const stageTag = hmacSha256hex(NUCLEUS_DEMO_KEY_HEX, strToHex(material));
    const chained = { ...stage, previousStageTag: predecessor, stageTag };
    predecessor = stageTag;
    return chained;
  });
  const chainContinuity = stages.every((stage, index) => {
    const expectedPrevious = index === 0 ? "genesis" : stages[index - 1]!.stageTag;
    const { previousStageTag: _previous, stageTag: _tag, ...stageBody } = stage;
    const expectedTag = hmacSha256hex(NUCLEUS_DEMO_KEY_HEX, strToHex(canonical({
      protocol: "gp-governed-adaptive-telemetry-v1",
      fixtureHash,
      originalBytes: original.length,
      paddedBytes: raw.length,
      paddingAlgorithm,
      paddedFixtureHash,
      sequence: 0,
      previousStageTag: expectedPrevious,
      stage: stageBody,
    })));
    return stage.previousStageTag === expectedPrevious && stage.stageTag === expectedTag;
  });
  const admitted = chainContinuity
    && rotorVerified
    && pqa.verdict !== "REJECTED"
    && rqa.verdict === "RATE_QUALITY_ADMITTED";
  const finalTag = stages.at(-1)!.stageTag;

  return {
    protocol: "gp-governed-adaptive-telemetry-v1",
    fixtureHash,
    originalBytes: original.length,
    paddedBytes: raw.length,
    paddingAlgorithm,
    paddedFixtureHash,
    runId: sha256hex(strToHex(canonical({
      fixtureHash,
      originalBytes: original.length,
      paddedBytes: raw.length,
      paddingAlgorithm,
      paddedFixtureHash,
      codebookVersion,
      sequence: 0,
    }))).slice(0, 24),
    codebookId: "nucleus-gcq-integrated-v1",
    codebookVersion,
    sequence: 0,
    previousTag: "genesis",
    finalTag,
    chainContinuity,
    admitted,
    reconstruction: {
      rawBytes: adapted.length,
      reconstructedBytes: measuredReconstruction.length,
      byteIdentical: bytesToHex(adapted) === bytesToHex(measuredReconstruction),
      compressedBytes,
    },
    stages,
    legalBoundary: "Engineering demonstration only; not a patentability opinion, filing receipt, patent-pending assertion, formal-proof execution, production-losslessness claim, or on-target hardware validation.",
  };
}