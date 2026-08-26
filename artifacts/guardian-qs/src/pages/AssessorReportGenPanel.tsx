/**
 * FAM-ARG — Assessor Report Generation Panel
 * GP-#2080–#2089 · Patent GP-NP-119 (preparing)
 *
 * Turns the FAM-CEA compliance evidence into actual assessor deliverables:
 * SAR, POAM, executive summary, findings table, evidence citation index,
 * risk posture statement, CA report, assessor handoff package, JSONL audit
 * trail export, and final PQ-sealed AO submission.
 *
 * UI tone: formal document generation — looks like a GRC platform output view.
 * Clean, document-grade, print-ready aesthetic. Report sections rendered like
 * the first page of the actual deliverable.
 */

import { useState, useCallback } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

// ── Demo data — mirrors what FAM-CEA produces ─────────────────────────────────

const DEMO_SYSTEM = "Guardian Posse Sovereign Hub System";
const DEMO_ASSESSOR_ORG = "Guardian Posse Assessment Division";
const DEMO_ASSESSOR = "Senior Assessor — GP-SA-001";
const DEMO_ASSESSMENT_DATE = new Date().toISOString().slice(0, 10);

const DEMO_COVERAGE_MATRIX = [
  { controlId: "AC-2",  family: "AC", title: "Account Management",                              status: "MET",     cmmcPractice: "IA.L2-3.5.1",  receiptRefs: ["e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0"] },
  { controlId: "AC-17", family: "AC", title: "Remote Access",                                   status: "MET",     cmmcPractice: "AC.L2-3.1.12", receiptRefs: ["b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7"] },
  { controlId: "AU-2",  family: "AU", title: "Event Logging",                                   status: "MET",     cmmcPractice: "AU.L2-3.3.1",  receiptRefs: ["a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2"] },
  { controlId: "AU-10", family: "AU", title: "Non-repudiation",                                 status: "MET",     cmmcPractice: "AU.L2-3.3.2",  receiptRefs: ["a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2"] },
  { controlId: "AU-11", family: "AU", title: "Audit Record Retention",                          status: "MET",     cmmcPractice: "AU.L2-3.3.2",  receiptRefs: ["b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9"] },
  { controlId: "CM-2",  family: "CM", title: "Baseline Configuration",                          status: "MET",     cmmcPractice: "CM.L2-3.4.1",  receiptRefs: ["e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6"] },
  { controlId: "CM-6",  family: "CM", title: "Configuration Settings",                          status: "MET",     cmmcPractice: "CM.L2-3.4.2",  receiptRefs: ["e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6"] },
  { controlId: "CM-7",  family: "CM", title: "Least Functionality",                             status: "MET",     cmmcPractice: "CM.L2-3.4.6",  receiptRefs: ["f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7"] },
  { controlId: "IA-2",  family: "IA", title: "Identification and Authentication",               status: "MET",     cmmcPractice: "IA.L2-3.5.3",  receiptRefs: ["e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0"] },
  { controlId: "IA-3",  family: "IA", title: "Device Identification and Authentication",        status: "MET",     cmmcPractice: "IA.L2-3.5.3",  receiptRefs: ["c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8"] },
  { controlId: "IA-5",  family: "IA", title: "Authenticator Management",                        status: "MET",     cmmcPractice: "IA.L2-3.5.4",  receiptRefs: ["a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8"] },
  { controlId: "IR-4",  family: "IR", title: "Incident Handling",                               status: "MET",     cmmcPractice: "IR.L2-3.6.1",  receiptRefs: ["c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4"] },
  { controlId: "IR-8",  family: "IR", title: "Incident Response Plan",                          status: "PARTIAL", cmmcPractice: "IR.L2-3.6.3",  receiptRefs: [] },
  { controlId: "RA-5",  family: "RA", title: "Vulnerability Monitoring and Scanning",           status: "MET",     cmmcPractice: "RM.L2-3.11.2", receiptRefs: ["d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5"] },
  { controlId: "SC-5",  family: "SC", title: "Denial-of-Service Protection",                   status: "MET",     cmmcPractice: "SC.L2-3.13.6", receiptRefs: ["f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7"] },
  { controlId: "SC-8",  family: "SC", title: "Transmission Confidentiality and Integrity",      status: "MET",     cmmcPractice: "SC.L2-3.13.8", receiptRefs: ["b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7"] },
  { controlId: "SC-12", family: "SC", title: "Cryptographic Key Establishment and Management", status: "MET",     cmmcPractice: "SC.L2-3.13.10",receiptRefs: ["a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8"] },
  { controlId: "SI-2",  family: "SI", title: "Flaw Remediation",                               status: "MET",     cmmcPractice: "SI.L2-3.14.1", receiptRefs: ["d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5"] },
  { controlId: "SI-7",  family: "SI", title: "Software, Firmware, and Information Integrity",  status: "MET",     cmmcPractice: "SI.L2-3.14.6", receiptRefs: ["a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6"] },
  { controlId: "CP-9",  family: "CP", title: "System Backup",                                  status: "MET",     cmmcPractice: "CP.L2-3.11.3", receiptRefs: ["b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9"] },
  { controlId: "CP-10", family: "CP", title: "System Recovery and Reconstitution",             status: "MET",     cmmcPractice: "CP.L2-3.11.2", receiptRefs: ["c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4"] },
];

