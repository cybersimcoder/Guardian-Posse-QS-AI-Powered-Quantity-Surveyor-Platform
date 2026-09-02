/**
 * rtosPCM — FAM-V Production Bridge + FAM-W Lifecycle & Compliance
 * ─────────────────────────────────────────────────────────────────────────────
 * Hardware-Rooted Compliance at RTOS Speed — Production-Bridge & Lifecycle layer.
 *
 * PCM-LXXXI   HAR  HAL Attestation Receipt      (GP-#101) firmware identity bound at boot
 * PCM-LXXXII  ACR  Array Consensus Receipt       (GP-#102) N-of-M cell-array aggregate
 * PCM-LXXXIII SCR  Scrub-Cycle Receipt           (GP-#103) IEC 61508 SIL-2 scrub attestation
 * PCM-LXXXIV  CBR  Cold-Boot Continuity Receipt  (GP-#104) chain resume after power cycle
 * PCM-LXXXV   CRR  Cell Retirement Receipt       (GP-#105) worn cell cryptographic exit
 * PCM-LXXXVI  DTA  Dual-Time Anchor              (GP-#106) wear-epoch ∥ wall-clock co-binding
 * PCM-LXXXVII FUM  Firmware Update Migration     (GP-#107) chain bridge across HAL upgrade
 * PCM-LXXXVIII CAB Compliance Audit Bundle       (GP-#108) aggregate export — all chain heads
 *
 * Browser-safe: WebCrypto only. Hardware fields are caller-asserted.
 *
 * HONESTY BOUNDARY:
 *   All hardware fields (firmwareHash, wearEpoch, cellStateHashes, etc.) are
 *   caller-asserted. This library seals caller-provided values into CRTA chains.
 *   Actual HAL/firmware/PCM hardware access is out of scope for this layer.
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

export const RTOSPCM_FAMVW_GENESIS = "0".repeat(64);

// ── PCM-LXXXI: HAL Attestation Receipt (HAR) ──────────────────────────────────
// Binds firmware/HAL identity into the rtosPCM chain at boot time.
// HAR-n = HMAC(key, firmwareHash ∥ halVersion ∥ bootEpoch ∥ cellBankId ∥ issuedAt ∥ prevHarTag)
//
// HAR.1: firmware binding — different firmwareHash → different tag (prevents firmware substitution)
// HAR.2: epoch binding — bootEpoch ties the receipt to a specific hardware wear moment
// HAR.3: bank binding — cellBankId scopes the receipt to a specific PCM cell bank

export interface HarInput {
  firmwareHash: string;   // sha256(firmware image) — caller-asserted
  halVersion: string;     // HAL version string (e.g. "HAL-2.4.1")
  bootEpoch: number;      // wear epoch at boot time
  cellBankId: string;     // PCM cell bank identifier
  issuedAt?: string;
  prevHarTag?: string;
}

export interface HarResult {
  firmwareHash: string;
  halVersion: string;
  bootEpoch: number;
  cellBankId: string;
  issuedAt: string;
  prevHarTag: string;
  harTag: string;
}

export async function buildHarResult(key: string, input: HarInput): Promise<HarResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevHarTag = input.prevHarTag ?? RTOSPCM_FAMVW_GENESIS;
  const msg = [
    input.firmwareHash, input.halVersion, String(input.bootEpoch),
    input.cellBankId, issuedAt, prevHarTag,
  ].join("\x00");
  const harTag = await hmacHex(key, msg);
  return {
    firmwareHash: input.firmwareHash,
    halVersion: input.halVersion,
    bootEpoch: input.bootEpoch,
    cellBankId: input.cellBankId,
    issuedAt,
    prevHarTag,
    harTag,
  };
}

// ── PCM-LXXXII: Array Consensus Receipt (ACR) ─────────────────────────────────
// N-of-M cell-array aggregate receipt. arrayRoot = sha256(cellStateHashes joined).
// ACR-n = HMAC(key, cellBankId ∥ cellCount ∥ quorum ∥ quorumThreshold ∥ quorumPassed ∥ arrayRoot ∥ issuedAt ∥ prevAcrTag)
//
// ACR.1: array binding — arrayRoot commits all N cell state hashes (order-preserving)
// ACR.2: quorum gate — quorumPassed iff quorum >= quorumThreshold
// ACR.3: bank binding — cellBankId scopes the receipt to a specific PCM bank

export interface AcrInput {
  cellBankId: string;           // PCM cell bank identifier
  cellStateHashes: string[];    // sha256(cellAddr ∥ cellState ∥ wearEpoch) per cell
  quorum: number;               // count of cells that passed individual checks
  quorumThreshold: number;      // minimum quorum for quorumPassed=true
  issuedAt?: string;
  prevAcrTag?: string;
}

export interface AcrResult {
  cellBankId: string;
  cellCount: number;
  quorum: number;
  quorumThreshold: number;
  quorumPassed: boolean;        // quorum >= quorumThreshold
  arrayRoot: string;            // sha256(cellStateHashes[0] ∥ … ∥ cellStateHashes[n-1])
  issuedAt: string;
  prevAcrTag: string;
  acrTag: string;
}

export async function buildAcrResult(key: string, input: AcrInput): Promise<AcrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevAcrTag = input.prevAcrTag ?? RTOSPCM_FAMVW_GENESIS;
  const quorumPassed = input.quorum >= input.quorumThreshold;
  const arrayRoot = await sha256Hex(input.cellStateHashes.join("\x00"));
  const msg = [
    input.cellBankId,
    String(input.cellStateHashes.length),
    String(input.quorum),
    String(input.quorumThreshold),
    String(quorumPassed),
    arrayRoot,
    issuedAt,
    prevAcrTag,
  ].join("\x00");
  const acrTag = await hmacHex(key, msg);
  return {
    cellBankId: input.cellBankId,
    cellCount: input.cellStateHashes.length,
    quorum: input.quorum,
    quorumThreshold: input.quorumThreshold,
    quorumPassed,
    arrayRoot,
    issuedAt,
    prevAcrTag,
    acrTag,
  };
}

// ── PCM-LXXXIII: Scrub-Cycle Receipt (SCR) ────────────────────────────────────
// Attests a completed IEC 61508 SIL-2 background ECC scrub cycle.
// scrubHash = sha256(scrubId ∥ errorsFound ∥ errorsCorrected)
// SCR-n = HMAC(key, scrubId ∥ cellsScrubbedCount ∥ errorsFound ∥ errorsCorrected ∥ scrubHash ∥ wearEpoch ∥ issuedAt ∥ prevScrTag)
//
// SCR.1: count binding — inflating errorsFound/Corrected changes scrubHash → tag diverges
// SCR.2: epoch binding — wearEpoch ties the scrub to a specific wear moment
// SCR.3: scrub uniqueness — scrubId prevents scrub-receipt replay across cycles

export interface ScrInput {
  scrubId: string;              // unique identifier for this scrub cycle
  cellsScrubbedCount: number;   // total cells visited
  errorsFound: number;          // total ECC errors detected
  errorsCorrected: number;      // total ECC errors corrected (≤ errorsFound)
  wearEpoch: number;            // wear epoch at time of scrub
  issuedAt?: string;
  prevScrTag?: string;
}

export interface ScrResult {
  scrubId: string;
  cellsScrubbedCount: number;
  errorsFound: number;
  errorsCorrected: number;
  scrubHash: string;            // sha256(scrubId ∥ errorsFound ∥ errorsCorrected)
  wearEpoch: number;
  issuedAt: string;
  prevScrTag: string;
  scrTag: string;
}

export async function buildScrResult(key: string, input: ScrInput): Promise<ScrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevScrTag = input.prevScrTag ?? RTOSPCM_FAMVW_GENESIS;
  const scrubHash = await sha256Hex(
    `${input.scrubId}\x00${input.errorsFound}\x00${input.errorsCorrected}`
  );
  const msg = [
    input.scrubId,
    String(input.cellsScrubbedCount),
    String(input.errorsFound),
    String(input.errorsCorrected),
    scrubHash,
    String(input.wearEpoch),
    issuedAt,
    prevScrTag,
  ].join("\x00");
  const scrTag = await hmacHex(key, msg);
  return {
    scrubId: input.scrubId,
    cellsScrubbedCount: input.cellsScrubbedCount,
    errorsFound: input.errorsFound,
    errorsCorrected: input.errorsCorrected,
    scrubHash,
    wearEpoch: input.wearEpoch,
    issuedAt,
    prevScrTag,
    scrTag,
  };
}

// ── PCM-LXXXIV: Cold-Boot Continuity Receipt (CBR) ────────────────────────────
// Resumes the rtosPCM chain after a power cycle from a committed checkpoint.
// checkpointHash = sha256(lastChainHead ∥ resumeEpoch)
// CBR-n = HMAC(key, checkpointHash ∥ coldBootAt ∥ lastChainHead ∥ resumeEpoch ∥ issuedAt ∥ prevCbrTag)
//
// CBR.1: checkpoint binding — checkpointHash commits the pre-power-off chain state
// CBR.2: resume binding — resumeEpoch is the wear epoch read at first post-boot access
// CBR.3: cold-boot uniqueness — coldBootAt timestamp prevents cold-boot receipt replay

export interface CbrInput {
  lastChainHead: string;        // RCP bridgeHash from last committed checkpoint
  resumeEpoch: number;          // wear epoch at first post-boot cell access
  coldBootAt?: string;          // ISO timestamp of cold-boot event
  issuedAt?: string;
  prevCbrTag?: string;
}

export interface CbrResult {
  checkpointHash: string;       // sha256(lastChainHead ∥ resumeEpoch)
  coldBootAt: string;
  lastChainHead: string;
  resumeEpoch: number;
  issuedAt: string;
  prevCbrTag: string;
  cbrTag: string;
}

export async function buildCbrResult(key: string, input: CbrInput): Promise<CbrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const coldBootAt = input.coldBootAt ?? issuedAt;
  const prevCbrTag = input.prevCbrTag ?? RTOSPCM_FAMVW_GENESIS;
  const checkpointHash = await sha256Hex(`${input.lastChainHead}\x00${input.resumeEpoch}`);
  const msg = [
    checkpointHash, coldBootAt, input.lastChainHead,
    String(input.resumeEpoch), issuedAt, prevCbrTag,
  ].join("\x00");
  const cbrTag = await hmacHex(key, msg);
  return {
    checkpointHash,
    coldBootAt,
    lastChainHead: input.lastChainHead,
    resumeEpoch: input.resumeEpoch,
    issuedAt,
    prevCbrTag,
    cbrTag,
  };
}

// ── PCM-LXXXV: Cell Retirement Receipt (CRR) ──────────────────────────────────
// Cryptographically retires a PCM cell that has exceeded its endurance budget.
// finalStateHash = sha256(cellAddr ∥ finalCellState ∥ finalWearEpoch)
// CRR-n = HMAC(key, cellAddr ∥ finalWearEpoch ∥ finalStateHash ∥ retirementReason ∥ issuedAt ∥ prevCrrTag)
//
// CRR.1: cell binding — finalStateHash commits the cell's last-known state before retirement
// CRR.2: epoch binding — finalWearEpoch documents the endurance count at retirement
// CRR.3: reason binding — retirementReason is sealed into the chain (not alterable)

export type RetirementReason = "WEAR_EXHAUSTION" | "ERROR_RATE" | "PLANNED" | "FAULT";

export interface CrrInput {
  cellAddr: string;
  finalCellState: number;       // 0..3 MLC state at retirement
  finalWearEpoch: number;       // write-cycle count at retirement
  retirementReason: RetirementReason;
  issuedAt?: string;
  prevCrrTag?: string;
}

export interface CrrResult {
  cellAddr: string;
  finalWearEpoch: number;
  finalStateHash: string;       // sha256(cellAddr ∥ finalCellState ∥ finalWearEpoch)
  retirementReason: RetirementReason;
  issuedAt: string;
  prevCrrTag: string;
  crrTag: string;
}

export async function buildCrrResult(key: string, input: CrrInput): Promise<CrrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevCrrTag = input.prevCrrTag ?? RTOSPCM_FAMVW_GENESIS;
  const finalStateHash = await sha256Hex(
    `${input.cellAddr}\x00${input.finalCellState}\x00${input.finalWearEpoch}`
  );
  const msg = [
    input.cellAddr, String(input.finalWearEpoch),
    finalStateHash, input.retirementReason, issuedAt, prevCrrTag,
  ].join("\x00");
  const crrTag = await hmacHex(key, msg);
  return {
    cellAddr: input.cellAddr,
    finalWearEpoch: input.finalWearEpoch,
    finalStateHash,
    retirementReason: input.retirementReason,
    issuedAt,
    prevCrrTag,
    crrTag,
  };
}

// ── PCM-LXXXVI: Dual-Time Anchor (DTA) ────────────────────────────────────────
// Co-binds PCM wear-epoch (hardware-monotonic) with wall-clock timestamp.
// Neither can be independently forged: changing either changes epochToWallBinding;
// forging both requires a valid HMAC key.
// epochToWallBinding = sha256(wearEpoch ∥ wallClockTs)
// DTA-n = HMAC(key, cellAddr ∥ wearEpoch ∥ wallClockTs ∥ epochToWallBinding ∥ issuedAt ∥ prevDtaTag)
//
// DTA.1: hardware binding — wearEpoch is bound in epochToWallBinding (cannot change epoch alone)
// DTA.2: wall-clock binding — wallClockTs is bound in epochToWallBinding (cannot change ts alone)
// DTA.3: dual-forgery resistance — changing BOTH requires forging a valid HMAC tag

export interface DtaInput {
  cellAddr: string;
  wearEpoch: number;            // hardware-monotonic wear counter
  wallClockTs: string;          // ISO timestamp — wall clock assertion
  issuedAt?: string;
  prevDtaTag?: string;
}

export interface DtaResult {
  cellAddr: string;
  wearEpoch: number;
  wallClockTs: string;
  epochToWallBinding: string;   // sha256(wearEpoch ∥ wallClockTs)
  issuedAt: string;
  prevDtaTag: string;
  dtaTag: string;
}

export async function buildDtaResult(key: string, input: DtaInput): Promise<DtaResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevDtaTag = input.prevDtaTag ?? RTOSPCM_FAMVW_GENESIS;
  const epochToWallBinding = await sha256Hex(`${input.wearEpoch}\x00${input.wallClockTs}`);
  const msg = [
    input.cellAddr, String(input.wearEpoch), input.wallClockTs,
    epochToWallBinding, issuedAt, prevDtaTag,
  ].join("\x00");
  const dtaTag = await hmacHex(key, msg);
  return {
    cellAddr: input.cellAddr,
    wearEpoch: input.wearEpoch,
    wallClockTs: input.wallClockTs,
    epochToWallBinding,
    issuedAt,
    prevDtaTag,
    dtaTag,
  };
}

// ── PCM-LXXXVII: Firmware Update Migration Receipt (FUM) ──────────────────────
// Bridges the rtosPCM chain across a HAL/firmware upgrade event.
// migrationHash = sha256(oldFirmwareHash ∥ newFirmwareHash ∥ lastChainHead)
// FUM-n = HMAC(key, oldFirmwareHash ∥ newFirmwareHash ∥ lastChainHead ∥ migrationHash ∥ migrationId ∥ issuedAt ∥ prevFumTag)
//
// FUM.1: old-firmware binding — oldFirmwareHash commits the pre-upgrade firmware identity
// FUM.2: new-firmware binding — newFirmwareHash commits the post-upgrade firmware identity
// FUM.3: chain continuity — lastChainHead is the RCP bridgeHash at migration time

export interface FumInput {
  oldFirmwareHash: string;      // sha256(old firmware image) — caller-asserted
  newFirmwareHash: string;      // sha256(new firmware image) — caller-asserted
  lastChainHead: string;        // RCP bridgeHash at time of migration
  migrationId: string;          // unique migration event identifier
  issuedAt?: string;
  prevFumTag?: string;
}

export interface FumResult {
  oldFirmwareHash: string;
  newFirmwareHash: string;
  lastChainHead: string;
  migrationHash: string;        // sha256(oldFirmwareHash ∥ newFirmwareHash ∥ lastChainHead)
  migrationId: string;
  issuedAt: string;
  prevFumTag: string;
  fumTag: string;
}

export async function buildFumResult(key: string, input: FumInput): Promise<FumResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevFumTag = input.prevFumTag ?? RTOSPCM_FAMVW_GENESIS;
  const migrationHash = await sha256Hex(
    `${input.oldFirmwareHash}\x00${input.newFirmwareHash}\x00${input.lastChainHead}`
  );
  const msg = [
    input.oldFirmwareHash, input.newFirmwareHash, input.lastChainHead,
    migrationHash, input.migrationId, issuedAt, prevFumTag,
  ].join("\x00");
  const fumTag = await hmacHex(key, msg);
  return {
    oldFirmwareHash: input.oldFirmwareHash,
    newFirmwareHash: input.newFirmwareHash,
    lastChainHead: input.lastChainHead,
    migrationHash,
    migrationId: input.migrationId,
    issuedAt,
    prevFumTag,
    fumTag,
  };
}

// ── PCM-LXXXVIII: Compliance Audit Bundle (CAB) ───────────────────────────────
// Aggregates all FAM-S/T/U/V/W chain heads into a machine-readable compliance export.
// cabRoot = sha256(all 13 chain heads joined)
// CAB-n = HMAC(key, cabRoot ∥ complianceScope ∥ issuedAt ∥ prevCabTag)
//
// CAB.1: completeness — cabRoot binds all 13 family chain heads (FAM-S/T/U/V/W)
// CAB.2: scope binding — complianceScope names the regulatory standards covered
// CAB.3: export integrity — HMAC tag seals the bundle against post-export modification

export interface CabChainHeads {
  stcHead: string;              // latest STC tag (FAM-T)
  wecHead: string;              // latest WEC tag (FAM-T)
  rhaHead: string;              // latest RHA tag (FAM-U)
  rfgHead: string;              // latest RFG tag (FAM-U)
  risHead: string;              // latest RIS tag (FAM-U)
  rcpHead: string;              // latest RCP bridge hash (FAM-U)
  harHead: string;              // latest HAR tag (FAM-V)
  acrHead: string;              // latest ACR tag (FAM-V)
  scrHead: string;              // latest SCR tag (FAM-V)
  cbrHead: string;              // latest CBR tag (FAM-V)
  crrHead: string;              // latest CRR tag (FAM-W)
  dtaHead: string;              // latest DTA tag (FAM-W)
  fumHead: string;              // latest FUM tag (FAM-W)
}

export interface CabInput {
  chainHeads: CabChainHeads;
  complianceScope: string[];    // e.g. ["IEC 61508 SIL-2", "DO-178C", "IEC 62443", "NERC CIP-007"]
  issuedAt?: string;
  prevCabTag?: string;
}

export interface CabResult {
  chainHeads: CabChainHeads;
  cabRoot: string;              // sha256 of all 13 chain heads joined
  complianceScope: string;      // JSON.stringify(input.complianceScope)
  issuedAt: string;
  prevCabTag: string;
  cabTag: string;
}

export async function buildCabResult(key: string, input: CabInput): Promise<CabResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevCabTag = input.prevCabTag ?? RTOSPCM_FAMVW_GENESIS;
  const h = input.chainHeads;
  const cabRoot = await sha256Hex([
    h.stcHead, h.wecHead, h.rhaHead, h.rfgHead, h.risHead, h.rcpHead,
    h.harHead, h.acrHead, h.scrHead, h.cbrHead,
    h.crrHead, h.dtaHead, h.fumHead,
  ].join("\x00"));
  const complianceScope = JSON.stringify(input.complianceScope);
  const msg = [cabRoot, complianceScope, issuedAt, prevCabTag].join("\x00");
  const cabTag = await hmacHex(key, msg);
  return {
    chainHeads: input.chainHeads,
    cabRoot,
    complianceScope,
    issuedAt,
    prevCabTag,
    cabTag,
  };
}
