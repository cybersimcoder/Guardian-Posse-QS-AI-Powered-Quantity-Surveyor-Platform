export declare const CODEBOOK_SIZE = 16;
export declare const BLOCK_BYTES = 2;
export declare const CODEBOOK_ID = "nucleus-gcq-field-v2";
export declare function hmacHex(keyHex: string, msgHex: string): string;
export declare function sha256hex(s: string): string;
export declare function randomKeyHex(): string;
export interface CodebookEntry {
    idx: number;
    centroid: number[];
    uses: number;
    worn: boolean;
}
export interface CodecBlock {
    seq: number;
    hexIn: string;
    codeword: number;
    centroidHex: string;
    distanceBits: number;
    apwrRotated: boolean;
    forgetGate: number;
    normAdmitted: boolean;
    normThreshold: number;
    hammingNorm: number;
    prevTag: string;
    crtaTag: string;
    encodeMs: number;
}
export interface CodecSession {
    sessionId: string;
    sessionKeyHex: string;
    codebook: CodebookEntry[];
    blocks: CodecBlock[];
    prevTag: string;
    seq: number;
    lastMs: number;
    evoCount: number;
}
export declare function createSession(sessionKeyHex?: string, initialCodebook?: CodebookEntry[]): CodecSession;
export declare function encodeBlock(session: CodecSession, raw: number[]): CodecBlock;
export interface EncodeResult {
    sessionId: string;
    codewords: number[];
    crtaChainHead: string;
    blockCount: number;
    originalBytes: number;
    compressedNibbles: number;
    compressionRatio: number;
    encodeMs: number;
    blocks: CodecBlock[];
}
export declare function encodeBuffer(session: CodecSession, data: Buffer): EncodeResult;
export interface DecodeResult {
    decodedHex: string;
    decodedBytes: number;
    chainValid: boolean;
    chainHead: string;
    verifiedBlocks: number;
    failedBlocks: string[];
    decodeMs: number;
}
export interface EncodedPayload {
    sessionId: string;
    codebookArtifactDigest?: string | null;
    codewords: number[];
    blocks: {
        seq: number;
        prevTag: string;
        hexIn: string;
        codeword: number;
        crtaTag: string;
    }[];
    originalBytes: number;
}
export declare function decodePayload(sessionKeyHex: string, payload: EncodedPayload): DecodeResult;
//# sourceMappingURL=codec.d.ts.map