// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Compliance Brief Generator
//
//  Given a discipline + a compliance target (CMMC L2, IEC 62443 Level 2,
//  10 CFR 73.54, DO-178C DAL-B, NERC CIP, NQA-1 ...), returns a ready-to-use
//  scout brief: job description text, requirement bullets, keyword seed list,
//  BEM weight hints biased toward regulatory depth, and a list of regulatory
//  standards the ideal candidate covers.
//
//  Templates are deterministic (no LLM). Recruiters can edit the generated
//  text before creating a scout — this is a starting point, not a final draft.
// ─────────────────────────────────────────────────────────────────────────────

import { Router } from "express";
import {
  computeRegulatoryComposition,
  getTree,
  type RegDepthTier,
} from "../services/regulatoryComposition.js";

export const recruitComplianceRouter = Router();

// ── Compliance target definitions ─────────────────────────────────────────────

interface ComplianceTarget {
  id: string;
  label: string;
  shortName: string;
  disciplines: string[]; // which discipline IDs this target applies to
  description: string;
  requiredStandards: string[]; // regulatory node IDs from those trees
  briefTemplate: string;
  requirementsTemplate: string;
  keywords: string[];
  bemHints: Record<string, number>; // cell → suggested weight boost (additive to defaults)
  typicalRoles: string[];
}

