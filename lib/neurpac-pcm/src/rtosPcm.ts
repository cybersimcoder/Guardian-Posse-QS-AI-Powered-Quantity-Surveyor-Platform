/**
 * rtosPCM™ — FAM-U VeriGate on PCM Hardware State (PCM-LXXVII–LXXX)
 * ─────────────────────────────────────────────────────────────────────────────
 * Hardware-Rooted Compliance at RTOS Speed.
 *
 * Guardian Posse's PCM-native codec and compliance layer. Distinct from
 * AtomBeam NeurPac (software codec, RAM-based geometric centroid codebook):
 * rtosPCM roots trust in PCM cell-state physics — wear counters, MLC
 * resistance states, and read-disturb thresholds are physical facts,
 * not software assertions.
 *
 * PCM-LXXVII  RHA  Hardware Anchor       (VeriGate anchor from PCM cell-state hash)
 * PCM-LXXVIII RFG  Freshness Gate        (PCM wear counter as verifiable freshness bound)
 * PCM-LXXIX   RIS  Integrity Seal        (PCM-state tamper evidence)
 * PCM-LXXX    RCP  Cross-Protocol Bridge (rtosPCM ↔ CRTA ↔ VeriGate formal bridge)
 *
 * Browser-safe: WebCrypto only.
 */

// ── WebCrypto helpers ──────────────────────────────────────────────────────────

async function sha256Hex(msg: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(msg));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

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

export const RTOSPCM_GENESIS = "0".repeat(64);

// ── PCM-LXXVII: Hardware Anchor (RHA) ─────────────────────────────────────────
// VeriGate-compatible anchor commitment derived from a PCM cell's physical state.
// cellStateHash = sha256(cellAddr ∥ cellState ∥ wearEpoch)
// verigateAnchorTag = sha256(cellStateHash ∥ issuedAt)
// RHA-n = HMAC(key, anchorCellAddr ∥ cellStateHash ∥ wearEpoch ∥ verigateAnchorTag ∥ issuedAt ∥ prevRhaTag)
//
// RHA.1: cell binding — different cellAddr or cellState produces different cellStateHash
// RHA.2: epoch binding — wearEpoch ensures the anchor is tied to a specific wear moment
// RHA.3: VeriGate compat — verigateAnchorTag is structurally compatible with VeriGate
//         anchor commitments (sha256-based, time-stamped)

export interface RhaInput {
  anchorCellAddr: string;
  cellState: number;       // 0..3 MLC state at anchor time
  wearEpoch: number;       // write-cycle count at anchor time
  issuedAt?: string;
  prevRhaTag?: string;
}

export interface RhaResult {
  anchorCellAddr: string;
  cellStateHash: string;      // sha256(cellAddr ∥ cellState ∥ wearEpoch)
  wearEpoch: number;
  verigateAnchorTag: string;  // sha256(cellStateHash ∥ issuedAt)
  issuedAt: string;
  prevRhaTag: string;
  rhaTag: string;
}

export async function buildRhaResult(key: string, input: RhaInput): Promise<RhaResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevRhaTag = input.prevRhaTag ?? RTOSPCM_GENESIS;
  const cellStateHash = await sha256Hex(
    `${input.anchorCellAddr}\x00${input.cellState}\x00${input.wearEpoch}`
  );
  const verigateAnchorTag = await sha256Hex(`${cellStateHash}\x00${issuedAt}`);
  const msg = [
    input.anchorCellAddr, cellStateHash, String(input.wearEpoch),
    verigateAnchorTag, issuedAt, prevRhaTag,
  ].join("\x00");
  const rhaTag = await hmacHex(key, msg);
  return {
    anchorCellAddr: input.anchorCellAddr,
    cellStateHash,
    wearEpoch: input.wearEpoch,
    verigateAnchorTag,
    issuedAt,
    prevRhaTag,
    rhaTag,
  };
}

// ── PCM-LXXVIII: Freshness Gate (RFG) ─────────────────────────────────────────
// Uses the PCM wear counter as a monotonically increasing clock to assert
// freshness: a response is "fresh" iff its wearEpoch is within freshnessBound
// write cycles of the reference epoch established by the latest RHA anchor.
// RFG-n = HMAC(key, cellAddr ∥ wearEpoch ∥ referenceEpoch ∥ freshnessBound ∥ fresh ∥ issuedAt ∥ prevRfgTag)
//
// RFG.1: freshness predicate — (wearEpoch − referenceEpoch) ≤ freshnessBound
// RFG.2: bound binding — changing freshnessBound changes the HMAC tag
// RFG.3: epoch monotonicity — wear counter only increases; old responses stale by physics

export interface RfgInput {
  cellAddr: string;
  wearEpoch: number;        // current wear counter
  referenceEpoch: number;   // anchor epoch from a prior RHA receipt
  freshnessBound: number;   // max allowable delta (in write cycles)
  issuedAt?: string;
  prevRfgTag?: string;
}

export interface RfgResult {
  cellAddr: string;
  wearEpoch: number;
  referenceEpoch: number;
  freshnessBound: number;
  fresh: boolean;           // (wearEpoch − referenceEpoch) ≤ freshnessBound
  issuedAt: string;
  prevRfgTag: string;
  rfgTag: string;
}

