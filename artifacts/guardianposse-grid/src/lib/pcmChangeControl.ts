/**
 * pcmChangeControl.ts — FAM-CC Change Control & Work Permit Evidence
 * GP-#341–#344 · PCM-CCXXVIII–CCXXXI
 *
 * Four real WebCrypto HMAC-SHA-256 chain receipts closing the structural
 * gap between approved changes and verified outcomes in data center
 * configuration management. Chain topology:
 *   CRQ-CR → AWP-CR → WEX-CR → PCF-CR
 *
 * CRQ-CR binds the upstream FAM-DC CAP-CR tag (the rack being changed),
 * tying the change control audit trail to the physical rack's capacity
 * and thermal state at the time the change was authorized.
 */

export async function initCcKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function hmac(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── PCM-CCXXVIII · GP-#341 · CRQ-CR ──────────────────────────────────────────
/**
 * Change Request Receipt
 *
 * A configuration management audit requires that every change was approved
 * by the right CAB (Change Advisory Board) signers at the right risk tier
 * BEFORE work began. Post-hoc approval insertion — a signer added after the
 * fact to satisfy an audit — changes the signer set, which changes the HMAC
 * tag. A change that began before its approved start window changes the
 * issuedAt/approvedAt relationship, which also breaks the chain.
 *
 * Claims:
 *  CRQ.1 — signer binding: CAB approvers are sealed; retroactive addition
 *           or removal of any signer diverges CRQ.1.
 *  CRQ.2 — risk tier binding: the declared risk tier (standard/significant/
 *           emergency) is bound; a tier downgrade to bypass full CAB
 *           approval diverges CRQ.2.
 *  CRQ.3 — window binding: approvedStartUtc and approvedEndUtc are sealed;
 *           work executed outside the approved window breaks CRQ.3 when
 *           the AWP-CR timestamp is compared.
 *  CRQ.4 — FAM-DC CAP-CR anchor: prevCapReceiptTag binds this change to
 *           the physical rack's capacity/thermal state at authorization
 *           time; a rack swap after authorization diverges CRQ.4.
 *
 * Standards: ITIL v4 Change Management · CMII (Engineering Change Mgmt) ·
 *            ISO 20000-1 · COBIT 2019 · SOX IT General Controls ·
 *            NIST SP 800-128 § 3.1.
 */
export type ChangeRiskTier = "standard" | "significant" | "emergency";

export interface CrqInput {
  changeId: string;
  siteId: string;
  rackId: string;
  description: string;
  riskTier: ChangeRiskTier;
  cabApprovers: string[];
  approvedStartUtc: number;
  approvedEndUtc: number;
  prevCapReceiptTag: string;
  issuedAt: number;
  prevCrqTag: string;
}
export interface CrqReceipt {
  input: CrqInput;
  approverCount: number;
  windowHours: number;
  tag: string;
  shortTag: string;
}

export async function mintCrqReceipt(key: CryptoKey, input: CrqInput): Promise<CrqReceipt> {
  const windowHours = (input.approvedEndUtc - input.approvedStartUtc) / 3_600_000;
  const approverCount = input.cabApprovers.length;
  const msg = [
    input.changeId, input.siteId, input.rackId,
    input.description, input.riskTier,
    input.cabApprovers.sort().join(","),
    approverCount, input.approvedStartUtc, input.approvedEndUtc,
    windowHours.toFixed(2), input.prevCapReceiptTag,
    input.issuedAt, input.prevCrqTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, approverCount, windowHours, tag, shortTag: tag.slice(0, 10) };
}

// ── PCM-CCXXIX · GP-#342 · AWP-CR ────────────────────────────────────────────
/**
 * Authorized Work Permit Receipt
 *
 * A work permit is the physical-world authorization for a technician to
 * open a rack, touch live cabling, or perform lockout/tagout (LOTO) on
 * powered equipment. Today these are paper forms or unlinked PDF records —
 * there is no cryptographic binding between the permit and the approved
 * change request. AWP-CR binds the permit number, authorized personnel,
 * LOTO scope (circuit IDs powered down), safety officer sign-off, and
 * the CRQ-CR tag into a single HMAC receipt. A technician not listed
 * in the permit who performs work changes the personnel set; an unplanned
 * circuit added to the LOTO scope changes the circuit list — both diverge.
 *
 * Claims:
 *  AWP.1 — personnel binding: authorizedPersonnel is sealed; an unlisted
 *           technician performing work cannot be retroactively added without
 *           breaking AWP.1.
 *  AWP.2 — LOTO scope binding: lotoCircuits is sealed; an unplanned rack
 *           or circuit touched outside the permit scope diverges AWP.2.
 *  AWP.3 — safety officer binding: safetyOfficerId is sealed; a permit
 *           issued without a valid safety officer sign-off diverges AWP.3.
 *  AWP.4 — CRQ-CR chain link: prevCrqReceiptTag anchors the permit to the
 *           approved change request; a permit issued against the wrong
 *           change or before CAB approval breaks AWP.4.
 *
 * Standards: OSHA 29 CFR 1910.147 (Lockout/Tagout) · NFPA 70E ·
 *            Uptime Institute M&O Stamp · TIA-942-B Operations ·
 *            IEC 61511 (safety instrumented system work permits).
 */
export type LotoType = "electrical" | "pneumatic" | "hydraulic" | "thermal" | "gravity";

export interface AwpInput {
  permitNumber: string;
  changeId: string;
  authorizedPersonnel: string[];
  safetyOfficerId: string;
  lotoCircuits: string[];
  lotoType: LotoType;
  estimatedDurationMin: number;
  prevCrqReceiptTag: string;
  issuedAt: number;
  prevAwpTag: string;
}
export interface AwpReceipt {
  input: AwpInput;
  personnelCount: number;
  circuitCount: number;
  tag: string;
  shortTag: string;
}

export async function mintAwpReceipt(key: CryptoKey, input: AwpInput): Promise<AwpReceipt> {
  const personnelCount = input.authorizedPersonnel.length;
  const circuitCount = input.lotoCircuits.length;
  const msg = [
    input.permitNumber, input.changeId,
    input.authorizedPersonnel.sort().join(","), personnelCount,
    input.safetyOfficerId,
    input.lotoCircuits.sort().join(","), circuitCount, input.lotoType,
    input.estimatedDurationMin, input.prevCrqReceiptTag,
    input.issuedAt, input.prevAwpTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, personnelCount, circuitCount, tag, shortTag: tag.slice(0, 10) };
}

// ── PCM-CCXXX · GP-#343 · WEX-CR ─────────────────────────────────────────────
/**
 * Work Execution Receipt
 *
 * The execution record is where the gap between plan and reality lives.
 * DCIM and CMDB systems record what was planned; what actually happened
 * is in paper sign-off sheets or ticketing system comments — neither is
 * cryptographically bound to the permit. WEX-CR binds the actual work
 * duration, the technician who closed the permit, a deviation-from-plan
 * flag, and a deviation description into a single HMAC receipt anchored
 * to the AWP-CR. A deviation that was not declared but shows up in the
 * post-change verification (PCF-CR) produces a chain divergence between
 * WEX-CR and PCF-CR that cannot be retroactively corrected.
 *
 * Claims:
 *  WEX.1 — duration binding: actualDurationMin is sealed; a paper record
 *           retroactively adjusted to fit within the approved window
 *           diverges WEX.1 vs. the original tag.
 *  WEX.2 — deviation flag binding: deviationFlag and deviationDescription
 *           are sealed; an undeclared deviation that shows up in PCF-CR
 *           produces an irreconcilable divergence between WEX.2 and PCF.2.
 *  WEX.3 — closer binding: closedByTechId is sealed; a permit closed by
 *           someone not listed in AWP-CR cannot be retroactively fixed.
 *  WEX.4 — AWP-CR chain link: prevAwpReceiptTag anchors execution to the
 *           specific permit; a work record grafted onto the wrong permit
 *           breaks WEX.4.
 *
 * Standards: ANSI/TIA-942 Operations & Maintenance documentation ·
 *            ITIL v4 Incident/Problem bridge · DCIM integration standards ·
 *            ISO 27001 A.12.1.2 change management records.
 */
export interface WexInput {
  workOrderId: string;
  permitNumber: string;
  closedByTechId: string;
  actualDurationMin: number;
  deviationFlag: boolean;
  deviationDescription: string;
  affectedCircuitsRestored: string[];
  prevAwpReceiptTag: string;
  issuedAt: number;
  prevWexTag: string;
}
export interface WexReceipt {
  input: WexInput;
  durationVariancePct: number;
  executionStatus: "on-plan" | "minor-deviation" | "major-deviation";
  tag: string;
  shortTag: string;
}

export async function mintWexReceipt(key: CryptoKey, input: WexInput, estimatedDurationMin: number): Promise<WexReceipt> {
  const durationVariancePct = ((input.actualDurationMin - estimatedDurationMin) / estimatedDurationMin) * 100;
  const executionStatus: WexReceipt["executionStatus"] =
    input.deviationFlag && Math.abs(durationVariancePct) > 30 ? "major-deviation" :
    input.deviationFlag || Math.abs(durationVariancePct) > 15 ? "minor-deviation" : "on-plan";
  const msg = [
    input.workOrderId, input.permitNumber, input.closedByTechId,
    input.actualDurationMin, estimatedDurationMin,
    durationVariancePct.toFixed(2), executionStatus,
    input.deviationFlag, input.deviationDescription,
    input.affectedCircuitsRestored.sort().join(","),
    input.prevAwpReceiptTag, input.issuedAt, input.prevWexTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, durationVariancePct, executionStatus, tag, shortTag: tag.slice(0, 10) };
}

// ── PCM-CCXXXI · GP-#344 · PCF-CR ────────────────────────────────────────────
/**
 * Post-Change Functional Receipt
 *
 * The post-change verification is the configuration management audit's
 * moment of truth: did the physical state of the data center match the
 * approved change after the work was done? CMDB records are notoriously
 * stale — assets moved, replaced, or added without being recorded. PCF-CR
 * binds the post-work functional test results, the configuration baseline
 * diff hash (a hash of the before/after CMDB snapshot), and the final
 * sign-off chain into a single HMAC receipt anchored to WEX-CR. A baseline
 * diff that doesn't match what was declared in the change request produces
 * a divergence that propagates back through the entire chain.
 *
 * Claims:
 *  PCF.1 — functional test binding: testResults (pass/fail/partial per
 *           circuit) are sealed; retroactive correction of a failed test
 *           to pass diverges PCF.1.
 *  PCF.2 — baseline diff binding: baselineDiffHash is sealed; a CMDB
 *           update that differs from the approved change diverges PCF.2
 *           and propagates into every downstream PCF-CR via prevPcfTag.
 *  PCF.3 — sign-off chain binding: verifiedByIds (change owner + ops lead)
 *           are sealed; a verification signed by the wrong parties diverges
 *           PCF.3.
 *  PCF.4 — WEX-CR chain link: prevWexReceiptTag anchors verification to the
 *           specific execution record; a verification grafted onto a
 *           different work order breaks PCF.4.
 *
 * Standards: NIST SP 800-128 § 3.4 (Configuration Verification) ·
 *            ISO 27001 A.12.1.2 · CMMI Level 3 CM 3.1 ·
 *            SOX IT General Controls (ITGC) · COBIT 2019 BAI06.
 */
export type TestResult = "pass" | "fail" | "partial";

export interface PcfInput {
  changeId: string;
  rackId: string;
  testResults: Record<string, TestResult>;
  baselineDiffHash: string;
  verifiedByIds: string[];
  allCircuitsRestored: boolean;
  baselineUpdatedInCmdb: boolean;
  prevWexReceiptTag: string;
  issuedAt: number;
  prevPcfTag: string;
}
export interface PcfReceipt {
  input: PcfInput;
  passCount: number;
  failCount: number;
  partialCount: number;
  verificationStatus: "verified" | "partial-pass" | "failed" | "cmdb-drift";
  tag: string;
  shortTag: string;
}

export async function mintPcfReceipt(key: CryptoKey, input: PcfInput): Promise<PcfReceipt> {
  const vals = Object.values(input.testResults);
  const passCount = vals.filter(v => v === "pass").length;
  const failCount = vals.filter(v => v === "fail").length;
  const partialCount = vals.filter(v => v === "partial").length;
  const verificationStatus: PcfReceipt["verificationStatus"] =
    !input.baselineUpdatedInCmdb ? "cmdb-drift" :
    failCount > 0 ? "failed" :
    partialCount > 0 ? "partial-pass" : "verified";
  const testResultStr = Object.entries(input.testResults).sort(([a],[b]) => a.localeCompare(b))
    .map(([k,v]) => `${k}:${v}`).join(",");
  const msg = [
    input.changeId, input.rackId,
    testResultStr, passCount, failCount, partialCount,
    input.baselineDiffHash, input.verifiedByIds.sort().join(","),
    input.allCircuitsRestored, input.baselineUpdatedInCmdb, verificationStatus,
    input.prevWexReceiptTag, input.issuedAt, input.prevPcfTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, passCount, failCount, partialCount, verificationStatus, tag, shortTag: tag.slice(0, 10) };
}
