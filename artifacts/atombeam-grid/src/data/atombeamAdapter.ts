/**
 * Guardian Posse NeurPac SDK Adapter — VeriGate Integration Contract
 *
 * Defines the TypeScript interface that Guardian Posse's NeurPac SDK must satisfy to
 * connect to the VeriGate evaluation testbed. Every interface is grounded in the
 * Guardian Posse patent estate; each method carries the relevant patent annotation.
 *
 * Swap-in procedure (see /verigate-integration):
 *   1. Guardian Posse provides the SDK bundle (encoder + decoder + codebook loader).
 *   2. Wrap (or directly implement) NeurPacSdk with their client.
 *   3. Pass the sdk instance to buildPayloadEnvelope() after each decode cycle.
 *   4. The returned PayloadEnvelope feeds directly into verifyPayload() — the gate
 *      and all smoke tests run unchanged regardless of SDK mode.
 */

// ─── Sourceblock ──────────────────────────────────────────────────────────────
// US11700013B2: "encoder divides data into sourceblocks of 64, 128, or 200 bits"
// US11424760B2: "sourceblocks are segments of data to be compressed via behavior codebook"

/** One atomically-compressed unit of raw telemetry. */
export interface NeurPacSourceBlock {
  /** Raw bytes of one sourceblock (64, 128, or 200 bits per patent claims). */
  bytes: Uint8Array;
  /** Originating sensor/node identifier (e.g. "rpi-edge-A7"). */
  sourceNode: string;
  /** Monotonic block sequence number — used for CRTA chain binding. */
  sequence: number;
  /**
   * Pre-computed statistical profile for mismatch-probability estimation.
   * US11687241B2: "mismatch probability estimation over sourceblock distribution"
   * Optional — pass when available to improve encoder codeword selection.
   */
  statisticalProfile?: Record<string, number>;
}

// ─── Codeword ─────────────────────────────────────────────────────────────────
// US11700013B2: "encoder produces codeword from sourceblock via codebook lookup"
// US11232076B2: "codeword is 3–10 bits representing a sourceblock of 64/128/200 bits"

/** Compressed codeword produced by the NeurPac encoder, ready for transmission. */
export interface NeurPacCodeword {
  /** Hex-encoded compressed codeword bits (3–10 bit range per patent claims). */
  bits: string;
  /** Codebook ID used to produce this codeword (e.g. "nrp-link16"). */
  codebookId: string;
  /** Codebook version used (e.g. "1.1.0"). */
  codebookVersion: string;
  /** Monotonic block sequence (must match the source block sequence). */
  sequence: number;
  /**
   * Codeword Round-Trip Attestation (CRTA) tag.
   * Computed as HMAC-SHA256(key, {codebookId, codebookVersion, bits, sequence}).
   * The VeriGate edge gate recomputes this tag at the decode boundary to prove
   * the codeword↔codebook binding was not tampered with or substituted.
   * VeriGate Invention #01 (CRTA); grounded in US11700013B2 (codeword binding).
   */
  crtaTag: string;
  /** Key ID the CRTA tag was stamped with (must match verifier VerifierConfig). */
  crtaKeyId: string;
  /**
   * Previous block's CRTA tag — enables chain binding.
   * When present: tag_N = HMAC(key, {id, ver, bits, seq, prevTag: tag_{N-1}})
   * This closes the replay gap without stateful verifier storage.
   * VeriGate Invention #01: CRTA Chain Binding.
   */
  prevCrtaTag?: string;
}

// ─── Decoded Frame ────────────────────────────────────────────────────────────
// US11700013B2: "decoder reconstructs sourceblock from codeword via codebook"
// US12566548B2: "asymmetric codebook — receiver's data codebook, not behavior codebook"

/** Decoded telemetry frame emitted by the NeurPac decoder. */
export interface NeurPacDecodedFrame {
  /**
   * Decoded telemetry fields.
   * Must match a schema registered in the VeriGate VerifierConfig (e.g. "link16.track").
   */
  data: Record<string, unknown>;
  /** Decoded payload size in bytes — used by the VeriGate drift check. */
  decodedBytes: number;
  /** ISO-8601 timestamp of when the decode completed. */
  decodedAt: string;
  /** Protocol/schema identifier matching a VeriGate-registered schema. */
  schemaId: string;
  /** The codeword that produced this frame — carries the CRTA tag for the gate. */
  codeword: NeurPacCodeword;
}

// ─── NeurPac Encoder ──────────────────────────────────────────────────────────
// US11700013B2: encoder sourceblock-codeword architecture
// US12199643B1: VQ-VAE encoder + LSTM temporal modeling (edge inference path)
// US12375101B1: distributed edge/cloud split, lightweight edge encoder

