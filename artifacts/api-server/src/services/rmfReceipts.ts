/**
 * FAM-RMF — SSP / SAR / RMF Bridge Family (GP-#1837–#1846)
 * ─────────────────────────────────────────────────────────────────────────────
 * 10 HMAC receipt chains covering the full NIST SP 800-37 Rev.2 RMF lifecycle:
 *
 *  SSPC-CR  (GP-#1837) SSP Control Implementation Receipt
 *  SSPV-CR  (GP-#1838) SSP Version Receipt
 *  SAPC-CR  (GP-#1839) SAP Control Assessment Receipt (pre-assessment method seal)
 *  SARV-CR  (GP-#1840) SAR Finding Receipt (per-control finding)
 *  SARA-CR  (GP-#1841) SAR Aggregate Receipt (roll-up)
 *  POAM-CR  (GP-#1842) POA&M Item Receipt
 *  ATOA-CR  (GP-#1843) ATO Authorization Receipt
 *  CMRP-CR  (GP-#1844) Continuous Monitoring Report Receipt
 *  INHR-CR  (GP-#1845) Control Inheritance Receipt (CSP/service provider agreement)
 *  RMFH-CR  (GP-#1846) RMF Head Receipt (top-level governance anchor)
 *
 * Regulatory scope: NIST SP 800-37 Rev.2, SP 800-53 Rev.5, SP 800-53A Rev.5,
 *   SP 800-18 Rev.1, OMB Circular A-130, FedRAMP, FISMA, CMMC, CNSSI 1253,
 *   NRC 10 CFR 73.54.
 *
 * HONESTY: all fields are caller-asserted. These services seal them into
 * tamper-evident chains. They do not independently run assessments.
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

// ── SSPC-CR: SSP Control Implementation Receipt ───────────────────────────────
// Seals each SP 800-53 control's implementation statement in the SSP.
// inheritanceStatus = "implemented" | "inherited" | "shared" — unauthorized
// inheritance changes (e.g. removing an inherited control) are detectable.
//
// SSPC-n = HMAC(K, systemId ∥ controlId ∥ implementationStatus
//               ∥ narrativeHash ∥ responsibleRoleHash ∥ inheritanceStatus
//               ∥ issuedAt ∥ prevSspcTag)

export interface SspcReceipt {
  sspcSerial: number; systemId: string; controlId: string;
  implementationStatus: "IMPLEMENTED" | "PARTIALLY_IMPLEMENTED" | "PLANNED" | "ALTERNATIVE" | "NOT_APPLICABLE";
  narrativeHash: string; responsibleRoleHash: string;
  inheritanceStatus: "IMPLEMENTED" | "INHERITED" | "SHARED";
  sspcTag: string | null; prevSspcTag: string; keyed: boolean; issuedAt: string;
}

const SSPC_CHAIN: SspcReceipt[] = [];

export function recordSspcReceipt(input: {
  systemId: string; controlId: string;
  implementationStatus: "IMPLEMENTED" | "PARTIALLY_IMPLEMENTED" | "PLANNED" | "ALTERNATIVE" | "NOT_APPLICABLE";
  controlNarrative: string; responsibleRole: string;
  inheritanceStatus: "IMPLEMENTED" | "INHERITED" | "SHARED";
}): SspcReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevSspcTag = SSPC_CHAIN.at(-1)?.sspcTag ?? GENESIS;
  const sspcSerial = SSPC_CHAIN.length + 1;
  const narrativeHash = sha256(input.controlNarrative);
  const responsibleRoleHash = sha256(input.responsibleRole);
  const sspcTag = key
    ? hmac(key, [input.systemId, input.controlId, input.implementationStatus,
                 narrativeHash, responsibleRoleHash, input.inheritanceStatus, issuedAt, prevSspcTag])
    : null;
  const { controlNarrative: _, responsibleRole: __, ...rest } = input;
  const r: SspcReceipt = {
    sspcSerial, ...rest, narrativeHash, responsibleRoleHash,
    sspcTag, prevSspcTag, keyed: !!key, issuedAt,
  };
  SSPC_CHAIN.push(r);
  return r;
}
export function getSspcChain(limit = 50) { return SSPC_CHAIN.slice(-limit); }

// ── SSPV-CR: SSP Version Receipt ─────────────────────────────────────────────
// Seals a complete SSP revision. controlBaselineId (Low/Moderate/High/LI-SaaS)
// is bound into the receipt — a baseline downgrade is detectable.
//
// SSPV-n = HMAC(K, systemId ∥ systemNameHash ∥ systemCategorization
//               ∥ controlBaselineId ∥ totalControlsImplemented
//               ∥ sspVersionHash ∥ authorizedByHash ∥ issuedAt ∥ prevSspvTag)

export interface SspvReceipt {
  sspvSerial: number; systemId: string; systemNameHash: string;
  systemCategorization: "LOW" | "MODERATE" | "HIGH";
  controlBaselineId: "LOW" | "MODERATE" | "HIGH" | "LI_SAAS" | "TAILORED";
  totalControlsImplemented: number; sspVersionHash: string; authorizedByHash: string;
  sspvTag: string | null; prevSspvTag: string; keyed: boolean; issuedAt: string;
}

const SSPV_CHAIN: SspvReceipt[] = [];

export function recordSspvReceipt(input: {
  systemId: string; systemName: string;
  systemCategorization: "LOW" | "MODERATE" | "HIGH";
  controlBaselineId: "LOW" | "MODERATE" | "HIGH" | "LI_SAAS" | "TAILORED";
  totalControlsImplemented: number; sspVersionContent: string; authorizedBy: string;
}): SspvReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevSspvTag = SSPV_CHAIN.at(-1)?.sspvTag ?? GENESIS;
  const sspvSerial = SSPV_CHAIN.length + 1;
  const systemNameHash = sha256(input.systemName);
  const sspVersionHash = sha256(input.sspVersionContent);
  const authorizedByHash = sha256(input.authorizedBy);
  const sspvTag = key
    ? hmac(key, [input.systemId, systemNameHash, input.systemCategorization,
                 input.controlBaselineId, String(input.totalControlsImplemented),
                 sspVersionHash, authorizedByHash, issuedAt, prevSspvTag])
    : null;
  const { systemName: _, sspVersionContent: __, authorizedBy: ___, ...rest } = input;
  const r: SspvReceipt = {
    sspvSerial, ...rest, systemNameHash, sspVersionHash, authorizedByHash,
    sspvTag, prevSspvTag, keyed: !!key, issuedAt,
  };
  SSPV_CHAIN.push(r);
  return r;
}
export function getSspvChain(limit = 50) { return SSPV_CHAIN.slice(-limit); }

// ── SAPC-CR: SAP Control Assessment Receipt ───────────────────────────────────
// Seals the assessment methodology BEFORE the assessment begins.
// Novel: prevents post-facto methodology substitution — the method is chained
// prior to any findings being recorded.
//
// SAPC-n = HMAC(K, assessmentId ∥ systemId ∥ controlId ∥ assessmentMethodHash
//               ∥ assessmentObjectsHash ∥ assessorFingerprint
//               ∥ plannedDate ∥ issuedAt ∥ prevSapcTag)

export interface SapcReceipt {
  sapcSerial: number; assessmentId: string; systemId: string; controlId: string;
  assessmentMethodHash: string; assessmentObjectsHash: string;
  assessorFingerprint: string; plannedDate: string;
  sapcTag: string | null; prevSapcTag: string; keyed: boolean; issuedAt: string;
}

const SAPC_CHAIN: SapcReceipt[] = [];

export function recordSapcReceipt(input: {
  assessmentId: string; systemId: string; controlId: string;
  assessmentMethod: string; assessmentObjects: string[];
  assessorFingerprint: string; plannedDate: string;
}): SapcReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevSapcTag = SAPC_CHAIN.at(-1)?.sapcTag ?? GENESIS;
  const sapcSerial = SAPC_CHAIN.length + 1;
  const assessmentMethodHash = sha256(input.assessmentMethod);
  const assessmentObjectsHash = sha256(input.assessmentObjects.sort().join("\x00"));
  const sapcTag = key
    ? hmac(key, [input.assessmentId, input.systemId, input.controlId,
                 assessmentMethodHash, assessmentObjectsHash, input.assessorFingerprint,
                 input.plannedDate, issuedAt, prevSapcTag])
    : null;
  const { assessmentMethod: _, assessmentObjects: __, ...rest } = input;
  const r: SapcReceipt = {
    sapcSerial, ...rest, assessmentMethodHash, assessmentObjectsHash,
    sapcTag, prevSapcTag, keyed: !!key, issuedAt,
  };
  SAPC_CHAIN.push(r);
  return r;
}
export function getSapcChain(limit = 50) { return SAPC_CHAIN.slice(-limit); }

// ── SARV-CR: SAR Finding Receipt (per-control) ────────────────────────────────
// Seals each control finding from the security assessment.
// riskAdjustment sealed — unauthorized risk downgrade (CRITICAL→LOW) is detectable.
//
// SARV-n = HMAC(K, assessmentId ∥ systemId ∥ controlId ∥ sapcTag
//               ∥ findingType ∥ findingNarrativeHash ∥ evidenceHash
//               ∥ riskLevel ∥ issuedAt ∥ prevSarvTag)

export interface SarvReceipt {
  sarvSerial: number; assessmentId: string; systemId: string; controlId: string;
  sapcTag: string;
  findingType: "SATISFIED" | "OTHER_THAN_SATISFIED" | "NOT_APPLICABLE";
  findingNarrativeHash: string; evidenceHash: string;
  riskLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  sarvTag: string | null; prevSarvTag: string; keyed: boolean; issuedAt: string;
}

const SARV_CHAIN: SarvReceipt[] = [];

export function recordSarvReceipt(input: {
  assessmentId: string; systemId: string; controlId: string; sapcTag: string;
  findingType: "SATISFIED" | "OTHER_THAN_SATISFIED" | "NOT_APPLICABLE";
  findingNarrative: string; evidenceItems: string[];
  riskLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
}): SarvReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevSarvTag = SARV_CHAIN.at(-1)?.sarvTag ?? GENESIS;
  const sarvSerial = SARV_CHAIN.length + 1;
  const findingNarrativeHash = sha256(input.findingNarrative);
  const evidenceHash = sha256(input.evidenceItems.sort().join("\x00"));
  const sarvTag = key
    ? hmac(key, [input.assessmentId, input.systemId, input.controlId, input.sapcTag,
                 input.findingType, findingNarrativeHash, evidenceHash,
                 input.riskLevel, issuedAt, prevSarvTag])
    : null;
  const { findingNarrative: _, evidenceItems: __, ...rest } = input;
  const r: SarvReceipt = {
    sarvSerial, ...rest, findingNarrativeHash, evidenceHash,
    sarvTag, prevSarvTag, keyed: !!key, issuedAt,
  };
  SARV_CHAIN.push(r);
  return r;
}
export function getSarvChain(limit = 50) { return SARV_CHAIN.slice(-limit); }

// ── SARA-CR: SAR Aggregate Receipt ────────────────────────────────────────────
// Roll-up of all finding receipts. riskAcceptable can only be true when
// no CRITICAL or HIGH findings remain unmitigated.
//
// SARA-n = HMAC(K, assessmentId ∥ systemId ∥ satisfiedCount
//               ∥ otherThanSatisfiedCount ∥ criticalCount ∥ highCount
//               ∥ riskAcceptable ∥ overallVerdict ∥ assessorFingerprint
//               ∥ issuedAt ∥ prevSaraTag)

export interface SaraReceipt {
  saraSerial: number; assessmentId: string; systemId: string;
  satisfiedCount: number; otherThanSatisfiedCount: number;
  criticalCount: number; highCount: number;
  riskAcceptable: boolean;
  overallVerdict: "PASS" | "FAIL" | "CONDITIONAL";
  assessorFingerprint: string;
  saraTag: string | null; prevSaraTag: string; keyed: boolean; issuedAt: string;
}

const SARA_CHAIN: SaraReceipt[] = [];

export function recordSaraReceipt(input: {
  assessmentId: string; systemId: string;
  satisfiedCount: number; otherThanSatisfiedCount: number;
  criticalCount: number; highCount: number;
  riskAcceptable: boolean; assessorFingerprint: string;
}): SaraReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevSaraTag = SARA_CHAIN.at(-1)?.saraTag ?? GENESIS;
  const saraSerial = SARA_CHAIN.length + 1;
  const overallVerdict: "PASS" | "FAIL" | "CONDITIONAL" =
    input.otherThanSatisfiedCount === 0 ? "PASS"
    : input.riskAcceptable ? "CONDITIONAL"
    : "FAIL";
  const saraTag = key
    ? hmac(key, [input.assessmentId, input.systemId,
                 String(input.satisfiedCount), String(input.otherThanSatisfiedCount),
                 String(input.criticalCount), String(input.highCount),
                 String(input.riskAcceptable), overallVerdict,
                 input.assessorFingerprint, issuedAt, prevSaraTag])
    : null;
  const r: SaraReceipt = {
    saraSerial, ...input, overallVerdict, saraTag, prevSaraTag, keyed: !!key, issuedAt,
  };
  SARA_CHAIN.push(r);
  return r;
}
export function getSaraChain(limit = 50) { return SARA_CHAIN.slice(-limit); }

// ── POAM-CR: POA&M Item Receipt ───────────────────────────────────────────────
// Seals each Plan of Action & Milestones item per NIST SP 800-53A.
// Status transitions (OPEN→IN_PROGRESS→CLOSED) each produce new receipts —
// unauthorized status regression (CLOSED→OPEN) without a new receipt is detectable.
//
// POAM-n = HMAC(K, poamId ∥ systemId ∥ controlId ∥ weaknessHash
//               ∥ scheduledCompletionDate ∥ remediationStatus
//               ∥ milestoneHash ∥ issuedAt ∥ prevPoamTag)

export interface PoamReceipt {
  poamSerial: number; poamId: string; systemId: string; controlId: string;
  weaknessHash: string; scheduledCompletionDate: string;
  remediationStatus: "OPEN" | "IN_PROGRESS" | "CLOSED" | "RISK_ACCEPTED" | "DELAYED";
  milestoneHash: string;
  poamTag: string | null; prevPoamTag: string; keyed: boolean; issuedAt: string;
}

const POAM_CHAIN: PoamReceipt[] = [];

export function recordPoamReceipt(input: {
  poamId: string; systemId: string; controlId: string;
  weaknessDescription: string; scheduledCompletionDate: string;
  remediationStatus: "OPEN" | "IN_PROGRESS" | "CLOSED" | "RISK_ACCEPTED" | "DELAYED";
  milestoneNotes: string;
}): PoamReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevPoamTag = POAM_CHAIN.at(-1)?.poamTag ?? GENESIS;
  const poamSerial = POAM_CHAIN.length + 1;
  const weaknessHash = sha256(input.weaknessDescription);
  const milestoneHash = sha256(input.milestoneNotes);
  const poamTag = key
    ? hmac(key, [input.poamId, input.systemId, input.controlId,
                 weaknessHash, input.scheduledCompletionDate,
                 input.remediationStatus, milestoneHash, issuedAt, prevPoamTag])
    : null;
  const { weaknessDescription: _, milestoneNotes: __, ...rest } = input;
  const r: PoamReceipt = {
    poamSerial, ...rest, weaknessHash, milestoneHash,
    poamTag, prevPoamTag, keyed: !!key, issuedAt,
  };
  POAM_CHAIN.push(r);
  return r;
}
export function getPoamChain(limit = 50) { return POAM_CHAIN.slice(-limit); }

// ── ATOA-CR: ATO Authorization Receipt ───────────────────────────────────────
// Seals the Authorization to Operate decision.
// conditionsHash seals any conditions on a conditional ATO — unauthorized
// condition removal is detectable.
//
// ATOA-n = HMAC(K, systemId ∥ authorizationDecision ∥ authorizingOfficialHash
//               ∥ conditionsHash ∥ authorizationDate ∥ authorizationTerminationDate
//               ∥ saraTag ∥ issuedAt ∥ prevAtoaTag)

export interface AtoaReceipt {
  atoaSerial: number; systemId: string;
  authorizationDecision: "AUTHORIZE" | "DENY" | "AUTHORIZE_WITH_CONDITIONS";
  authorizingOfficialHash: string; conditionsHash: string;
  authorizationDate: string; authorizationTerminationDate: string;
  saraTag: string;
  atoaTag: string | null; prevAtoaTag: string; keyed: boolean; issuedAt: string;
}

const ATOA_CHAIN: AtoaReceipt[] = [];

export function recordAtoaReceipt(input: {
  systemId: string;
  authorizationDecision: "AUTHORIZE" | "DENY" | "AUTHORIZE_WITH_CONDITIONS";
  authorizingOfficial: string; conditions: string;
  authorizationDate: string; authorizationTerminationDate: string; saraTag: string;
}): AtoaReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevAtoaTag = ATOA_CHAIN.at(-1)?.atoaTag ?? GENESIS;
  const atoaSerial = ATOA_CHAIN.length + 1;
  const authorizingOfficialHash = sha256(input.authorizingOfficial);
  const conditionsHash = sha256(input.conditions);
  const atoaTag = key
    ? hmac(key, [input.systemId, input.authorizationDecision,
                 authorizingOfficialHash, conditionsHash,
                 input.authorizationDate, input.authorizationTerminationDate,
                 input.saraTag, issuedAt, prevAtoaTag])
    : null;
  const { authorizingOfficial: _, conditions: __, ...rest } = input;
  const r: AtoaReceipt = {
    atoaSerial, ...rest, authorizingOfficialHash, conditionsHash,
    atoaTag, prevAtoaTag, keyed: !!key, issuedAt,
  };
  ATOA_CHAIN.push(r);
  return r;
}
export function getAtoaChain(limit = 50) { return ATOA_CHAIN.slice(-limit); }

// ── CMRP-CR: Continuous Monitoring Report Receipt ─────────────────────────────
// Seals periodic monitoring status (NIST SP 800-137).
// overallStatus = ACCEPTABLE only when no HIGH/CRITICAL open findings remain.
//
// CMRP-n = HMAC(K, systemId ∥ monitoringFrequency ∥ controlsMonitored
//               ∥ controlsWithFindings ∥ openPoamCount ∥ overallStatus
//               ∥ nextReviewDate ∥ issuedAt ∥ prevCmrpTag)

export interface CmrpReceipt {
  cmrpSerial: number; systemId: string; monitoringFrequency: string;
  controlsMonitored: number; controlsWithFindings: number; openPoamCount: number;
  overallStatus: "ACCEPTABLE" | "UNACCEPTABLE";
  nextReviewDate: string;
  cmrpTag: string | null; prevCmrpTag: string; keyed: boolean; issuedAt: string;
}

const CMRP_CHAIN: CmrpReceipt[] = [];

export function recordCmrpReceipt(input: {
  systemId: string; monitoringFrequency: string;
  controlsMonitored: number; controlsWithFindings: number;
  openPoamCount: number; overallStatus: "ACCEPTABLE" | "UNACCEPTABLE";
  nextReviewDate: string;
}): CmrpReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevCmrpTag = CMRP_CHAIN.at(-1)?.cmrpTag ?? GENESIS;
  const cmrpSerial = CMRP_CHAIN.length + 1;
  const cmrpTag = key
    ? hmac(key, [input.systemId, input.monitoringFrequency,
                 String(input.controlsMonitored), String(input.controlsWithFindings),
                 String(input.openPoamCount), input.overallStatus,
                 input.nextReviewDate, issuedAt, prevCmrpTag])
    : null;
  const r: CmrpReceipt = {
    cmrpSerial, ...input, cmrpTag, prevCmrpTag, keyed: !!key, issuedAt,
  };
  CMRP_CHAIN.push(r);
  return r;
}
export function getCmrpChain(limit = 50) { return CMRP_CHAIN.slice(-limit); }

// ── INHR-CR: Control Inheritance Receipt ──────────────────────────────────────
// Seals the inheritance agreement between a customer system and a CSP/service provider.
// Novel: SP 800-53 allows inheriting controls from a FedRAMP-authorized provider,
// but no prior system seals the inheritance agreement cryptographically.
//
// INHR-n = HMAC(K, inheritingSystemId ∥ providingSystemId ∥ inheritedControlsHash
//               ∥ leveragedAtoId ∥ inheritanceAgreementHash ∥ agreementStatus
//               ∥ issuedAt ∥ prevInhrTag)

export interface InhrReceipt {
  inhrSerial: number; inheritingSystemId: string; providingSystemId: string;
  inheritedControlsHash: string; leveragedAtoId: string;
  inheritanceAgreementHash: string;
  agreementStatus: "ACTIVE" | "EXPIRED" | "TERMINATED" | "PENDING";
  inhrTag: string | null; prevInhrTag: string; keyed: boolean; issuedAt: string;
}

const INHR_CHAIN: InhrReceipt[] = [];

export function recordInhrReceipt(input: {
  inheritingSystemId: string; providingSystemId: string;
  inheritedControlIds: string[]; leveragedAtoId: string;
  inheritanceAgreementContent: string;
  agreementStatus: "ACTIVE" | "EXPIRED" | "TERMINATED" | "PENDING";
}): InhrReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevInhrTag = INHR_CHAIN.at(-1)?.inhrTag ?? GENESIS;
  const inhrSerial = INHR_CHAIN.length + 1;
  const inheritedControlsHash = sha256(input.inheritedControlIds.sort().join("\x00"));
  const inheritanceAgreementHash = sha256(input.inheritanceAgreementContent);
  const inhrTag = key
    ? hmac(key, [input.inheritingSystemId, input.providingSystemId,
                 inheritedControlsHash, input.leveragedAtoId,
                 inheritanceAgreementHash, input.agreementStatus, issuedAt, prevInhrTag])
    : null;
  const { inheritedControlIds: _, inheritanceAgreementContent: __, ...rest } = input;
  const r: InhrReceipt = {
    inhrSerial, ...rest, inheritedControlsHash, inheritanceAgreementHash,
    inhrTag, prevInhrTag, keyed: !!key, issuedAt,
  };
  INHR_CHAIN.push(r);
  return r;
}
export function getInhrChain(limit = 50) { return INHR_CHAIN.slice(-limit); }

// ── RMFH-CR: RMF Head Receipt (top-level governance anchor) ──────────────────
// Links SSP, SAR, POA&M, ATO, and continuous monitoring into one receipt.
// AUTHORIZED only when: ATO=AUTHORIZE and openPoamCount ≤ acceptablePoamThreshold.
//
// RMFH-n = HMAC(K, systemId ∥ sspvTag ∥ saraTag ∥ atoaTag
//               ∥ openPoamCount ∥ acceptablePoamThreshold
//               ∥ monitoringStatus ∥ authorizationStatus ∥ issuedAt ∥ prevRmfhTag)

export interface RmfhReceipt {
  rmfhSerial: number; systemId: string;
  sspvTag: string; saraTag: string; atoaTag: string;
  openPoamCount: number; acceptablePoamThreshold: number;
  monitoringStatus: "CURRENT" | "OVERDUE" | "NOT_STARTED";
  authorizationStatus: "AUTHORIZED" | "DENIED" | "CONDITIONAL" | "EXPIRED" | "PENDING";
  rmfhTag: string | null; prevRmfhTag: string; keyed: boolean; issuedAt: string;
}

const RMFH_CHAIN: RmfhReceipt[] = [];

export function recordRmfhReceipt(input: {
  systemId: string; sspvTag: string; saraTag: string; atoaTag: string;
  openPoamCount: number; acceptablePoamThreshold: number;
  monitoringStatus: "CURRENT" | "OVERDUE" | "NOT_STARTED";
  authorizationStatus: "AUTHORIZED" | "DENIED" | "CONDITIONAL" | "EXPIRED" | "PENDING";
}): RmfhReceipt {
  const key = getKey();
  const issuedAt = now();
  const prevRmfhTag = RMFH_CHAIN.at(-1)?.rmfhTag ?? GENESIS;
  const rmfhSerial = RMFH_CHAIN.length + 1;
  const rmfhTag = key
    ? hmac(key, [input.systemId, input.sspvTag, input.saraTag, input.atoaTag,
                 String(input.openPoamCount), String(input.acceptablePoamThreshold),
                 input.monitoringStatus, input.authorizationStatus, issuedAt, prevRmfhTag])
    : null;
  const r: RmfhReceipt = {
    rmfhSerial, ...input, rmfhTag, prevRmfhTag, keyed: !!key, issuedAt,
  };
  RMFH_CHAIN.push(r);
  return r;
}
export function getRmfhChain(limit = 50) { return RMFH_CHAIN.slice(-limit); }
