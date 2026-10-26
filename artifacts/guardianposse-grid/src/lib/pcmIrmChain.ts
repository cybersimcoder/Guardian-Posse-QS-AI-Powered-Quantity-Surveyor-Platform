/**
 * pcmIrmChain.ts — FAM-IRM Incident Response & Recovery Evidence (Data Center Arc)
 * GP-#349–#352 · PCM-CCXXXVI–CCXXXIX
 *
 * Four WebCrypto HMAC-SHA-256 receipts closing the forensic gap between
 * an incident occurring and the verified recovery binding back to baseline.
 * Chains: DET-CR → CNT-CR → RCA-CR → RCV-CR.
 * RCV-CR binds FAM-CC PCF-CR as the baseline anchor, closing the loop
 * between incident recovery and change management verification. Terminal
 * RCV-CR feeds into FAM-AG MGT-CR as the infrastructure-state anchor
 * for AI model governance sign-off.
 */

export async function initIrmChainKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmac(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * PCM-CCXXXVI · GP-#349 · DET-CR — Incident Detection Receipt
 *
 * Binds the first alert timestamp, source system, severity, and MTTD
 * (mean time to detect) into a single HMAC tag. Retroactive severity
 * downgrade — to avoid breaching an SLA — changes the declared severity,
 * which changes the tag. A detection timestamp moved forward to shrink
 * the apparent MTTD diverges DET.1. The prevPirReceiptTag anchors the
 * detection to the physical access event that may have triggered it.
 * Standards: NIST SP 800-61r2 · ISO 27035-2 · CISA IR playbooks ·
 * SOC 2 CC7.3 · HIPAA §164.308(a)(6) · NIS2 Art. 23.
 */
export type IrmIncidentSeverity = "P1" | "P2" | "P3" | "P4";
export type IrmAlertSource = "SIEM" | "IDS" | "DCIM" | "BAD-CR" | "manual" | "vendor";

export interface DetChainInput {
  incidentId: string; severity: IrmIncidentSeverity; alertSource: IrmAlertSource;
  affectedSystems: string[]; mttdMinutes: number;
  prevPirReceiptTag: string; issuedAt: number; prevDetTag: string;
}
export interface DetChainReceipt { input: DetChainInput; tag: string; shortTag: string; }

export async function mintDetChainReceipt(key: CryptoKey, input: DetChainInput): Promise<DetChainReceipt> {
  const msg = [input.incidentId, input.severity, input.alertSource,
    input.affectedSystems.sort().join(","), input.mttdMinutes.toFixed(1),
    input.prevPirReceiptTag, input.issuedAt, input.prevDetTag].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXXXVII · GP-#350 · CNT-CR — Containment Action Receipt
 *
 * Binds the isolation scope, the authorizer ID, and MTTR-containment into
 * a single HMAC tag anchored to DET-CR. An unauthorized containment action
 * (isolation performed without the declared authorizer's sign-off) cannot
 * be retroactively corrected — the authorizer hash changes. An undeclared
 * system added to the isolation scope also diverges CNT.2.
 * Standards: NIST SP 800-61r2 §3.2 · ISO 27035-3 · CISA playbooks ·
 * SOC 2 CC7.4 · NIS2 Art. 23 · NERC CIP-008.
 */
export interface CntChainInput {
  incidentId: string; isolationScope: string[]; authorizerId: string;
  containmentMethod: "network-isolation" | "power-off" | "logical-block" | "full-site";
  mttrContainmentMin: number; prevDetReceiptTag: string;
  issuedAt: number; prevCntTag: string;
}
export interface CntChainReceipt { input: CntChainInput; tag: string; shortTag: string; }

export async function mintCntChainReceipt(key: CryptoKey, input: CntChainInput): Promise<CntChainReceipt> {
  const msg = [input.incidentId, input.isolationScope.sort().join(","), input.authorizerId,
    input.containmentMethod, input.mttrContainmentMin.toFixed(1),
    input.prevDetReceiptTag, input.issuedAt, input.prevCntTag].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXXXVIII · GP-#351 · RCA-CR — Root Cause Analysis Receipt
 *
 * Binds the evidence snapshot hash (a hash of all collected artifacts:
 * logs, PCAP, memory dumps), the conclusion text hash, and the sign-off
 * chain into a single HMAC tag anchored to both DET-CR and CNT-CR.
 * A root cause conclusion that doesn't match the evidence snapshot breaks
 * RCA.1. A missing sign-off diverges RCA.3.
 * Standards: NIST SP 800-61r2 §3.4 · ISO 27035-2 · DORA Art. 17 ·
 * SOC 2 CC7.5 · NERC CIP-008-6.
 */
export type IrmRootCause = "human-error" | "config-drift" | "hardware-failure" | "cyber-attack" | "vendor-fault";

export interface RcaChainInput {
  incidentId: string; evidenceSnapshotHash: string; conclusionHash: string;
  rootCauseCategory: IrmRootCause; signedOffByIds: string[];
  prevDetReceiptTag: string; prevCntReceiptTag: string;
  issuedAt: number; prevRcaTag: string;
}
export interface RcaChainReceipt { input: RcaChainInput; tag: string; shortTag: string; }

export async function mintRcaChainReceipt(key: CryptoKey, input: RcaChainInput): Promise<RcaChainReceipt> {
  const msg = [input.incidentId, input.evidenceSnapshotHash, input.conclusionHash,
    input.rootCauseCategory, input.signedOffByIds.sort().join(","),
    input.prevDetReceiptTag, input.prevCntReceiptTag, input.issuedAt, input.prevRcaTag].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXXXIX · GP-#352 · RCV-CR — Recovery Verification Receipt
 *
 * Terminal receipt for FAM-IRM. Binds restore test result, RPO/RTO metrics,
 * CMDB baseline-updated flag, and FAM-CC PCF-CR tag into a single HMAC
 * receipt anchored to RCA-CR. This closes the full incident loop:
 * detection → containment → root cause → verified recovery against the
 * configuration baseline. An RTO declared as met but where the restore
 * test actually failed diverges RCV.1. A CMDB not updated post-recovery
 * diverges RCV.2, propagating into the next FAM-CC PCF-CR interval.
 * Feeds into FAM-AG MGT-CR as the infrastructure-state anchor for AI
 * model governance sign-off — a model approved before a known unresolved
 * incident carries a permanent chain divergence.
 * Standards: NIST SP 800-61r2 §3.4 · ISO 22301 (BCP/DR) · DORA Art. 17 ·
 * SOC 2 A1.2 / CC7.5 · NERC CIP-009.
 */
export interface RcvChainInput {
  incidentId: string; restoreTestResult: "pass" | "fail" | "partial";
  rpoActualMinutes: number; rtoActualMinutes: number;
  rpoSlaMinutes: number; rtoSlaMinutes: number;
  baselineRestoredInCmdb: boolean;
  prevRcaReceiptTag: string; prevPcfReceiptTag: string;
  issuedAt: number; prevRcvTag: string;
}
export interface RcvChainReceipt {
  input: RcvChainInput; rpoBreach: boolean; rtoBreach: boolean;
  recoveryStatus: "verified" | "partial" | "failed" | "sla-breach";
  tag: string; shortTag: string;
}

export async function mintRcvChainReceipt(key: CryptoKey, input: RcvChainInput): Promise<RcvChainReceipt> {
  const rpoBreach = input.rpoActualMinutes > input.rpoSlaMinutes;
  const rtoBreach = input.rtoActualMinutes > input.rtoSlaMinutes;
  const recoveryStatus: RcvChainReceipt["recoveryStatus"] =
    input.restoreTestResult === "fail" ? "failed" :
    rpoBreach || rtoBreach ? "sla-breach" :
    input.restoreTestResult === "partial" ? "partial" : "verified";
  const msg = [input.incidentId, input.restoreTestResult,
    input.rpoActualMinutes, input.rtoActualMinutes,
    input.rpoSlaMinutes, input.rtoSlaMinutes, rpoBreach, rtoBreach,
    input.baselineRestoredInCmdb, recoveryStatus,
    input.prevRcaReceiptTag, input.prevPcfReceiptTag, input.issuedAt, input.prevRcvTag].join("|");
  const tag = await hmac(key, msg);
  return { input, rpoBreach, rtoBreach, recoveryStatus, tag, shortTag: tag.slice(0, 10) };
}
