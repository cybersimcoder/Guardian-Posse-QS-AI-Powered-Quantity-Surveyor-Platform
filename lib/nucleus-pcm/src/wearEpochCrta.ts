/**
 * rtosPCM — FAM-T CRTA Chains (PCM-LXXIII–LXXVI)
 * ─────────────────────────────────────────────────────────────────────────────
 * Browser-safe WebCrypto HMAC chain primitives for state-transition,
 * wear-epoch, multi-level cell receipt, and read-disturb attestation.
 *
 * PCM-LXXIII  STC  State-Transition CRTA        (cell δ bound in CRTA tag)
 * PCM-LXXIV   WEC  Wear-Epoch CRTA              (wear counter as chain epoch)
 * PCM-LXXV    MCR  Multi-Level Cell Receipt     (hamming distance gate)
 * PCM-LXXVI   RDA  Read-Disturb Attestation     (disturb event in chain)
 *
 * All four chains share the same iterative HMAC pattern:
 *   tag_n = HMAC-SHA256(key, field₁ ∥ "\x00" ∥ field₂ ∥ … ∥ prevTag)
 *
 * HONESTY BOUNDARY:
 *   All hardware fields (cellAddr, prevState, wearEpoch, readCount) are
 *   caller-asserted. No physical PCM hardware access is performed here.
 */

import type { MlcState } from "./cellStateEncoder.js";

export const WEAR_EPOCH_CRTA_GENESIS = "0".repeat(64);

// ── WebCrypto helpers ──────────────────────────────────────────────────────────

async function hmacHex(key: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw", enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(msg: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(msg));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── PCM-LXXIII: State-Transition CRTA (STC) ───────────────────────────────────
// STC-n = HMAC(key, cellAddr ∥ prevState ∥ nextState ∥ stateDelta ∥ issuedAt ∥ prevStcTag)
// stateDelta = sha256(cellAddr ∥ prevState ∥ nextState) — compact transition fingerprint.
//
// STC.1: substitution detection — STC(s₁→s₂) ≠ STC(s₁→s₃) for s₂ ≠ s₃
// STC.2: chain integrity — prevStcTag binds prior transition in the chain
// STC.3: address binding — changing cellAddr produces a divergent tag

export interface StcInput {
  cellAddr: string;
  prevState: MlcState;
  nextState: MlcState;
  issuedAt?: string;
  prevStcTag?: string;
}

export interface StcReceipt {
  cellAddr: string;
  prevState: MlcState;
  nextState: MlcState;
  stateDelta: string;
  issuedAt: string;
  prevStcTag: string;
  stcTag: string;
}

export async function buildStcReceipt(key: string, input: StcInput): Promise<StcReceipt> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevStcTag = input.prevStcTag ?? WEAR_EPOCH_CRTA_GENESIS;
  const stateDelta = await sha256Hex(
    `${input.cellAddr}\x00${input.prevState}\x00${input.nextState}`
  );
  const msg = [
    input.cellAddr, String(input.prevState), String(input.nextState),
    stateDelta, issuedAt, prevStcTag,
  ].join("\x00");
  const stcTag = await hmacHex(key, msg);
  return {
    cellAddr: input.cellAddr,
    prevState: input.prevState,
    nextState: input.nextState,
    stateDelta,
    issuedAt,
    prevStcTag,
    stcTag,
  };
}

// ── PCM-LXXIV: Wear-Epoch CRTA (WEC) ──────────────────────────────────────────
// WEC-n = HMAC(key, cellAddr ∥ wearEpoch ∥ epochHash ∥ issuedAt ∥ prevWecTag)
// epochHash = sha256(cellAddr ∥ wearEpoch) — binds the specific wear count.
//
// WEC.1: rollback detection — a lower wearEpoch bound into chain produces divergence
// WEC.2: epoch integrity — epochHash prevents cellAddr/wearEpoch aliasing

export interface WecInput {
  cellAddr: string;
  wearEpoch: number;   // monotonically increasing PCM write-cycle count
  issuedAt?: string;
  prevWecTag?: string;
}

export interface WecReceipt {
  cellAddr: string;
  wearEpoch: number;
  epochHash: string;
  issuedAt: string;
  prevWecTag: string;
  wecTag: string;
}

export async function buildWecReceipt(key: string, input: WecInput): Promise<WecReceipt> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevWecTag = input.prevWecTag ?? WEAR_EPOCH_CRTA_GENESIS;
  const epochHash = await sha256Hex(`${input.cellAddr}\x00${input.wearEpoch}`);
  const msg = [
    input.cellAddr, String(input.wearEpoch), epochHash, issuedAt, prevWecTag,
  ].join("\x00");
  const wecTag = await hmacHex(key, msg);
  return { cellAddr: input.cellAddr, wearEpoch: input.wearEpoch, epochHash, issuedAt, prevWecTag, wecTag };
}