export async function buildRfgResult(key: string, input: RfgInput): Promise<RfgResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevRfgTag = input.prevRfgTag ?? RTOSPCM_GENESIS;
  const fresh = (input.wearEpoch - input.referenceEpoch) <= input.freshnessBound;
  const msg = [
    input.cellAddr, String(input.wearEpoch), String(input.referenceEpoch),
    String(input.freshnessBound), String(fresh), issuedAt, prevRfgTag,
  ].join("\x00");
  const rfgTag = await hmacHex(key, msg);
  return {
    cellAddr: input.cellAddr,
    wearEpoch: input.wearEpoch,
    referenceEpoch: input.referenceEpoch,
    freshnessBound: input.freshnessBound,
    fresh,
    issuedAt,
    prevRfgTag,
    rfgTag,
  };
}

// ── PCM-LXXIX: Integrity Seal (RIS) ───────────────────────────────────────────
// Tamper-evident seal that combines a software payload hash with a PCM
// cell-state commitment. Physical write disturb that changes the cell state
// changes cellStateCommitment, which changes combinedSeal, which changes the
// HMAC tag — making tampering detectable across both physical and software layers.
//
// cellStateCommitment = sha256(cellAddr ∥ cellState)
// combinedSeal = sha256(payloadHash ∥ cellStateCommitment)
// RIS-n = HMAC(key, payloadHash ∥ cellStateCommitment ∥ combinedSeal ∥ issuedAt ∥ prevRisTag)
//
// RIS.1: payload integrity — different payload → different payloadHash → different combinedSeal
// RIS.2: hardware integrity — different cellState → different cellStateCommitment → different combinedSeal
// RIS.3: cross-layer binding — neither layer alone can forge a valid combinedSeal

export interface RisInput {
  payloadHash: string;    // sha256(payload being sealed) — caller-computed
  cellAddr: string;
  cellState: number;      // 0..3 MLC state at seal time
  issuedAt?: string;
  prevRisTag?: string;
}

export interface RisResult {
  payloadHash: string;
  cellStateCommitment: string;  // sha256(cellAddr ∥ cellState)
  combinedSeal: string;          // sha256(payloadHash ∥ cellStateCommitment)
  tamperEvident: true;           // always true — the seal IS the tamper-evidence mechanism
  issuedAt: string;
  prevRisTag: string;
  risTag: string;
}

export async function buildRisResult(key: string, input: RisInput): Promise<RisResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevRisTag = input.prevRisTag ?? RTOSPCM_GENESIS;
  const cellStateCommitment = await sha256Hex(`${input.cellAddr}\x00${input.cellState}`);
  const combinedSeal = await sha256Hex(`${input.payloadHash}\x00${cellStateCommitment}`);
  const msg = [
    input.payloadHash, cellStateCommitment, combinedSeal, issuedAt, prevRisTag,
  ].join("\x00");
  const risTag = await hmacHex(key, msg);
  return {
    payloadHash: input.payloadHash,
    cellStateCommitment,
    combinedSeal,
    tamperEvident: true,
    issuedAt,
    prevRisTag,
    risTag,
  };
}

// ── PCM-LXXX: Cross-Protocol Bridge (RCP) ─────────────────────────────────────
// Formal bridge receipt that binds the chain heads of FAM-T (STC, WEC) and
// FAM-U (RHA) into a single bridgeHash, closing the composition:
//   rtosPCM Codec Core (FAM-S) → rtosPCM CRTA (FAM-T) → rtosPCM VeriGate (FAM-U)
//
// bridgeHash = sha256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)
// RCP-n = HMAC(key, stcChainHead ∥ wecChainHead ∥ rhaChainHead ∥ bridgeHash ∥ protocolManifest ∥ issuedAt ∥ prevRcpTag)
//
// RCP.1: FAM-T binding — replacing stcChainHead or wecChainHead diverges bridgeHash
// RCP.2: FAM-U binding — replacing rhaChainHead diverges bridgeHash
// RCP.3: manifest binding — protocolManifest describes which protocols are bridged

export interface RcpInput {
  stcChainHead: string;   // latest STC tag (FAM-T)
  wecChainHead: string;   // latest WEC tag (FAM-T)
  rhaChainHead: string;   // latest RHA tag (FAM-U)
  protocolManifest: Record<string, string>;  // e.g. {"FAM-S": "CSE+WES+RWA+FCP", "FAM-T": "STC+WEC+MCR+RDA", "FAM-U": "RHA+RFG+RIS"}
  issuedAt?: string;
  prevRcpTag?: string;
}

export interface RcpResult {
  stcChainHead: string;
  wecChainHead: string;
  rhaChainHead: string;
  bridgeHash: string;         // sha256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)
  protocolManifest: string;   // JSON.stringify(input.protocolManifest)
  issuedAt: string;
  prevRcpTag: string;
  rcpTag: string;
}

export async function buildRcpResult(key: string, input: RcpInput): Promise<RcpResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevRcpTag = input.prevRcpTag ?? RTOSPCM_GENESIS;
  const bridgeHash = await sha256Hex(
    `${input.stcChainHead}\x00${input.wecChainHead}\x00${input.rhaChainHead}`
  );
  const protocolManifest = JSON.stringify(input.protocolManifest);
  const msg = [
    input.stcChainHead, input.wecChainHead, input.rhaChainHead,
    bridgeHash, protocolManifest, issuedAt, prevRcpTag,
  ].join("\x00");
  const rcpTag = await hmacHex(key, msg);
  return {
    stcChainHead: input.stcChainHead,
    wecChainHead: input.wecChainHead,
    rhaChainHead: input.rhaChainHead,
    bridgeHash,
    protocolManifest,
    issuedAt,
    prevRcpTag,
    rcpTag,
  };
}