const DEMO_EVIDENCE_REFS = [
  { op: "MORA-CR", crtaTag: "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6", issuedAt: new Date(Date.now() - 3600000 * 2).toISOString(), missionId: "MISSION-001" },
  { op: "MORB-CR", crtaTag: "b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7", issuedAt: new Date(Date.now() - 3600000 * 1.9).toISOString(), missionId: "MISSION-001" },
  { op: "MORD-CR", crtaTag: "d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9", issuedAt: new Date(Date.now() - 3600000 * 1.7).toISOString(), missionId: "MISSION-001" },
  { op: "MORI-CR", crtaTag: "e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0", issuedAt: new Date(Date.now() - 3600000 * 1.5).toISOString(), missionId: "MISSION-001" },
  { op: "MORQ-CR", crtaTag: "f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1", issuedAt: new Date(Date.now() - 3600000 * 1.2).toISOString(), missionId: "MISSION-001" },
  { op: "MOCA-CR", crtaTag: "a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2", issuedAt: new Date(Date.now() - 3600000).toISOString(), missionId: "MISSION-001" },
  { op: "MOCD-CR", crtaTag: "c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4", issuedAt: new Date(Date.now() - 3600000 * 0.7).toISOString(), missionId: "MISSION-001" },
  { op: "MORF-CR", crtaTag: "d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5", issuedAt: new Date(Date.now() - 3600000 * 0.5).toISOString(), missionId: "MISSION-001" },
  { op: "FSOG-CR", crtaTag: "e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6", issuedAt: new Date(Date.now() - 3600000 * 0.4).toISOString(), missionId: "MISSION-001" },
  { op: "FSOE-CR", crtaTag: "f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7", issuedAt: new Date(Date.now() - 3600000 * 0.3).toISOString(), missionId: "MISSION-001" },
  { op: "FSOK-CR", crtaTag: "a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8", issuedAt: new Date(Date.now() - 3600000 * 0.2).toISOString(), missionId: "MISSION-001" },
  { op: "MOCQ-CR", crtaTag: "b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9", issuedAt: new Date(Date.now() - 600000).toISOString(), missionId: "MISSION-001" },
];

const DEMO_GAPS = [
  { controlId: "IR-8", family: "IR", severity: "MEDIUM", missingMechanisms: ["MOCF-CR"], remediation: ["Run MOCF-CR endpoint and submit CRTA receipt"] },
];

const DEMO_COVERAGE_PCT = Math.round((DEMO_COVERAGE_MATRIX.filter((c) => c.status === "MET").length / DEMO_COVERAGE_MATRIX.length) * 100);

// ── Types ─────────────────────────────────────────────────────────────────────

type StepStatus = "idle" | "running" | "pass" | "fail";

interface ReportStep {
  id: string;
  gp: string;
  receipt: string;
  deliverable: string;
  name: string;
  subtitle: string;
  description: string;
  regulatory: string;
  endpoint: string;
  buildBody: () => object;
  status: StepStatus;
  result?: Record<string, unknown>;
}

