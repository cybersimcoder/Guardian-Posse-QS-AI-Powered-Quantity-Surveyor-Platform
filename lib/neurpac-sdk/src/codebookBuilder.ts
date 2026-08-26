import { createHash } from "node:crypto";
import {
  BLOCK_BYTES,
  CODEBOOK_ID,
  CODEBOOK_SIZE,
  type CodebookEntry,
} from "./codec.js";

export const CODEBOOK_ALGORITHM = "LBG-GCQ-bitwise-majority-deterministic-v2";
export const MAX_TRAINING_VECTORS = 16_384;

export type CodebookTrainingMode = "synthetic-baseline" | "approved-local-corpus";

export interface CodebookTrainingProvenance {
  mode: CodebookTrainingMode;
  sourceDigest: string;
  sourceManifestDigest: string | null;
  sourceFileCount: number;
  sourceBytes: number;
  approvalId: string | null;
}

export interface CodebookTrainingRequest {
  mode: CodebookTrainingMode;
  sourceManifestDigest: string | null;
  sourceFileCount: number;
  approvalId: string | null;
}

export interface CodebookBuildResult {
  entries: CodebookEntry[];
  provenance: CodebookTrainingProvenance;
  iterations: number;
  finalDistortion: number;
  trainingVectorCount: number;
  artifactDigest: string;
}

export interface VerifiedCodebookArtifactV2 {
  version: "2";
  codebookId: typeof CODEBOOK_ID;
  algorithm: typeof CODEBOOK_ALGORITHM;
  artifactDigest: string;
  provenance: CodebookTrainingProvenance;
  entries: CodebookEntry[];
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function hammingDistance(a: number[], b: number[]): number {
  return a.reduce((sum, value, index) => {
    let xor = (value ^ b[index]) >>> 0;
    let distance = 0;
    while (xor) {
      distance += xor & 1;
      xor >>>= 1;
    }
    return sum + distance;
  }, 0);
}

function gcqCentroid(cluster: number[][]): number[] {
  return Array.from({ length: BLOCK_BYTES }, (_, byteIndex) => {
    let result = 0;
    for (let bit = 0; bit < 8; bit += 1) {
      const ones = cluster.reduce(
        (count, vector) => count + ((vector[byteIndex] >> bit) & 1),
        0,
      );
      if (ones * 2 > cluster.length) result |= 1 << bit;
    }
    return result;
  });
}

function edgeVectors(): number[][] {
  const edges = [0x00, 0xff, 0xaa, 0x55, 0x0f, 0xf0, 0x3c, 0xc3];
  return edges.flatMap(first => edges.map(second => [first, second]));
}

export function deterministicSyntheticBytes(byteLength = 8_000): Buffer {
  const output = Buffer.alloc(byteLength);
  let state = 0x47504e43;
  for (let index = 0; index < byteLength; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    output[index] = state & 0xff;
  }
  return output;
}

export function sourceDigest(value: Buffer): string {
  return sha256(value);
}

export function isValidCodebookEntries(value: unknown): value is CodebookEntry[] {
  if (!Array.isArray(value) || value.length !== CODEBOOK_SIZE) return false;
  return value.every((entry, index) => {
    if (!entry || typeof entry !== "object") return false;
    const candidate = entry as Partial<CodebookEntry>;
    return candidate.idx === index
      && Array.isArray(candidate.centroid)
      && candidate.centroid.length === BLOCK_BYTES
      && candidate.centroid.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)
      && Number.isInteger(candidate.uses)
      && (candidate.uses ?? -1) >= 0
      && typeof candidate.worn === "boolean";
  });
}

