/**
 * FAM-CCB — Compliance Chain Bridge Family (GP-#1807–#1816)
 * ─────────────────────────────────────────────────────────
 * 10 HMAC receipt chains that extend and surround the core platform patents:
 *
 *  RTIR-CR  (GP-#1807) Real-Time Inference Receipt       → GP-NP-01/55
 *  VPCR-CR  (GP-#1808) Version-Pinned Compliance         → all governance
 *  CXCB-CR  (GP-#1809) Cross-Chain Composition Bridge    → GP-NP-01
 *  DCPR-CR  (GP-#1810) Delegated Compliance Proof        → GP-NP-63
 *  PCBR-CR  (GP-#1811) Predicate Composition Bridge      → GP-NP-87
 *  XFCR-CR  (GP-#1812) Cross-Framework Compliance        → GP-NP-28
 *  MKRR-CR  (GP-#1813) Monotonic Key Rotation            → GP-NP-85
 *  TIER-CR  (GP-#1814) Tiered Anchor Checkpoint          → GP-NP-45
 *  MCRT-CR  (GP-#1815) Multi-Core RTOS Task              → GP-NP-88
 *  ISRA-CR  (GP-#1816) Interrupt Service Routine Attest  → GP-NP-88
 *
 * All chains are in-memory (volatile). Key = COMPLIANCE_RECEIPT_KEY env var.
 * HONESTY: all fields are caller-asserted. These services seal them into
 * tamper-evident chains — they do not independently verify caller claims.
 */

import { createHmac, createHash } from "node:crypto";

// ── Shared utilities ──────────────────────────────────────────────────────────

const GENESIS = "0".repeat(64);

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function hmac(key: Buffer, fields: string[]): string {
  return createHmac("sha256", key).update(fields.join("\x00")).digest("hex");
}

function sha256(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\x00")).digest("hex");
}

function now(): string { return new Date().toISOString(); }

// ── RTIR-CR: Real-Time Inference Receipt ─────────────────────────────────────
// Every AI model inference sealed into a CRTA chain.
// RTIR-n = HMAC(K, modelId ∥ modelVersionHash ∥ inputHash ∥ outputClass
//               ∥ confidenceHash ∥ issuedAt ∥ prevRtirTag)

export interface RtirReceipt {
  rtirSerial: number; modelId: string; modelVersionHash: string;
  inputHash: string; outputClass: string; confidenceHash: string;
  rtirTag: string | null; prevRtirTag: string; keyed: boolean; issuedAt: string;
}

const RTIR_CHAIN: RtirReceipt[] = [];

export function recordRtirReceipt(input: {
  modelId: string; modelVersionHash: string;
  inputHash: string; outputClass: string; confidenceHash: string;
}): RtirReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevRtirTag = RTIR_CHAIN.at(-1)?.rtirTag ?? GENESIS;
  const rtirSerial = RTIR_CHAIN.length + 1;
  const rtirTag = key
    ? hmac(key, [input.modelId, input.modelVersionHash, input.inputHash,
                 input.outputClass, input.confidenceHash, issuedAt, prevRtirTag])
    : null;
  const r: RtirReceipt = { rtirSerial, ...input, rtirTag, prevRtirTag, keyed: !!key, issuedAt };
  RTIR_CHAIN.push(r);
  return r;
}
export function getRtirChain(limit = 50) { return RTIR_CHAIN.slice(-limit); }

// ── VPCR-CR: Version-Pinned Compliance Receipt ───────────────────────────────
// Wraps any compliance receipt with modelVersionHash — substitution detectable.
// VPCR-n = HMAC(K, targetType ∥ targetId ∥ targetTag ∥ modelId
//               ∥ modelVersionHash ∥ issuedAt ∥ prevVpcrTag)

export interface VpcrReceipt {
  vpcrSerial: number; targetType: string; targetId: string; targetTag: string;
  modelId: string; modelVersionHash: string;
  vpcrTag: string | null; prevVpcrTag: string; keyed: boolean; issuedAt: string;
}

const VPCR_CHAIN: VpcrReceipt[] = [];

export function recordVpcrReceipt(input: {
  targetType: string; targetId: string; targetTag: string;
  modelId: string; modelVersionHash: string;
}): VpcrReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevVpcrTag = VPCR_CHAIN.at(-1)?.vpcrTag ?? GENESIS;
  const vpcrSerial = VPCR_CHAIN.length + 1;
  const vpcrTag = key
    ? hmac(key, [input.targetType, input.targetId, input.targetTag,
                 input.modelId, input.modelVersionHash, issuedAt, prevVpcrTag])
    : null;
  const r: VpcrReceipt = { vpcrSerial, ...input, vpcrTag, prevVpcrTag, keyed: !!key, issuedAt };
  VPCR_CHAIN.push(r);
  return r;
}
export function getVpcrChain(limit = 50) { return VPCR_CHAIN.slice(-limit); }