function makeSteps(): ReportStep[] {
  const ts = Date.now();
  return [
    {
      id: "arga",
      gp: "GP-#2080",
      receipt: "ARGA-CR",
      deliverable: "Security Assessment Report (SAR)",
      name: "Audit Report Generator",
      subtitle: "SAR with cover page, scope, methodology, findings",
      description: "Produces the full Security Assessment Report — cover page, scope statement, methodology, per-control findings with assessor remarks, evidence citations, and overall authorization determination.",
      regulatory: "NIST SP 800-53A · SP 800-115 · SP 800-37 Rev 2 · CMMC L2 Assessment Guide",
      endpoint: "arg/report/generate",
      buildBody: () => ({
        reportId: `SAR-${ts}`,
        systemName: DEMO_SYSTEM,
        assessorOrg: DEMO_ASSESSOR_ORG,
        assessorName: DEMO_ASSESSOR,
        assessmentDate: DEMO_ASSESSMENT_DATE,
        scopeStatement: `Full-scope assessment of ${DEMO_SYSTEM} — all implemented controls within the authorization boundary.`,
        coverageMatrix: DEMO_COVERAGE_MATRIX,
        evidenceRefs: DEMO_EVIDENCE_REFS,
      }),
      status: "idle",
    },
    {
      id: "argb",
      gp: "GP-#2081",
      receipt: "ARGB-CR",
      deliverable: "Plan of Action & Milestones (POAM)",
      name: "POAM Document Generator",
      subtitle: "POAM from gap analysis · milestone schedule · remediation",
      description: "Generates a formal POAM from the gap analysis. Each gap becomes a POAM item with weakness description, responsible party, three-milestone schedule, and remediation actions.",
      regulatory: "NIST SP 800-53A (CA-5) · SP 800-37 Rev 2 · OMB A-130",
      endpoint: "arg/poam/generate",
      buildBody: () => ({
        poamId: `POAM-${ts}`,
        systemName: DEMO_SYSTEM,
        systemOwner: "Guardian Posse — System Owner",
        gaps: DEMO_GAPS,
        baselineDate: new Date().toISOString().slice(0, 10),
      }),
      status: "idle",
    },
    {
      id: "argc",
      gp: "GP-#2082",
      receipt: "ARGC-CR",
      deliverable: "Executive Summary",
      name: "Executive Summary Report",
      subtitle: "C-suite one-pager · risk color · authorization recommendation",
      description: "Boardroom-ready one-page summary for the Authorizing Official: coverage percentage, risk color (GREEN/AMBER/RED), top findings in plain language, and a clear authorization recommendation.",
      regulatory: "NIST SP 800-37 Rev 2 (AO briefing) · OMB A-130",
      endpoint: "arg/summary/executive",
      buildBody: () => ({
        summaryId: `EXEC-${ts}`,
        systemName: DEMO_SYSTEM,
        executiveName: "Authorizing Official",
        executiveTitle: "Chief Information Officer",
        coveragePct: DEMO_COVERAGE_PCT,
        gapCount: DEMO_GAPS.length,
        determination: DEMO_GAPS.length === 0 ? "AUTHORIZED" : "AUTHORIZED WITH CONDITIONS",
        topFindings: [
          `${DEMO_COVERAGE_PCT}% of required controls are fully evidenced`,
          `${DEMO_GAPS.length} POAM item(s) outstanding — all MEDIUM or LOW severity`,
          "All evidence sealed with HMAC-SHA256 CRTA receipts — non-repudiation confirmed",
          "Post-quantum (ML-KEM-768) cryptographic protection in place for key management",
        ],
      }),
      status: "idle",
    },
    {
      id: "argd",
      gp: "GP-#2083",
      receipt: "ARGD-CR",
      deliverable: "Control Findings Table",
      name: "Control Findings Table",
      subtitle: "S / S/P / NS findings · assessor remarks · evidence refs",
      description: "Print-ready findings table mirroring the NIST SP 800-53A format. One row per control: finding code (S/S-P/NS), assessor remark, and primary CRTA evidence reference.",
      regulatory: "NIST SP 800-53A · CMMC L2 Assessment Guide",
      endpoint: "arg/findings/table",
      buildBody: () => ({
        tableId: `FT-${ts}`,
        systemName: DEMO_SYSTEM,
        coverageMatrix: DEMO_COVERAGE_MATRIX,
        evidenceMap: Object.fromEntries(
          DEMO_COVERAGE_MATRIX.map((c) => [c.controlId, c.receiptRefs?.[0] ?? "PENDING"])
        ),
      }),
      status: "idle",
    },
    {
      id: "arge",
      gp: "GP-#2084",
      receipt: "ARGE-CR",
      deliverable: "Evidence Citation Index (ECI)",
      name: "Evidence Citation Index",
      subtitle: "Master index · CRTA tag → control → citation string",
      description: "Master evidence index auditors use to look up any CRTA receipt in the report. Each entry: receipt ID, issuing mechanism, timestamp, control mappings, and a formatted citation string.",
      regulatory: "NIST SP 800-53A · AU-10 (Non-repudiation)",
      endpoint: "arg/evidence/index",
      buildBody: () => ({
        indexId: `ECI-${ts}`,
        systemName: DEMO_SYSTEM,
        evidenceRefs: DEMO_EVIDENCE_REFS,
        controlMappings: {
          "MORA-CR": ["SI-7", "SA-10"],
          "MORB-CR": ["AC-17", "SC-5", "SC-8"],
          "MORD-CR": ["IA-5", "SC-12"],
          "MORI-CR": ["AC-2", "IA-2"],
          "MORQ-CR": ["AU-11", "CP-9"],
          "MOCA-CR": ["CP-2", "AU-10"],
          "MOCD-CR": ["IR-4", "IR-6"],
          "MORF-CR": ["SI-2"],
          "FSOG-CR": ["CM-6", "CM-7"],
          "FSOE-CR": ["SC-5", "CM-7"],
          "FSOK-CR": ["IA-5", "SC-12"],
          "MOCQ-CR": ["AU-11", "CP-9"],
        },
      }),
      status: "idle",
    },
    {
      id: "argf",
      gp: "GP-#2085",
      receipt: "ARGF-CR",
      deliverable: "Risk Posture Statement",
      name: "Risk Posture Statement",
      subtitle: "AO/ISSO-signable · residual risk · authorization recommendation",
      description: "Formal risk statement for ISSO and Authorizing Official signature. States residual risk after GP controls, names outstanding risks, and includes an authorization determination block.",
      regulatory: "NIST SP 800-37 Rev 2 Step 5 · OMB A-130 §3",
      endpoint: "arg/risk/posture",
      buildBody: () => ({
        statementId: `RPS-${ts}`,
        systemName: DEMO_SYSTEM,
        systemOwner: "Guardian Posse — System Owner",
        isssoName: "GP-ISSO-001",
        coveragePct: DEMO_COVERAGE_PCT,
        gapCount: DEMO_GAPS.length,
        openHighItems: DEMO_GAPS.filter((g) => g.severity === "HIGH").length,
        residualRisks: DEMO_GAPS.length === 0
          ? ["Residual risk limited to environmental and supply-chain factors outside system boundary."]
          : DEMO_GAPS.map((g) => `${g.controlId}: ${g.missingMechanisms.join(", ")} evidence pending`),
      }),
      status: "idle",
    },
    {
      id: "argg",
      gp: "GP-#2086",
      receipt: "ARGG-CR",
      deliverable: "Continuous Authorization Report",
      name: "Continuous Authorization Report",
      subtitle: "SP 800-137 CA · coverage trend · re-attest schedule · CA recommendation",
      description: "SP 800-137 continuous authorization report: coverage trend (IMPROVING/STABLE/DECLINING), stale control count by family, and recommendation to maintain or revoke authorization.",
      regulatory: "NIST SP 800-137 · SP 800-37 Rev 2 §3.7 · CMMC L2",
      endpoint: "arg/ca/report",
      buildBody: () => ({
        caReportId: `CAR-${ts}`,
        systemName: DEMO_SYSTEM,
        monitoringPeriodDays: 30,
        currentCoveragePct: DEMO_COVERAGE_PCT,
        previousCoveragePct: DEMO_COVERAGE_PCT - 2,
        familyFreshness: [
          { family: "AC", freshControls: 2, staleControls: 0 },
          { family: "AU", freshControls: 3, staleControls: 0 },
          { family: "CM", freshControls: 3, staleControls: 0 },
          { family: "IA", freshControls: 3, staleControls: 0 },
          { family: "IR", freshControls: 1, staleControls: 1, oldestEvidence: new Date(Date.now() - 86400000 * 45).toISOString() },
          { family: "SC", freshControls: 3, staleControls: 0 },
          { family: "SI", freshControls: 2, staleControls: 0 },
        ],
      }),
      status: "idle",
    },
    {
      id: "argh",
      gp: "GP-#2087",
      receipt: "ARGH-CR",
      deliverable: "Assessor Handoff Package",
      name: "Assessor Handoff Package",
      subtitle: "Complete bundle manifest · handoff instructions · completeness check",
      description: "Assembles the complete deliverable manifest for the third-party assessor. Lists all documents (SAR, POAM, ECI, OSCAL, Executive Summary, Risk Posture Statement) with a completeness check and step-by-step handoff instructions.",
      regulatory: "NIST SP 800-53A · CMMC L2 Assessment Guide · DoD CMMC Scoping Guide",
      endpoint: "arg/handoff/package",
      buildBody: () => ({
        packageId: `HO-${ts}`,
        systemName: DEMO_SYSTEM,
        assessorOrg: DEMO_ASSESSOR_ORG,
        deliverables: {
          auditReportId: `SAR-${ts}`,
          poamId: `POAM-${ts}`,
          evidenceIndexId: `ECI-${ts}`,
          oscalRef: "SSP-OSCAL-v1.0.0",
          execSummaryId: `EXEC-${ts}`,
          riskStatementId: `RPS-${ts}`,
          chainHash: "sha256:b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9",
        },
      }),
      status: "idle",
    },
    {
      id: "argi",
      gp: "GP-#2088",
      receipt: "ARGI-CR",
      deliverable: "Audit Trail Export (JSONL)",
      name: "Audit Trail Export",
      subtitle: "Machine-readable JSONL · SIEM/GRC import · SP 800-137",
      description: "Machine-readable JSONL export of all audit events. Compatible with Splunk, Elastic SIEM, Archer, XACTA, Drata, Vanta, and RegScale. Each line is a self-contained audit record with control mapping and CRTA tag.",
      regulatory: "NIST AU-2 · AU-6 · AU-11 · SP 800-137 · CMMC AU.L2-3.3.1/2",
      endpoint: "arg/trail/export",
      buildBody: () => ({
        exportId: `JSONL-${ts}`,
        systemName: DEMO_SYSTEM,
        evidenceRefs: DEMO_EVIDENCE_REFS,
        controlMappings: {
          "MORA-CR": ["SI-7"], "MORB-CR": ["AC-17", "SC-8"], "MORD-CR": ["IA-5", "SC-12"],
          "MORI-CR": ["AC-2", "IA-2"], "MORQ-CR": ["AU-11"], "MOCA-CR": ["AU-10"],
          "MOCD-CR": ["IR-4"], "MORF-CR": ["SI-2"], "FSOG-CR": ["CM-6"], "FSOE-CR": ["CM-7"],
          "FSOK-CR": ["SC-12"], "MOCQ-CR": ["CP-9"],
        },
      }),
      status: "idle",
    },
    {
      id: "argq",
      gp: "GP-#2089",
      receipt: "ARGQ-CR",
      deliverable: "Report Quantum Seal",
      name: "Report Quantum Seal",
      subtitle: "ML-KEM-768 / SHA-384 · AO submission-ready · ARGQ-CR",
      description: "PQ-sealed final report bundle for submission to the Authorizing Official. Covers the SAR, POAM, Risk Posture Statement, and evidence chain hash in one ML-KEM-768 / SHA-384 sealed artifact. Includes step-by-step AO instructions.",
      regulatory: "NIST SP 800-53A · SP 800-208 · SP 800-37 Rev 2 Step 5 · OMB A-130 · CISA CNSA 2.0",
      endpoint: "arg/report/quantum-seal",
      buildBody: () => ({
        sealId: `ARGQ-${ts}`,
        systemName: DEMO_SYSTEM,
        auditReportId: `SAR-${ts}`,
        poamId: `POAM-${ts}`,
        riskStatementId: `RPS-${ts}`,
        chainHash: "sha256:b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9",
        determination: DEMO_GAPS.length === 0 ? "AUTHORIZED" : "AUTHORIZED WITH CONDITIONS",
      }),
      status: "idle",
    },
  ];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

type FindingCode = "S" | "S/P" | "NS";

function FindingBadge({ code }: { code: FindingCode | string }) {
  if (code === "S")   return <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/40 text-emerald-400">S — Satisfied</span>;
  if (code === "S/P") return <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-800/40 text-amber-400">S/P — Partial</span>;
  return <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-red-950/60 border border-red-800/40 text-red-400">NS — Not Satisfied</span>;
}

function DetermChip({ det }: { det: string }) {
  if (det.includes("AUTHORIZED WITH") ) return <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-950/50 border border-amber-700/50 text-amber-300 font-semibold">{det}</span>;
  if (det === "AUTHORIZED")             return <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 font-semibold">{det}</span>;
  return <span className="text-xs font-mono px-2 py-0.5 rounded bg-red-950/50 border border-red-700/50 text-red-300 font-semibold">{det}</span>;
}

function RiskColorDot({ color }: { color: string }) {
  const cls = color === "GREEN" ? "bg-emerald-400" : color === "AMBER" ? "bg-amber-400" : "bg-red-500";
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${cls} mr-1.5`} />;
}

function StepStatusDot({ status }: { status: StepStatus }) {
  const map: Record<StepStatus, string> = { idle: "bg-slate-700", running: "bg-amber-400 animate-pulse", pass: "bg-emerald-400", fail: "bg-red-500" };
  return <div className={`h-2 w-2 rounded-full shrink-0 mt-1.5 ${map[status]}`} />;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ── Result renderer ───────────────────────────────────────────────────────────

function ResultCard({ step }: { step: ReportStep }) {
  if (!step.result) return null;
  const r = step.result;

  if (step.status === "fail") {
    return <div className="mt-3 px-3 py-2 rounded-lg bg-red-950/30 border border-red-800/30 text-xs font-mono text-red-400">{JSON.stringify(r).slice(0, 200)}</div>;
  }

  // Shared CRTA strip
  const ctag = typeof r.crtaTag === "string" ? r.crtaTag : undefined;
  const report = isRecord(r.report) ? r.report : undefined;
  const executiveSummary = report && isRecord(report.executiveSummary) ? report.executiveSummary : undefined;
  const findingSummary = isRecord(r.findingSummary) ? r.findingSummary : undefined;
  const statement = isRecord(r.statement) ? r.statement : undefined;
  const manifest = isRecord(r.manifest) ? r.manifest : undefined;
  const deliverables = manifest && isRecord(manifest.deliverables) ? manifest.deliverables : undefined;

  return (
    <div className="mt-3 rounded-lg border border-[#1a1a2e] bg-[#07070e] overflow-hidden text-xs font-mono">
      {/* Header strip */}
      <div className="flex items-center gap-4 px-3 py-2 border-b border-[#1a1a2e] flex-wrap">
        {ctag && <><span className="text-slate-400">CRTA</span><span className="text-emerald-400">{ctag}</span></>}
        {typeof r.determination === "string" && r.determination && <DetermChip det={r.determination} />}
        {typeof r.riskColor === "string" && r.riskColor && <span><RiskColorDot color={r.riskColor} /><span className={r.riskColor === "GREEN" ? "text-emerald-400" : r.riskColor === "AMBER" ? "text-amber-400" : "text-red-400"}>{r.riskColor}</span></span>}
        {typeof r.overallRisk === "string" && r.overallRisk && !r.riskColor && <span className={r.overallRisk === "LOW" ? "text-emerald-400" : r.overallRisk === "MODERATE" ? "text-amber-400" : "text-red-400"}>Risk: {r.overallRisk}</span>}
        {typeof r.coverageTrend === "string" && r.coverageTrend && <span className={r.coverageTrend === "IMPROVING" ? "text-emerald-400" : r.coverageTrend === "STABLE" ? "text-sky-400" : "text-amber-400"}>Trend: {r.coverageTrend}</span>}
        {r.submissionReady === true && <span className="text-emerald-400 border border-emerald-700 px-1.5 py-0.5 rounded">SUBMISSION READY</span>}
        {typeof r.pqTag === "string" && r.pqTag && <><span className="text-slate-400">PQ</span><span className="text-violet-400">{r.pqTag.slice(0, 32)}…</span></>}
      </div>

      {/* Metrics row */}
      <div className="px-3 py-2 grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-0.5 border-b border-[#1a1a2e]">
        {r.coveragePct != null && <><span className="text-slate-400">Coverage</span><span className="text-emerald-300">{String(r.coveragePct)}%</span></>}
        {r.controlCount != null && <><span className="text-slate-400">Controls</span><span className="text-slate-300">{String(r.controlCount)}</span></>}
        {r.rowCount != null && <><span className="text-slate-400">Rows</span><span className="text-slate-300">{String(r.rowCount)}</span></>}
        {r.totalItems != null && <><span className="text-slate-400">POAM items</span><span className="text-amber-400">{String(r.totalItems)}</span></>}
        {r.entryCount != null && <><span className="text-slate-400">ECI entries</span><span className="text-slate-300">{String(r.entryCount)}</span></>}
        {r.lineCount != null && <><span className="text-slate-400">JSONL lines</span><span className="text-slate-300">{String(r.lineCount)}</span></>}
        {r.completeness != null && <><span className="text-slate-400">Completeness</span><span className="text-emerald-300">{String(r.completeness)}/{String(r.totalExpected)} docs</span></>}
        {r.currentCoveragePct != null && <><span className="text-slate-400">Coverage</span><span className="text-emerald-300">{String(r.currentCoveragePct)}%</span></>}
      </div>

      {/* Deliverable preview */}
      <div className="px-3 py-2">
        {/* SAR executive summary */}
        {executiveSummary && (
          <div>
            <div className="text-slate-400 mb-1">EXECUTIVE SUMMARY EXTRACT</div>
            {Object.entries(executiveSummary).slice(0, 5).map(([k, v]) => (
              <div key={k} className="flex gap-2"><span className="text-slate-400 w-36 shrink-0">{k}</span><span className="text-slate-300 break-all">{String(v)}</span></div>
            ))}
          </div>
        )}
        {/* POAM items preview */}
        {Array.isArray(r.items) && (
          <div>
            <div className="text-slate-400 mb-1">POAM ITEMS</div>
            {(r.items as Array<Record<string,unknown>>).slice(0, 3).map((item) => (
              <div key={String(item.poamItemId)} className="mb-1.5">
                <span className={String(item.severity) === "HIGH" ? "text-red-400" : "text-amber-400"}>[{String(item.severity)}]</span>
                <span className="text-slate-400 ml-2">{String(item.poamItemId)}</span>
                <span className="text-slate-400 ml-2">{String(item.controlId)} — due {String(item.scheduledCompletion)}</span>
              </div>
            ))}
          </div>
        )}
        {/* Findings table preview */}
        {Array.isArray(r.rows) && (
          <div>
            <div className="text-slate-400 mb-1.5">FINDINGS TABLE (first 5 rows)</div>
            {(r.rows as Array<{controlId:string; title:string; findingCode:string; primaryEvidence:string}>).slice(0, 5).map((row) => (
              <div key={row.controlId} className="flex items-center gap-2 mb-0.5">
                <span className="text-slate-400 w-12 shrink-0">{row.controlId}</span>
                <FindingBadge code={row.findingCode} />
                <span className="text-slate-400 truncate flex-1">{row.title}</span>
              </div>
            ))}
            {findingSummary && <div className="mt-1 text-slate-400">Summary: S={String(findingSummary.S)} · S/P={String(findingSummary["S/P"])} · NS={String(findingSummary.NS)}</div>}
          </div>
        )}
        {/* Risk posture statement */}
        {statement && typeof statement.riskStatement === "string" && statement.riskStatement && (
          <div>
            <div className="text-slate-600 mb-1">RISK STATEMENT</div>
            <p className="text-slate-400 italic leading-relaxed">"{statement.riskStatement}"</p>
            <div className="mt-1 text-slate-600">Recommendation: <span className="text-sky-400">{String(statement.authorizationRecommendation).slice(0, 60)}…</span></div>
          </div>
        )}
        {/* ECI entries preview */}
        {Array.isArray(r.entries) && (
          <div>
            <div className="text-slate-600 mb-1">ECI ENTRIES (first 3)</div>
            {(r.entries as Array<{citation:string}>).slice(0, 3).map((e, i) => (
              <div key={i} className="text-slate-400 mb-0.5">{e.citation}</div>
            ))}
          </div>
        )}
        {/* CA report */}
        {typeof r.caRecommendation === "string" && r.caRecommendation && !statement && (
          <div>
            <div className="text-slate-600 mb-1">CA RECOMMENDATION</div>
            <div className="text-sky-300">{String(r.caRecommendation)}</div>
            <div className="mt-1 text-slate-600">Next report due: <span className="text-slate-400">{String(r.nextReportDue)}</span></div>
          </div>
        )}
        {/* Handoff manifest */}
        {deliverables && (
          <div>
            <div className="text-slate-600 mb-1">HANDOFF MANIFEST</div>
            {Object.entries(deliverables).map(([doc, id]) => (
              <div key={doc} className="flex items-center gap-2 mb-0.5">
                <span className={String(id) !== "PENDING" ? "text-emerald-400" : "text-slate-600"}>●</span>
                <span className="text-slate-500 flex-1">{doc}</span>
                <span className="text-slate-400">{String(id) !== "PENDING" ? "INCLUDED" : "PENDING"}</span>
              </div>
            ))}
          </div>
        )}
        {/* JSONL preview */}
        {typeof r.jsonlPreview === "string" && r.jsonlPreview && (
          <div>
            <div className="text-slate-600 mb-1">JSONL PREVIEW (3 lines)</div>
            <pre className="text-slate-500 text-[10px] overflow-x-auto leading-relaxed">{r.jsonlPreview.slice(0, 400)}</pre>
            <div className="mt-1 text-slate-600">Compatible with: Splunk · Elastic · Archer · XACTA · Drata · Vanta · RegScale</div>
          </div>
        )}
        {/* AO instructions (quantum seal) */}
        {Array.isArray(r.aoInstructions) && (
          <div>
            <div className="text-slate-600 mb-1">AO INSTRUCTIONS</div>
            {(r.aoInstructions as string[]).map((inst, i) => (
              <div key={i} className="text-slate-400 mb-0.5">{inst}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function AssessorReportGenPanel() {
  const [steps, setSteps] = useState<ReportStep[]>(makeSteps);
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);

  const updateStep = useCallback((id: string, patch: Partial<ReportStep>) =>
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s))), []);

  async function runStep(step: ReportStep) {
    updateStep(step.id, { status: "running", result: undefined });
    try {
      const body = step.buildBody();
      const r = await fetch(`${API}api/${step.endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await r.json();
      updateStep(step.id, { status: r.ok ? "pass" : "fail", result: data });
    } catch (err) {
      updateStep(step.id, { status: "fail", result: { error: String(err) } });
    }
  }

  async function runAll() {
    setRunning(true);
    setComplete(false);
    const fresh = makeSteps();
    setSteps(fresh);
    for (const s of fresh) await runStep(s);
    setRunning(false);
    setComplete(true);
  }

  const passCount = steps.filter((s) => s.status === "pass").length;
  const failCount = steps.filter((s) => s.status === "fail").length;
  const pct = Math.round(((passCount + failCount) / steps.length) * 100);

  const sealResult = steps.find((s) => s.id === "argq")?.result;
  const submissionReady = sealResult?.submissionReady as boolean | undefined;

  return (
    <div className="min-h-screen bg-[#03030a] text-slate-100 p-6 font-sans">

      {/* Menubar */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#07071a] border border-[#12122a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Assessor Report Generation — FAM-ARG
        </span>
        <span className="text-slate-400">GP-NP-119</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className={`h-2 w-2 rounded-full ${submissionReady ? "bg-emerald-400 animate-pulse" : "bg-slate-700"}`} />
          <span className="text-xs font-mono text-emerald-600 tracking-widest uppercase">
            FAM-ARG · GP-#2080–#2089 · GP-NP-119 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Assessor Report Generation</h1>
        <p className="text-slate-500 text-sm max-w-2xl leading-relaxed">
          Turns the compliance evidence package into actual assessor deliverables — the documents
          that land on an Authorizing Official's desk. Formatted SAR, POAM with milestones,
          executive summary, findings table, evidence citation index, risk posture statement,
          continuous authorization report, assessor handoff bundle, JSONL audit trail export,
          and a PQ-sealed final submission.
        </p>

        {/* System strip */}
        <div className="mt-4 flex items-center gap-3 px-3 py-2 rounded-lg bg-[#07071a] border border-[#12122a] text-xs font-mono">
          <span className="text-slate-600">SYSTEM</span>
          <span className="text-sky-400">{DEMO_SYSTEM}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600">COVERAGE</span>
          <span className={`font-bold ${DEMO_COVERAGE_PCT >= 80 ? "text-emerald-400" : "text-amber-400"}`}>{DEMO_COVERAGE_PCT}%</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600">OPEN GAPS</span>
          <span className={DEMO_GAPS.length === 0 ? "text-emerald-400" : "text-amber-400"}>{DEMO_GAPS.length}</span>
        </div>

        {/* Reg badges */}
        <div className="mt-3 flex flex-wrap gap-2">
          {["NIST SP 800-53A", "SP 800-37 Rev 2", "SP 800-115", "SP 800-137", "CMMC L2 Assessment", "OMB A-130", "DoD CMMC Scoping", "OSCAL 1.1.2", "SP 800-208 ML-KEM-768"].map((r) => (
            <span key={r} className="px-2 py-0.5 rounded text-xs font-mono bg-[#07071a] text-emerald-600 border border-emerald-950">{r}</span>
          ))}
        </div>
      </div>

      {/* Progress */}
      {(running || complete) && (
        <div className="mb-6">
          <div className="flex justify-between text-xs font-mono text-slate-600 mb-1">
            <span>{passCount + failCount}/{steps.length} deliverables generated · {pct}%</span>
            <span>{passCount} PASS · {failCount} FAIL</span>
          </div>
          <div className="h-px rounded-full bg-[#12122a] overflow-hidden">
            <div className={`h-full transition-all duration-700 ${failCount > 0 ? "bg-red-600" : "bg-emerald-600"}`} style={{ width: `${pct}%` }} />
          </div>
          {complete && failCount === 0 && (
            <div className="mt-3 px-4 py-3 rounded-xl bg-emerald-950/30 border border-emerald-800/30 text-emerald-400 text-sm font-mono">
              ✓ All {steps.length} FAM-ARG deliverables generated · PQ-sealed submission package ready for Authorizing Official
            </div>
          )}
        </div>
      )}

      {/* Controls */}
      <div className="mb-8 flex gap-3">
        <button
          onClick={runAll}
          disabled={running}
          className="px-5 py-2.5 rounded-lg bg-[#091410] hover:bg-[#0e1e18] border border-emerald-800/40 hover:border-emerald-700/60 disabled:opacity-50 text-emerald-300 font-semibold text-sm transition-colors"
        >
          {running ? "Generating Deliverables…" : "Generate All Assessor Deliverables"}
        </button>
        <button
          onClick={() => { setSteps(makeSteps()); setComplete(false); }}
          disabled={running}
          className="px-4 py-2.5 rounded-lg border border-[#12122a] hover:border-slate-700 text-slate-600 hover:text-slate-400 text-sm transition-colors disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      {/* Steps */}
      <div className="relative">
        <div className="absolute left-[7px] top-2 bottom-12 w-px bg-[#12122a]" />
        <div className="space-y-4">
          {steps.map((step, idx) => (
            <div key={step.id} className="relative pl-6">
              <div className="absolute left-0 top-2">
                <StepStatusDot status={step.status} />
              </div>
              <div className={`rounded-xl border p-5 transition-all duration-300 ${
                step.status === "pass" ? "border-emerald-900/40 bg-emerald-950/10"
                : step.status === "fail" ? "border-red-900/40 bg-red-950/10"
                : step.status === "running" ? "border-amber-800/30"
                : "border-[#12122a] bg-[#05050e]"
              }`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <span className="text-xs font-mono text-slate-400">{String(idx + 1).padStart(2, "0")}</span>
                      <span className="text-xs font-mono text-slate-600">{step.gp}</span>
                      <span className="text-xs font-mono text-emerald-700">{step.receipt}</span>
                      <span className="text-xs font-mono text-sky-800 border border-sky-900 px-1 rounded">{step.deliverable}</span>
                    </div>
                    <h3 className="font-semibold text-white text-sm">{step.name}</h3>
                    <div className="text-xs text-slate-600 font-mono">{step.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs font-mono ${step.status === "pass" ? "text-emerald-400" : step.status === "fail" ? "text-red-400" : step.status === "running" ? "text-amber-400 animate-pulse" : "text-slate-600"}`}>
                      {step.status.toUpperCase()}
                    </span>
                    <button
                      onClick={() => runStep(step)}
                      disabled={running}
                      className="px-2 py-1 text-xs rounded bg-[#0e0e1e] hover:bg-[#181830] text-slate-500 hover:text-slate-300 transition-colors disabled:opacity-40 font-mono"
                    >
                      Run
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-500 leading-relaxed">{step.description}</p>
                <div className="mt-1 text-xs font-mono text-slate-400">{step.regulatory}</div>
                <ResultCard step={step} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-10 border-t border-[#12122a] pt-6 text-xs font-mono text-slate-400">
        <div className="mb-1 text-slate-600">REPORT POSTURE</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-1">
          <div>SAR: S/S-P/NS findings per SP 800-53A</div>
          <div>POAM: CA-5 milestone schedule, 30/90/180 day SLA</div>
          <div>OSCAL 1.1.2: import-ready for Archer, XACTA, RegScale</div>
          <div>JSONL: SIEM/GRC machine-readable audit trail</div>
          <div>Risk posture: AO/ISSO co-signable statement</div>
          <div>PQ seal: ML-KEM-768/SHA-384 AO submission anchor</div>
        </div>
      </div>
    </div>
  );
}