// ── PCM-LXXV: Multi-Level Cell Receipt (MCR) ──────────────────────────────────
// MCR-n = HMAC(key, cellAddr ∥ observedState ∥ expectedState ∥ hammingDist ∥ eps ∥ verdict ∥ issuedAt ∥ prevMcrTag)
//
// MCR.1: hamming gate — hammingDist(observed, expected) ≤ epsilon ⇒ PASS
// MCR.2: verdict binding — verdict is bound in HMAC; forging PASS on a FAIL changes the tag
// MCR.3: ECC-aware — epsilon=1 allows single-bit correction without false alarm

export type McrVerdict = "PASS" | "FAIL";

export interface McrInput {
  cellAddr: string;
  observedState: MlcState;
  expectedState: MlcState;
  epsilonThreshold?: number;   // default 1 (single-bit ECC tolerance)
  issuedAt?: string;
  prevMcrTag?: string;
}

export interface McrReceipt {
  cellAddr: string;
  observedState: MlcState;
  expectedState: MlcState;
  hammingDist: number;
  epsilonThreshold: number;
  verdict: McrVerdict;
  issuedAt: string;
  prevMcrTag: string;
  mcrTag: string;
}

function mlcHammingDist(a: number, b: number): number {
  let diff = (a ^ b) & 0x3; // 2-bit MLC
  let count = 0;
  while (diff) { count += diff & 1; diff >>= 1; }
  return count;
}

export async function buildMcrReceipt(key: string, input: McrInput): Promise<McrReceipt> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevMcrTag = input.prevMcrTag ?? WEAR_EPOCH_CRTA_GENESIS;
  const eps = input.epsilonThreshold ?? 1;
  const hd = mlcHammingDist(input.observedState, input.expectedState);
  const verdict: McrVerdict = hd <= eps ? "PASS" : "FAIL";
  const msg = [
    input.cellAddr, String(input.observedState), String(input.expectedState),
    String(hd), String(eps), verdict, issuedAt, prevMcrTag,
  ].join("\x00");
  const mcrTag = await hmacHex(key, msg);
  return {
    cellAddr: input.cellAddr,
    observedState: input.observedState,
    expectedState: input.expectedState,
    hammingDist: hd,
    epsilonThreshold: eps,
    verdict,
    issuedAt,
    prevMcrTag,
    mcrTag,
  };
}

// ── PCM-LXXVI: Read-Disturb Attestation (RDA) ─────────────────────────────────
// RDA-n = HMAC(key, cellAddr ∥ readCount ∥ disturbThreshold ∥ disturbDetected ∥ disturbHash ∥ issuedAt ∥ prevRdaTag)
//
// RDA.1: disturb detection — readCount ≥ disturbThreshold ⇒ disturbDetected=true → chain diverges
// RDA.2: count binding — inflating readCount changes disturbHash and the HMAC tag
// RDA.3: threshold binding — changing the threshold changes the verdict bound in the tag

export interface RdaInput {
  cellAddr: string;
  readCount: number;          // cumulative reads since last write
  disturbThreshold: number;   // max safe reads before disturb risk (e.g., 1e6 for high-density PCM)
  issuedAt?: string;
  prevRdaTag?: string;
}

export interface RdaReceipt {
  cellAddr: string;
  readCount: number;
  disturbThreshold: number;
  disturbDetected: boolean;
  disturbHash: string;
  issuedAt: string;
  prevRdaTag: string;
  rdaTag: string;
}

export async function buildRdaReceipt(key: string, input: RdaInput): Promise<RdaReceipt> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevRdaTag = input.prevRdaTag ?? WEAR_EPOCH_CRTA_GENESIS;
  const disturbDetected = input.readCount >= input.disturbThreshold;
  const disturbHash = await sha256Hex(
    `${input.cellAddr}\x00${input.readCount}\x00${disturbDetected}`
  );
  const msg = [
    input.cellAddr, String(input.readCount), String(input.disturbThreshold),
    String(disturbDetected), disturbHash, issuedAt, prevRdaTag,
  ].join("\x00");
  const rdaTag = await hmacHex(key, msg);
  return {
    cellAddr: input.cellAddr,
    readCount: input.readCount,
    disturbThreshold: input.disturbThreshold,
    disturbDetected,
    disturbHash,
    issuedAt,
    prevRdaTag,
    rdaTag,
  };
}
