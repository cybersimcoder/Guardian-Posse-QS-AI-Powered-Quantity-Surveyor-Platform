import { CODEBOOK_ID, type CodebookEntry } from "./codec.js";
export declare const CODEBOOK_ALGORITHM = "LBG-GCQ-bitwise-majority-deterministic-v2";
export declare const MAX_TRAINING_VECTORS = 16384;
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
export declare function deterministicSyntheticBytes(byteLength?: number): Buffer;
export declare function sourceDigest(value: Buffer): string;
export declare function isValidCodebookEntries(value: unknown): value is CodebookEntry[];
export declare function codebookArtifactDigest(entries: CodebookEntry[], provenance: CodebookTrainingProvenance): string;
export declare function verifyCodebookArtifactV2(value: unknown, expectedArtifactDigest?: string): VerifiedCodebookArtifactV2;
export declare function trainingVectorsFromBytes(source: Buffer, maximum?: number): number[][];
export declare function buildGcqCodebook(source: Buffer, request: CodebookTrainingRequest, maxIterations?: number): CodebookBuildResult;
//# sourceMappingURL=codebookBuilder.d.ts.map