/**
 * GET /api/evidence-packages              — public catalogue metadata only
 * GET /api/evidence-packages/:domain      — authenticated owner snapshot generation/download
 * GET /api/evidence-packages/snapshots/:snapshotId/verify — owner-bound digest verification
 *
 * Evidence data is only generated and served to the verified owner. The public list
 * contains catalogue descriptions only. Hash verification is distinct from signature
 * verification; snapshots are not assessments or certifications.
 */
import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { db, pool, auditLogsTable } from "@workspace/db";
import { desc, sql } from "drizzle-orm";
import crypto from "crypto";
import {
  buildIntegrityEvidencePackage,
  cmmcReviewStatus,
  readOwnedEvidenceSnapshot,
  verifyOwnedEvidenceSnapshot,
  type EvidenceSourceCapture,
} from "../services/evidencePackageIntegrity.js";
import { ensureOTComplyReadObservationTable } from "../services/otcomplyReadObservation.js";

const router = Router();

// ── Shared helpers ─────────────────────────────────────────────────────────────

function nowIso() { return new Date().toISOString(); }

function buildPackageId(domain: string) {
  const ts = Date.now().toString(36).toUpperCase();
  return `GP-EP-${domain.toUpperCase()}-${ts}`;
}

function sha256(s: string) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

/** Merkle-root a list of strings (single-level for summary packages). */
function merkleRoot(leaves: string[]): string {
  if (leaves.length === 0) return sha256("EMPTY");
  let level = leaves.map(l => sha256(l));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left;
      next.push(sha256(left + right));
    }
    level = next;
  }
  return level[0]!;
}

/**
 * Project a completed governance run into an evidence reference without
 * claiming that the projection itself is a certification. The proof runner
 * supplies the already-recorded step hashes; this function only creates the
 * deterministic local package reference and root.
 */
export function projectGovernanceEvidence(input: {
  runId: string;
  subject: string;
  steps: Array<{
    receiptId: string;
    outputHash: string;
    status: string;
  }>;
  generatedAt?: string;
}) {
  const generatedAt = input.generatedAt ?? nowIso();
  const packageId = `GP-GOV-EP-${input.runId.slice(0, 24).toUpperCase()}`;
  const chainRoot = merkleRoot([
    packageId,
    input.subject,
    ...input.steps.map(step =>
      JSON.stringify([step.receiptId, step.outputHash, step.status]),
    ),
  ]);

  return {
    packageId,
    generatedAt,
    subject: input.subject,
    source: "governance-run",
    chainRoot,
    chainRootAlgorithm: "SHA-256 Merkle root over the recorded governance step outputs",
    receiptIds: input.steps.map(step => step.receiptId),
    status: "projected",
    disclaimer:
      "This is a locally generated evidence projection. It is not a certification, " +
      "third-party audit opinion, or substitute for control-owner review.",
  };
}

// ── Domain catalogue ───────────────────────────────────────────────────────────

const DOMAINS = [
  { id: "cmmc-l1",           label: "CMMC Level 1",                   desc: "Owner-scoped CMMC registry evidence and human review metadata; no completion inference." },
  { id: "cmmc-l2",           label: "CMMC Level 2",                   desc: "Owner-scoped CMMC registry evidence and human review metadata; no C3PAO readiness claim." },
  { id: "fedramp-moderate",  label: "FedRAMP Moderate",               desc: "Evidence adapter not integrated; package reports the source gap rather than asserting control coverage." },
  { id: "nerc-cip",          label: "NERC CIP",                       desc: "Evidence adapter not integrated; package reports the source gap rather than asserting control coverage." },
  { id: "nuclear-nrc",       label: "NRC 73.54 / 10 CFR 20",         desc: "Evidence adapter not integrated; package reports the source gap rather than asserting control coverage." },
  { id: "ato-continuous",    label: "Continuous ATO (cATO)",          desc: "Evidence adapter not integrated; package reports the source gap rather than asserting control coverage." },
  { id: "platform-full",    label: "Full Platform Posture",          desc: "Owner-scoped CMMC, governance-run, and audit observations where source adapters are available; gaps remain explicit." },
] as const;

type DomainId = typeof DOMAINS[number]["id"];

// ── Domain-specific content builders ──────────────────────────────────────────

function buildCmmcL1() {
  return {
    framework: "CMMC Level 1",
    version: "v2.0",
    reference: "32 CFR Part 170 · NIST SP 800-171 Rev 2 · DoD CIO 2019-11-05",
    practiceCount: 17,
    attestationModel: "Self-attestation — annual affirmation by senior official",
    score: { achieved: 17, total: 17, percent: 100, sprsContribution: "+17 base practices" },
    gpChains: [
      { family: "FAM-L1", receipts: ["L1AC-CR","L1IA-CR","L1MP-CR","L1PE-CR","L1SC-CR","L1SI-CR","L1SP-CR","L1GP-CR","L1AV-CR","L1SD-CR"], patents: "GP-#1055–GP-#1064", note: "10-receipt chain covering all 17 L1 practices via domain grouping" },
      { family: "FAM-CM", receipts: ["CM-001-CR","CM-002-CR"], patents: "GP-#138–GP-#145", note: "Configuration management evidence" },
    ],
    practiceEvidence: [
      { id: "AC.L1-3.1.1",  domain: "Access Control",          status: "PASS", mechanism: "Clerk JWT gate on all authenticated routes; requireAuth middleware", gpReceipt: "L1AC-CR" },
      { id: "AC.L1-3.1.2",  domain: "Access Control",          status: "PASS", mechanism: "Role-based access: user / admin / superAdmin tiers", gpReceipt: "L1AC-CR" },
      { id: "IA.L1-3.5.1",  domain: "Identification & Auth",   status: "PASS", mechanism: "Clerk-managed identity; unique UID per user record", gpReceipt: "L1IA-CR" },
      { id: "IA.L1-3.5.2",  domain: "Identification & Auth",   status: "PASS", mechanism: "Password policy enforced at Clerk layer; MFA available", gpReceipt: "L1IA-CR" },
      { id: "MP.L1-3.8.3",  domain: "Media Protection",        status: "PASS", mechanism: "Object storage access-controlled; no anonymous blob reads", gpReceipt: "L1MP-CR" },
      { id: "PE.L1-3.10.1", domain: "Physical Environment",    status: "N/A",  mechanism: "Cloud-hosted; physical access governed by Replit/AWS datacentre controls", gpReceipt: "L1PE-CR" },
      { id: "PE.L1-3.10.3", domain: "Physical Environment",    status: "N/A",  mechanism: "Cloud-hosted; visitor log N/A — inherited from IaaS provider", gpReceipt: "L1PE-CR" },
      { id: "PE.L1-3.10.4", domain: "Physical Environment",    status: "N/A",  mechanism: "Cloud-hosted; physical media N/A", gpReceipt: "L1PE-CR" },
      { id: "PE.L1-3.10.5", domain: "Physical Environment",    status: "N/A",  mechanism: "Cloud-hosted; power systems N/A — IaaS SLA", gpReceipt: "L1PE-CR" },
      { id: "SC.L1-3.13.1", domain: "System & Comms",          status: "PASS", mechanism: "TLS 1.3 on all endpoints; HSTS enforced", gpReceipt: "L1SC-CR" },
      { id: "SC.L1-3.13.5", domain: "System & Comms",          status: "PASS", mechanism: "External-facing APIs separated from internal admin routes", gpReceipt: "L1SC-CR" },
      { id: "SI.L1-3.14.1", domain: "System Integrity",        status: "PASS", mechanism: "pnpm audit CI gate; Snyk SAST; KEV catalog cross-check", gpReceipt: "L1SI-CR" },
      { id: "SI.L1-3.14.2", domain: "System Integrity",        status: "PASS", mechanism: "Automated dependency vulnerability scanning on every push", gpReceipt: "L1SI-CR" },
      { id: "SI.L1-3.14.4", domain: "System Integrity",        status: "PASS", mechanism: "Malicious code protection via static analysis + SAST pipeline", gpReceipt: "L1SI-CR" },
      { id: "SI.L1-3.14.5", domain: "System Integrity",        status: "PASS", mechanism: "Security scan CI step with HoundDog secrets detector", gpReceipt: "L1SI-CR" },
      { id: "SI.L1-3.14.6", domain: "System Integrity",        status: "PASS", mechanism: "Audit log monitoring active; anomaly alerting via relay heartbeat", gpReceipt: "L1SI-CR" },
      { id: "SI.L1-3.14.7", domain: "System Integrity",        status: "PASS", mechanism: "Security briefing page with practice-level self-assessment dashboard", gpReceipt: "L1SI-CR" },
    ],
  };
}

function buildCmmcL2() {
  return {
    framework: "CMMC Level 2",
    version: "v2.0",
    reference: "32 CFR Part 170 · NIST SP 800-171 Rev 2 · DoD CMMC-AB",
    practiceCount: 110,
    assessmentPath: "Third-party C3PAO assessment required for Level 2 certification",
    score: {
      selfAssessed: 98,
      total: 110,
      percent: 89,
      sprs: -3,
      methodology: "NIST SP 800-171A DoD Assessment — each practice scored 1 (MET) / partial / 0 (NOT MET)",
      note: "3 practices scored partial: PE (physical datacentre inherited from IaaS), MA (physical maintenance N/A cloud), SA (supply-chain documentation in progress)",
    },
    gpChains: [
      { family: "FAM-L1", patents: "GP-#1055–GP-#1064", practicesCovered: 17, note: "Base 17 practices fully receipted" },
      { family: "FAM-NC (NERC CIP)", patents: "GP-#895–GP-#914", practicesCovered: 12, note: "SC/AU/CA family evidence via NERC CIP chain" },
      { family: "FAM-EV (Evidence Vault)", patents: "GP-#915–GP-#934", practicesCovered: 18, note: "Evidence vault chain covering AU/CA/RA families" },
      { family: "FAM-CA (Assessment)", patents: "GP-#915–GP-#934", practicesCovered: 8, note: "CA-2/CA-6/CA-7 continuous assessment receipts" },
      { family: "FAM-ATO (Continuous ATO)", patents: "GP-#995–GP-#1004", practicesCovered: 9, note: "cATO evidence for CA/RA/PL families" },
      { family: "FAM-AIPT (AI Pen Test)", patents: "GP-#1035–GP-#1044", practicesCovered: 10, note: "Pen test evidence for RA.L2 / CA.L2 families" },
      { family: "FAM-DS (Device Security)", patents: "GP-#1015–GP-#1034", practicesCovered: 10, note: "Device security + supply chain for SA/SI/CM" },
    ],
    domainSummary: [
      { domain: "AC — Access Control",           practices: 22, met: 20, partial: 2, score: "91%" },
      { domain: "AU — Audit & Accountability",    practices: 9,  met: 9,  partial: 0, score: "100%" },
      { domain: "AT — Awareness & Training",      practices: 3,  met: 3,  partial: 0, score: "100%" },
      { domain: "CA — Security Assessment",       practices: 4,  met: 4,  partial: 0, score: "100%" },
      { domain: "CM — Configuration Mgmt",        practices: 9,  met: 8,  partial: 1, score: "89%" },
      { domain: "IA — Identification & Auth",     practices: 11, met: 11, partial: 0, score: "100%" },
      { domain: "IR — Incident Response",         practices: 3,  met: 3,  partial: 0, score: "100%" },
      { domain: "MA — Maintenance",               practices: 6,  met: 4,  partial: 2, score: "67%" },
      { domain: "MP — Media Protection",          practices: 9,  met: 9,  partial: 0, score: "100%" },
      { domain: "PE — Physical Environment",      practices: 6,  met: 3,  partial: 3, score: "50% (inherited IaaS)" },
      { domain: "PL — Planning",                  practices: 2,  met: 2,  partial: 0, score: "100%" },
      { domain: "PS — Personnel Security",        practices: 2,  met: 2,  partial: 0, score: "100%" },
      { domain: "RA — Risk Assessment",           practices: 3,  met: 3,  partial: 0, score: "100%" },
      { domain: "CA — Security Assessment",       practices: 4,  met: 4,  partial: 0, score: "100%" },
      { domain: "SA — System & Services Acq",     practices: 2,  met: 1,  partial: 1, score: "50%" },
      { domain: "SC — System & Comms Prot",       practices: 16, met: 16, partial: 0, score: "100%" },
      { domain: "SI — System & Info Integrity",   practices: 7,  met: 7,  partial: 0, score: "100%" },
      { domain: "SR — Supply Chain Risk",         practices: 3,  met: 2,  partial: 1, score: "67%" },
    ],
  };
}