export function codebookArtifactDigest(
  entries: CodebookEntry[],
  provenance: CodebookTrainingProvenance,
): string {
  if (!isValidCodebookEntries(entries)) {
    throw new Error("Codebook entries do not match the required 16-entry, 2-byte centroid shape");
  }
  if (
    !/^[a-f0-9]{64}$/i.test(provenance.sourceDigest)
    || (
      provenance.sourceManifestDigest !== null
      && !/^[a-f0-9]{64}$/i.test(provenance.sourceManifestDigest)
    )
    || !Number.isInteger(provenance.sourceFileCount)
    || provenance.sourceFileCount < 0
    || !Number.isInteger(provenance.sourceBytes)
    || provenance.sourceBytes < 0
  ) {
    throw new Error("Codebook provenance is incomplete or invalid");
  }
  if (
    provenance.mode === "approved-local-corpus"
    && (
      provenance.sourceBytes < 1
      || provenance.sourceFileCount < 1
      || !provenance.sourceManifestDigest
      || !/^[a-f0-9]{64}$/i.test(provenance.sourceManifestDigest)
      || !provenance.approvalId
      || !/^[A-Za-z0-9._:-]{3,120}$/.test(provenance.approvalId)
    )
  ) {
    throw new Error("Approved local codebook provenance requires source bytes, files, a canonical source manifest, and a valid approval ID");
  }
  if (
    provenance.mode === "synthetic-baseline"
    && (
      provenance.sourceFileCount !== 0
      || provenance.sourceManifestDigest !== null
      || provenance.approvalId !== null
    )
  ) {
    throw new Error("Synthetic baseline codebooks cannot claim corpus provenance");
  }
  const canonicalProvenance: CodebookTrainingProvenance = {
    mode: provenance.mode,
    sourceDigest: provenance.sourceDigest.toLowerCase(),
    sourceManifestDigest: provenance.sourceManifestDigest?.toLowerCase() ?? null,
    sourceFileCount: provenance.sourceFileCount,
    sourceBytes: provenance.sourceBytes,
    approvalId: provenance.approvalId,
  };
  return sha256(JSON.stringify({
    version: "2",
    codebookId: CODEBOOK_ID,
    algorithm: CODEBOOK_ALGORITHM,
    provenance: canonicalProvenance,
    entries,
  }));
}

export function verifyCodebookArtifactV2(
  value: unknown,
  expectedArtifactDigest?: string,
): VerifiedCodebookArtifactV2 {
  if (!value || typeof value !== "object") {
    throw new Error("Codebook artifact must be a v2 JSON object");
  }
  const candidate = value as {
    version?: unknown;
    codebookId?: unknown;
    algorithm?: unknown;
    artifactDigest?: unknown;
    training?: unknown;
    entries?: unknown;
  };
  if (
    candidate.version !== "2"
    || candidate.codebookId !== CODEBOOK_ID
    || candidate.algorithm !== CODEBOOK_ALGORITHM
    || typeof candidate.artifactDigest !== "string"
    || !/^[a-f0-9]{64}$/i.test(candidate.artifactDigest)
    || !candidate.training
    || typeof candidate.training !== "object"
    || !isValidCodebookEntries(candidate.entries)
  ) {
    throw new Error("Codebook artifact does not satisfy the strict v2 format contract");
  }
  const training = candidate.training as Partial<CodebookTrainingProvenance>;
  if (
    (training.mode !== "synthetic-baseline" && training.mode !== "approved-local-corpus")
    || typeof training.sourceDigest !== "string"
    || !("sourceManifestDigest" in training)
    || !Number.isInteger(training.sourceFileCount)
    || !Number.isInteger(training.sourceBytes)
    || !("approvalId" in training)
  ) {
    throw new Error("Codebook artifact does not satisfy the strict v2 provenance contract");
  }
  const provenance = training as CodebookTrainingProvenance;
  const computedArtifactDigest = codebookArtifactDigest(candidate.entries, provenance);
  if (candidate.artifactDigest.toLowerCase() !== computedArtifactDigest) {
    throw new Error("Codebook artifact digest does not match its entries and provenance");
  }
  if (expectedArtifactDigest !== undefined) {
    if (!/^[a-f0-9]{64}$/i.test(expectedArtifactDigest)) {
      throw new Error("Approved codebook artifact digest must be SHA-256");
    }
    if (expectedArtifactDigest.toLowerCase() !== computedArtifactDigest) {
      throw new Error("Codebook artifact does not match the approved artifact digest");
    }
  }
  return {
    version: "2",
    codebookId: CODEBOOK_ID,
    algorithm: CODEBOOK_ALGORITHM,
    artifactDigest: computedArtifactDigest,
    provenance,
    entries: candidate.entries,
  };
}