const COMPLIANCE_TARGETS: ComplianceTarget[] = [
  {
    id: "cmmc-l2",
    label: "CMMC Level 2 — DoD Supply Chain",
    shortName: "CMMC L2",
    disciplines: ["ics-cybersecurity", "satellite-leo", "embedded-rtos"],
    description: "110 NIST SP 800-171 practices — the threshold for handling CUI on DoD contracts.",
    requiredStandards: ["cmmc", "nistcsf", "sp80053", "iam", "purduemodel"],
    briefTemplate: `We are seeking a Cybersecurity Engineer — CMMC Level 2 to support our DoD program's compliance posture for Controlled Unclassified Information (CUI). The role drives NIST SP 800-171 implementation, prepares evidence for C3PAO assessment, and maintains our System Security Plan (SSP) and Plan of Action & Milestones (POA&M). Works across IT and OT boundaries in an Agile/DevSecOps delivery environment.`,
    requirementsTemplate: `• NIST SP 800-171 r2 implementation — all 110 practices across 14 families\n• System Security Plan (SSP) authoring and maintenance\n• POA&M management and milestone tracking\n• CUI identification, marking, and handling procedures\n• CMMC Level 2 assessment preparation and C3PAO coordination\n• Multi-factor authentication (MFA) and identity management (IAM/PAM)\n• Incident response planning and execution (IR.2.092–IR.2.093)\n• Configuration management and change control (CM family)\n• Vulnerability scanning and remediation (SI.2.216–SI.3.219)\n• Audit log collection and review (AU family)`,
    keywords: ["cmmc","nist sp 800-171","cui","c3pao","ssp","poam","iam","mfa","siem","vulnerability-management","incident-response","configuration-management","access-control","audit"],
    bemHints: { K: 0.5, C: 0.5, T: 0.5, E: 0.5 },
    typicalRoles: ["Cybersecurity Engineer", "CMMC Compliance Analyst", "Security Control Assessor", "System Security Plan Author", "GRC Analyst — DoD"],
  },
  {
    id: "iec62443-l2",
    label: "IEC 62443 Security Level 2 — OT/ICS",
    shortName: "IEC 62443 SL2",
    disciplines: ["ics-cybersecurity", "instrumentation-controls"],
    description: "SL-2 protection against intentional violation using simple means — the baseline for process plant OT security.",
    requiredStandards: ["iec62443", "iec62443-2-1", "iec62443-3-3", "purduemodel", "nistcsf"],
    briefTemplate: `We are seeking an OT/ICS Cybersecurity Engineer to lead IEC 62443 Security Level 2 implementation across our industrial control environment. The role owns the Cyber Security Management System (CSMS) per IEC 62443-2-1, conducts Security Requirements Specifications (SRS) per IEC 62443-3-3, and drives zone-and-conduit network segmentation aligned to the Purdue Model. Interfaces with the plant DCS/SCADA team and with the IT security organization.`,
    requirementsTemplate: `• IEC 62443-2-1 CSMS design and gap assessment\n• Security Requirements Specification (SRS) per IEC 62443-3-3 SL-2\n• Zone and conduit design using the Purdue Model (Levels 0–4)\n• Security Level (SL) assessment and target SL documentation\n• Network segmentation: DMZ design, firewall rules, unidirectional gateways\n• Asset inventory and vulnerability management for OT assets\n• Patch management for PLC/DCS firmware — offline patching procedures\n• Incident response aligned to NIST CSF Respond/Recover\n• IEC 62443-2-4 supply chain security requirements for OT vendors\n• Integration with process safety (IEC 61511 / SIS) and physical security`,
    keywords: ["iec-62443","iec-62443-3-3","iec-62443-2-1","iec-62443-4-2","csms","srs","sl-2","zones-conduits","purdue","dcs","scada","plc","ot-network","nist-csf","nerc-cip"],
    bemHints: { K: 0.3, C: 0.5, T: 0.5, E: 0.3 },
    typicalRoles: ["OT Cybersecurity Engineer", "ICS Security Architect", "IEC 62443 Lead", "Industrial Cybersecurity Analyst", "OT Security Consultant"],
  },
  {
    id: "10cfr7354",
    label: "10 CFR 73.54 — Nuclear Cyber Security",
    shortName: "10 CFR 73.54",
    disciplines: ["ics-cybersecurity", "instrumentation-controls"],
    description: "NRC-mandated cyber security program for digital I&C in licensed nuclear facilities.",
    requiredStandards: ["10cfr7354", "iec62443", "nistcsf", "ieee603", "purduemodel"],
    briefTemplate: `We are seeking a Nuclear Cyber Security Engineer to implement and maintain the NRC-approved Cyber Security Plan (CSP) under 10 CFR 73.54. The role supports cyber security assessments of Critical Digital Assets (CDAs) across all four levels of defense-in-depth, drives the 54-Milestone Implementation Plan, and provides technical interface with the NRC Regional Inspectors. Deep understanding of both the digital I&C safety basis (IEEE 603) and OT security frameworks (IEC 62443) is required.`,
    requirementsTemplate: `• 10 CFR 73.54 Cyber Security Plan maintenance and implementation\n• Critical Digital Asset (CDA) identification and scoping\n• Defense-in-depth levels 1–4 assessment and gap closure\n• 54-Milestone Implementation Schedule tracking and reporting\n• NRC inspection support — resident inspector interface\n• Digital I&C security assessments — PLC/DCS/SCADA in nuclear context\n• IEEE 603 safety/security interface — independence and diversity analysis\n• Corrective Action Program (CAP) for cyber findings\n• Change management for CDAs — cyber impact review for plant modifications\n• Portable/transportable device control program`,
    keywords: ["10cfr73.54","73.54","nuclear cyber","cda","critical digital asset","cyber security plan","csp","defense-in-depth","54-milestone","nrc","ieee-603","digital-i&c","dcs","scada"],
    bemHints: { K: 0.5, C: 0.5, E: 0.5, T: 0.3 },
    typicalRoles: ["Nuclear Cyber Security Engineer", "CDA Assessor", "Cyber Security Plan Analyst", "Digital I&C Security Lead", "NRC Cyber Inspector Liaison"],
  },
  {
    id: "do178c-dal-b",
    label: "DO-178C DAL B — Airborne/Defense Software",
    shortName: "DO-178C DAL B",
    disciplines: ["embedded-rtos"],
    description: "Design Assurance Level B — catastrophic failure condition. Minimum 65 objectives, MC/DC coverage required.",
    requiredStandards: ["do178c", "do330", "iec61508", "misra", "milstd882"],
    briefTemplate: `We are seeking an Embedded Software Engineer — DO-178C DAL B to develop and verify safety-critical avionics / defense firmware. The role owns software planning, requirements-based testing, MC/DC coverage analysis, and qualification of software tools under DO-330. Works within a formal Software Development Plan (SDP) and Software Quality Assurance Plan (SQAP) against a certification authority baseline (FAA/EASA or DoD DER).`,
    requirementsTemplate: `• DO-178C planning — SDP, SQAP, SVP, SCMP authoring and reviews\n• Requirements traceability: system → software high-level → low-level → source code\n• Structural coverage analysis: statement, decision, MC/DC (DAL B minimum)\n• Tool Qualification per DO-330 (TQL levels for analysis and testing tools)\n• MISRA C/C++ compliance — static analysis (Polyspace, LDRA, CodeSonar)\n• Model-based design qualification per DO-331 (if Simulink/MATLAB target)\n• Formal review participation: SRR, PDR, CDR, TRR per ARP 4754A\n• Real-time OS target: VxWorks Cert / INTEGRITY-178 or QNX SDP\n• MIL-STD-882 system safety interface — software hazard analysis\n• Configuration management under DO-178C Section 7 (baseline, problem reports)`,
    keywords: ["do-178c","dal-b","dal b","mc/dc","mcdc","do-330","tool-qualification","misra","vxworks","qnx","integrity-178","structural-coverage","requirements-traceability","arinctraceability","arp4754a","srd","sdd"],
    bemHints: { K: 0.3, C: 0.8, T: 0.5, M: 0.2 },
    typicalRoles: ["DO-178C Software Engineer", "Avionics Safety Software Engineer", "Embedded Certification Lead", "Software Verification & Validation Engineer", "DAL B Software Architect"],
  },
  {
    id: "nerc-cip",
    label: "NERC CIP — Bulk Electric System Cyber",
    shortName: "NERC CIP",
    disciplines: ["ics-cybersecurity"],
    description: "NERC CIP v7 mandatory reliability standards for BES cyber systems at medium- and high-impact facilities.",
    requiredStandards: ["nerccip", "nerccip007", "nerccip010", "nerccip013", "nistcsf"],
    briefTemplate: `We are seeking a NERC CIP Compliance Engineer to own the cyber security compliance program for Bulk Electric System (BES) assets at our generation and transmission facilities. The role manages BES Cyber System (BCSI) identification, physical and electronic security perimeter maintenance, and audit evidence packages for NERC audits. Interfaces with operations technology teams on CIP-007 patch management, CIP-010 configuration monitoring, and CIP-013 supply chain security.`,
    requirementsTemplate: `• NERC CIP v7 compliance — CIP-002 through CIP-014 asset classification\n• BES Cyber System Inventory (BCSI) maintenance and annual review\n• Electronic Security Perimeter (ESP) and Physical Security Perimeter (PSP) design\n• CIP-007-6 system security management — ports/services, patch management, anti-malware\n• CIP-010-3 configuration management — baseline monitoring, change management\n• CIP-013-1 supply chain risk management — vendor risk assessments\n• CIP-011 information protection — BCSI handling and disposal\n• Evidence management for NERC Regional audit readiness\n• Violation management and mitigation planning (FFT vs. Self-Report)\n• OT patch management — offline patching, compensating measures`,
    keywords: ["nerc-cip","nerc","cip-007","cip-010","cip-013","bcs","bes","bulk-electric","esp","psp","bcsi","patch-management","configuration-monitoring","supply-chain-cyber","nerc-audit"],
    bemHints: { K: 0.3, C: 0.5, T: 0.3, E: 0.5 },
    typicalRoles: ["NERC CIP Compliance Engineer", "BES Cyber Security Analyst", "Grid Cybersecurity Specialist", "OT Compliance Specialist — Utility", "NERC Audit Lead"],
  },
  {
    id: "nqa1-nuclear-qa",
    label: "NQA-1 — Nuclear Quality Assurance",
    shortName: "NQA-1",
    disciplines: ["nuclear-dd", "reactor-engineering"],
    description: "ASME NQA-1 quality assurance requirements for nuclear facilities — 18 criteria, supplier qualification, audit program.",
    requiredStandards: ["nqa1", "10cfr50b", "10cfr50", "doe413", "asme"],
    briefTemplate: `We are seeking a Nuclear Quality Assurance Specialist / QA Engineer to implement and maintain an NQA-1 Quality Assurance Program (QAP) for nuclear construction, decommissioning, or operations. The role leads nuclear quality audits, manages supplier qualification under NQA-1 Part II, and interfaces with the NRC or DOE oversight on 10 CFR 50 Appendix B / 10 CFR 830 compliance. Experience with the DOE O 413.3B capital project framework is strongly preferred.`,
    requirementsTemplate: `• NQA-1 Quality Assurance Program development and maintenance (18 criteria)\n• 10 CFR 50 Appendix B / 10 CFR 830 Subpart A compliance\n• Nuclear Quality Audits — lead and independent assessor roles\n• Supplier qualification: qualified suppliers list (QSL), audit, survey\n• Corrective Action Program (CAP / condition reports) management\n• Document and records management — controlled documents, QA records vault\n• Non-conformance reporting (NCR) and disposition\n• DOE O 413.3B interface — quality requirements for capital projects\n• ASME NQA-1 Part I Basic Requirements — procurement, design, manufacturing\n• Dedication of commercial-grade items (CGI/CGD)`,
    keywords: ["nqa-1","nqa1","10cfr50-appendix-b","nuclear-qa","quality-assurance-program","qap","nuclear-audit","supplier-qualification","corrective-action","cap","10cfr830","asme-nqa","cgi","cgd","commercial-grade"],
    bemHints: { K: 0.3, C: 0.5, T: 0.3, E: 0.5 },
    typicalRoles: ["Nuclear QA Engineer", "NQA-1 Auditor", "Nuclear Quality Specialist", "CAP Evaluator", "DOE Quality Oversight Lead"],
  },
  {
    id: "iec61508-sil2",
    label: "IEC 61508 SIL 2 — Functional Safety",
    shortName: "IEC 61508 SIL 2",
    disciplines: ["instrumentation-controls", "embedded-rtos"],
    description: "Safety Integrity Level 2 — probability of failure on demand (PFD avg) 10⁻³ to 10⁻². Covers E/E/PE safety-related systems.",
    requiredStandards: ["iec61508", "iec61511", "isa84", "sil", "hazop"],
    briefTemplate: `We are seeking a Functional Safety Engineer (IEC 61508 / IEC 61511 SIL 2) to design, verify, and validate Safety Instrumented Systems for process industry or industrial automation applications. The role leads SIL determination (HAZOP/LOPA), performs SIL verification calculations (RRF/PFDavg), and manages the functional safety lifecycle from concept through proof testing. Interfaces with process engineers, I&C designers, and third-party functional safety assessors (TÜV/CFSE).`,
    requirementsTemplate: `• SIL determination: HAZOP/LOPA facilitation, risk graph, protection layer analysis\n• SIL verification: PFDavg, RRF, β-factor calculations (PFDCALC / exSILentia)\n• Functional Safety Management Plan (FSMP) per IEC 61508 / IEC 61511\n• Safety Requirements Specification (SRS) authoring and traceability\n• Logic solver selection and SIL certification review — Triconex, Pilz, ABB 800xA\n• Proof test procedure development and frequency optimization\n• IEC 61511 Clause 5 FSM compliance — factory and site acceptance testing (FAT/SAT)\n• Third-party functional safety assessment interface (TÜV, CFSE)\n• Incident investigation using IEC 61511 MOC (management of change)\n• Integration with DCS/BPCS and mechanical protection devices`,
    keywords: ["iec-61508","iec-61511","isa-84","sil","sil-2","sil-3","pfd","hazop","lopa","safety-instrumented-system","sis","logic-solver","sil-verification","cfse","functional-safety-engineer","safety-lifecycle"],
    bemHints: { K: 0.3, C: 0.5, T: 0.5, E: 0.2 },
    typicalRoles: ["Functional Safety Engineer", "SIS Lead Engineer", "SIL Verification Analyst", "Safety I&C Engineer", "Process Safety Specialist — SIL"],
  },
  {
    id: "marssim-fss",
    label: "MARSSIM Final Status Survey — Nuclear D&D",
    shortName: "MARSSIM FSS",
    disciplines: ["nuclear-dd", "radiation-protection"],
    description: "Multi-Agency Radiation Survey and Site Investigation Manual — the governing methodology for nuclear site release decisions.",
    requiredStandards: ["marssim", "dcgl", "fss", "10cfr20", "nureg1757"],
    briefTemplate: `We are seeking a MARSSIM Radiological Survey Specialist to lead final status survey (FSS) planning and execution at a nuclear decommissioning site. The role designs MARSSIM-compliant survey units, establishes Derived Concentration Guideline Levels (DCGLs), executes scans and systematic measurements, and prepares the FSS Report that supports NRC License Termination Plan (LTP) approval. Familiarity with NRC NUREG-1757 and the ALARA dose optimization framework is required.`,
    requirementsTemplate: `• MARSSIM survey design — class areas, survey unit sizes, sample densities\n• DCGL calculation — RESRAD-OFFSITE, derived from 10 CFR Part 20 Subpart E\n• Scan survey: Ludlum/Mirion instruments, ISOCS in-situ gamma, HPGe analysis\n• Statistical survey methods: WRS test, Sign test, hypothesis formulation\n• FSS report authoring — NUREG-1757 Vol. 2 format compliance\n• License Termination Plan (LTP) support — dose modeling, survey data package\n• Corrective Action for elevated areas — biased sampling, confirmatory surveys\n• ALARA evaluation for residual radioactivity — dose optimization\n• QA/QC for radiological survey data — data package validation\n• NRC inspection and FSSP Confirmatory Survey coordination`,
    keywords: ["marssim","dcgl","fss","final-status-survey","10cfr20","nureg-1757","resrad","alara","hpge","in-situ-gamma","wrs-test","sign-test","survey-unit","class-area","ltp","license-termination"],
    bemHints: { K: 0.3, C: 0.5, T: 0.5, E: 0.3 },
    typicalRoles: ["Radiological Survey Specialist", "MARSSIM Surveyor", "Health Physicist — Decommissioning", "FSS Lead", "Radiological Engineer — License Termination"],
  },
];