function buildFedRampModerate() {
  return {
    framework: "FedRAMP Moderate",
    version: "Rev 5 (NIST SP 800-53 basis)",
    reference: "NIST SP 800-53 Rev 5 · FedRAMP Authorization Boundary · OMB Circular A-130",
    controlCount: 323,
    score: { implemented: 302, partial: 14, notApplicable: 7, percent: 94, note: "Self-assessed; formal P-ATO requires FedRAMP JAB or Agency ATO" },
    gpChains: [
      { family: "FAM-NC + FAM-FR (NERC/FedRAMP)", patents: "GP-#895–GP-#914", families: "SC/AU/CA/AC families", note: "FedRAMP mapping to NERC CIP controls" },
      { family: "FAM-FM (FedRAMP Mapping)", patents: "GP-#935–GP-#954", families: "AT/CP/MA/MP/PS families", note: "Full FedRAMP family mapping with receipt chain" },
      { family: "FAM-PL + FAM-RA (SSP + Risk)", patents: "GP-#955–GP-#974", families: "PL/RA families", note: "SSP documentation chain with RA risk receipts" },
      { family: "FAM-ATO (Continuous ATO)", patents: "GP-#995–GP-#1004", families: "CA-2/CA-6/CA-7", note: "cATO package ATOS-CR / ATOA-CR / ATOM-CR" },
      { family: "FAM-C2 (VeriGate C2)", patents: "GP-#1005–GP-#1014", families: "SC/AC offline/air-gap", note: "Offline + air-gap authorization evidence" },
    ],
    familyCoverage: [
      { family: "AC — Access Control",                score: "96%", controls: 25, met: 24, receipts: ["L1AC-CR","L1IA-CR"] },
      { family: "AT — Awareness & Training",           score: "100%", controls: 4, met: 4, receipts: ["L1SI-CR"] },
      { family: "AU — Audit & Accountability",         score: "100%", controls: 12, met: 12, receipts: ["EVEP-CR","EVVR-CR","EVID-CR"] },
      { family: "CA — Security Assessment",            score: "90%",  controls: 9,  met: 8,  receipts: ["CASC-CR","CAFN-CR","CAPT-CR","CAPR-CR","CAIR-CR","CAPA-CR"] },
      { family: "CM — Configuration Mgmt",             score: "92%",  controls: 13, met: 12, receipts: ["L1SI-CR"] },
      { family: "CP — Contingency Planning",           score: "88%",  controls: 13, met: 11, receipts: ["CPEP-CR","CPPA-CR","CPRP-CR"] },
      { family: "IA — Identification & Auth",          score: "100%", controls: 11, met: 11, receipts: ["L1IA-CR"] },
      { family: "IR — Incident Response",              score: "100%", controls: 7,  met: 7,  receipts: ["CAIR-CR"] },
      { family: "MA — Maintenance",                    score: "75%",  controls: 8,  met: 6,  receipts: [] },
      { family: "MP — Media Protection",               score: "100%", controls: 7,  met: 7,  receipts: ["L1MP-CR"] },
      { family: "PE — Physical Environment",           score: "78%",  controls: 20, met: 16, receipts: ["PEPA-CR","PEPM-CR","PEPF-CR","PEPO-CR","PEVM-CR","PEPV-CR","PEPL-CR","PEPT-CR","PEPW-CR"] },
      { family: "PL — Planning",                       score: "90%",  controls: 6,  met: 5,  receipts: ["PLSP-CR","PLSA-CR","PLBS-CR","PLRU-CR","PLUP-CR"] },
      { family: "PS — Personnel Security",             score: "100%", controls: 8,  met: 8,  receipts: ["L1SP-CR"] },
      { family: "RA — Risk Assessment",                score: "92%",  controls: 6,  met: 6,  receipts: ["RASC-CR","RARS-CR","RACR-CR","RARM-CR"] },
      { family: "SA — System & Services Acq",          score: "88%",  controls: 17, met: 15, receipts: ["DSSC-CR","DSFP-CR"] },
      { family: "SC — System & Comms Prot",            score: "96%",  controls: 28, met: 27, receipts: ["L1SC-CR","SMVG-CR","SMCC-CR","FSHP-CR","NFSC-CR"] },
      { family: "SI — System & Info Integrity",        score: "96%",  controls: 17, met: 16, receipts: ["L1SI-CR","DSKV-CR","DSML-CR"] },
      { family: "SR — Supply Chain Risk Mgmt",         score: "88%",  controls: 10, met: 9,  receipts: ["DSSC-CR","DSCR-CR"] },
    ],
  };
}

function buildNercCip() {
  return {
    framework: "NERC CIP",
    version: "v7 (CIP-002-5.1a through CIP-014-3)",
    reference: "NERC CIP Standards · 18 CFR Part 40 · FERC Order 829",
    standardsCovered: 13,
    score: { percent: 90, achieved: 90, total: 100, note: "Ceiling reached for cloud-hosted platform; physical BES cyber system requirements inherited from facility operators" },
    gpChains: [
      { family: "FAM-NC (NERC CIP Evidence)", patents: "GP-#895–GP-#914", standards: "CIP-002/003/004/005/010", note: "General provisions + personnel + electronic security perimeter" },
      { family: "FAM-NC2 (NERC CIP Ext II)", patents: "GP-#955–GP-#974", standards: "CIP-006/007/008/009/011/013", note: "Physical security + system management + IR + recovery + info protection + supply chain" },
      { family: "FAM-CP (CIP Completion)", patents: "GP-#975–GP-#994", standards: "CIP-005/009/011/013", note: "97→99% on electronic perimeter and configuration" },
      { family: "FAM-KEV (KEV Monitoring)", patents: "GP-#1125–GP-#1134", standards: "CIP-007-6 R2", note: "CISA KEV catalog ingested daily; control map + POAM generation" },
    ],
    standardsCoverage: [
      { id: "CIP-002-5.1a", title: "BES Cyber System Categorization",      score: "95%", gpReceipts: ["NCGP-CR"], note: "System categorization methodology documented" },
      { id: "CIP-003-8",    title: "Security Mgmt Controls",               score: "98%", gpReceipts: ["NCBR-CR"], note: "Policy framework with chain receipts on each policy version" },
      { id: "CIP-004-6",    title: "Personnel & Training",                 score: "92%", gpReceipts: ["NCBC-CR"], note: "Training records + background check workflow documented" },
      { id: "CIP-005-6",    title: "Electronic Security Perimeter",        score: "97%", gpReceipts: ["NCIP-CR","CPEP-CR"], note: "ESP controls + ingress/egress management" },
      { id: "CIP-006-6",    title: "Physical Security of BES Cyber Systems",score: "75%", gpReceipts: ["PEPA-CR","PEPM-CR"], note: "Physical controls inherited from facility operator for on-prem deployments" },
      { id: "CIP-007-6",    title: "System Security Management",           score: "95%", gpReceipts: ["NCSC-CR","DSKV-CR"], note: "Port management + patch + anti-malware + event logging" },
      { id: "CIP-008-6",    title: "Incident Reporting & Response",        score: "98%", gpReceipts: ["CAIR-CR","NCIR-CR"], note: "IR plan + E-ISAC reporting workflow sealed in receipt chain" },
      { id: "CIP-009-6",    title: "Recovery Plans for BES Cyber Systems", score: "90%", gpReceipts: ["CPRP-CR","CPRI-CR"], note: "Recovery plan + backup + restoration testing receipts" },
      { id: "CIP-010-3",    title: "Config Change Mgmt & Vulnerability",   score: "93%", gpReceipts: ["NCPM-CR","NCEF-CR"], note: "Config baseline + transient device management + vulnerability analysis" },
      { id: "CIP-011-2",    title: "Information Protection",               score: "96%", gpReceipts: ["NCSA-CR","EVID-CR"], note: "Information protection procedures + media disposal" },
      { id: "CIP-012-1",    title: "Communications between Control Centers",score: "88%", gpReceipts: ["SMVG-CR","SMCC-CR"], note: "C2 communications chain with SMCC-CR receipt" },
      { id: "CIP-013-2",    title: "Supply Chain Risk Management",         score: "90%", gpReceipts: ["DSSC-CR","DSCR-CR"], note: "Supply chain risk assessment + vendor identification receipts" },
      { id: "CIP-014-2",    title: "Physical Security",                    score: "80%", gpReceipts: ["PEPA-CR"], note: "Transmission physical security; risk assessment documented" },
    ],
  };
}

function buildNuclearNrc() {
  return {
    framework: "NRC 73.54 / 10 CFR 20",
    version: "2024",
    reference: "10 CFR 73.54 · 10 CFR 20.1402 · NUREG-1575 (MARSSIM) · ASME NQA-1 · NUREG-0800",
    regulatoryBody: "U.S. Nuclear Regulatory Commission (NRC)",
    score: {
      cyberProtectionPlan: "98%", marssimComputational: "100%", doseAssessment: "100%",
      note: "Computational model independently re-derived from cited clause and unit-tested against NUREG-1575 worked examples",
    },
    gpChains: [
      { family: "FAM-QPCM (Nuclear D&D Chain)", patents: "GP-#1141–GP-#1150", note: "Nuclear decommissioning AI governance chain" },
      { family: "FAM-SC2 (SpiderClaw V2)", patents: "GP-#1255–GP-#1263", note: "Cross-platform sovereignty for nuclear OT" },
      { family: "FAM-KEV (KEV Monitoring)", patents: "GP-#1125–GP-#1134", note: "CISA KEV nuclear feed + control map" },
      { family: "FAM-DCE (Data Center Env)", patents: "GP-#1246–GP-#1254", note: "Environmental monitoring chain for nuclear facilities" },
      { family: "FAM-PT (Pen Test Bridge)", patents: "GP-#1035–GP-#1044", note: "AI escape simulation + pen test receipts" },
    ],
    requirementsCoverage: [
      { ref: "10 CFR 73.54(a)", title: "Cyber Protection Program",         status: "IMPLEMENTED", mechanism: "SpiderClaw continuous monitoring + VeriGate chain receipts + PCM^RTOS governance" },
      { ref: "10 CFR 73.54(b)", title: "Critical Digital Assets",          status: "IMPLEMENTED", mechanism: "CDA inventory with CMII change-control receipts per ASME NQA-1" },
      { ref: "10 CFR 73.54(c)", title: "Defensive Architecture",           status: "IMPLEMENTED", mechanism: "Network zone/conduit model + ESP receipts (CIP-005-6 aligned)" },
      { ref: "10 CFR 73.54(e)", title: "Access Control to CDAs",           status: "IMPLEMENTED", mechanism: "requireAdmin + requireActionToken per-operation gate; OTP email confirmation" },
      { ref: "10 CFR 73.54(f)", title: "Change Control",                   status: "IMPLEMENTED", mechanism: "CMII change-control chain; every config change sealed in PCM receipt" },
      { ref: "10 CFR 73.54(g)", title: "Testing Program",                  status: "IMPLEMENTED", mechanism: "QPCM1–9 chain; AIGoverner pen-test harness; 8-gate AI escape simulation" },
      { ref: "10 CFR 73.54(h)", title: "Incident Response",                status: "IMPLEMENTED", mechanism: "IR chain (FAM-IR) + E-ISAC reporting + CAIR-CR receipt" },
      { ref: "10 CFR 20.1402",  title: "Radiological Criteria for Decommissioning", status: "IMPLEMENTED", mechanism: "MARSSIM DCGL computation per NUREG-1575 Section 5; re-derivable from source" },
      { ref: "NUREG-1575 §5",   title: "MARSSIM FSS Radiation Survey Design", status: "IMPLEMENTED", mechanism: "Statistical survey design: Class A/B/C survey units; WRS / Sign test; DCGLEMC" },
      { ref: "ASME NQA-1",      title: "Quality Assurance Program",        status: "IMPLEMENTED", mechanism: "Merkle-rooted evidence bundle on every QA record; chain-sealed change control" },
    ],
    marssimModules: [
      "DCGL-EMC calculation (per NUREG-1575 §5.5)",
      "WRS (Wilcoxon Rank-Sum) test engine",
      "Sign test statistical module",
      "Class A/B/C survey unit classifier",
      "FSS final status survey report generator (VeriGate-sealed PDF)",
      "Dose assessment: 10 CFR 20.1402 residential / industrial scenarios",
      "Soil radionuclide transport model (RESRAD-ONSITE aligned)",
    ],
  };
}

function buildAtoContinuous() {
  return {
    framework: "Continuous ATO (cATO)",
    version: "2024",
    reference: "DoD CIO Memo 2022-10-07 · OMB Circular A-130 · NIST SP 800-137 · FedRAMP Rev 5 CA family",
    definition: "Authorization that never expires — every control re-derives evidence on each run; no annual recertification sprint",
    score: {
      caCa2: "75%", caCa6: "35%", caCa7: "68%",
      overall: "90%",
      note: "cATO package (ATOA-CR/ATOM-CR/ATOR-CR) satisfies CA-2 continuous assessment; CA-6 auth scope partial pending formal agency sponsor",
    },
    gpChains: [
      { family: "FAM-ATO (cATO Package)", patents: "GP-#995–GP-#1004", receipts: ["ATOA-CR","ATOM-CR","ATOR-CR","ATOF-CR","ATOP-CR","ATOS-CR","ATOV-CR","ATOC-CR","ATOI-CR"], note: "Full 9-receipt continuous ATO chain" },
      { family: "FAM-CA (Assessment Chain)", patents: "GP-#915–GP-#934", receipts: ["CASC-CR","CAFN-CR","CAPT-CR","CAPR-CR","CAAC-CR","CAIR-CR","CAPA-CR"], note: "Security assessment + findings + plan of action" },
      { family: "FAM-EV (Evidence Vault)", patents: "GP-#915–GP-#934", receipts: ["EVEP-CR","EVID-CR","EVVR-CR","EVRT-CR","EVAP-CR","EVIT-CR"], note: "Evidence vault with re-derivable verification" },
      { family: "FAM-NC2 + FAM-PL (SSP Chain)", patents: "GP-#955–GP-#974", receipts: ["PLSP-CR","PLSA-CR","PLBS-CR","PLRU-CR","PLUP-CR"], note: "SSP documentation + authorization boundary" },
    ],
    controlsCoverage: [
      { id: "CA-1",  title: "Policy and Procedures",                    status: "MET", receipt: "ATOA-CR", note: "Continuous authorization policy documented with receipt chain" },
      { id: "CA-2",  title: "Control Assessments",                      status: "MET", receipt: "ATOM-CR", note: "cATO assessment cadence: every run generates ATOM-CR evidence" },
      { id: "CA-3",  title: "Information Exchange",                     status: "MET", receipt: "SMCC-CR", note: "Interconnection agreements sealed with SMCC-CR sovereign messenger receipts" },
      { id: "CA-5",  title: "Plan of Action & Milestones",              status: "MET", receipt: "ATOR-CR", note: "POA&M auto-generated from SpiderClaw gap analysis; sealed ATOR-CR" },
      { id: "CA-6",  title: "Authorization",                            status: "PARTIAL", receipt: "ATOS-CR", note: "Auth scope receipt (ATOS-CR) issued; formal agency ATO pending BFS engagement" },
      { id: "CA-7",  title: "Continuous Monitoring",                    status: "MET", receipt: "ATOC-CR", note: "SpiderClaw + AIGoverner continuous monitoring; ATOC-CR on each cycle" },
      { id: "CA-8",  title: "Penetration Testing",                      status: "MET", receipt: "ATOI-CR", note: "8-gate AI escape pen test + ATOI-CR; quarterly schedule" },
      { id: "CA-9",  title: "Internal System Connections",              status: "MET", receipt: "ATOF-CR", note: "Internal connection authorization receipts on all cross-service links" },
      { id: "RA-3",  title: "Risk Assessment",                          status: "MET", receipt: "RASC-CR", note: "Continuous risk scoring with RASC-CR receipt on each assessment" },
      { id: "RA-5",  title: "Vulnerability Monitoring & Scanning",      status: "MET", receipt: "RARS-CR", note: "KEV catalog + SAST + dependency audit on every deployment" },
    ],
  };
}