export function trainingVectorsFromBytes(
  source: Buffer,
  maximum = MAX_TRAINING_VECTORS,
): number[][] {
  const pairCount = Math.max(1, Math.ceil(source.length / BLOCK_BYTES));
  const selectedCount = Math.min(pairCount, maximum);
  const vectors: number[][] = [];

  for (let selected = 0; selected < selectedCount; selected += 1) {
    const pairIndex = Math.floor((selected * pairCount) / selectedCount);
    const offset = pairIndex * BLOCK_BYTES;
    vectors.push([
      source[offset] ?? 0,
      source[offset + 1] ?? 0,
    ]);
  }

  return vectors.concat(edgeVectors());
}

export function buildGcqCodebook(
  source: Buffer,
  request: CodebookTrainingRequest,
  maxIterations = 300,
): CodebookBuildResult {
  if (request.mode === "approved-local-corpus" && source.length === 0) {
    throw new Error("Approved local codebook training source is empty");
  }
  if (
    request.mode === "approved-local-corpus"
    && (!request.approvalId || !/^[A-Za-z0-9._:-]{3,120}$/.test(request.approvalId))
  ) {
    throw new Error("Approved local codebook training requires a valid approval ID");
  }
  if (
    request.mode === "approved-local-corpus"
    && (
      request.sourceFileCount < 1
      || !Number.isInteger(request.sourceFileCount)
      || !request.sourceManifestDigest
      || !/^[a-f0-9]{64}$/i.test(request.sourceManifestDigest)
    )
  ) {
    throw new Error("Approved local codebook training requires a canonical source manifest");
  }
  if (
    request.mode === "synthetic-baseline"
    && (
      request.sourceFileCount !== 0
      || request.sourceManifestDigest !== null
      || request.approvalId !== null
    )
  ) {
    throw new Error("Synthetic baseline codebook training cannot claim corpus provenance");
  }

  const provenance: CodebookTrainingProvenance = {
    mode: request.mode,
    sourceDigest: sourceDigest(source),
    sourceManifestDigest: request.sourceManifestDigest?.toLowerCase() ?? null,
    sourceFileCount: request.sourceFileCount,
    sourceBytes: source.byteLength,
    approvalId: request.approvalId,
  };

  const training = trainingVectorsFromBytes(source);
  const centroids: number[][] = Array.from({ length: CODEBOOK_SIZE }, (_, index) => {
    const trainingIndex = Math.floor((index / CODEBOOK_SIZE) * training.length);
    return [...training[trainingIndex]];
  });

  let previousDistortion = Number.POSITIVE_INFINITY;
  let finalDistortion = Number.POSITIVE_INFINITY;
  let iterations = 0;

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const clusters: number[][][] = Array.from({ length: CODEBOOK_SIZE }, () => []);
    for (const vector of training) {
      let nearestIndex = 0;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (let index = 0; index < CODEBOOK_SIZE; index += 1) {
        const distance = hammingDistance(vector, centroids[index]);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      }
      clusters[nearestIndex].push(vector);
    }

    finalDistortion = 0;
    for (let index = 0; index < CODEBOOK_SIZE; index += 1) {
      if (clusters[index].length === 0) {
        const replacementIndex = ((iteration + 1) * CODEBOOK_SIZE + index) % training.length;
        centroids[index] = [...training[replacementIndex]];
      } else {
        centroids[index] = gcqCentroid(clusters[index]);
        finalDistortion += clusters[index].reduce(
          (sum, vector) => sum + hammingDistance(vector, centroids[index]),
          0,
        );
      }
    }

    iterations = iteration + 1;
    if (Math.abs(previousDistortion - finalDistortion) < 0.1) break;
    previousDistortion = finalDistortion;
  }

  const entries = centroids.map((centroid, index): CodebookEntry => ({
    idx: index,
    centroid,
    uses: 0,
    worn: false,
  }));
  const artifactDigest = codebookArtifactDigest(entries, provenance);

  return {
    entries,
    provenance,
    iterations,
    finalDistortion,
    trainingVectorCount: training.length,
    artifactDigest,
  };
}