// ── CXCB-CR: Cross-Chain Composition Bridge ──────────────────────────────────
// Seals two independent CRTA chain heads + compositionRule.
// CXCB-n = HMAC(K, chainAId ∥ chainAHead ∥ chainBId ∥ chainBHead
//               ∥ compositionRule ∥ issuedAt ∥ prevCxcbTag)

export interface CxcbReceipt {
  cxcbSerial: number; chainAId: string; chainAHead: string;
  chainBId: string; chainBHead: string; compositionRule: string;
  bridgeHash: string; cxcbTag: string | null; prevCxcbTag: string; keyed: boolean; issuedAt: string;
}

const CXCB_CHAIN: CxcbReceipt[] = [];

export function recordCxcbReceipt(input: {
  chainAId: string; chainAHead: string;
  chainBId: string; chainBHead: string; compositionRule: string;
}): CxcbReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevCxcbTag = CXCB_CHAIN.at(-1)?.cxcbTag ?? GENESIS;
  const cxcbSerial = CXCB_CHAIN.length + 1;
  const bridgeHash = sha256(input.chainAHead, input.chainBHead);
  const cxcbTag = key
    ? hmac(key, [input.chainAId, input.chainAHead, input.chainBId, input.chainBHead,
                 input.compositionRule, issuedAt, prevCxcbTag])
    : null;
  const r: CxcbReceipt = { cxcbSerial, ...input, bridgeHash, cxcbTag, prevCxcbTag, keyed: !!key, issuedAt };
  CXCB_CHAIN.push(r);
  return r;
}
export function getCxcbChain(limit = 50) { return CXCB_CHAIN.slice(-limit); }

// ── DCPR-CR: Delegated Compliance Proof Receipt ───────────────────────────────
// Supply-chain: third-party evidence delegated to AI operator.
// DCPR-n = HMAC(K, principalId ∥ delegateId ∥ scopeHash ∥ delegationExpiry
//               ∥ delegateChainHead ∥ issuedAt ∥ prevDcprTag)

export interface DcprReceipt {
  dcprSerial: number; principalId: string; delegateId: string;
  delegationScope: string; scopeHash: string; delegationExpiry: string;
  delegateChainHead: string; dcprTag: string | null; prevDcprTag: string;
  keyed: boolean; issuedAt: string;
}

const DCPR_CHAIN: DcprReceipt[] = [];

export function recordDcprReceipt(input: {
  principalId: string; delegateId: string; delegationScope: string;
  delegationExpiry: string; delegateChainHead: string;
}): DcprReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevDcprTag = DCPR_CHAIN.at(-1)?.dcprTag ?? GENESIS;
  const dcprSerial = DCPR_CHAIN.length + 1;
  const scopeHash = sha256(input.delegationScope);
  const dcprTag = key
    ? hmac(key, [input.principalId, input.delegateId, scopeHash,
                 input.delegationExpiry, input.delegateChainHead, issuedAt, prevDcprTag])
    : null;
  const r: DcprReceipt = { dcprSerial, ...input, scopeHash, dcprTag, prevDcprTag, keyed: !!key, issuedAt };
  DCPR_CHAIN.push(r);
  return r;
}
export function getDcprChain(limit = 50) { return DCPR_CHAIN.slice(-limit); }

// ── PCBR-CR: Predicate Composition Bridge ────────────────────────────────────
// Composes N FCPR verdicts across frameworks → single cross-framework receipt.
// PCBR-n = HMAC(K, frameworksHash ∥ verdictSummaryHash ∥ compositeScore
//               ∥ compositeVerdict ∥ issuedAt ∥ prevPcbrTag)

export interface PcbrReceipt {
  pcbrSerial: number; frameworkIds: string[]; frameworksHash: string;
  verdictSummary: Record<string, string>; verdictSummaryHash: string;
  compositeScore: number; compositeVerdict: "PASS" | "FAIL";
  pcbrTag: string | null; prevPcbrTag: string; keyed: boolean; issuedAt: string;
}

const PCBR_CHAIN: PcbrReceipt[] = [];