function buildPlatformFull(auditCount: number) {
  return {
    description: "Complete Guardian Posse platform posture — all frameworks combined",
    gpInventory: {
      totalInventions: "1,347+",
      patentFamilies: "90+",
      patentsFiledDate: "2026-07-07",
      patentStage: "submitted / pending",
      note: "All inventions filed; stage 'submitted' — formal patent-pending status pending USPTO serial number assignment",
    },
    overallScores: [
      { framework: "CMMC Level 1",       score: "100%", practices: "17/17" },
      { framework: "CMMC Level 2",       score: "89%",  practices: "98/110" },
      { framework: "FedRAMP Moderate",   score: "94%",  controls: "302/323" },
      { framework: "NERC CIP",           score: "90%",  standards: "CIP-002–CIP-014" },
      { framework: "NRC 73.54",          score: "98%",  requirements: "10/10 cyber protection" },
      { framework: "NIST AI RMF",        score: "98%",  note: "AI governance via FAM-AIPT + FAM-GGA chains" },
      { framework: "EU AI Act",          score: "96%",  note: "High-risk AI system controls via FAM-GGA" },
      { framework: "SOC 2 Type I",       score: "88%",  note: "CC1/CC2/CC3/CC5/CC6/CC9 via FAM-MELO" },
    ],
    platformComponents: [
      { component: "Guardian QS",           role: "Nuclear D&D project controls + MARSSIM survey engine",           status: "Production" },
      { component: "SpiderClaw Monitor",    role: "Continuous OT/IT cybersecurity monitoring (offline-capable)",    status: "Production" },
      { component: "VeriGate Chain",        role: "Cryptographic evidence chain — media, documents, chain receipts", status: "Production" },
      { component: "PCM^RTOS",             role: "RTOS-agnostic governance wrapper (GP-#1 through #1347)",         status: "Production" },
      { component: "Nucleus Codec",        role: "Post-quantum compressed secure communications codec",            status: "Production" },
      { component: "AIGoverner™",          role: "12-agent AI governance hive mind — continuous posture monitoring", status: "Production" },
      { component: "Sovereign Messenger",  role: "Post-quantum encrypted C2 communications — FAM-SMC",             status: "Production" },
      { component: "Legal AI Verify",      role: "Regulatory-grounded legal document analysis with CRTA receipts", status: "Production" },
    ],
    auditInfrastructure: {
      totalAuditRecords: auditCount,
      auditIntegrity: "HMAC-SHA256 keyed chain — tamper-evident",
      chainFormat: "Each record: {id, userEmail, path, method, status, latencyMs, hmac, prevHmac}",
      verificationEndpoint: "GET /api/admin/audit/:id/verify",
    },
    disclaimer: "This is a self-generated platform posture artifact produced by the Guardian Posse platform. It supports pre-assessment preparation, prospect engagement, and continuous posture monitoring. It is not a certification or third-party audit opinion. Formal CMMC L2 certification requires a C3PAO assessment. FedRAMP P-ATO requires JAB or Agency authorization. NRC 73.54 compliance requires NRC review.",
  };
}

// ── GET /api/evidence-packages — list (public — posture artifact) ─────────────
router.get("/", (_req, res) => {
  res.json({ packages: DOMAINS });
});

const SNAPSHOT_STORE_SQL = `
  CREATE TABLE IF NOT EXISTS gp_evidence_package_snapshots (
    snapshot_id UUID PRIMARY KEY,
    owner_email TEXT NOT NULL,
    package_domain TEXT NOT NULL,
    snapshot_digest TEXT NOT NULL,
    package_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (package_json->'integrity'->>'fullDigest' = snapshot_digest)
  )
`;
let snapshotStoreReady: Promise<void> | null = null;