// ── Routes ────────────────────────────────────────────────────────────────────

/**
 * GET /api/recruit/compliance-targets
 * Returns available compliance targets, optionally filtered by discipline.
 */
recruitComplianceRouter.get("/compliance-targets", (req, res) => {
  const disciplineId = req.query.disciplineId as string | undefined;
  const targets = disciplineId
    ? COMPLIANCE_TARGETS.filter((t) => t.disciplines.includes(disciplineId))
    : COMPLIANCE_TARGETS;

  res.json({
    targets: targets.map((t) => ({
      id: t.id,
      label: t.label,
      shortName: t.shortName,
      disciplines: t.disciplines,
      description: t.description,
      typicalRoles: t.typicalRoles,
    })),
  });
});

/**
 * POST /api/recruit/compliance-brief
 * Generate a ready-to-use scout brief from a compliance target.
 *
 * Body: { complianceTargetId: string, disciplineId: string }
 * Returns: full brief object suitable for creating a scout.
 */
recruitComplianceRouter.post("/compliance-brief", (req, res) => {
  const { complianceTargetId, disciplineId } = req.body as {
    complianceTargetId?: string;
    disciplineId?: string;
  };

  if (!complianceTargetId) {
    return res.status(400).json({ error: "complianceTargetId is required" });
  }

  const target = COMPLIANCE_TARGETS.find((t) => t.id === complianceTargetId);
  if (!target) {
    return res.status(404).json({ error: "Compliance target not found" });
  }

  const effectiveDiscipline = disciplineId ?? target.disciplines[0];

  // Compute what the regulatory tree looks like for this discipline.
  const tree = getTree(effectiveDiscipline);
  const requiredNodes = tree
    ? tree.filter((n) => target.requiredStandards.includes(n.id))
    : [];

  // Build a gap analysis description from the required standards.
  const gapAnalysis = requiredNodes.length > 0
    ? `Candidates must cover: ${requiredNodes.map((n) => n.label).join(", ")}. `
      + `A complete ${target.shortName} practitioner will bridge at least `
      + `${Math.ceil(requiredNodes.length * 0.6)} of these standards with demonstrated implementation experience.`
    : `No specific regulatory tree defined for this discipline.`;

  return res.json({
    complianceTargetId: target.id,
    label: target.label,
    shortName: target.shortName,
    disciplineId: effectiveDiscipline,
    description: target.description,
    // Ready-to-paste scout fields:
    brief: target.briefTemplate,
    requirements: target.requirementsTemplate,
    keywords: target.keywords,
    bemHints: target.bemHints,
    typicalRoles: target.typicalRoles,
    requiredStandards: requiredNodes.map((n) => ({
      id: n.id,
      label: n.label,
      weight: n.weight,
    })),
    gapAnalysis,
  });
});

/**
 * POST /api/recruit/rcs
 * Compute Regulatory Composition Score for a tag set.
 * Lightweight endpoint — called inline when displaying candidate rows.
 *
 * Body: { tags: string[], disciplineId: string }
 */
recruitComplianceRouter.post("/rcs", (req, res) => {
  const { tags, disciplineId } = req.body as {
    tags?: string[];
    disciplineId?: string;
  };

  if (!Array.isArray(tags) || !disciplineId) {
    return res.status(400).json({ error: "tags (array) and disciplineId are required" });
  }

  const result = computeRegulatoryComposition(tags, disciplineId);
  if (!result) {
    return res.json({ score: 0, depth: "none" as const, covered: [], bridged: [], gaps: [], chains: [] });
  }

  return res.json(result);
});