export function recordPcbrReceipt(input: {
  frameworkIds: string[];
  verdictSummary: Record<string, string>;
  compositeScore: number;
}): PcbrReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevPcbrTag = PCBR_CHAIN.at(-1)?.pcbrTag ?? GENESIS;
  const pcbrSerial = PCBR_CHAIN.length + 1;
  const frameworksHash = sha256(input.frameworkIds.join(","));
  const verdictSummaryHash = sha256(JSON.stringify(input.verdictSummary));
  const compositeVerdict: "PASS" | "FAIL" =
    Object.values(input.verdictSummary).every(v => v === "SAT") ? "PASS" : "FAIL";
  const pcbrTag = key
    ? hmac(key, [frameworksHash, verdictSummaryHash,
                 String(input.compositeScore), compositeVerdict, issuedAt, prevPcbrTag])
    : null;
  const r: PcbrReceipt = {
    pcbrSerial, ...input, frameworksHash, verdictSummaryHash,
    compositeVerdict, pcbrTag, prevPcbrTag, keyed: !!key, issuedAt,
  };
  PCBR_CHAIN.push(r);
  return r;
}
export function getPcbrChain(limit = 50) { return PCBR_CHAIN.slice(-limit); }

// ── XFCR-CR: Cross-Framework Compliance Receipt ──────────────────────────────
// Maps a single CRTA chain to multiple regulatory frameworks simultaneously.
// XFCR-n = HMAC(K, sourceChainId ∥ sourceChainHead ∥ frameworkManifestHash
//               ∥ frameworkCount ∥ issuedAt ∥ prevXfcrTag)

export interface XfcrReceipt {
  xfcrSerial: number; sourceChainId: string; sourceChainHead: string;
  frameworkIds: string[]; frameworkManifestHash: string;
  xfcrTag: string | null; prevXfcrTag: string; keyed: boolean; issuedAt: string;
}

const XFCR_CHAIN: XfcrReceipt[] = [];

export function recordXfcrReceipt(input: {
  sourceChainId: string; sourceChainHead: string; frameworkIds: string[];
}): XfcrReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevXfcrTag = XFCR_CHAIN.at(-1)?.xfcrTag ?? GENESIS;
  const xfcrSerial = XFCR_CHAIN.length + 1;
  const frameworkManifestHash = sha256(input.frameworkIds.sort().join("\x00"));
  const xfcrTag = key
    ? hmac(key, [input.sourceChainId, input.sourceChainHead, frameworkManifestHash,
                 String(input.frameworkIds.length), issuedAt, prevXfcrTag])
    : null;
  const r: XfcrReceipt = { xfcrSerial, ...input, frameworkManifestHash, xfcrTag, prevXfcrTag, keyed: !!key, issuedAt };
  XFCR_CHAIN.push(r);
  return r;
}
export function getXfcrChain(limit = 50) { return XFCR_CHAIN.slice(-limit); }

// ── MKRR-CR: Monotonic Key Rotation Receipt ──────────────────────────────────
// PQC key rotation event sealed as a chained receipt — no silent re-keying.
// MKRR-n = HMAC(K_old, keyId ∥ oldKeyFingerprint ∥ newKeyFingerprint
//               ∥ rotationEpoch ∥ rotationReasonHash ∥ issuedAt ∥ prevMkrrTag)

export interface MkrrReceipt {
  mkrrSerial: number; keyId: string; oldKeyFingerprint: string;
  newKeyFingerprint: string; rotationEpoch: number; rotationReason: string;
  rotationReasonHash: string; mkrrTag: string | null; prevMkrrTag: string;
  keyed: boolean; issuedAt: string;
}

const MKRR_CHAIN: MkrrReceipt[] = [];

export function recordMkrrReceipt(input: {
  keyId: string; oldKeyFingerprint: string; newKeyFingerprint: string;
  rotationEpoch: number; rotationReason: string;
}): MkrrReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevMkrrTag = MKRR_CHAIN.at(-1)?.mkrrTag ?? GENESIS;
  const mkrrSerial = MKRR_CHAIN.length + 1;
  const rotationReasonHash = sha256(input.rotationReason);
  const mkrrTag = key
    ? hmac(key, [input.keyId, input.oldKeyFingerprint, input.newKeyFingerprint,
                 String(input.rotationEpoch), rotationReasonHash, issuedAt, prevMkrrTag])
    : null;
  const r: MkrrReceipt = { mkrrSerial, ...input, rotationReasonHash, mkrrTag, prevMkrrTag, keyed: !!key, issuedAt };
  MKRR_CHAIN.push(r);
  return r;
}
export function getMkrrChain(limit = 50) { return MKRR_CHAIN.slice(-limit); }

// ── TIER-CR: Tiered Anchor Checkpoint Receipt ────────────────────────────────
// Merkle tree of anchor checkpoint hashes — efficient interval proof.
// TIER-n = HMAC(K, anchorIds[] ∥ tierMerkleRoot ∥ intervalStart ∥ intervalEnd
//               ∥ tierDepth ∥ issuedAt ∥ prevTierTag)