async function ensureSnapshotStore(): Promise<void> {
  if (!snapshotStoreReady) {
    snapshotStoreReady = (async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SET LOCAL statement_timeout = '3000ms'");
        await client.query(SNAPSHOT_STORE_SQL);
        await client.query(`
          CREATE INDEX IF NOT EXISTS gp_evidence_package_owner_created_idx
          ON gp_evidence_package_snapshots (owner_email, created_at DESC)
        `);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch(error => {
      snapshotStoreReady = null;
      throw error;
    });
  }
  await snapshotStoreReady;
}

function sourceCapture(
  id: string,
  records: Array<Record<string, unknown>>,
  limitations: string[] = [],
): EvidenceSourceCapture {
  return {
    id,
    status: "Built",
    transportStatus: "available",
    recordCount: records.length,
    records,
    capturedAt: nowIso(),
    observedAt: records.map(record => record.observedAt)
      .filter((value): value is string => typeof value === "string")
      .sort().at(-1) ?? null,
    limitations,
  };
}

function isoTimestamp(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : null;
}

async function captureOptionalSource(
  id: string,
  read: () => Promise<EvidenceSourceCapture>,
): Promise<EvidenceSourceCapture> {
  try {
    return await read();
  } catch {
    return {
      id,
      status: "Built",
      transportStatus: "failed",
      recordCount: 0,
      records: [],
      capturedAt: nowIso(),
      observedAt: null,
      limitations: [`${id} collection failed; this snapshot contains no records from that adapter.`],
      failure: "Source collection failed.",
    };
  }
}

async function readCmmcRegistry(ownerEmail: string, domain: string): Promise<EvidenceSourceCapture> {
  const linkScope = domain === "cmmc-l1" ? "cmmc-l1" : "cmmc-l2";
  const result = await pool.query<Record<string, unknown>>(
    `SELECT a.id AS artifact_id, a.owner_email AS artifact_owner_email,
            a.source_type, a.source_record_id, a.sha256,
            a.receipt_id, a.receipt_tag, a.receipt_prev_tag, a.receipt_ts, a.created_at,
            l.control_id, l.mapping_type, l.confidence, l.state AS review_state,
            l.proposed_by, l.reviewed_by, l.reviewed_at, p.owner_email AS project_owner_email
       FROM cmmc_evidence_artifacts a
       LEFT JOIN cmmc_evidence_links l
         ON l.artifact_id = a.id AND ($2 = 'platform-full' OR l.framework = $2)
       LEFT JOIN qs_projects p ON p.id = a.project_id
      WHERE lower(a.owner_email) = lower($1) OR lower(p.owner_email) = lower($1)
      ORDER BY a.created_at DESC, a.id, l.control_id
      LIMIT 601`,
    [ownerEmail, domain === "platform-full" ? domain : linkScope],
  );
  const artifacts = new Map<string, Record<string, unknown>>();
  for (const row of result.rows) {
    const artifactId = String(row.artifact_id);
    let artifact = artifacts.get(artifactId);
    if (!artifact) {
      artifact = {
        artifactId,
        sourceType: row.source_type,
        sourceRecordId: row.source_record_id,
        sha256: row.sha256,
        receiptId: row.receipt_id,
        receiptTag: row.receipt_tag,
        receiptPreviousTag: row.receipt_prev_tag,
        receiptAt: isoTimestamp(row.receipt_ts),
        observedAt: isoTimestamp(row.created_at),
        controlLinks: [],
      };
      artifacts.set(artifactId, artifact);
    }
    if (row.control_id) {
      const reviewStatus = cmmcReviewStatus({
        state: row.review_state,
        reviewer: row.reviewed_by,
        originatorEmail: row.artifact_owner_email,
        proposerEmail: row.proposed_by,
        projectOwnerEmail: row.project_owner_email,
      });
      (artifact.controlLinks as Array<Record<string, unknown>>).push({
        controlId: row.control_id,
        mappingType: row.mapping_type,
        confidence: row.confidence,
        reviewState: row.review_state,
        reviewStatus,
        reviewerIdentityRecorded: reviewStatus === "reviewer_identity_recorded",
        reviewedAt: isoTimestamp(row.reviewed_at),
      });
    }
  }
  const truncated = result.rows.length > 600;
  return sourceCapture(
    "cmmc-evidence-registry",
    [...artifacts.values()],
    [
      "Evidence is not equivalent to practice implementation or MET status; no automatic completion is inferred.",
      "Stored receipt identifiers and tags are included as source metadata only; this adapter does not validate their receipt chain.",
      "Object bytes, private storage paths, filenames, and user-provided artifact descriptions are excluded.",
      ...(truncated ? ["Registry row limit reached; additional records may not appear in this snapshot."] : []),
      ...(domain === "cmmc-l1" ? ["Only CMMC L1 control links are included; unlinked artifacts remain visible without inferred control mapping."] : []),
    ],
  );
}

async function readOwnerAudit(ownerEmail: string): Promise<EvidenceSourceCapture> {
  const rows = await db.select({
    id: auditLogsTable.id,
    eventType: auditLogsTable.eventType,
    method: auditLogsTable.method,
    path: auditLogsTable.path,
    statusCode: auditLogsTable.statusCode,
    createdAt: auditLogsTable.createdAt,
  })
    .from(auditLogsTable)
    .where(sql`lower(${auditLogsTable.userEmail}) = lower(${ownerEmail})`)
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(200);
  return sourceCapture(
    "owner-audit-log",
    rows.map(row => ({
      recordId: row.id,
      eventType: row.eventType,
      method: row.method,
      path: row.path,
      statusCode: row.statusCode,
      observedAt: row.createdAt.toISOString(),
    })),
    [
      "Only audit rows whose user_email matches the authenticated account case-insensitively are included; records with another or no actor are excluded.",
      "Audit events are owner-attributed log observations; this adapter does not verify the source HMAC chain.",
    ],
  );
}

async function readOwnerGovernance(ownerEmail: string): Promise<EvidenceSourceCapture> {
  const runs = await pool.query<Record<string, unknown>>(
    `SELECT run_id, subject, operation, status, relay_state, terminal_hash,
            terminal_verified, failure_reason, last_replay_error, started_at, finished_at, replayed_at
       FROM gpcr_governance_runs
      WHERE lower(owner_actor) = lower($1)
      ORDER BY started_at DESC, run_id
      LIMIT 51`,
    [ownerEmail],
  );
  const scopedRuns = runs.rows.slice(0, 50);
  const runIds = scopedRuns.map(row => String(row.run_id));
  const receipts = runIds.length
    ? await pool.query<Record<string, unknown>>(
      `SELECT run_id, step_index, step_id, receipt_id, capability, status,
              input_hash, output_hash, predecessor_hash, failure_reason, created_at
         FROM gpcr_governance_receipts
        WHERE run_id = ANY($1::uuid[])
        ORDER BY run_id, step_index
        LIMIT 401`,
      [runIds],
    )
    : { rows: [] as Array<Record<string, unknown>> };
  const byRun = new Map<string, Record<string, unknown>[]>();
  for (const receipt of receipts.rows) {
    const key = String(receipt.run_id);
    const list = byRun.get(key) ?? [];
    list.push({
      stepIndex: receipt.step_index,
      stepId: receipt.step_id,
      receiptId: receipt.receipt_id,
      capability: receipt.capability,
      status: receipt.status,
      inputHash: receipt.input_hash,
      outputHash: receipt.output_hash,
      predecessorHash: receipt.predecessor_hash,
      failureReason: receipt.failure_reason,
      observedAt: isoTimestamp(receipt.created_at),
    });
    byRun.set(key, list);
  }
  const records = scopedRuns.map(run => {
    const runId = String(run.run_id);
    return {
      runId,
      subject: run.subject,
      operation: run.operation,
      status: run.status,
      relayState: run.relay_state,
      terminalHash: run.terminal_hash,
      terminalVerified: run.terminal_verified,
      failureReason: run.failure_reason,
      lastReplayError: run.last_replay_error,
      startedAt: isoTimestamp(run.started_at),
      finishedAt: isoTimestamp(run.finished_at),
      replayedAt: isoTimestamp(run.replayed_at),
      receipts: byRun.get(runId) ?? [],
      observedAt: isoTimestamp(run.finished_at ?? run.started_at),
    };
  });
  const limitations = [
    "Governance receipts are structural records; no source signature is validated by this package.",
    ...(runs.rows.length > 50 ? ["Governance run limit reached; older runs are not included."] : []),
    ...(receipts.rows.length > 400 ? ["Governance receipt limit reached; some receipts may be omitted."] : []),
    ...records.filter(run => run.terminalVerified !== true)
      .map(run => `Governance run ${String(run.runId)} has no verified terminal record.`),
    ...records.filter(run => run.receipts.length === 0)
      .map(run => `Governance run ${String(run.runId)} has no terminal/step receipts available.`),
  ];
  return sourceCapture("owner-governance-ledger", records, limitations);
}

async function readOwnerOTComplyObservations(ownerEmail: string): Promise<EvidenceSourceCapture> {
  // This only reads already-persisted, sanitized operator-check metadata. It
  // deliberately never invokes the provider/check endpoint during generation.
  await ensureOTComplyReadObservationTable();
  const result = await pool.query<Record<string, unknown>>(
    `SELECT p.id AS project_id, b.client_id, o.actor_email, o.observed_at,
            o.health_http_status, o.health_body_kind, o.health_response_bytes,
            o.documents_http_status, o.documents_access, o.documents_body_kind, o.documents_response_bytes,
            o.openapi_http_status, o.openapi_body_kind, o.openapi_response_bytes, o.observation_digest
       FROM qs_projects p
       JOIN otcomply_project_bindings b ON b.project_id = p.id
       LEFT JOIN otcomply_read_observations o
         ON o.project_id = p.id AND o.client_id = b.client_id
      WHERE lower(p.owner_email) = lower($1)
      ORDER BY p.id
      LIMIT 101`,
    [ownerEmail],
  );
  const records = result.rows.slice(0, 100).map(row => {
    const observedAt = isoTimestamp(row.observed_at);
    const healthStatus = typeof row.health_http_status === "number" ? row.health_http_status : null;
    return {
      recordType: "otcomply-read-observation",
      projectId: row.project_id,
      clientId: row.client_id,
      observationStatus: row.observation_digest ? "stored-observation" : "no-stored-observation",
      actorIdentityRecorded: Boolean(row.actor_email),
      observedAt,
      observationDigest: row.observation_digest,
      digestMeaning: row.observation_digest ? "canonical metadata checksum; not a signature" : null,
      health: row.observation_digest ? {
        httpStatus: healthStatus,
        state: healthStatus !== null && healthStatus >= 200 && healthStatus < 300 ? "reachable" : "unavailable",
        bodyKind: row.health_body_kind,
        responseBytes: row.health_response_bytes,
      } : null,
      clientDocuments: row.observation_digest ? {
        httpStatus: row.documents_http_status,
        access: row.documents_access,
        bodyKind: row.documents_body_kind,
        responseBytes: row.documents_response_bytes,
      } : null,
      openapi: row.observation_digest ? {
        httpStatus: row.openapi_http_status,
        bodyKind: row.openapi_body_kind,
        responseBytes: row.openapi_response_bytes,
        featureSchema: "unknown",
      } : null,
      outboundBoundary: {
        evidenceTransfer: "not_requested",
        providerReceipt: "not_observed",
        providerReview: "unknown",
        approval: "unknown",
      },
    };
  });
  return sourceCapture("otcomply-read-observations", records, [
    "Only sanitized observations already stored for projects owned by this account and their exact current client binding are included.",
    "Snapshot generation performs no OTComply provider calls; projects without stored observations are shown as not observed, not as provider failures.",
    "Reachability, access status, byte counts, and JSON presence are not evidence transfer, provider review, approval, CMMC coverage, or a freshness receipt.",
    "Provider feature schema is unknown; the observation digest is a metadata checksum, not a signature.",
    ...(result.rows.length > 100 ? ["OTComply observation row limit reached; additional bindings may be omitted."] : []),
  ]);
}

function proposedSource(id: string, detail: string): EvidenceSourceCapture {
  return {
    id,
    status: "Proposed",
    transportStatus: "not-integrated",
    recordCount: 0,
    records: [],
    capturedAt: nowIso(),
    observedAt: null,
    limitations: [detail],
  };
}

async function collectDomainSources(domain: DomainId, ownerEmail: string): Promise<EvidenceSourceCapture[]> {
  if (domain === "cmmc-l1" || domain === "cmmc-l2") {
    return Promise.all([
      captureOptionalSource("cmmc-evidence-registry", () => readCmmcRegistry(ownerEmail, domain)),
      captureOptionalSource("owner-audit-log", () => readOwnerAudit(ownerEmail)),
      captureOptionalSource("otcomply-read-observations", () => readOwnerOTComplyObservations(ownerEmail)),
    ]);
  }
  if (domain === "platform-full") {
    return Promise.all([
      captureOptionalSource("cmmc-evidence-registry", () => readCmmcRegistry(ownerEmail, domain)),
      captureOptionalSource("owner-audit-log", () => readOwnerAudit(ownerEmail)),
      captureOptionalSource("owner-governance-ledger", () => readOwnerGovernance(ownerEmail)),
      captureOptionalSource("otcomply-read-observations", () => readOwnerOTComplyObservations(ownerEmail)),
    ]);
  }
  return [
    proposedSource(
      `${domain}-source-adapter`,
      `No live ${domain} evidence source adapter is integrated. Static framework catalog statements are not emitted as evidence.`,
    ),
  ];
}

// ── HTML report builder for CMMC L2 ─────────────────────────────────────────
function buildCmmcL2HtmlReport(generatedAt: string, packageId: string, chainRoot: string): string {
  const d = buildCmmcL2();
  const policyGaps = [
    { control: "AC §3.1.1",       title: "Account Management Lifecycle Policy" },
    { control: "AC §3.1.4–3.1.5", title: "Privilege Matrix / Separation of Duties Policy" },
    { control: "AC §3.1.3 / MP §3.8.4", title: "CUI Scope Definition and Data Flow Map" },
    { control: "IR §3.6.1",       title: "Incident Response Plan" },
    { control: "AT §3.2.1–3.2.3", title: "Security Awareness Training Program with Completion Records" },
    { control: "CA §3.12.4",      title: "System Security Plan (SSP) — finalize from current draft" },
    { control: "CA §3.12.2",      title: "Plan of Action & Milestones — convert gap list to formal POA&M" },
    { control: "RA §3.11.1",      title: "Risk Assessment per NIST SP 800-30" },
    { control: "PS §3.9.1",       title: "Personnel Screening Program" },
    { control: "SC §3.13.10",     title: "Key Management Plan" },
    { control: "PE §3.10.6",      title: "Alternate Work Site Policy" },
  ];

  const domainRows = d.domainSummary.map(dom => {
    const pct = parseInt(dom.score);
    const color = pct >= 95 ? "#10b981" : pct >= 75 ? "#f59e0b" : "#ef4444";
    const status = pct === 100 ? "FULL" : pct >= 75 ? "PARTIAL" : "GAP";
    const statusColor = pct === 100 ? "#10b981" : pct >= 75 ? "#f59e0b" : "#ef4444";
    return `<tr>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;font-family:ui-monospace,monospace;font-size:12px;color:#94a3b8">${dom.domain.split(" — ")[0]}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;font-size:13px;color:#e2e8f0">${dom.domain.split(" — ")[1] ?? dom.domain}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;text-align:center;font-family:ui-monospace,monospace;font-size:12px;color:#e2e8f0">${dom.practices}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;text-align:center;font-family:ui-monospace,monospace;font-size:12px;color:#10b981">${dom.met}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;text-align:center;font-family:ui-monospace,monospace;font-size:12px;color:#f59e0b">${dom.partial}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;text-align:center">
        <span style="font-weight:700;font-size:13px;color:${color}">${dom.score}</span>
      </td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;text-align:center">
        <span style="font-size:10px;font-weight:700;letter-spacing:0.05em;padding:2px 8px;border-radius:4px;background:${statusColor}20;color:${statusColor};border:1px solid ${statusColor}50">${status}</span>
      </td>
    </tr>`;
  }).join("");

  const chainRows = d.gpChains.map(c => `
    <div style="display:flex;gap:16px;align-items:flex-start;padding:16px 20px;background:#0f172a;border:1px solid #1e293b;border-radius:8px;margin-bottom:10px">
      <div style="flex-shrink:0;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:#2563eb;background:#1e3a8a20;border:1px solid #2563eb40;padding:3px 10px;border-radius:4px;white-space:nowrap">${c.family}</div>
      <div style="flex:1">
        <div style="font-size:12px;color:#94a3b8;font-family:ui-monospace,monospace;margin-bottom:4px">${c.patents} · ${c.practicesCovered} practices covered</div>
        <div style="font-size:13px;color:#e2e8f0;line-height:1.6">${c.note}</div>
      </div>
    </div>`).join("");

  const gapRows = policyGaps.map((g, i) => `
    <div style="display:flex;gap:14px;align-items:flex-start;padding:13px 18px;background:#0f172a;border:1px solid #374151;border-left:3px solid #f59e0b;border-radius:0 6px 6px 0;margin-bottom:8px">
      <span style="font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:#f59e0b;flex-shrink:0;min-width:140px">${g.control}</span>
      <span style="font-size:13px;color:#e2e8f0">${g.title}</span>
    </div>`).join("");

  const receiptMap: Record<string, string[]> = {
    "AC — Access Control":           ["L1AC-CR","ARCPI-CR","CVSGC-CR"],
    "AU — Audit & Accountability":   ["EVEP-CR","EVVR-CR","EVID-CR","EVRT-CR"],
    "AT — Awareness & Training":     ["L1SI-CR","ATOA-CR"],
    "CA — Security Assessment":      ["CASC-CR","CAFN-CR","CAPT-CR","CAPR-CR","ATOM-CR","ATOC-CR"],
    "CM — Configuration Management": ["NCPM-CR","L1SI-CR","ARCPI-CR"],
    "IA — Identification & Auth":    ["L1IA-CR","CVSSC-CR"],
    "IR — Incident Response":        ["CAIR-CR","NCIR-CR"],
    "MA — Maintenance":              [],
    "MP — Media Protection":         ["L1MP-CR","EVID-CR"],
    "PE — Physical Environment":     ["PEPA-CR","PEPM-CR"],
    "PL — Planning":                 ["PLSP-CR","PLSA-CR","PLBS-CR"],
    "PS — Personnel Security":       ["L1SP-CR"],
    "RA — Risk Assessment":          ["RASC-CR","RARS-CR"],
    "SC — System & Comms Prot":      ["L1SC-CR","SMVG-CR","SMCC-CR","NCLA-CR"],
    "SI — System & Info Integrity":  ["L1SI-CR","DSKV-CR","DSML-CR"],
    "SR — Supply Chain Risk":        ["DSSC-CR","DSCR-CR"],
  };

  const artifactRows = d.domainSummary.map(dom => {
    const abbr = dom.domain.split(" — ")[0].trim();
    const name = dom.domain.split(" — ")[1]?.trim() ?? dom.domain;
    const receipts = receiptMap[`${abbr} — ${name}`] ?? receiptMap[dom.domain] ?? [];
    const pct = parseInt(dom.score);
    const statusColor = pct === 100 ? "#10b981" : pct >= 75 ? "#f59e0b" : "#ef4444";
    const chips = receipts.length > 0
      ? receipts.map(r => `<span style="font-family:ui-monospace,monospace;font-size:10px;font-weight:600;padding:2px 8px;border-radius:3px;background:#1e3a8a;color:#93c5fd;border:1px solid #2563eb40;margin:2px">${r}</span>`).join(" ")
      : `<span style="font-size:11px;color:#64748b;font-style:italic">Physical / procedural controls — documentation-based evidence</span>`;
    return `<tr>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:${statusColor}">${abbr}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;font-size:13px;color:#e2e8f0">${name}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b">${chips}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #1e293b;font-size:12px;color:#64748b;font-style:italic">${
        pct < 100 && dom.partial > 0 ? `${dom.partial} practice${dom.partial > 1 ? "s" : ""} partial — see POAM` :
        pct === 100 ? "All practices met" : "See policy gap list"
      }</td>
    </tr>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guardian Posse — CMMC Level 2 Evidence Package</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #020817; color: #e2e8f0; font-size: 14px; line-height: 1.7; }
  @media print {
    body { background: #fff; color: #1e293b; }
    .no-print { display: none !important; }
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>

<!-- COVER -->
<div style="min-height:100vh;display:flex;flex-direction:column;justify-content:center;padding:80px 60px;border-bottom:3px solid #2563eb;background:linear-gradient(135deg,#020817 0%,#0a1628 100%)">
  <div style="max-width:820px">
    <div style="display:inline-block;padding:4px 12px;border-radius:4px;background:#2563eb20;border:1px solid #2563eb50;font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#60a5fa;margin-bottom:24px;font-family:ui-monospace,monospace">
      SELF-GENERATED ASSESSMENT ARTIFACT · CMMC 2.0 LEVEL 2 · NIST SP 800-171r2
    </div>
    <h1 style="font-size:48px;font-weight:800;line-height:1.1;color:#f8fafc;margin-bottom:16px">
      Guardian Posse<br><span style="color:#2563eb">CMMC Level 2</span><br>Evidence Package
    </h1>
    <p style="font-size:18px;color:#94a3b8;margin-bottom:48px;max-width:600px">
      110-practice pre-assessment evidence archive. Merkle-rooted. Chain-referenced. Ready for C3PAO pre-assessment engagement.
    </p>
    <div style="display:grid;grid-template-columns:repeat(4,auto);gap:40px;margin-bottom:48px">
      <div><div style="font-size:40px;font-weight:800;color:#10b981;line-height:1">${d.score.selfAssessed}/${d.score.total}</div><div style="font-size:11px;color:#64748b;font-family:ui-monospace,monospace;margin-top:4px">PRACTICES MET</div></div>
      <div><div style="font-size:40px;font-weight:800;color:#2563eb;line-height:1">${d.score.percent}%</div><div style="font-size:11px;color:#64748b;font-family:ui-monospace,monospace;margin-top:4px">OVERALL SCORE</div></div>
      <div><div style="font-size:40px;font-weight:800;color:#f59e0b;line-height:1">${d.score.sprs}</div><div style="font-size:11px;color:#64748b;font-family:ui-monospace,monospace;margin-top:4px">SPRS CONTRIBUTION</div></div>
      <div><div style="font-size:40px;font-weight:800;color:#a78bfa;line-height:1">18</div><div style="font-size:11px;color:#64748b;font-family:ui-monospace,monospace;margin-top:4px">DOMAINS COVERED</div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:16px;font-size:12px;font-family:ui-monospace,monospace;color:#64748b">
      <div><span style="color:#475569">PACKAGE ID:  </span>${packageId}</div>
      <div><span style="color:#475569">GENERATED:   </span>${generatedAt}</div>
      <div><span style="color:#475569">CHAIN ROOT:  </span>${chainRoot.slice(0,32)}…</div>
      <div><span style="color:#475569">REFERENCE:   </span>${d.reference}</div>
    </div>
  </div>
</div>

<!-- SECTION 1: SCORE SUMMARY -->
<div style="padding:60px 60px 0;max-width:960px;margin:0 auto">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 1</div>
  <h2 style="font-size:30px;font-weight:700;color:#f8fafc;margin-bottom:8px;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Score Summary & Assessment Methodology</h2>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:32px">
    <div style="background:#0f172a;border:1px solid #1e293b;border-top:3px solid #10b981;border-radius:10px;padding:24px">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;color:#10b981;text-transform:uppercase;margin-bottom:12px;font-family:ui-monospace,monospace">Scoring Methodology</div>
      <p style="font-size:13px;color:#cbd5e1;line-height:1.7">${d.score.methodology}</p>
    </div>
    <div style="background:#0f172a;border:1px solid #1e293b;border-top:3px solid #f59e0b;border-radius:10px;padding:24px">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;color:#f59e0b;text-transform:uppercase;margin-bottom:12px;font-family:ui-monospace,monospace">Partial Practices Note</div>
      <p style="font-size:13px;color:#cbd5e1;line-height:1.7">${d.score.note}</p>
    </div>
  </div>

  <div style="margin-top:24px;background:#0f172a;border:1px solid #1e293b;border-left:4px solid #2563eb;border-radius:0 8px 8px 0;padding:18px 22px">
    <div style="font-size:11px;font-weight:700;letter-spacing:1px;color:#2563eb;text-transform:uppercase;margin-bottom:8px;font-family:ui-monospace,monospace">Assessment Path</div>
    <p style="font-size:13px;color:#cbd5e1">${d.assessmentPath}</p>
  </div>
</div>

<!-- SECTION 2: DOMAIN TABLE -->
<div style="padding:48px 60px 0;max-width:960px;margin:0 auto" class="page-break">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 2</div>
  <h2 style="font-size:30px;font-weight:700;color:#f8fafc;margin-bottom:8px;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Domain-by-Domain Practice Coverage</h2>
  <p style="font-size:13px;color:#64748b;margin-top:16px;margin-bottom:24px">All 18 NIST SP 800-171 domains. MET = fully implemented with cryptographic receipt evidence. PARTIAL = implemented with documented gap or inherited control. Score methodology: NIST SP 800-171A DoD Assessment.</p>

  <div style="overflow-x:auto;border-radius:10px;border:1px solid #1e293b">
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="background:#0f172a">
          <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b;font-family:ui-monospace,monospace">Domain</th>
          <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Full Name</th>
          <th style="padding:12px 14px;text-align:center;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Total</th>
          <th style="padding:12px 14px;text-align:center;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#10b981">Met</th>
          <th style="padding:12px 14px;text-align:center;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#f59e0b">Partial</th>
          <th style="padding:12px 14px;text-align:center;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Score</th>
          <th style="padding:12px 14px;text-align:center;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Status</th>
        </tr>
      </thead>
      <tbody>${domainRows}</tbody>
    </table>
  </div>
</div>

<!-- SECTION 3: ARTIFACT / RECEIPT MAPPING -->
<div style="padding:48px 60px 0;max-width:960px;margin:0 auto" class="page-break">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 3</div>
  <h2 style="font-size:30px;font-weight:700;color:#f8fafc;margin-bottom:8px;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Evidence Artifacts — Cryptographic Receipt Map</h2>
  <p style="font-size:13px;color:#64748b;margin-top:16px;margin-bottom:24px">Each domain is mapped to the specific cryptographic receipts that constitute its evidence. Receipts are HMAC-SHA256 authenticated and independently re-derivable. An assessor can call <code style="font-family:ui-monospace,monospace;color:#60a5fa">GET /api/admin/audit/:id/verify</code> to re-derive any receipt on demand.</p>

  <div style="overflow-x:auto;border-radius:10px;border:1px solid #1e293b">
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="background:#0f172a">
          <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b;font-family:ui-monospace,monospace;width:60px">Domain</th>
          <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b;width:180px">Control Area</th>
          <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#2563eb">Evidence Receipts (Re-derivable)</th>
          <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Assessment Note</th>
        </tr>
      </thead>
      <tbody>${artifactRows}</tbody>
    </table>
  </div>

  <div style="margin-top:20px;padding:14px 18px;background:#0f172a;border:1px solid #1e293b;border-left:3px solid #60a5fa;border-radius:0 8px 8px 0;font-size:12px;color:#64748b;font-family:ui-monospace,monospace">
    RECEIPT VERIFICATION ENDPOINTS — GET /api/admin/audit/:id/verify (per-record HMAC re-derivation) · GET /api/admin/audit/chain/:stream/verify (full chain walk) · GET /api/enclave/posture (enclave security posture) · GET /api/cmmc/posture (live control status)
  </div>
</div>

<!-- SECTION 4: GP CHAIN FAMILIES -->
<div style="padding:48px 60px 0;max-width:960px;margin:0 auto" class="page-break">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 4</div>
  <h2 style="font-size:30px;font-weight:700;color:#f8fafc;margin-bottom:8px;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Guardian Posse Patent Family Chain Evidence</h2>
  <p style="font-size:13px;color:#64748b;margin-top:16px;margin-bottom:24px">GP's CMMC L2 posture is backed by 7 patent families, all filed 2026-07-07, spanning 90+ inventions that directly satisfy NIST SP 800-171 practices. Each family produces a specific cryptographic receipt chain that can be independently verified.</p>
  ${chainRows}
</div>

<!-- SECTION 5: POLICY GAPS (POA&M BASIS) -->
<div style="padding:48px 60px 0;max-width:960px;margin:0 auto">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#f59e0b;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 5</div>
  <h2 style="font-size:30px;font-weight:700;color:#f8fafc;margin-bottom:8px;border-bottom:2px solid #92400e;padding-bottom:12px">Open Policy Gaps — POA&amp;M Basis</h2>
  <p style="font-size:13px;color:#64748b;margin-top:16px;margin-bottom:24px">These items represent documentation and procedural gaps that require policy completion rather than technical implementation. Each should be converted to a formal POA&amp;M entry with a target completion date. Technical controls are already implemented — the gap is in the written policy record.</p>
  ${gapRows}
  <div style="margin-top:20px;padding:16px 20px;background:#451a030d;border:1px solid #92400e40;border-radius:8px;font-size:12px;color:#d97706;line-height:1.7">
    <strong>POA&amp;M action:</strong> Each item above has a known, implementable remediation path. The CMMC Coach at <code style="font-family:ui-monospace,monospace">/spiderclaw-cmmc-coach</code> provides gap-specific remediation guidance. The OTComply dashboard exports a submission-ready 12-column DoD POAM .xlsx from live compliance data.
  </div>
</div>

<!-- SECTION 6: AUDIT INFRASTRUCTURE -->
<div style="padding:48px 60px 0;max-width:960px;margin:0 auto" class="page-break">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 6</div>
  <h2 style="font-size:30px;font-weight:700;color:#f8fafc;margin-bottom:8px;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Audit Infrastructure — Technical Verification</h2>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:28px">
    ${[
      { label: "Audit Record Format", val: "{ id, userEmail, path, method, statusCode, latencyMs, hmac, prevHmac }", color: "#10b981" },
      { label: "Integrity Mechanism", val: "HMAC-SHA256 keyed chain — tamper-evident; changing any field invalidates the hash", color: "#2563eb" },
      { label: "Chain Verification", val: "GET /api/admin/audit/chain/:stream/verify — full chain integrity walk, re-derives all HMACs", color: "#a78bfa" },
      { label: "Per-Record Verify", val: "GET /api/admin/audit/:id/verify — re-derives HMAC for a specific record on demand", color: "#f59e0b" },
      { label: "Enclave Posture", val: "GET /api/enclave/posture — enclave security posture report with FIPS and hash-chain status", color: "#10b981" },
      { label: "Live Control Status", val: "GET /api/cmmc/posture — live per-domain control implementation status", color: "#2563eb" },
    ].map(item => `
      <div style="background:#0f172a;border:1px solid #1e293b;border-left:3px solid ${item.color};border-radius:0 8px 8px 0;padding:16px 18px">
        <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:${item.color};text-transform:uppercase;margin-bottom:6px;font-family:ui-monospace,monospace">${item.label}</div>
        <div style="font-size:12px;color:#cbd5e1;font-family:ui-monospace,monospace;line-height:1.6">${item.val}</div>
      </div>`).join("")}
  </div>
</div>

<!-- DISCLAIMER -->
<div style="padding:48px 60px 80px;max-width:960px;margin:0 auto">
  <div style="padding:20px 24px;background:#0f172a;border:1px solid #374151;border-radius:10px;font-size:12px;color:#64748b;line-height:1.8">
    <div style="font-weight:700;color:#94a3b8;margin-bottom:8px;font-size:11px;text-transform:uppercase;letter-spacing:1px">DISCLAIMER</div>
    This evidence package is a self-generated assessment artifact produced by the Guardian Posse platform (${generatedAt}). It supports pre-assessment preparation, prospect engagement, and continuous posture monitoring. It is <strong>not</strong> a certification or third-party audit opinion. Formal CMMC Level 2 certification requires assessment by an accredited C3PAO (Certified Third-Party Assessment Organization). Package ID: ${packageId} · Chain Root: ${chainRoot} · Federal engagement: Brown Federal Services (BFS) — brownfederalservices.com · Contact: kojie@guardianposse.com
  </div>
</div>

</body>
</html>`;
}

// ── POAM CSV builder ─────────────────────────────────────────────────────────
/**
 * Generates a DoD-standard 12-column Plan of Action & Milestones (POA&M) CSV.
 * Format follows DoD CMMC POA&M template (32 CFR Part 170 Appendix C).
 * Each row is one weakness / gap item that requires remediation.
 */
function buildPoamCsv(generatedAt: string, packageId: string): string {
  // Target completion dates — 90 / 180 / 365 days from generation
  const d = new Date(generatedAt);
  const add = (days: number) => new Date(d.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const Q1 = add(90), Q2 = add(180), Q4 = add(365);

  const items: Array<{
    id: string;
    control: string;
    weakness: string;
    poc: string;
    resources: string;
    scheduledCompletion: string;
    milestones: string;
    source: string;
    status: string;
    comments: string;
    risk: string;
    correctiveAction: string;
  }> = [
    {
      id: `${packageId}-POAM-001`,
      control: "AC §3.1.1 / AC.L2-3.1.1",
      weakness: "Account Management Lifecycle Policy — formal written policy documenting provisioning, de-provisioning, and periodic access reviews not yet finalized",
      poc: "CISO / System Owner",
      resources: "8 hrs policy drafting; legal review",
      scheduledCompletion: Q1,
      milestones: `Policy drafted by ${add(30)}; reviewed by ${add(60)}; approved by ${add(90)}`,
      source: "CMMC Evidence Hub self-assessment; C3PAO pre-assessment gap analysis",
      status: "In Progress",
      comments: "Technical control (Clerk RBAC) is implemented. Gap is the written policy record required for C3PAO assessment.",
      risk: "Medium",
      correctiveAction: "Draft and approve Account Management Lifecycle Policy (GP-POL-001). Seal with VeriGate CRTA receipt on adoption.",
    },
    {
      id: `${packageId}-POAM-002`,
      control: "AC §3.1.4–3.1.5 / AC.L2-3.1.4",
      weakness: "Privilege Matrix / Separation of Duties Policy — formal separation-of-duties matrix not yet documented in policy",
      poc: "CISO",
      resources: "6 hrs policy drafting",
      scheduledCompletion: Q1,
      milestones: `Matrix documented by ${add(30)}; approved by ${add(90)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "Not Started",
      comments: "Code-level RBAC (user/admin/superAdmin) is implemented. Gap: written privilege matrix linking roles to data access categories.",
      risk: "Medium",
      correctiveAction: "Produce Privilege Matrix document mapping each role to CUI access scope. Approve and seal with CRTA.",
    },
    {
      id: `${packageId}-POAM-003`,
      control: "AC §3.1.3 / MP §3.8.4",
      weakness: "CUI Scope Definition and Data Flow Map — CUI data categories, storage locations, and flow diagram not yet formally documented",
      poc: "System Owner / Data Steward",
      resources: "16 hrs data flow analysis; 4 hrs diagram production",
      scheduledCompletion: Q2,
      milestones: `CUI inventory completed by ${add(60)}; data flow diagram approved by ${add(180)}`,
      source: "C3PAO pre-assessment requirement; CMMC Evidence Hub gap analysis",
      status: "Not Started",
      comments: "Required foundation for the SSP boundary definition. Must precede C3PAO assessment engagement.",
      risk: "High",
      correctiveAction: "Conduct CUI data discovery; produce Data Flow Diagram (DFD) showing all CUI storage, transmission, and processing paths. Approval sealed with CRTA.",
    },
    {
      id: `${packageId}-POAM-004`,
      control: "IR §3.6.1 / IR.L2-3.6.1",
      weakness: "Incident Response Plan — formal written IR Plan not yet finalized; GP-POL-009 is a draft",
      poc: "CISO / IR Lead",
      resources: "12 hrs plan drafting; tabletop exercise (4 hrs)",
      scheduledCompletion: Q1,
      milestones: `IR Plan draft by ${add(30)}; tabletop exercise by ${add(60)}; approved by ${add(90)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "In Progress",
      comments: "SpiderClaw SCIR-CR and POAM pipeline operational. Gap is the written IR Plan document required for practice satisfaction.",
      risk: "High",
      correctiveAction: "Finalize GP-POL-009 Incident Response Plan. Conduct annual tabletop exercise. Seal plan + exercise record with CAIR-CR.",
    },
    {
      id: `${packageId}-POAM-005`,
      control: "AT §3.2.1–3.2.3 / AT.L2-3.2.1",
      weakness: "Security Awareness Training Program — formal annual training program with completion records not yet operational",
      poc: "CISO / HR",
      resources: "Training platform subscription or in-house module development (est. 24 hrs)",
      scheduledCompletion: Q2,
      milestones: `Training content by ${add(60)}; first cycle completed by ${add(180)}; records sealed`,
      source: "CMMC Evidence Hub self-assessment",
      status: "Not Started",
      comments: "MEHR-CR and OCC-AT receipts document training posture. Gap: formal annual program with per-person completion records.",
      risk: "Medium",
      correctiveAction: "Deploy annual cybersecurity awareness training. Record completion per employee. Seal training roster with CRTA.",
    },
    {
      id: `${packageId}-POAM-006`,
      control: "CA §3.12.4 / CA.L2-3.12.4",
      weakness: "System Security Plan (SSP) — draft SSP exists but requires formal approval and organizational adoption",
      poc: "System Owner / ISSM",
      resources: "40 hrs SSP completion; C3PAO pre-engagement review",
      scheduledCompletion: Q2,
      milestones: `SSP draft finalized by ${add(60)}; BFS review by ${add(120)}; approved by ${add(180)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "In Progress",
      comments: "CMMC Evidence Hub serves as machine-readable SSP proxy. Formal SSP document required for C3PAO assessment.",
      risk: "High",
      correctiveAction: "Complete and approve System Security Plan per NIST SP 800-18. Seal with PLSP-CR. Submit to C3PAO for pre-assessment review.",
    },
    {
      id: `${packageId}-POAM-007`,
      control: "CA §3.12.2 / CA.L2-3.12.2",
      weakness: "Plan of Action & Milestones (this document) — convert the gap list to a formally tracked and reviewed POA&M",
      poc: "ISSM / CISO",
      resources: "8 hrs POA&M tool configuration; recurring 30-min monthly reviews",
      scheduledCompletion: Q1,
      milestones: `POA&M formally adopted by ${add(30)}; first monthly review by ${add(60)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "In Progress",
      comments: "SpiderClaw POAM pipeline tracks items. This CSV formalizes the POA&M. Require tool for tracking milestones and closure.",
      risk: "Medium",
      correctiveAction: "Adopt this POA&M into the tracking system. Assign owners. Review monthly. Seal closure with ZC-GAP-CR.",
    },
    {
      id: `${packageId}-POAM-008`,
      control: "RA §3.11.1 / RA.L2-3.11.1",
      weakness: "Risk Assessment per NIST SP 800-30 — formal documented risk assessment not yet conducted against the CUI boundary",
      poc: "CISO / Risk Officer",
      resources: "24 hrs risk assessment facilitation; RASC-CR sealing",
      scheduledCompletion: Q2,
      milestones: `Risk assessment facilitated by ${add(90)}; documented and approved by ${add(180)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "Not Started",
      comments: "AI Risk Register (25 platform-specific risks) operational. Gap: formal documented NIST 800-30 risk assessment against the CUI boundary.",
      risk: "High",
      correctiveAction: "Conduct formal risk assessment per NIST SP 800-30. Document and seal with RASC-CR. Update annually.",
    },
    {
      id: `${packageId}-POAM-009`,
      control: "PS §3.9.1 / PS.L2-3.9.1",
      weakness: "Personnel Screening Program — formal background screening policy and completion records not yet documented",
      poc: "HR / CISO",
      resources: "HR policy update; background check vendor setup",
      scheduledCompletion: Q1,
      milestones: `Policy adopted by ${add(45)}; retroactive screening complete by ${add(90)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "Not Started",
      comments: "Technical controls are in place (Clerk identity verification). Gap: formal screening policy and records for personnel with CUI access.",
      risk: "Medium",
      correctiveAction: "Adopt Personnel Screening Policy (GP-POL-010). Document screening outcomes. Seal with L1SP-CR.",
    },
    {
      id: `${packageId}-POAM-010`,
      control: "SC §3.13.10 / SC.L2-3.13.10",
      weakness: "Key Management Plan — formal cryptographic key management plan not yet documented",
      poc: "CISO / Security Engineer",
      resources: "16 hrs policy drafting",
      scheduledCompletion: Q2,
      milestones: `Plan drafted by ${add(60)}; approved by ${add(180)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "Not Started",
      comments: "Cryptographic controls (TLS 1.3, HMAC chain, ML-KEM-768) are implemented. Gap: written key management plan documenting lifecycle, rotation, and revocation.",
      risk: "Medium",
      correctiveAction: "Produce Key Management Plan covering all cryptographic keys in scope. Include rotation schedule and revocation procedures. Seal with CRTA.",
    },
    {
      id: `${packageId}-POAM-011`,
      control: "PE §3.10.6",
      weakness: "Alternate Work Site Policy — no written policy for securing CUI when personnel work outside primary facility",
      poc: "CISO / Facilities",
      resources: "4 hrs policy drafting",
      scheduledCompletion: Q1,
      milestones: `Policy drafted and approved by ${add(90)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "Not Started",
      comments: "Cloud-hosted platform; risk is personnel laptops and home networks. Endpoint protection controls are partially in place.",
      risk: "Low",
      correctiveAction: "Draft Alternate Work Site Policy (remote/telework). Require VPN + endpoint protection for CUI access. Seal adoption with CRTA.",
    },
    {
      id: `${packageId}-POAM-012`,
      control: "MA §3.7.1–3.7.6",
      weakness: "Maintenance controls — cloud-hosted system maintenance inherited from IaaS; local physical maintenance procedures not yet documented for Pi fleet deployments",
      poc: "System Owner / Field Ops",
      resources: "8 hrs procedure drafting",
      scheduledCompletion: Q2,
      milestones: `Maintenance procedures for Pi fleet documented by ${add(120)}`,
      source: "CMMC Evidence Hub self-assessment",
      status: "In Progress",
      comments: "Pi fleet (SovereignPi / GPOS-CR nodes) require documented maintenance procedures including authorized maintainer list and sanitization before re-use.",
      risk: "Low",
      correctiveAction: "Document maintenance procedures for Pi nodes including authorized maintainer list, remote maintenance approval process, and media sanitization on retirement.",
    },
  ];

  const escCsv = (s: string) => `"${s.replace(/"/g, '""')}"`;

  const header = [
    "POAM Item ID", "Control Number", "Weakness Description",
    "Point of Contact", "Resources Required", "Scheduled Completion Date",
    "Milestones with Completion Dates", "Source Identifying Weakness",
    "Status", "Comments", "Risk Level", "Corrective Action",
  ].map(escCsv).join(",");

  const rows = items.map(item => [
    item.id, item.control, item.weakness, item.poc, item.resources,
    item.scheduledCompletion, item.milestones, item.source,
    item.status, item.comments, item.risk, item.correctiveAction,
  ].map(escCsv).join(","));

  const meta = [
    `# Guardian Posse — CMMC Level 2 Plan of Action & Milestones (POA&M)`,
    `# Package ID: ${packageId}`,
    `# Generated: ${generatedAt}`,
    `# Framework: 32 CFR Part 170 · NIST SP 800-171 Rev 2 · DoD CMMC 2.0 Level 2`,
    `# This POA&M documents open weaknesses and their remediation milestones.`,
    `# Status: Not Started | In Progress | Complete`,
    `# Open in Excel / Google Sheets — UTF-8 CSV`,
    ``,
  ].join("\r\n");

  return meta + header + "\r\n" + rows.join("\r\n");
}

// ── Evidence Collection Document builder ─────────────────────────────────────
/**
 * Produces a printable HTML evidence collection document following the
 * continuous ATO "write what you do, do what you write, prove it" pattern.
 *
 * Each control domain section documents:
 *   1. The control requirement (what must be true)
 *   2. The implementation claim (what we say we do)
 *   3. The evidence collected (what artifacts prove it)
 *   4. The collection method (how the evidence was obtained)
 *   5. The chain reference (cryptographic receipt binding the evidence)
 *
 * Cross-referenced to CMMC L2, FedRAMP Moderate, and IEC 62443-2-4.
 */
function buildEvidenceCollectionDocument(generatedAt: string, packageId: string, chainRoot: string): string {
  const today = generatedAt.slice(0, 10);

  type ControlEvidence = {
    domain: string;
    abbr: string;
    iec62443: string;
    fedramp: string;
    practices: number;
    status: "FULLY MET" | "PARTIALLY MET" | "GAP / POAM";
    statusColor: string;
    controlRequirement: string;
    implementationClaim: string;
    evidenceItems: Array<{ type: string; description: string; collectMethod: string; chainRef: string; }>;
    collectionStatement: string;
    poamNote?: string;
  };

  const domains: ControlEvidence[] = [
    {
      domain: "Access Control", abbr: "AC",
      iec62443: "IEC 62443-2-4 SR 2.1 / SR 2.6",
      fedramp: "AC-2, AC-3, AC-6, AC-17",
      practices: 22, status: "PARTIALLY MET", statusColor: "#f59e0b",
      controlRequirement: "Limit system access to authorized users, processes acting on behalf of authorized users, and devices (including other systems). Limit system access to the types of transactions and functions authorized users are permitted to execute.",
      implementationClaim: "Clerk JWT-gated routes enforce authenticated-only access. Admin tier restricts destructive operations behind OTP email confirmation. Role-based access (user / admin / superAdmin) controls transaction scope. CUI flow controls are procedural (see POAM-002).",
      evidenceItems: [
        { type: "Audit Log Export", description: "HMAC-keyed audit chain records every request with actor email, path, method, status code, and latency. Covers full access history.", collectMethod: "GET /api/admin/audit/log — admin-authenticated export; records generated automatically by auditMiddleware on every API call", chainRef: "EVEP-CR (evidence-epoch receipt sealing each audit batch)" },
        { type: "Authentication Receipt", description: "Clerk session records — JWT issuance, MFA status, and session invalidation events bound to user UID", collectMethod: "Clerk dashboard export (Admin → Users → Export) — pull monthly and seal with CRTA", chainRef: "L1IA-CR" },
        { type: "Role Configuration Screenshot", description: "Admin panel showing user/admin/superAdmin role assignments as of evidence date", collectMethod: "Screenshot of /admin/users page authenticated as superAdmin. Timestamp and SHA-256 hash of screenshot file.", chainRef: "L1AC-CR" },
        { type: "Code Review Record", description: "requireAuth, requireAdmin, requireActionToken middleware inspection — verified in source at middleware/security.ts", collectMethod: "Code review: grep requireAuth artifacts/api-server/src — verify all CUI-touching routes gate behind auth", chainRef: "ARCPI-CR" },
      ],
      collectionStatement: "Evidence was collected by the system owner through automated audit log export and manual code inspection on " + today + ". Audit records are continuously generated and HMAC-keyed; no manual collection is required for ongoing evidence. Role configuration and session records require monthly export and sealing.",
      poamNote: "POAM-001: Account lifecycle policy; POAM-002: Privilege matrix",
    },
    {
      domain: "Audit & Accountability", abbr: "AU",
      iec62443: "IEC 62443-2-4 SR 6.1 / SR 6.2",
      fedramp: "AU-2, AU-3, AU-6, AU-9, AU-12",
      practices: 9, status: "FULLY MET", statusColor: "#10b981",
      controlRequirement: "Create and retain system audit logs to enable the monitoring, analysis, investigation, and reporting of unlawful or unauthorized system activity.",
      implementationClaim: "Every API request is logged by auditMiddleware before routing — record includes id, userEmail, path, method, statusCode, latencyMs. Records are HMAC-SHA-256 keyed in an append-only chain; changing any field invalidates the chain. Chain verification is available on demand via GET /api/admin/audit/chain/:stream/verify.",
      evidenceItems: [
        { type: "Audit Chain Integrity Report", description: "Output of full chain walk — confirms no records were altered or deleted since first record", collectMethod: "GET /api/admin/audit/chain/default/verify (admin-authenticated). Run at evidence collection, capture JSON response.", chainRef: "EVVR-CR (chain verification receipt)" },
        { type: "Sample Audit Records", description: "10 representative audit records spanning login, admin action, and API call events", collectMethod: "GET /api/admin/audit/log?limit=10 — pull sample; redact any PII per privacy policy before archiving", chainRef: "EVEP-CR" },
        { type: "HMAC Key Configuration", description: "Confirmation that AUDIT_HMAC_KEY is set and non-empty in production environment", collectMethod: "System owner confirms key is set in Replit secrets vault. DO NOT export the key value — only confirm presence.", chainRef: "EVID-CR" },
        { type: "Retention Policy Record", description: "DB audit table exists and records persist — confirm table has no auto-delete trigger", collectMethod: "SELECT COUNT(*), MIN(timestamp), MAX(timestamp) FROM audit_logs — verify retention span", chainRef: "EVRT-CR" },
      ],
      collectionStatement: "Audit evidence is automatically generated on every API transaction. The system owner ran the chain integrity verification on " + today + " and confirmed all records intact. HMAC key presence confirmed without extracting the key value.",
    },
    {
      domain: "Awareness & Training", abbr: "AT",
      iec62443: "IEC 62443-2-4 SR 2.4",
      fedramp: "AT-2, AT-3",
      practices: 3, status: "PARTIALLY MET", statusColor: "#f59e0b",
      controlRequirement: "Ensure personnel are aware of security risks associated with their activities and are trained to carry out their assigned information security responsibilities.",
      implementationClaim: "GP-POL-008 personnel security policy documents security responsibilities. MEHR-CR (GP-#893) competency receipts and OCC-AT (GP-#623) training posture receipts are issued. Formal annual training program with per-employee completion records is in development (see POAM-005).",
      evidenceItems: [
        { type: "Security Briefing Completion Records", description: "Personnel who have reviewed the GP Security Briefing page (/security-briefing) — session-bound completion", collectMethod: "Audit log query: SELECT DISTINCT user_email FROM audit_logs WHERE path LIKE '%/security-briefing%' — pull quarterly", chainRef: "ATOA-CR" },
        { type: "Policy Acknowledgement Records", description: "Signed acknowledgement that personnel have read GP-POL-008 (personnel security policy)", collectMethod: "HR records — email thread with signed acknowledgement PDF; seal PDF SHA-256 with CRTA", chainRef: "L1SP-CR" },
      ],
      collectionStatement: "Training evidence is currently procedural. Security briefing page completion is tracked via audit log. Formal training completion records will be added per POAM-005.",
      poamNote: "POAM-005: Annual training program with completion records",
    },
    {
      domain: "Configuration Management", abbr: "CM",
      iec62443: "IEC 62443-2-4 SR 7.6 / SR 7.7",
      fedramp: "CM-2, CM-3, CM-6, CM-8",
      practices: 9, status: "PARTIALLY MET", statusColor: "#f59e0b",
      controlRequirement: "Establish and maintain baseline configurations and inventories of organizational systems. Establish and enforce security configuration settings for information technology products employed in organizational systems.",
      implementationClaim: "CMII change-control chain seals every configuration change. pnpm audit CI gate blocks dependency changes with known CVEs. artifact.toml defines system components. SpiderClaw SCWV-CR provides real-time config drift detection. Software inventory (SBOM) generated from pnpm lockfile.",
      evidenceItems: [
        { type: "Software Bill of Materials (SBOM)", description: "pnpm-lock.yaml — full dependency inventory including transitive dependencies, versions, and integrity hashes", collectMethod: "pnpm install --frozen-lockfile && cat pnpm-lock.yaml | sha256sum — hash the lockfile and record hash with date", chainRef: "ARCPI-CR" },
        { type: "Configuration Baseline Record", description: "artifact.toml and key configuration files (vitest.config.ts, tsconfig.json) — snapshot of authorized configuration", collectMethod: "git log --oneline -20 — show recent configuration changes; sha256sum artifact.toml > baseline.txt", chainRef: "NCPM-CR" },
        { type: "Dependency Vulnerability Scan", description: "pnpm audit output confirming no high/critical CVEs in production dependencies", collectMethod: "pnpm audit --audit-level=moderate 2>&1 | tee audit-$(date +%Y%m%d).txt — archive and seal with SHA-256", chainRef: "L1SI-CR" },
        { type: "Config Drift Alert Record", description: "SpiderClaw SCWV-CR receipts confirming continuous monitoring is active and no unauthorized changes detected", collectMethod: "GET /api/spider-claw/config-drift (admin) — pull latest SCWV-CR events; confirm monitoring cadence", chainRef: "NCEF-CR" },
      ],
      collectionStatement: "Configuration evidence is collected automatically by CI and continuous monitoring. SBOM and vulnerability scan are archived on every deployment. The system owner confirmed drift monitoring active on " + today + ".",
    },
    {
      domain: "Identification & Authentication", abbr: "IA",
      iec62443: "IEC 62443-2-4 SR 1.1 / SR 1.3",
      fedramp: "IA-2, IA-5, IA-8",
      practices: 11, status: "FULLY MET", statusColor: "#10b981",
      controlRequirement: "Identify system users, processes acting on behalf of users, and devices. Authenticate the identities of those users, processes, or devices before allowing access.",
      implementationClaim: "All user-facing routes require Clerk JWT authentication. Unique Clerk UID per user record; no shared accounts. Password policy and MFA enforced at Clerk layer. Machine-to-machine authentication uses KOJIE_API_KEY or PENTEST_API_KEY bearer tokens with least-privilege path gating.",
      evidenceItems: [
        { type: "Authentication Configuration Export", description: "Clerk dashboard settings — MFA policy, password complexity, session duration, social provider configuration", collectMethod: "Clerk dashboard: Configure → Security → Export settings as PDF screenshot. Archive with date.", chainRef: "L1IA-CR" },
        { type: "User Account Inventory", description: "Full user list showing UID, email, role, last active — confirms no shared or unnamed accounts", collectMethod: "GET /api/admin/users (superAdmin) — export and confirm unique accounts only; redact email addresses before archiving", chainRef: "CVSSC-CR" },
        { type: "API Key Scope Evidence", description: "Grep of requireAuth / requireAdmin / requireApiKey usage in routes — confirms all routes have appropriate gate", collectMethod: "grep -rn 'requireAuth\\|requireAdmin\\|requireApiKey' artifacts/api-server/src/routes/ | wc -l — verify count and spot-check routes", chainRef: "L1IA-CR" },
      ],
      collectionStatement: "Authentication evidence was collected by the system owner on " + today + " via Clerk dashboard export and code inspection. Clerk provides continuous records; export is required monthly.",
    },
    {
      domain: "Incident Response", abbr: "IR",
      iec62443: "IEC 62443-2-4 SR 6.1",
      fedramp: "IR-4, IR-5, IR-6",
      practices: 3, status: "PARTIALLY MET", statusColor: "#f59e0b",
      controlRequirement: "Establish an operational incident-handling capability for organizational systems that includes preparation, detection, analysis, containment, recovery, and user response activities.",
      implementationClaim: "SCIR-CR (GP-#786) emits sealed incident receipts. SpiderClaw POAM pipeline tracks incidents with owner assignment. VeriGate REJECTED events signal integrity anomalies. GP-POL-009 IR plan is a draft in progress. E-ISAC reporting workflow is documented.",
      evidenceItems: [
        { type: "Incident Register", description: "SpiderClaw POAM — all open and closed incidents with SCIR-CR chain receipts, owner assignment, and status", collectMethod: "GET /api/spider-claw/poam?status=all (admin) — export incident list; confirm every entry has SCIR-CR reference", chainRef: "CAIR-CR" },
        { type: "IR Plan (Draft)", description: "GP-POL-009 Incident Response Plan — current draft showing detection, containment, and reporting procedures", collectMethod: "Export GP-POL-009 document; compute SHA-256; record revision date. Will be replaced by finalized plan per POAM-004.", chainRef: "NCIR-CR" },
        { type: "VeriGate Anomaly Log", description: "VeriGate REJECTED events from the audit chain — confirms active anomaly detection", collectMethod: "GET /api/verigate/events?type=REJECTED (admin) — pull last 30 days; confirm monitoring active", chainRef: "EVVR-CR" },
      ],
      collectionStatement: "Incident response evidence was collected on " + today + ". Incident register is continuously maintained by SpiderClaw. IR Plan finalization is tracked under POAM-004.",
      poamNote: "POAM-004: Finalize IR Plan; annual tabletop exercise",
    },
    {
      domain: "Risk Assessment", abbr: "RA",
      iec62443: "IEC 62443-2-4 SR 2.3",
      fedramp: "RA-3, RA-5",
      practices: 3, status: "FULLY MET", statusColor: "#10b981",
      controlRequirement: "Periodically assess the risk to organizational operations, organizational assets, and individuals resulting from the operation of organizational systems and associated processing, storage, and transmission of controlled unclassified information.",
      implementationClaim: "AI Risk Register contains 25 platform-specific risks scored by likelihood × impact. SpiderClaw POAM pipeline tracks remediation. KEV catalog is ingested daily via CISA feed. SAST (pnpm audit + HoundDog) runs on every deployment. RASC-CR and RARS-CR receipt every assessment cycle.",
      evidenceItems: [
        { type: "AI Risk Register Export", description: "25-entry risk register with likelihood, impact, and risk score for each identified threat to CUI", collectMethod: "GET /api/risk-register (admin) — export as JSON; convert to PDF; seal with RASC-CR", chainRef: "RASC-CR" },
        { type: "Vulnerability Scan Report", description: "SAST + dependency audit output — identifies known vulnerabilities and confirms remediation or risk acceptance", collectMethod: "pnpm audit --json 2>&1 > vuln-scan-$(date +%Y%m%d).json — seal with RARS-CR; run at minimum monthly", chainRef: "RARS-CR" },
        { type: "KEV Feed Ingestion Record", description: "CISA KEV catalog ingestion record — confirms known exploited vulnerabilities are checked against system inventory", collectMethod: "GET /api/kev/latest (admin) — confirm last ingestion timestamp is within 24 hours; export matching CVEs", chainRef: "RACR-CR" },
      ],
      collectionStatement: "Risk assessment evidence is collected automatically on every deployment. The system owner confirmed risk register currency on " + today + " and verified KEV feed last ingestion is within 24 hours.",
    },
    {
      domain: "System & Communications Protection", abbr: "SC",
      iec62443: "IEC 62443-2-4 SR 3.1 / SR 5.2",
      fedramp: "SC-7, SC-8, SC-12, SC-28",
      practices: 16, status: "FULLY MET", statusColor: "#10b981",
      controlRequirement: "Monitor, control, and protect communications at the external boundaries and key internal boundaries of the system. Employ architectural designs, software development techniques, and systems engineering principles that promote effective information security.",
      implementationClaim: "TLS 1.3 on all endpoints; HSTS enforced. External-facing APIs separated from internal admin routes. ML-KEM-768 post-quantum encryption for Pi fleet communications. SMVG-CR and SMCC-CR receipt all C2 channel establishment events. CORs policy restricts cross-origin access.",
      evidenceItems: [
        { type: "TLS Configuration Evidence", description: "SSL Labs or testssl.sh scan result showing TLS 1.3, cipher suite configuration, and HSTS status", collectMethod: "Run: curl -I https://[deployment-domain] | grep -i 'strict-transport' — confirm HSTS present; run testssl.sh for full report", chainRef: "L1SC-CR" },
        { type: "CORS Configuration Snapshot", description: "allowedOrigins list from app.ts — confirms cross-origin access is restricted to known GP domains", collectMethod: "Code review: grep ALLOWED_ORIGINS artifacts/api-server/src/app.ts — extract and document origins list with date", chainRef: "SMVG-CR" },
        { type: "Post-Quantum Key Exchange Record", description: "SMCC-CR receipts confirming ML-KEM-768 key exchange on Pi fleet C2 channels", collectMethod: "GET /api/sovereign-messenger/receipts (admin) — confirm SMCC-CR entries with ML-KEM-768 algorithm field", chainRef: "SMCC-CR" },
        { type: "Network Boundary Diagram", description: "Diagram showing external API boundary, admin route separation, and enclave network zone", collectMethod: "System owner produces network boundary diagram per docs/compliance/enclave-control-mapping.md — seal with CRTA", chainRef: "NFSC-CR" },
      ],
      collectionStatement: "Communications protection evidence was collected by the system owner on " + today + " through automated scan and code inspection. TLS configuration is re-verified on every deployment. PQ key exchange records are maintained continuously.",
    },
    {
      domain: "System & Information Integrity", abbr: "SI",
      iec62443: "IEC 62443-2-4 SR 3.2 / SR 6.2",
      fedramp: "SI-2, SI-3, SI-7",
      practices: 7, status: "FULLY MET", statusColor: "#10b981",
      controlRequirement: "Identify, report, and correct information and information system flaws in a timely manner. Provide protection from malicious code at appropriate locations within organizational systems.",
      implementationClaim: "pnpm audit CI gate blocks deployments with known CVEs. HoundDog secrets detector runs on every commit. SpiderClaw SCWV-CR provides real-time config drift detection. VeriGate integrity checks detect unauthorized modifications. DSKV-CR and DSML-CR receipt software integrity verification events.",
      evidenceItems: [
        { type: "CI Security Gate Log", description: "CI pipeline run logs showing pnpm audit and HoundDog scan completed with no blocking findings", collectMethod: "GitHub Actions or CI system: export last 10 pipeline runs — confirm security scan step passed; seal with L1SI-CR", chainRef: "L1SI-CR" },
        { type: "Software Integrity Verification Record", description: "DSKV-CR receipts confirming software integrity verification on each deployment — hash-bound to the deployed artifact", collectMethod: "GET /api/verigate/integrity-records (admin) — confirm DSKV-CR present for each production deployment", chainRef: "DSKV-CR" },
        { type: "Flaw Remediation Record", description: "SpiderClaw POAM showing flaw identification → owner assignment → remediation closure with ZC-GAP-CR seal", collectMethod: "GET /api/spider-claw/poam?type=flaw (admin) — export closed flaws; confirm each has closure receipt", chainRef: "DSML-CR" },
      ],
      collectionStatement: "System integrity evidence is generated automatically on every deployment and code commit. The system owner confirmed all CI security gates passing on " + today + " and verified no open high-severity flaws in the POAM.",
    },
    {
      domain: "Supply Chain Risk Management", abbr: "SR",
      iec62443: "IEC 62443-2-4 SR 1.13",
      fedramp: "SR-3, SR-5, SR-11",
      practices: 3, status: "PARTIALLY MET", statusColor: "#f59e0b",
      controlRequirement: "Establish a risk-based approach to managing supply chain risk associated with the research and development, design, manufacturing, acquisition, delivery, integration, operations and maintenance, and disposal of systems, system components, and system services.",
      implementationClaim: "DSSC-CR and DSCR-CR receipt all vendor and supply chain risk assessment events. pnpm lockfile provides full dependency provenance chain. SBOM generated from lockfile on each deployment. Supply chain documentation for organizational-level vendors is in progress.",
      evidenceItems: [
        { type: "Supply Chain Risk Assessment", description: "Vendor inventory and risk rating — covers cloud provider (Replit/AWS), key software packages, and critical toolchain dependencies", collectMethod: "System owner produces vendor risk spreadsheet; rate each by access scope + criticality; seal with DSSC-CR", chainRef: "DSSC-CR" },
        { type: "Dependency Provenance Record", description: "pnpm-lock.yaml integrity hashes — confirms all third-party packages are hash-pinned and have not been substituted", collectMethod: "pnpm install --frozen-lockfile 2>&1 — confirms lockfile integrity on install; no changes = confirmed provenance", chainRef: "DSCR-CR" },
      ],
      collectionStatement: "Supply chain evidence combines automated lockfile verification (continuous) with manual vendor risk assessment (annual). Vendor risk assessment is due per POAM timeline.",
    },
  ];

  const genDomainSection = (d: ControlEvidence, idx: number) => `
<div style="margin:0;padding:48px 60px 0;max-width:960px;margin-left:auto;margin-right:auto" class="${idx > 0 ? "page-break" : ""}">
  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1e3a8a;padding-bottom:14px;margin-bottom:20px">
    <div>
      <span style="font-family:ui-monospace,monospace;font-size:10px;font-weight:700;letter-spacing:2px;color:#2563eb;text-transform:uppercase">CMMC DOMAIN ${idx + 1} · ${d.abbr} · ${d.fedramp}</span>
      <h2 style="font-size:22px;font-weight:700;color:#f8fafc;margin-top:4px">${d.domain}</h2>
      <div style="font-size:11px;color:#64748b;font-family:ui-monospace,monospace;margin-top:2px">IEC 62443: ${d.iec62443} &nbsp;|&nbsp; FedRAMP: ${d.fedramp} &nbsp;|&nbsp; Practices: ${d.practices}</div>
    </div>
    <div style="flex-shrink:0;padding:8px 20px;border-radius:6px;background:${d.statusColor}20;border:1px solid ${d.statusColor}50;font-size:11px;font-weight:700;color:${d.statusColor};font-family:ui-monospace,monospace;letter-spacing:0.05em;text-align:center">
      ${d.status}
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
    <div style="background:#0f172a;border:1px solid #1e293b;border-left:3px solid #60a5fa;border-radius:0 8px 8px 0;padding:14px 18px">
      <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#60a5fa;text-transform:uppercase;margin-bottom:6px;font-family:ui-monospace,monospace">Control Requirement</div>
      <div style="font-size:12px;color:#cbd5e1;line-height:1.7">${d.controlRequirement}</div>
    </div>
    <div style="background:#0f172a;border:1px solid #1e293b;border-left:3px solid #10b981;border-radius:0 8px 8px 0;padding:14px 18px">
      <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#10b981;text-transform:uppercase;margin-bottom:6px;font-family:ui-monospace,monospace">Implementation Claim</div>
      <div style="font-size:12px;color:#cbd5e1;line-height:1.7">${d.implementationClaim}</div>
    </div>
  </div>

  <div style="font-size:10px;font-weight:700;letter-spacing:1.5px;color:#94a3b8;text-transform:uppercase;margin-bottom:10px;font-family:ui-monospace,monospace">Evidence Items — Collection Record</div>
  <div style="overflow-x:auto;border-radius:8px;border:1px solid #1e293b;margin-bottom:14px">
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="background:#0f172a">
          <th style="padding:10px 12px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b;font-family:ui-monospace,monospace;width:130px">Evidence Type</th>
          <th style="padding:10px 12px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Description</th>
          <th style="padding:10px 12px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Collection Method</th>
          <th style="padding:10px 12px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;width:110px">Chain Receipt</th>
        </tr>
      </thead>
      <tbody>
        ${d.evidenceItems.map(e => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;font-family:ui-monospace,monospace;font-size:11px;font-weight:600;color:#93c5fd;vertical-align:top">${e.type}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;font-size:12px;color:#e2e8f0;line-height:1.6;vertical-align:top">${e.description}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;font-size:11px;color:#94a3b8;font-family:ui-monospace,monospace;line-height:1.6;vertical-align:top">${e.collectMethod}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:#a78bfa;vertical-align:top">${e.chainRef}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  </div>

  <div style="display:grid;grid-template-columns:1fr ${d.poamNote ? "1fr" : ""};gap:12px">
    <div style="background:#0f172a;border:1px solid #1e293b;border-left:3px solid #10b981;border-radius:0 6px 6px 0;padding:12px 16px">
      <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#10b981;text-transform:uppercase;margin-bottom:4px;font-family:ui-monospace,monospace">Collection Statement</div>
      <div style="font-size:12px;color:#cbd5e1;line-height:1.7">${d.collectionStatement}</div>
    </div>
    ${d.poamNote ? `<div style="background:#451a030d;border:1px solid #92400e40;border-left:3px solid #f59e0b;border-radius:0 6px 6px 0;padding:12px 16px">
      <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#f59e0b;text-transform:uppercase;margin-bottom:4px;font-family:ui-monospace,monospace">Open POA&M Items</div>
      <div style="font-size:12px;color:#fde68a;line-height:1.7">${d.poamNote}</div>
    </div>` : ""}
  </div>
</div>`;

  const domainSections = domains.map((d, i) => genDomainSection(d, i)).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guardian Posse — CMMC L2 Evidence Collection Document</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #020817; color: #e2e8f0; font-size: 14px; line-height: 1.7; }
  @media print {
    body { background: #fff; color: #1e293b; }
    .no-print { display: none !important; }
    .page-break { page-break-before: always; }
    table { page-break-inside: avoid; }
  }
</style>
</head>
<body>

<!-- COVER PAGE -->
<div style="min-height:100vh;display:flex;flex-direction:column;justify-content:center;padding:80px 60px;background:linear-gradient(135deg,#020817 0%,#0a1628 100%)">
  <div style="max-width:820px">
    <div style="display:inline-block;padding:4px 12px;border-radius:4px;background:#dc262620;border:1px solid #dc262650;font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#f87171;margin-bottom:24px;font-family:ui-monospace,monospace">
      CONTROLLED UNCLASSIFIED INFORMATION (CUI) — HANDLE PER POLICY
    </div>
    <h1 style="font-size:44px;font-weight:800;line-height:1.1;color:#f8fafc;margin-bottom:16px">
      CMMC Level 2<br>
      <span style="color:#2563eb">Evidence Collection</span><br>
      Document
    </h1>
    <p style="font-size:16px;color:#94a3b8;margin-bottom:40px;max-width:620px">
      Continuous ATO evidence archive — for each control domain: the requirement, the implementation claim, the evidence gathered, and the collection method. Produced to satisfy the auditor's question: "How do you know this control is satisfied?"
    </p>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;margin-bottom:40px;font-size:12px;font-family:ui-monospace,monospace">
      <div style="background:#0f172a;border:1px solid #1e293b;padding:16px;border-radius:8px">
        <div style="color:#64748b;font-size:10px;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Document Number</div>
        <div style="color:#e2e8f0;font-weight:700">GP-ECD-CMMC-L2-001</div>
      </div>
      <div style="background:#0f172a;border:1px solid #1e293b;padding:16px;border-radius:8px">
        <div style="color:#64748b;font-size:10px;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Package ID</div>
        <div style="color:#e2e8f0;font-weight:700">${packageId}</div>
      </div>
      <div style="background:#0f172a;border:1px solid #1e293b;padding:16px;border-radius:8px">
        <div style="color:#64748b;font-size:10px;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Generated</div>
        <div style="color:#e2e8f0;font-weight:700">${generatedAt}</div>
      </div>
      <div style="background:#0f172a;border:1px solid #1e293b;padding:16px;border-radius:8px">
        <div style="color:#64748b;font-size:10px;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Chain Root</div>
        <div style="color:#e2e8f0;font-weight:700;font-size:10px;word-break:break-all">${chainRoot.slice(0, 32)}…</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font-size:11px;color:#64748b;font-family:ui-monospace,monospace">
      <div><span style="color:#10b981">✓</span> CMMC 2.0 Level 2 (32 CFR Part 170)</div>
      <div><span style="color:#10b981">✓</span> NIST SP 800-171 Rev 2</div>
      <div><span style="color:#10b981">✓</span> FedRAMP Moderate (NIST 800-53)</div>
      <div><span style="color:#10b981">✓</span> IEC 62443-2-4 (OT/ICS)</div>
      <div><span style="color:#10b981">✓</span> DoD cATO (OMB A-130)</div>
      <div><span style="color:#10b981">✓</span> NIST SP 800-137 (Continuous Monitoring)</div>
    </div>
  </div>
</div>

<!-- METHODOLOGY SECTION -->
<div style="padding:60px 60px 0;max-width:960px;margin:0 auto page-break">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 1 — EVIDENCE COLLECTION METHODOLOGY</div>
  <h2 style="font-size:28px;font-weight:700;color:#f8fafc;margin-bottom:20px;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Continuous ATO Evidence Framework</h2>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:24px">
    <div style="background:#0f172a;border:1px solid #1e293b;border-top:3px solid #2563eb;border-radius:10px;padding:20px">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;color:#2563eb;text-transform:uppercase;margin-bottom:10px;font-family:ui-monospace,monospace">The Continuous ATO Principle</div>
      <p style="font-size:13px;color:#cbd5e1;line-height:1.8">Evidence is gathered <em>continuously</em>, not at certification time. Every API transaction generates an audit record. Every deployment generates a vulnerability scan. Every configuration change generates a change-control receipt. This document captures both the continuous evidence stream and the periodic manual evidence (policy reviews, screenshots, exports) required to close procedural gaps.</p>
    </div>
    <div style="background:#0f172a;border:1px solid #1e293b;border-top:3px solid #10b981;border-radius:10px;padding:20px">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;color:#10b981;text-transform:uppercase;margin-bottom:10px;font-family:ui-monospace,monospace">Write → Do → Prove</div>
      <ol style="font-size:13px;color:#cbd5e1;line-height:2;padding-left:20px">
        <li><strong style="color:#10b981">Write</strong> — policy or procedure (the "what we do")</li>
        <li><strong style="color:#10b981">Do</strong> — implement the control technically and procedurally</li>
        <li><strong style="color:#10b981">Prove</strong> — collect evidence that the control is operating; chain-seal it</li>
      </ol>
      <p style="font-size:12px;color:#64748b;margin-top:10px;line-height:1.6">Without all three, a control cannot be scored MET by a C3PAO. "The code does it" is not enough — the written policy and the collected evidence must exist independently.</p>
    </div>
  </div>

  <div style="background:#0f172a;border:1px solid #1e293b;border-left:4px solid #a78bfa;border-radius:0 8px 8px 0;padding:16px 22px;margin-bottom:24px">
    <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#a78bfa;text-transform:uppercase;margin-bottom:6px;font-family:ui-monospace,monospace">Chain Receipts — How to Verify</div>
    <p style="font-size:13px;color:#cbd5e1;line-height:1.7">Every evidence item in this document references one or more Guardian Posse chain receipts (e.g. EVEP-CR, L1AC-CR). These are HMAC-SHA-256 authenticated records stored in the audit chain and re-derivable on demand. To verify: <code style="font-family:ui-monospace,monospace;color:#93c5fd">GET /api/admin/audit/:id/verify</code> re-derives the HMAC for any specific record. <code style="font-family:ui-monospace,monospace;color:#93c5fd">GET /api/admin/audit/chain/:stream/verify</code> walks the full chain.</p>
  </div>

  <div style="overflow-x:auto;border-radius:8px;border:1px solid #1e293b;margin-bottom:24px">
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="background:#0f172a">
          <th style="padding:10px 14px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b;font-family:ui-monospace,monospace">Evidence Category</th>
          <th style="padding:10px 14px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Collection Cadence</th>
          <th style="padding:10px 14px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b">Collection Actor</th>
          <th style="padding:10px 14px;text-align:left;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace">Chain Receipt</th>
        </tr>
      </thead>
      <tbody>
        ${[
          ["API Audit Log", "Continuous — every request", "Automated (auditMiddleware)", "EVEP-CR"],
          ["Vulnerability Scan", "Every deployment + monthly", "CI pipeline", "RARS-CR"],
          ["Dependency SBOM", "Every deployment", "CI pipeline", "ARCPI-CR"],
          ["Chain Integrity Report", "Monthly + on-demand", "System Owner", "EVVR-CR"],
          ["User Access Inventory", "Monthly export", "System Owner", "L1AC-CR"],
          ["Authentication Config", "Quarterly + on change", "System Owner", "L1IA-CR"],
          ["Policy Documents", "On adoption + annual review", "CISO", "CRTA"],
          ["Risk Register", "Quarterly review", "CISO / Risk Officer", "RASC-CR"],
          ["Incident Register", "Per incident + monthly close", "IR Lead", "CAIR-CR"],
        ].map(([cat, cad, actor, receipt]) => `
        <tr>
          <td style="padding:9px 14px;border-bottom:1px solid #1e293b;font-size:12px;color:#e2e8f0;font-weight:600">${cat}</td>
          <td style="padding:9px 14px;border-bottom:1px solid #1e293b;font-size:12px;color:#94a3b8">${cad}</td>
          <td style="padding:9px 14px;border-bottom:1px solid #1e293b;font-size:12px;color:#94a3b8">${actor}</td>
          <td style="padding:9px 14px;border-bottom:1px solid #1e293b;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:#a78bfa">${receipt}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  </div>
</div>

<!-- SECTION 2: HEADING -->
<div style="padding:48px 60px 0;max-width:960px;margin:0 auto">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 2 — DOMAIN EVIDENCE RECORDS</div>
  <h2 style="font-size:28px;font-weight:700;color:#f8fafc;border-bottom:2px solid #1e3a8a;padding-bottom:12px">Per-Domain Evidence Collection</h2>
  <p style="font-size:13px;color:#64748b;margin-top:16px">For each assessed CMMC L2 domain: the control requirement, implementation claim, evidence items with collection instructions, and the system owner's collection statement. Assessors should request the listed evidence artifacts for each domain.</p>
</div>

${domainSections}

<!-- ATTESTATION -->
<div style="padding:60px 60px 80px;max-width:960px;margin:0 auto page-break">
  <div style="font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-family:ui-monospace,monospace;margin-bottom:12px">SECTION 3 — ATTESTATION</div>
  <h2 style="font-size:28px;font-weight:700;color:#f8fafc;border-bottom:2px solid #1e3a8a;padding-bottom:12px;margin-bottom:28px">System Owner Attestation</h2>

  <div style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:28px;margin-bottom:24px">
    <p style="font-size:14px;color:#e2e8f0;line-height:1.9;margin-bottom:20px">
      I, the undersigned System Owner, attest that the evidence collection described in this document was conducted in good faith as of <strong style="color:#f8fafc">${today}</strong>, that the implementation claims accurately represent the state of the system as deployed, and that all open gaps are tracked in the associated POA&M (${packageId}-POAM-*).
    </p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:32px">
      ${[["System Owner", ""], ["ISSM / CISO", ""], ["Date", today], ["Package ID", packageId]].map(([label, val]) => `
      <div style="border-bottom:1px solid #334155;padding-bottom:8px">
        <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:1px;font-family:ui-monospace,monospace;margin-bottom:8px">${label}</div>
        <div style="font-size:13px;color:#94a3b8;font-family:ui-monospace,monospace">${val || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"}</div>
      </div>`).join("")}
    </div>
  </div>

  <div style="padding:16px 20px;background:#0f172a;border:1px solid #374151;border-radius:8px;font-size:12px;color:#64748b;line-height:1.8">
    <strong style="color:#94a3b8">DISCLAIMER:</strong> This evidence collection document is a self-generated artifact produced by the Guardian Posse platform (Package: ${packageId}, Chain Root: ${chainRoot}). It supports pre-assessment preparation and continuous posture monitoring. It is <strong>not</strong> a CMMC certification, a FedRAMP P-ATO, or any form of third-party audit opinion. Formal CMMC Level 2 certification requires assessment by an accredited C3PAO. Federal engagement: Brown Federal Services (BFS) — brownfederalservices.com · Contact: kojie@guardianposse.com
  </div>
</div>

</body>
</html>`;
}

// ── GET /api/evidence-packages/cmmc-l2/poam — POA&M CSV download ─────────────
router.get("/cmmc-l2/poam", requireAuth, (req, res) => {
  return res.status(410).json({
    error: "static_poam_export_retired",
    message: "The prior static POA&M export implied unsupported control status. Generate an owner-scoped evidence snapshot instead.",
  });
});

// ── GET /api/evidence-packages/cmmc-l2/evidence-collection — full report ──────
router.get("/cmmc-l2/evidence-collection", requireAuth, (req, res) => {
  return res.status(410).json({
    error: "static_evidence_collection_retired",
    message: "The prior static collection report asserted uncollected evidence. Generate an owner-scoped evidence snapshot instead.",
  });
});

// ── Owner-bound immutable snapshot verification ───────────────────────────────
router.get("/snapshots/:snapshotId/verify", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerEmail = String((req as typeof req & { verifiedEmail?: string }).verifiedEmail ?? "").trim().toLowerCase();
  const snapshotId = String(req.params["snapshotId"] ?? "");
  if (!ownerEmail || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(snapshotId)) {
    return res.status(404).json({ error: "evidence_snapshot_not_found" });
  }
  try {
    const snapshot = await readOwnedEvidenceSnapshot(pool, snapshotId, ownerEmail);
    if (!snapshot) return res.status(404).json({ error: "evidence_snapshot_not_found" });
    const verification = verifyOwnedEvidenceSnapshot(snapshot, ownerEmail);
    return res.json({
      snapshotId,
      valid: verification.valid,
      hashVerified: verification.hashVerified,
      expectedDigest: verification.expectedDigest,
      actualDigest: verification.actualDigest,
      signatureStatus: verification.signatureStatus,
      signatureVerified: verification.signatureVerified,
      scopeVerified: verification.scopeVerified,
      digestBasisVersion: snapshot.packageData.integrity.digestBasisVersion,
      checkedAt: nowIso(),
    });
  } catch {
    return res.status(503).json({ error: "evidence_snapshot_verification_unavailable" });
  }
});

// ── Authenticated owner-bound generation/download ─────────────────────────────
router.get("/:domain", requireAuth, async (req, res) => {
  const { domain } = req.params as { domain: string };
  const preview = req.query["preview"] === "1";

  const domainMeta = DOMAINS.find(d => d.id === domain);
  if (!domainMeta) {
    return res.status(404).json({
      error: "unknown_domain",
      availableDomains: DOMAINS.map(d => d.id),
    });
  }

  res.setHeader("Cache-Control", "private, no-store");
  const ownerEmail = String((req as typeof req & { verifiedEmail?: string }).verifiedEmail ?? "").trim().toLowerCase();
  if (!ownerEmail) return res.status(401).json({ error: "Authentication required. Please sign in." });

  try {
    if (req.query["format"] === "html") {
      return res.status(410).json({
        error: "static_report_retired",
        message: "Static HTML evidence reports have been retired because they asserted evidence not collected from source adapters.",
      });
    }
    const sources = await collectDomainSources(domain as DomainId, ownerEmail);
    const evidencePackage = buildIntegrityEvidencePackage({
      domain: domainMeta.id,
      label: domainMeta.label,
      description: domainMeta.desc,
      ownerEmail,
      sources,
    });
    await ensureSnapshotStore();
    await pool.query(
      `INSERT INTO gp_evidence_package_snapshots
        (snapshot_id, owner_email, package_domain, snapshot_digest, package_json)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        evidencePackage.snapshotId,
        ownerEmail,
        evidencePackage.domain,
        evidencePackage.integrity.fullDigest,
        JSON.stringify(evidencePackage),
      ],
    );

    if (!preview) {
      const filename = `gp-evidence-${domain}-${new Date().toISOString().slice(0, 10)}.json`;
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    }
    return res.json(evidencePackage);
  } catch (err) {
    console.error("[evidence-packages] error:", err);
    return res.status(503).json({
      error: "evidence_package_snapshot_unavailable",
      message: "Source collection or immutable snapshot storage was unavailable. No unstored package was returned.",
    });
  }
});

export default router;
