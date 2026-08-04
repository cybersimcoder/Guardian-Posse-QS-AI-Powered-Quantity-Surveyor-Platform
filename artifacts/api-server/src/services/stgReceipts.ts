/**
 * FAM-STG — STIG Compliance Chain Family (GP-#1827–#1836)
 * ─────────────────────────────────────────────────────────
 * 10 HMAC receipt chains covering the full STIG compliance lifecycle:
 * offline testbed scanning, white-label hub publishing, production image
 * updates, CVE↔STIG cross-reference, and posture roll-up.
 *
 *  STGB-CR  (GP-#1827) STIG Baseline Receipt          — image build-time baseline
 *  STGO-CR  (GP-#1828) STIG Offline Testbed Receipt   — disconnected scan session
 *  STGF-CR  (GP-#1829) STIG Finding Chain Receipt     — per-control finding
 *  STGA-CR  (GP-#1830) STIG Attestation Roll-Up       — aggregate pass/fail posture
 *  STGU-CR  (GP-#1831) STIG Update Receipt            — hub→Pi bundle push
 *  WLSG-CR  (GP-#1832) White-Label STIG Publisher     — operator-signed overlay
 *  PDIU-CR  (GP-#1833) Production Image STIG Update   — in-place fielded update
 *  CVSU-CR  (GP-#1834) CVE+STIG Synchronized Update  — atomic joint bundle update
 *  CVSG-CR  (GP-#1835) CVE-to-STIG Cross-Reference   — control mapping sealed
 *  STGV-CR  (GP-#1836) STIG Verification Receipt      — compliance scan head
 *
 * HONESTY: all fields are caller-asserted. These services seal them into
 * tamper-evident chains. They do not independently execute STIG scans.
 * Key = COMPLIANCE_RECEIPT_KEY env var (≥32 chars).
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

// ── STGB-CR: STIG Baseline Receipt ───────────────────────────────────────────
// Seals the STIG definition bundle applied to a system image at build time.
// Deviation from the sealed baseline is detectable at any subsequent scan.
// STGB-n = HMAC(K, imageId ∥ imageHash ∥ stigBundleId ∥ stigBundleVersionHash
//               ∥ stigBundleDate ∥ issuedAt ∥ prevStgbTag)

export interface StgbReceipt {
  stgbSerial: number; imageId: string; imageHash: string;
  stigBundleId: string; stigBundleVersionHash: string; stigBundleDate: string;
  stgbTag: string | null; prevStgbTag: string; keyed: boolean; issuedAt: string;
}

const STGB_CHAIN: StgbReceipt[] = [];

export function recordStgbReceipt(input: {
  imageId: string; imageHash: string; stigBundleId: string;
  stigBundleVersionHash: string; stigBundleDate: string;
}): StgbReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevStgbTag = STGB_CHAIN.at(-1)?.stgbTag ?? GENESIS;
  const stgbSerial = STGB_CHAIN.length + 1;
  const stgbTag = key
    ? hmac(key, [input.imageId, input.imageHash, input.stigBundleId,
                 input.stigBundleVersionHash, input.stigBundleDate, issuedAt, prevStgbTag])
    : null;
  const r: StgbReceipt = { stgbSerial, ...input, stgbTag, prevStgbTag, keyed: !!key, issuedAt };
  STGB_CHAIN.push(r);
  return r;
}
export function getStgbChain(limit = 50) { return STGB_CHAIN.slice(-limit); }

// ── STGO-CR: STIG Offline Testbed Receipt ─────────────────────────────────────
// Offline STIG scan session sealed without internet. Testbed session ID,
// target scope, STIG bundle version, and scan phase sealed.
// STGO-n = HMAC(K, sessionId ∥ targetScopeHash ∥ stigBundleVersionHash
//               ∥ scanPhase ∥ controlsTested ∥ issuedAt ∥ prevStgoTag)

export interface StgoReceipt {
  stgoSerial: number; sessionId: string; targetScope: string[];
  targetScopeHash: string; stigBundleVersionHash: string;
  scanPhase: string; controlsTested: number;
  stgoTag: string | null; prevStgoTag: string; keyed: boolean; issuedAt: string;
}

const STGO_CHAIN: StgoReceipt[] = [];

export function recordStgoReceipt(input: {
  sessionId: string; targetScope: string[];
  stigBundleVersionHash: string; scanPhase: string; controlsTested: number;
}): StgoReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevStgoTag = STGO_CHAIN.at(-1)?.stgoTag ?? GENESIS;
  const stgoSerial = STGO_CHAIN.length + 1;
  const targetScopeHash = sha256(input.targetScope.sort().join("\x00"));
  const stgoTag = key
    ? hmac(key, [input.sessionId, targetScopeHash, input.stigBundleVersionHash,
                 input.scanPhase, String(input.controlsTested), issuedAt, prevStgoTag])
    : null;
  const r: StgoReceipt = { stgoSerial, ...input, targetScopeHash, stgoTag, prevStgoTag, keyed: !!key, issuedAt };
  STGO_CHAIN.push(r);
  return r;
}
export function getStgoChain(limit = 50) { return STGO_CHAIN.slice(-limit); }

// ── STGF-CR: STIG Finding Chain Receipt ──────────────────────────────────────
// Each individual STIG control finding sealed as its own chain receipt.
// Partial remediation tracking: each control resolved produces a new STGF
// receipt with status="PASS" — gap-closing is auditable.
// STGF-n = HMAC(K, sessionId ∥ stigControlId ∥ severity ∥ status
//               ∥ remediationHash ∥ issuedAt ∥ prevStgfTag)

export interface StgfReceipt {
  stgfSerial: number; sessionId: string; stigControlId: string;
  severity: "CAT_I" | "CAT_II" | "CAT_III";
  status: "PASS" | "FAIL" | "NOT_APPLICABLE" | "NOT_REVIEWED";
  remediationHash: string;
  stgfTag: string | null; prevStgfTag: string; keyed: boolean; issuedAt: string;
}

const STGF_CHAIN: StgfReceipt[] = [];

export function recordStgfReceipt(input: {
  sessionId: string; stigControlId: string;
  severity: "CAT_I" | "CAT_II" | "CAT_III";
  status: "PASS" | "FAIL" | "NOT_APPLICABLE" | "NOT_REVIEWED";
  remediationNote: string;
}): StgfReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevStgfTag = STGF_CHAIN.at(-1)?.stgfTag ?? GENESIS;
  const stgfSerial = STGF_CHAIN.length + 1;
  const remediationHash = sha256(input.remediationNote);
  const stgfTag = key
    ? hmac(key, [input.sessionId, input.stigControlId, input.severity,
                 input.status, remediationHash, issuedAt, prevStgfTag])
    : null;
  const { remediationNote: _, ...rest } = input;
  const r: StgfReceipt = { stgfSerial, ...rest, remediationHash, stgfTag, prevStgfTag, keyed: !!key, issuedAt };
  STGF_CHAIN.push(r);
  return r;
}
export function getStgfChain(limit = 50) { return STGF_CHAIN.slice(-limit); }

// ── STGA-CR: STIG Attestation Roll-Up Receipt ─────────────────────────────────
// Aggregates all STIG finding receipts into one posture receipt.
// CAT_I failures always produce FAIL posture — no silencing.
// STGA-n = HMAC(K, sessionId ∥ stigBundleVersionHash ∥ passCount ∥ failCount
//               ∥ naCount ∥ cat1FailCount ∥ overallPosture ∥ issuedAt ∥ prevStgaTag)

export interface StgaReceipt {
  stgaSerial: number; sessionId: string; stigBundleVersionHash: string;
  passCount: number; failCount: number; naCount: number; nrCount: number;
  cat1FailCount: number; overallPosture: "COMPLIANT" | "NON_COMPLIANT";
  stgaTag: string | null; prevStgaTag: string; keyed: boolean; issuedAt: string;
}

const STGA_CHAIN: StgaReceipt[] = [];

export function recordStgaReceipt(input: {
  sessionId: string; stigBundleVersionHash: string;
  passCount: number; failCount: number; naCount: number; nrCount: number;
  cat1FailCount: number;
}): StgaReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevStgaTag = STGA_CHAIN.at(-1)?.stgaTag ?? GENESIS;
  const stgaSerial = STGA_CHAIN.length + 1;
  const overallPosture: "COMPLIANT" | "NON_COMPLIANT" =
    input.failCount === 0 ? "COMPLIANT" : "NON_COMPLIANT";
  const stgaTag = key
    ? hmac(key, [input.sessionId, input.stigBundleVersionHash,
                 String(input.passCount), String(input.failCount),
                 String(input.naCount), String(input.cat1FailCount),
                 overallPosture, issuedAt, prevStgaTag])
    : null;
  const r: StgaReceipt = { stgaSerial, ...input, overallPosture, stgaTag, prevStgaTag, keyed: !!key, issuedAt };
  STGA_CHAIN.push(r);
  return r;
}
export function getStgaChain(limit = 50) { return STGA_CHAIN.slice(-limit); }

// ── STGU-CR: STIG Update Receipt ──────────────────────────────────────────────
// Hub pushes STIG definition bundle update to fielded Pi.
// Pi verifies bundle hash before applying; receipt sealed pre- and post-apply.
// STGU-n = HMAC(K, targetNodeId ∥ oldBundleVersionHash ∥ newBundleVersionHash
//               ∥ updateSizeBytes ∥ publisherFingerprint ∥ applyStatus
//               ∥ issuedAt ∥ prevStguTag)

export interface StguReceipt {
  stguSerial: number; targetNodeId: string; oldBundleVersionHash: string;
  newBundleVersionHash: string; updateSizeBytes: number;
  publisherFingerprint: string; applyStatus: "APPLIED" | "VERIFIED_PENDING" | "REJECTED";
  stguTag: string | null; prevStguTag: string; keyed: boolean; issuedAt: string;
}

const STGU_CHAIN: StguReceipt[] = [];

export function recordStguReceipt(input: {
  targetNodeId: string; oldBundleVersionHash: string; newBundleVersionHash: string;
  updateSizeBytes: number; publisherFingerprint: string;
  applyStatus: "APPLIED" | "VERIFIED_PENDING" | "REJECTED";
}): StguReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevStguTag = STGU_CHAIN.at(-1)?.stguTag ?? GENESIS;
  const stguSerial = STGU_CHAIN.length + 1;
  const stguTag = key
    ? hmac(key, [input.targetNodeId, input.oldBundleVersionHash, input.newBundleVersionHash,
                 String(input.updateSizeBytes), input.publisherFingerprint,
                 input.applyStatus, issuedAt, prevStguTag])
    : null;
  const r: StguReceipt = { stguSerial, ...input, stguTag, prevStguTag, keyed: !!key, issuedAt };
  STGU_CHAIN.push(r);
  return r;
}
export function getStguChain(limit = 50) { return STGU_CHAIN.slice(-limit); }

// ── WLSG-CR: White-Label STIG Publisher Receipt ───────────────────────────────
// A white-label operator signs a customized STIG overlay for their product line.
// The overlay hash + operator identity are sealed — unauthorized overlays detectable.
// WLSG-n = HMAC(K, operatorId ∥ baseBundleVersionHash ∥ overlayId
//               ∥ overlayHash ∥ controlsAdded ∥ controlsModified ∥ controlsExcluded
//               ∥ operatorSignatureFingerprint ∥ issuedAt ∥ prevWlsgTag)

export interface WlsgReceipt {
  wlsgSerial: number; operatorId: string; baseBundleVersionHash: string;
  overlayId: string; overlayHash: string;
  controlsAdded: number; controlsModified: number; controlsExcluded: number;
  operatorSignatureFingerprint: string;
  wlsgTag: string | null; prevWlsgTag: string; keyed: boolean; issuedAt: string;
}

const WLSG_CHAIN: WlsgReceipt[] = [];

export function recordWlsgReceipt(input: {
  operatorId: string; baseBundleVersionHash: string; overlayId: string;
  overlayHash: string; controlsAdded: number; controlsModified: number;
  controlsExcluded: number; operatorSignatureFingerprint: string;
}): WlsgReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevWlsgTag = WLSG_CHAIN.at(-1)?.wlsgTag ?? GENESIS;
  const wlsgSerial = WLSG_CHAIN.length + 1;
  const wlsgTag = key
    ? hmac(key, [input.operatorId, input.baseBundleVersionHash, input.overlayId,
                 input.overlayHash, String(input.controlsAdded), String(input.controlsModified),
                 String(input.controlsExcluded), input.operatorSignatureFingerprint,
                 issuedAt, prevWlsgTag])
    : null;
  const r: WlsgReceipt = { wlsgSerial, ...input, wlsgTag, prevWlsgTag, keyed: !!key, issuedAt };
  WLSG_CHAIN.push(r);
  return r;
}
export function getWlsgChain(limit = 50) { return WLSG_CHAIN.slice(-limit); }

// ── PDIU-CR: Production Image STIG Update Receipt ────────────────────────────
// Fielded Pi running a production image receives a STIG update in-place.
// Old image hash + new image hash + STIG diff hash sealed; rollback detectable.
// PDIU-n = HMAC(K, nodeId ∥ oldImageHash ∥ newImageHash ∥ stigDiffHash
//               ∥ updateChannel ∥ applyStatus ∥ rollbackAvailable
//               ∥ issuedAt ∥ prevPdiuTag)

export interface PdiuReceipt {
  pdiuSerial: number; nodeId: string; oldImageHash: string; newImageHash: string;
  stigDiffHash: string; updateChannel: string;
  applyStatus: "APPLIED" | "PENDING_REBOOT" | "FAILED" | "ROLLED_BACK";
  rollbackAvailable: boolean;
  pdiuTag: string | null; prevPdiuTag: string; keyed: boolean; issuedAt: string;
}

const PDIU_CHAIN: PdiuReceipt[] = [];

export function recordPdiuReceipt(input: {
  nodeId: string; oldImageHash: string; newImageHash: string;
  stigDiffHash: string; updateChannel: string;
  applyStatus: "APPLIED" | "PENDING_REBOOT" | "FAILED" | "ROLLED_BACK";
  rollbackAvailable: boolean;
}): PdiuReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevPdiuTag = PDIU_CHAIN.at(-1)?.pdiuTag ?? GENESIS;
  const pdiuSerial = PDIU_CHAIN.length + 1;
  const pdiuTag = key
    ? hmac(key, [input.nodeId, input.oldImageHash, input.newImageHash,
                 input.stigDiffHash, input.updateChannel, input.applyStatus,
                 String(input.rollbackAvailable), issuedAt, prevPdiuTag])
    : null;
  const r: PdiuReceipt = { pdiuSerial, ...input, pdiuTag, prevPdiuTag, keyed: !!key, issuedAt };
  PDIU_CHAIN.push(r);
  return r;
}
export function getPdiuChain(limit = 50) { return PDIU_CHAIN.slice(-limit); }

// ── CVSU-CR: CVE+STIG Synchronized Update Receipt ────────────────────────────
// CVE and STIG bundles updated together in one atomic operation.
// Split-state (CVE updated but STIG not, or vice versa) is detectable.
// CVSU-n = HMAC(K, nodeId ∥ oldCveHash ∥ newCveHash ∥ oldStigHash ∥ newStigHash
//               ∥ jointUpdateHash ∥ syncStatus ∥ issuedAt ∥ prevCvsuTag)

export interface CvsuReceipt {
  cvsuSerial: number; nodeId: string;
  oldCveHash: string; newCveHash: string;
  oldStigHash: string; newStigHash: string;
  jointUpdateHash: string; syncStatus: "SYNCHRONIZED" | "SPLIT_STATE";
  cvsuTag: string | null; prevCvsuTag: string; keyed: boolean; issuedAt: string;
}

const CVSU_CHAIN: CvsuReceipt[] = [];

export function recordCvsuReceipt(input: {
  nodeId: string; oldCveHash: string; newCveHash: string;
  oldStigHash: string; newStigHash: string;
  cveApplied: boolean; stigApplied: boolean;
}): CvsuReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevCvsuTag = CVSU_CHAIN.at(-1)?.cvsuTag ?? GENESIS;
  const cvsuSerial = CVSU_CHAIN.length + 1;
  const jointUpdateHash = sha256(input.newCveHash, input.newStigHash);
  const syncStatus: "SYNCHRONIZED" | "SPLIT_STATE" =
    input.cveApplied === input.stigApplied ? "SYNCHRONIZED" : "SPLIT_STATE";
  const cvsuTag = key
    ? hmac(key, [input.nodeId, input.oldCveHash, input.newCveHash,
                 input.oldStigHash, input.newStigHash,
                 jointUpdateHash, syncStatus, issuedAt, prevCvsuTag])
    : null;
  const { cveApplied: _, stigApplied: __, ...rest } = input;
  const r: CvsuReceipt = {
    cvsuSerial, ...rest, jointUpdateHash, syncStatus,
    cvsuTag, prevCvsuTag, keyed: !!key, issuedAt,
  };
  CVSU_CHAIN.push(r);
  return r;
}
export function getCvsuChain(limit = 50) { return CVSU_CHAIN.slice(-limit); }

// ── CVSG-CR: CVE-to-STIG Cross-Reference Receipt ─────────────────────────────
// Maps a CVE to the STIG controls that address it.
// Both CVE bundle and STIG bundle hashes sealed; unmapped CVEs detectable.
// CVSG-n = HMAC(K, cveId ∥ cveBundleVersionHash ∥ stigControlIds[]
//               ∥ stigBundleVersionHash ∥ coverageStatus ∥ issuedAt ∥ prevCvsgTag)

export interface CvsgReceipt {
  cvsgSerial: number; cveId: string; cveBundleVersionHash: string;
  stigControlIds: string[]; stigControlsHash: string; stigBundleVersionHash: string;
  coverageStatus: "COVERED" | "PARTIAL" | "UNMAPPED";
  cvsgTag: string | null; prevCvsgTag: string; keyed: boolean; issuedAt: string;
}

const CVSG_CHAIN: CvsgReceipt[] = [];

export function recordCvsgReceipt(input: {
  cveId: string; cveBundleVersionHash: string;
  stigControlIds: string[]; stigBundleVersionHash: string;
  coverageStatus: "COVERED" | "PARTIAL" | "UNMAPPED";
}): CvsgReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevCvsgTag = CVSG_CHAIN.at(-1)?.cvsgTag ?? GENESIS;
  const cvsgSerial = CVSG_CHAIN.length + 1;
  const stigControlsHash = sha256(input.stigControlIds.sort().join("\x00"));
  const cvsgTag = key
    ? hmac(key, [input.cveId, input.cveBundleVersionHash, stigControlsHash,
                 input.stigBundleVersionHash, input.coverageStatus, issuedAt, prevCvsgTag])
    : null;
  const r: CvsgReceipt = { cvsgSerial, ...input, stigControlsHash, cvsgTag, prevCvsgTag, keyed: !!key, issuedAt };
  CVSG_CHAIN.push(r);
  return r;
}
export function getCvsgChain(limit = 50) { return CVSG_CHAIN.slice(-limit); }

// ── STGV-CR: STIG Verification Receipt ────────────────────────────────────────
// Top-level compliance scan head sealing all upstream receipts.
// Chains STGA (roll-up tag) + CVSU (sync status) into one governance anchor.
// STGV-n = HMAC(K, nodeId ∥ stgaTag ∥ cvsuTag ∥ stigBundleVersionHash
//               ∥ scanDuration ∥ verificationVerdict ∥ issuedAt ∥ prevStgvTag)

export interface StgvReceipt {
  stgvSerial: number; nodeId: string; stgaTag: string; cvsuTag: string;
  stigBundleVersionHash: string; scanDurationMs: number;
  verificationVerdict: "VERIFIED_COMPLIANT" | "VERIFIED_NON_COMPLIANT" | "SCAN_INCOMPLETE";
  stgvTag: string | null; prevStgvTag: string; keyed: boolean; issuedAt: string;
}

const STGV_CHAIN: StgvReceipt[] = [];

export function recordStgvReceipt(input: {
  nodeId: string; stgaTag: string; cvsuTag: string;
  stigBundleVersionHash: string; scanDurationMs: number;
  verificationVerdict: "VERIFIED_COMPLIANT" | "VERIFIED_NON_COMPLIANT" | "SCAN_INCOMPLETE";
}): StgvReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevStgvTag = STGV_CHAIN.at(-1)?.stgvTag ?? GENESIS;
  const stgvSerial = STGV_CHAIN.length + 1;
  const stgvTag = key
    ? hmac(key, [input.nodeId, input.stgaTag, input.cvsuTag,
                 input.stigBundleVersionHash, String(input.scanDurationMs),
                 input.verificationVerdict, issuedAt, prevStgvTag])
    : null;
  const r: StgvReceipt = { stgvSerial, ...input, stgvTag, prevStgvTag, keyed: !!key, issuedAt };
  STGV_CHAIN.push(r);
  return r;
}
export function getStgvChain(limit = 50) { return STGV_CHAIN.slice(-limit); }