export interface NeurPacEncoder {
  /**
   * Encode one telemetry sourceblock into a NeurPac codeword.
   * The encoder stamps the CRTA tag over the codeword and codebook metadata.
   * @param block Raw sourceblock with sequence number.
   */
  encode(block: NeurPacSourceBlock): Promise<NeurPacCodeword>;
  /** Currently active codebook ID. */
  codebookId(): string;
  /** Currently active codebook version. */
  codebookVersion(): string;
  /**
   * Compression mode.
   * US12199643B1: "controllable lossy compression" — lossless for safety-critical
   * telemetry, lossy for high-rate sensor streams (video/sensor arrays).
   */
  compressionMode(): "lossless" | "lossy";
}

// ─── NeurPac Decoder ──────────────────────────────────────────────────────────
// US11700013B2: decoder sourceblock-codeword architecture
// US12566548B2: dual-codebook asymmetric decode (data codebook only)

export interface NeurPacDecoder {
  /**
   * Decode one NeurPac codeword into a telemetry frame.
   * Called at the VeriGate decode boundary — the returned frame carries the
   * original CRTA tag so the gate can recompute and verify it.
   * @param codeword The compressed codeword received over the link.
   */
  decode(codeword: NeurPacCodeword): Promise<NeurPacDecodedFrame>;
  /** Currently active codebook ID. */
  codebookId(): string;
  /** Currently active codebook version. */
  codebookVersion(): string;
  /**
   * Whether this decoder uses the asymmetric (data-only) codebook.
   * US12566548B2: "encoder cannot fully decode its own output" — only the
   * receiver holds the data codebook; behavior codebook stays with the encoder.
   */
  isAsymmetric(): boolean;
}

// ─── Codebook Provider ────────────────────────────────────────────────────────
// US11422978B2: auto-retraining from statistical analysis of stream distribution
// US20250291485A1: full binary tree codebooks with minimal resource footprint

export interface CodebookProvider {
  /**
   * Load or refresh a specific codebook version from the Guardian Posse SDK.
   * In production: SDK call to the codebook store / secure enclave.
   * In testbed: loads from a local .cb file mounted into the Docker container.
   */
  load(id: string, version: string): Promise<void>;
  /** List codebooks available to this deployment. */
  listAvailable(): Promise<
    { id: string; version: string; type: "lossless" | "nn" | "asymmetric" }[]
  >;
  /**
   * Return entropy + token distribution statistics for a codebook.
   * US11687241B2: mismatch probability estimation from distribution.
   */
  stats(
    id: string,
    version: string,
  ): Promise<{
    entropy: number;
    tokenCount: number;
    mismatchRate: number;
  } | null>;
}

// ─── Top-level SDK interface ───────────────────────────────────────────────────

export type SdkMode = "surrogate" | "production";

/**
 * Top-level Guardian Posse NeurPac SDK interface.
 * Surrogate mode: backed by the VeriGate synthetic codec (makeTrack/verifyPayload).
 * Production mode: backed by the real Guardian Posse SDK bundle.
 */
export interface NeurPacSdk {
  readonly encoder: NeurPacEncoder;
  readonly decoder: NeurPacDecoder;
  readonly codebooks: CodebookProvider;
  /** SDK version string (from Guardian Posse SDK package.json). */
  readonly version: string;
  readonly mode: SdkMode;
  /** Liveness check — true if encoder/decoder/codebook are operational. */
  healthCheck(): Promise<boolean>;
}

// ─── PayloadEnvelope builder ───────────────────────────────────────────────────
// Converts a NeurPac decoded frame into the PayloadEnvelope expected by verifyPayload().
// This is the ONLY conversion point — swap the SDK, keep the gate.

import type { PayloadEnvelope } from "@workspace/verigate-contract";

/**
 * Build a VeriGate PayloadEnvelope from a NeurPac decoded frame.
 * Pass the result directly to verifyPayload() — no other changes needed.
 *
 * @param frame  Output of NeurPacDecoder.decode()
 * @param payloadId  Unique ID for this payload (e.g. timestamp + sequence)
 */
export function buildPayloadEnvelope(
  frame: NeurPacDecodedFrame,
  payloadId: string,
): PayloadEnvelope {
  return {
    payloadId,
    codebook: {
      id: frame.codeword.codebookId,
      version: frame.codeword.codebookVersion,
      sourceNode: frame.data["sourceNode"] as string ?? "unknown",
    },
    schemaId: frame.schemaId,
    decodedAt: frame.decodedAt,
    data: frame.data,
    decodedBytes: frame.decodedBytes,
    codeword: {
      keyId: frame.codeword.crtaKeyId,
      bits: frame.codeword.bits,
      sequence: frame.codeword.sequence,
      tag: frame.codeword.crtaTag,
      prevTag: frame.codeword.prevCrtaTag,
    },
  };
}

/** Surrogate SDK version label shown in the UI. */
export const SURROGATE_SDK_VERSION = "0.0.0-surrogate";
