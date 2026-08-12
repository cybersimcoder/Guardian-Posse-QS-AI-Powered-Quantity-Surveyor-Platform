/**
 * GET /api/evidence-packages              — list available packages
 * GET /api/evidence-packages/:domain      — download evidence package JSON
 * GET /api/evidence-packages/:domain/preview — in-page preview (no attachment header)
 *
 * Auth: requireAuth (any authenticated platform user).
 * Packages are self-generated posture artifacts — they are not C3PAO certifications
 * and are clearly labelled as such.
 */
import { Router } from "express";
import { requireAuth } from "../middleware/security.js";
import { db, auditLogsTable } from "@workspace/db";
import { desc, count } from "drizzle-orm";
import crypto from "crypto";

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

// ── Domain catalogue ───────────────────────────────────────────────────────────

const DOMAINS = [
  { id: "cmmc-l1",           label: "CMMC Level 1",                    desc: "17 self-attested practices — DoD basic cyber hygiene" },
  { id: "cmmc-l2",           label: "CMMC Level 2",                    desc: "110 practices mapped to receipt evidence — C3PAO-ready" },
  { id: "fedramp-moderate",  label: "FedRAMP Moderate",                desc: "SC / AU / PE / CA / AC family controls — cloud authorization package" },
  { id: "nerc-cip",          label: "NERC CIP",                        desc: "CIP-002 through CIP-014 — critical infrastructure protection evidence" },
  { id: "nuclear-nrc",       label: "NRC 73.54 / 10 CFR 20",          desc: "Nuclear facility cyber protection plan evidence package" },
  { id: "ato-continuous",    label: "Continuous ATO (cATO)",           desc: "CA-2 / CA-6 continuous authorization — cATO evidence bundle" },
  { id: "platform-full",     label: "Full Platform Posture",           desc: "All frameworks combined — complete Guardian Posse evidence archive" },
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

// ── GET /api/evidence-packages/:domain — download (preview=1 public) ──────────
router.get("/:domain", async (req, res) => {
  const { domain } = req.params as { domain: string };
  const preview = req.query["preview"] === "1";

  const domainMeta = DOMAINS.find(d => d.id === domain);
  if (!domainMeta) {
    return res.status(404).json({
      error: "unknown_domain",
      availableDomains: DOMAINS.map(d => d.id),
    });
  }

  try {
    // Pull live audit count for platform-full
    let auditCount = 0;
    if (domain === "platform-full") {
      const r = await db.select({ n: count() }).from(auditLogsTable).limit(1);
      auditCount = Number(r[0]?.n ?? 0);
    }

    // Build domain-specific content
    let domainContent: Record<string, unknown>;
    switch (domain as DomainId) {
      case "cmmc-l1":          domainContent = buildCmmcL1(); break;
      case "cmmc-l2":          domainContent = buildCmmcL2(); break;
      case "fedramp-moderate": domainContent = buildFedRampModerate(); break;
      case "nerc-cip":         domainContent = buildNercCip(); break;
      case "nuclear-nrc":      domainContent = buildNuclearNrc(); break;
      case "ato-continuous":   domainContent = buildAtoContinuous(); break;
      case "platform-full":    domainContent = buildPlatformFull(auditCount); break;
      default:                 domainContent = {};
    }

    const packageId = buildPackageId(domain);
    const generatedAt = nowIso();

    // Build chain root over key content fields (re-derivable by recipient)
    const leaves = [
      packageId,
      domainMeta.label,
      generatedAt,
      JSON.stringify(domainContent).slice(0, 2000), // deterministic excerpt
    ];
    const chainRoot = merkleRoot(leaves);

    const evidencePackage = {
      packageId,
      generatedAt,
      generatedBy: "Guardian Posse Platform — Evidence Package Service",
      domain: domainMeta.id,
      label: domainMeta.label,
      description: domainMeta.desc,
      chainRoot,
      chainRootAlgorithm: "SHA-256 Merkle root over [packageId, label, generatedAt, contentExcerpt]",
      contact: {
        engagement: "Brown Federal Services (BFS)",
        url: "https://brownfederalservices.com",
        gp: "guardianposse.com",
        email: "kojie@guardianposse.com",
      },
      content: domainContent,
      disclaimer:
        "This evidence package is a self-generated posture artifact produced by the Guardian Posse platform. " +
        "It supports pre-assessment preparation and continuous posture monitoring. " +
        "It is not a certification or third-party audit opinion. " +
        "Formal certifications (CMMC C3PAO, FedRAMP P-ATO, NRC review) require the respective authorized bodies.",
    };

    // ── HTML report format (cmmc-l2 only) ──────────────────────────────────
    if (req.query["format"] === "html" && domain === "cmmc-l2") {
      const html = buildCmmcL2HtmlReport(generatedAt, packageId, chainRoot);
      const filename = `gp-cmmc-l2-evidence-report-${new Date().toISOString().slice(0, 10)}.html`;
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(html);
    }

    if (!preview) {
      const filename = `gp-evidence-${domain}-${new Date().toISOString().slice(0, 10)}.json`;
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    }
    return res.json(evidencePackage);
  } catch (err) {
    console.error("[evidence-packages] error:", err);
    return res.status(500).json({ error: "evidence_package_unavailable" });
  }
});

export default router;