export interface TierReceipt {
  tierSerial: number; anchorIds: string[]; tierMerkleRoot: string;
  intervalStart: string; intervalEnd: string; tierDepth: number;
  tierTag: string | null; prevTierTag: string; keyed: boolean; issuedAt: string;
}

const TIER_CHAIN: TierReceipt[] = [];

function merkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return GENESIS;
  let layer = [...hashes];
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(sha256(layer[i], layer[i + 1] ?? layer[i]));
    }
    layer = next;
  }
  return layer[0];
}

export function recordTierReceipt(input: {
  anchorIds: string[]; intervalStart: string; intervalEnd: string; tierDepth: number;
}): TierReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevTierTag = TIER_CHAIN.at(-1)?.tierTag ?? GENESIS;
  const tierSerial = TIER_CHAIN.length + 1;
  const tierMerkleRoot = merkleRoot(input.anchorIds);
  const tierTag = key
    ? hmac(key, [tierMerkleRoot, input.intervalStart, input.intervalEnd,
                 String(input.tierDepth), issuedAt, prevTierTag])
    : null;
  const r: TierReceipt = { tierSerial, ...input, tierMerkleRoot, tierTag, prevTierTag, keyed: !!key, issuedAt };
  TIER_CHAIN.push(r);
  return r;
}
export function getTierChain(limit = 50) { return TIER_CHAIN.slice(-limit); }

// ── MCRT-CR: Multi-Core RTOS Task Coordination Receipt ────────────────────────
// Extends RTCR to multi-core: core affinity violations + migrations detectable.
// MCRT-n = HMAC(K, taskId ∥ coreId ∥ affinityMask ∥ migrationCount
//               ∥ coordinationTag ∥ issuedAt ∥ prevMcrtTag)

export interface McrtReceipt {
  mcrtSerial: number; taskId: string; coreId: number; affinityMask: string;
  migrationCount: number; coordinationTag: string;
  mcrtTag: string | null; prevMcrtTag: string; keyed: boolean; issuedAt: string;
}

const MCRT_CHAIN: McrtReceipt[] = [];

export function recordMcrtReceipt(input: {
  taskId: string; coreId: number; affinityMask: string;
  migrationCount: number; coordinationTag: string;
}): McrtReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevMcrtTag = MCRT_CHAIN.at(-1)?.mcrtTag ?? GENESIS;
  const mcrtSerial = MCRT_CHAIN.length + 1;
  const mcrtTag = key
    ? hmac(key, [input.taskId, String(input.coreId), input.affinityMask,
                 String(input.migrationCount), input.coordinationTag, issuedAt, prevMcrtTag])
    : null;
  const r: McrtReceipt = { mcrtSerial, ...input, mcrtTag, prevMcrtTag, keyed: !!key, issuedAt };
  MCRT_CHAIN.push(r);
  return r;
}
export function getMcrtChain(limit = 50) { return MCRT_CHAIN.slice(-limit); }

// ── ISRA-CR: Interrupt Service Routine Attestation Receipt ───────────────────
// ISR execution sealed — priority inversion attacks detectable.
// ISRA-n = HMAC(K, isrVectorId ∥ triggerSource ∥ nestingDepth
//               ∥ preemptedTaskId ∥ latencyUs ∥ issuedAt ∥ prevIsraTag)

export interface IsraReceipt {
  israSerial: number; isrVectorId: string; triggerSource: string;
  nestingDepth: number; preemptedTaskId: string; latencyUs: number;
  israTag: string | null; prevIsraTag: string; keyed: boolean; issuedAt: string;
}

const ISRA_CHAIN: IsraReceipt[] = [];

export function recordIsraReceipt(input: {
  isrVectorId: string; triggerSource: string; nestingDepth: number;
  preemptedTaskId: string; latencyUs: number;
}): IsraReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevIsraTag = ISRA_CHAIN.at(-1)?.israTag ?? GENESIS;
  const israSerial = ISRA_CHAIN.length + 1;
  const israTag = key
    ? hmac(key, [input.isrVectorId, input.triggerSource, String(input.nestingDepth),
                 input.preemptedTaskId, String(input.latencyUs), issuedAt, prevIsraTag])
    : null;
  const r: IsraReceipt = { israSerial, ...input, israTag, prevIsraTag, keyed: !!key, issuedAt };
  ISRA_CHAIN.push(r);
  return r;
}
export function getIsraChain(limit = 50) { return ISRA_CHAIN.slice(-limit); }
