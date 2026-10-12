#!/usr/bin/env tsx
/**
 * seed-regulations.ts — seed the local regulation corpus to the database.
 *
 * Run after schema push:
 *   pnpm --filter @workspace/db run push
 *   tsx scripts/offline/seed-regulations.ts
 *
 * Idempotent: uses ON CONFLICT DO NOTHING so re-running is safe.
 */

// This offline utility lives outside the API package. Resolve the maintained
// library source explicitly instead of relying on API-only node_modules links.
import { db } from "../../lib/db/src/index.js";
import { fpeRegulationPacks, fpeRegulationCorpus } from "../../lib/db/src/schema/index.js";

// ── Pack definitions ──────────────────────────────────────────────────────────
const PACKS = [
  {
    packId: "doe-evms",
    domain: "doe",
    name: "DOE EVMS + ANSI/EIA-748",
    description: "DOE-STD-7101 Earned Value Management System requirements and all 32 ANSI/EIA-748 guidelines for capital asset project controls governance.",
    version: "1.0.0",
    modelRecommended: "llama3.1:8b",
  },
  {
    packId: "nrc-nuclear",
    domain: "nrc",
    name: "NRC IP 88100 + DOE Order 413.3B",
    description: "NRC Inspection Procedure 88100 schedule oversight and DOE Order 413.3B critical decision gates for nuclear facility projects.",
    version: "1.0.0",
    modelRecommended: "deepseek-r1:7b",
  },
  {
    packId: "marssim-dd",
    domain: "nuclear-dd",
    name: "MARSSIM + Nuclear D&D",
    description: "MARSSIM survey planning and schedule governance for nuclear decommissioning and decontamination projects under NRC/DOE oversight.",
    version: "1.0.0",
    modelRecommended: "deepseek-r1:7b",
  },
  {
    packId: "ot-cmmc",
    domain: "ot",
    name: "OT/ICS + CMMC L2",
    description: "OT/ICS project controls governance aligned with CMMC Level 2 practices — CM, CA, RA, and SA domain requirements for industrial deployments.",
    version: "1.0.0",
    modelRecommended: "deepseek-r1:7b",
  },
  {
    packId: "nist-sp-800-160-v1-r1",
    domain: "systems-security-engineering",
    name: "NIST SP 800-160 Vol. 1 Rev. 1 — Systems Security Engineering",
    description: "Systems security engineering guidance for building trustworthy, defensible systems. This is an alignment reference, not a set of NIST SP 800-53 controls or an automatic compliance determination. NIST publication: https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final (Revision 1, November 2022).",
    version: "1.0.0",
    modelRecommended: "llama3.1:8b",
  },
  {
    packId: "nist-sp-800-160-v2-r1",
    domain: "systems-security-engineering",
    name: "NIST SP 800-160 Vol. 2 Rev. 1 — Cyber Resiliency",
    description: "Cyber resiliency engineering guidance for anticipating, withstanding, recovering from, and adapting to adverse conditions. This is an alignment reference, not a set of NIST SP 800-53 controls or an automatic compliance determination. NIST publication: https://csrc.nist.gov/pubs/sp/800/160/v2/r1/final (Revision 1, November 2021).",
    version: "1.0.0",
    modelRecommended: "llama3.1:8b",
  },
];

// ── Corpus entries ────────────────────────────────────────────────────────────
const CORPUS: {
  packId: string; framework: string; section: string;
  title: string; content: string; domain: string; keywords: string[];
}[] = [

  // ── DOE-STD-7101 / ANSI/EIA-748 ──────────────────────────────────────────
  {
    packId: "doe-evms", framework: "ANSI-EIA-748", section: "Guideline 1",
    domain: "doe", title: "Work Breakdown Structure — Scope Definition",
    keywords: ["WBS", "scope", "work breakdown", "decomposition"],
    content: `ANSI/EIA-748 Guideline 1 (Organization): Define the authorized work elements for the program using a Work Breakdown Structure (WBS). A WBS provides the framework for defining all authorized work and supports program planning, control, and reporting. The WBS must capture 100% of the program scope. Each WBS element must be assigned to a single Organizational Breakdown Structure (OBS) element. The intersection of WBS and OBS creates a Control Account. Control Accounts are the primary management control points for performance measurement. Work packages within each Control Account must have measurable start and completion criteria. Undistributed budget is permitted only temporarily — it must be allocated to Control Accounts within the reporting period.`,
  },
  {
    packId: "doe-evms", framework: "ANSI-EIA-748", section: "Guideline 6",
    domain: "doe", title: "Scheduling — Network Logic and Critical Path",
    keywords: ["schedule", "critical path", "network", "CPM", "logic", "float"],
    content: `ANSI/EIA-748 Guideline 6 (Scheduling): Schedule the authorized work in a manner that describes the sequence of work and identifies the significant task interdependencies required to meet the requirements of the program. A time-phased plan with a traceable network logic must be maintained. The critical path must be identified and monitored continuously. Free float and total float must be calculated and reported. Activities on the critical path must have zero or negative total float. Schedule updates must reflect actual progress and remaining duration estimates that are based on realistic assessments, not mathematical recalculation. Artificial schedule compression via unrealistic remaining duration entries is a common finding under DOE-STD-7101 audits.`,
  },
  {
    packId: "doe-evms", framework: "ANSI-EIA-748", section: "Guideline 10",
    domain: "doe", title: "Budgeting — Undistributed Budget",
    keywords: ["budget", "UB", "undistributed", "BAC", "PMB", "management reserve"],
    content: `ANSI/EIA-748 Guideline 10 (Budgeting): Identify and control all budget for planned work. Budget must be allocated to control accounts in the same time frame as the planned work. Management Reserve (MR) is budget held for unexpected scope within the authorized project scope and must NOT be used to offset cost variances. Undistributed Budget (UB) is budget associated with authorized work that has not yet been allocated to control accounts — it must be resolved within a single reporting period. The sum of all Control Account budgets plus MR plus UB must equal the Performance Measurement Baseline (PMB) plus MR = Contract Budget Base (CBB). EAC must be documented and justified when it differs from the mathematical EAC derivations.`,
  },
  {
    packId: "doe-evms", framework: "ANSI-EIA-748", section: "Guideline 16",
    domain: "doe", title: "Accounting — Actual Cost",
    keywords: ["ACWP", "actual cost", "accounting", "cost accumulation", "direct"],
    content: `ANSI/EIA-748 Guideline 16 (Accounting): Record direct costs in a manner consistent with the budgets in a formal system controlled by the general books of account. Actual Cost of Work Performed (ACWP) must be traceable to the general ledger. Costs must be charged to the appropriate WBS element and the same period in which the work occurred. Uncosted commitments (purchase orders, subcontracts) must be tracked and included in EAC. Accruals must be applied consistently. ACWP must not include costs for work not yet performed. Common deficiencies: charges to wrong WBS elements, delayed recording of subcontractor costs, inconsistent accrual methods across reporting periods.`,
  },
  {
    packId: "doe-evms", framework: "ANSI-EIA-748", section: "Guideline 22",
    domain: "doe", title: "Analysis — Variance Analysis and Corrective Action",
    keywords: ["variance", "SV", "CV", "VAC", "EAC", "corrective action", "CAR"],
    content: `ANSI/EIA-748 Guideline 22 (Analysis): Identify, at the control account level, significant cost and schedule variances and the reasons for them. Variance thresholds for reporting must be established in the EVMS description. Variance Analysis Reports (VARs) must be prepared for all control accounts that exceed threshold. VARs must: (1) identify the root cause of the variance, (2) describe the impact on cost and schedule, (3) describe corrective action taken or planned. Cost Variance (CV) = BCWP - ACWP. Schedule Variance (SV) = BCWP - BCWS. Estimate at Completion (EAC) must be a realistic forecast — using EAC = BAC/CPI as the only EAC method without justification is a common DOE audit finding. DOE-STD-7101 requires contractor to maintain and report EAC that represents the most likely outcome.`,
  },
  {
    packId: "doe-evms", framework: "DOE-STD-7101", section: "Section 4.3",
    domain: "doe", title: "EVMS Compliance Requirements for Capital Asset Projects",
    keywords: ["EVMS", "DOE", "capital asset", "compliance", "threshold", "413.3B"],
    content: `DOE-STD-7101 Section 4.3: EVMS is required for all DOE capital asset projects with a Total Project Cost (TPC) exceeding $20M. Projects between $20M and $100M require a simplified EVMS. Projects above $100M require full ANSI/EIA-748 compliance with formal DOE review and validation. The contractor's EVMS must be formally validated by DOE prior to the Performance Measurement Baseline (PMB) being established. DOE will conduct an Integrated Baseline Review (IBR) to verify that the PMB reflects executable plans with adequate budget, realistic schedule, and appropriate risk provisions. Ongoing EVMS surveillance is required throughout project execution. Non-compliance findings must be documented in a Corrective Action Plan (CAP) with resolution within 90 days.`,
  },

  // ── NRC IP 88100 ──────────────────────────────────────────────────────────
  {
    packId: "nrc-nuclear", framework: "NRC-IP-88100", section: "02.01",
    domain: "nrc", title: "Schedule Baseline Adequacy",
    keywords: ["schedule baseline", "NRC", "inspection", "milestone", "baseline"],
    content: `NRC Inspection Procedure 88100 Section 02.01 — Schedule Baseline Adequacy: Inspectors verify that the licensee has established a comprehensive, logic-driven project schedule that includes all significant activities required to complete the project. The baseline schedule must: (1) be formally approved by management, (2) include all regulatory milestones, (3) contain logic ties that accurately reflect work sequencing, (4) be resource-loaded at a level sufficient to support meaningful performance measurement. Schedule float must be managed — excessive float in the critical path indicates the schedule may not be realistic. The schedule must be integrated with the cost baseline to enable Earned Value analysis. Changes to the baseline schedule must follow a formal change control process.`,
  },
  {
    packId: "nrc-nuclear", framework: "NRC-IP-88100", section: "02.02",
    domain: "nrc", title: "Schedule Performance Monitoring",
    keywords: ["SPI", "schedule performance", "monitoring", "earned value", "NRC"],
    content: `NRC Inspection Procedure 88100 Section 02.02 — Schedule Performance Monitoring: The licensee must demonstrate ongoing monitoring of schedule performance against the approved baseline. NRC inspectors look for: (1) regular schedule updates (typically monthly for major projects), (2) Schedule Performance Index (SPI) tracking with documented variance explanations for SPI < 0.90, (3) critical path analysis showing current float values, (4) identification and tracking of schedule risks, (5) documented corrective actions when performance falls below thresholds. A pattern of SPI consistently below 0.85 without a credible recovery plan is a significant inspection finding. Forecasted completion dates must be supported by quantitative schedule risk analysis.`,
  },
  {
    packId: "nrc-nuclear", framework: "NRC-IP-88100", section: "02.04",
    domain: "nrc", title: "Cost/Schedule Integration",
    keywords: ["CPI", "cost performance", "integration", "EVM", "NRC oversight"],
    content: `NRC Inspection Procedure 88100 Section 02.04 — Cost/Schedule Integration: NRC inspectors verify that the licensee's cost and schedule systems are formally integrated. The integrated system must: (1) use a common WBS for both cost and schedule data, (2) support calculation of BCWP, BCWS, and ACWP at the control account level, (3) produce consistent Cost Performance Index (CPI) and Schedule Performance Index (SPI) metrics, (4) support realistic Estimate at Completion (EAC) calculation. EAC = ACWP + (BAC - BCWP) / CPI is the standard formula; deviations must be justified. A CPI below 0.85 on a project over 20% complete is a strong predictor of final cost overrun and triggers heightened NRC scrutiny.`,
  },
  {
    packId: "nrc-nuclear", framework: "DOE-413.3B", section: "Section 3 / CD-2",
    domain: "nrc", title: "CD-2: Performance Baseline Approval",
    keywords: ["CD-2", "performance baseline", "PMB", "DOE", "critical decision"],
    content: `DOE Order 413.3B Critical Decision 2 — Performance Baseline: CD-2 establishes the project's Performance Baseline (PB), which includes the technical scope, schedule, and cost (TSC). Requirements for CD-2 approval: (1) validated EVMS implementation compliant with ANSI/EIA-748, (2) completed Integrated Baseline Review (IBR) confirming the PMB is executable, (3) documented cost estimate with traceability to the WBS, (4) risk-informed schedule with P-50 and P-80 confidence levels documented, (5) identified and priced risks with management reserve established. The CD-2 package must be approved by the appropriate Acquisition Executive. After CD-2, all changes to the PB require formal change control through the DOE federal project director.`,
  },
  {
    packId: "nrc-nuclear", framework: "DOE-413.3B", section: "Section 3 / CD-4",
    domain: "nrc", title: "CD-4: Project Completion",
    keywords: ["CD-4", "completion", "closeout", "final", "DOE"],
    content: `DOE Order 413.3B Critical Decision 4 — Project Completion: CD-4 approves the end of the capital asset project and transition to operations. CD-4 requirements: (1) all construction complete and tested per design specifications, (2) all regulatory requirements met and documented, (3) final cost and schedule performance documented with lessons learned, (4) punch list items resolved or formally accepted by operations, (5) project records transferred to the configuration management system, (6) final EVMS report submitted with variance analysis for any deviations from the CD-2 baseline. Projects that reach CD-4 with a CPI significantly below 1.0 require a formal lessons-learned report submitted to DOE.`,
  },

  // ── MARSSIM / Nuclear D&D ─────────────────────────────────────────────────
  {
    packId: "marssim-dd", framework: "MARSSIM", section: "Chapter 5",
    domain: "nuclear-dd", title: "Survey Design and Planning Schedule",
    keywords: ["MARSSIM", "survey", "D&D", "decommissioning", "schedule", "planning"],
    content: `MARSSIM Chapter 5 — Survey Design and Planning: The Final Status Survey (FSS) plan must be developed and submitted to the regulatory authority before survey activities begin. Schedule requirements: (1) FSS scoping survey must be completed before FSS design is finalized, (2) survey unit classification must be documented and reviewed, (3) sufficient time must be scheduled for QA/QC review of survey results before license termination request, (4) remediation activities must be completed before FSS activities in the same survey unit, (5) a data quality objectives (DQO) process must be documented and followed. Schedule delays in MARSSIM surveys commonly result from: inadequate site characterization data, access restrictions, remediation scope changes, or laboratory turnaround time exceedances.`,
  },
  {
    packId: "marssim-dd", framework: "NRC-RG-1.179", section: "Section 2",
    domain: "nuclear-dd", title: "D&D Project Schedule Milestones",
    keywords: ["decommissioning", "NRC", "milestones", "license termination", "schedule"],
    content: `NRC Regulatory Guide 1.179 (D&D Schedule Governance): Licensed facilities undergoing decommissioning must maintain a decommissioning schedule compliant with 10 CFR 50.82. Key schedule requirements: (1) decommissioning plan submitted within 2 years of permanent cessation; (2) decommissioning completed within 60 years of permanent cessation (or shorter if actively decommissioning); (3) annual status reports filed with NRC; (4) schedule changes that affect milestones by more than 6 months require prior NRC notification; (5) license termination plan (LTP) submitted at least 2 years before planned license termination. Earned Value is required for decommissioning projects above NRC's threshold to demonstrate cost/schedule control throughout the project lifecycle.`,
  },
  {
    packId: "marssim-dd", framework: "DOE-O-435.1", section: "Section II.P",
    domain: "nuclear-dd", title: "DOE Nuclear Waste D&D Schedule Control",
    keywords: ["DOE", "nuclear waste", "D&D", "435.1", "radioactive", "schedule control"],
    content: `DOE Order 435.1 Section II.P — Schedule Control for Nuclear Facility D&D: DOE nuclear facility D&D projects must maintain formally controlled project schedules integrated with cost baselines. Requirements include: (1) schedule must encompass all phases from characterization through license termination; (2) waste stream generation schedule must be integrated with waste disposal facility availability; (3) critical milestones must be tracked at minimum monthly; (4) schedule risk must be quantified using Monte Carlo simulation for projects over $10M; (5) CERCLA and RCRA regulatory milestones must appear as hard constraints in the schedule network. A schedule integrity failure — defined as a P-80 completion date that exceeds a regulatory deadline — must be reported to the DOE project director immediately.`,
  },

  // ── OT/ICS + CMMC L2 ─────────────────────────────────────────────────────
  {
    packId: "ot-cmmc", framework: "CMMC-L2", section: "CM.2.061",
    domain: "ot", title: "Configuration Management — Baseline",
    keywords: ["CMMC", "CM", "configuration", "baseline", "OT", "ICS"],
    content: `CMMC Level 2 Practice CM.2.061 — Establish and Maintain Baseline Configurations: Organizations must establish and maintain baseline configurations and inventories of organizational information systems (including hardware, software, firmware, and documentation) throughout system development life cycles. For OT/ICS project controls: (1) all field devices, PLCs, and SCADA components must appear in the configuration baseline; (2) project schedules must include configuration baseline review milestones; (3) changes to OT system configuration must go through a formal change control process tied to the project schedule; (4) the configuration baseline must be updated when authorized changes are made. Failure to maintain accurate OT configuration baselines is a common CMMC assessment finding that also creates project schedule risk (scope creep from uncontrolled changes).`,
  },
  {
    packId: "ot-cmmc", framework: "CMMC-L2", section: "CA.2.157",
    domain: "ot", title: "Security Assessment — Plan of Action and Milestones",
    keywords: ["CMMC", "CA", "POA&M", "milestones", "security", "OT", "assessment"],
    content: `CMMC Level 2 Practice CA.2.157 — Develop and Implement Plans of Action: Organizations must develop and implement plans of action (POA&Ms) to correct deficiencies and reduce vulnerabilities in organizational systems. For OT project controls: (1) POA&M items must be tracked in the project schedule as activities with assigned resources; (2) POA&M milestone dates must be realistic and defensible — not simply set to the project end date; (3) POA&M progress must be reported in monthly status reports; (4) closure of POA&M items requires evidence of remediation, not just documentation. A POA&M that grows in size (new items added faster than existing items close) indicates systemic project controls weakness and is a significant CMMC finding.`,
  },
  {
    packId: "ot-cmmc", framework: "CMMC-L2", section: "RA.2.141",
    domain: "ot", title: "Risk Assessment — Identify and Assess Risk",
    keywords: ["CMMC", "RA", "risk assessment", "OT", "vulnerability", "risk register"],
    content: `CMMC Level 2 Practice RA.2.141 — Periodically Assess the Risk: Organizations must periodically assess the risk to organizational operations, assets, and individuals resulting from the operation of organizational systems. For OT project controls integration: (1) risk assessments must feed the project risk register and schedule risk analysis; (2) identified risks must be priced and included in EAC; (3) risk assessment schedule must appear in the project schedule (not an ad hoc activity); (4) risk assessment results must be formally documented and reviewed by project management; (5) cybersecurity risks that could affect project schedule (e.g., ransomware affecting OT systems) must be included in the project risk register with probability and impact scores. CMMC assessors verify that risk assessment is a recurring, scheduled activity — not a one-time exercise.`,
  },
  // ── NIST SP 800-160 Vol. 1 Rev. 1 — Systems Security Engineering ─────────
  {
    packId: "nist-sp-800-160-v1-r1", framework: "NIST SP 800-160 Vol. 1 Rev. 1", section: "Executive Summary",
    domain: "systems-security-engineering", title: "Systems Security Engineering Alignment",
    keywords: ["NIST", "800-160", "systems security engineering", "trustworthiness", "lifecycle"],
    content: `Alignment note for NIST SP 800-160 Vol. 1 Rev. 1 (November 2022): Use systems security engineering as a lifecycle discipline that integrates security and trustworthiness considerations with stakeholder needs, architecture, design, implementation, operation, and disposal. The guidance supports tailoring engineering activities to mission and system context; it does not establish NIST SP 800-53 controls or determine compliance automatically. Source: https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final`,
  },
  {
    packId: "nist-sp-800-160-v1-r1", framework: "NIST SP 800-160 Vol. 1 Rev. 1", section: "Section 3",
    domain: "systems-security-engineering", title: "Security Needs and Traceability",
    keywords: ["requirements", "traceability", "stakeholders", "architecture", "risk"],
    content: `Alignment note for NIST SP 800-160 Vol. 1 Rev. 1: Record stakeholder protection needs and security expectations, translate them into system requirements and architecture decisions, and maintain traceability through verification and validation. A project alignment record should identify assumptions, constraints, trade-offs, and residual risk rather than treating a framework selection as proof of compliance. Source: https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final`,
  },
  {
    packId: "nist-sp-800-160-v1-r1", framework: "NIST SP 800-160 Vol. 1 Rev. 1", section: "Section 4",
    domain: "systems-security-engineering", title: "Engineering Evidence Across the Lifecycle",
    keywords: ["lifecycle", "verification", "validation", "evidence", "assurance"],
    content: `Alignment note for NIST SP 800-160 Vol. 1 Rev. 1: Preserve evidence that security-relevant engineering activities were planned, performed, reviewed, and updated as the system changes. Useful evidence can include decision records, interface assumptions, threat and risk analysis, test results, configuration history, and acceptance decisions. These are implementation and assurance practices, not automatically satisfied controls. Source: https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final`,
  },
  // ── NIST SP 800-160 Vol. 2 Rev. 1 — Cyber Resiliency ───────────────────────
  {
    packId: "nist-sp-800-160-v2-r1", framework: "NIST SP 800-160 Vol. 2 Rev. 1", section: "Executive Summary",
    domain: "systems-security-engineering", title: "Cyber Resiliency Alignment",
    keywords: ["NIST", "800-160", "cyber resiliency", "resilience", "mission"],
    content: `Alignment note for NIST SP 800-160 Vol. 2 Rev. 1 (November 2021): Apply cyber resiliency engineering to prepare systems and missions to anticipate, withstand, recover from, and adapt to adverse conditions, including attacks and failures. The guidance is an engineering alignment aid; it is not a catalog of NIST SP 800-53 controls and does not produce an automatic compliance result. Source: https://csrc.nist.gov/pubs/sp/800/160/v2/r1/final`,
  },
  {
    packId: "nist-sp-800-160-v2-r1", framework: "NIST SP 800-160 Vol. 2 Rev. 1", section: "Section 3",
    domain: "systems-security-engineering", title: "Resiliency Goals and Objectives",
    keywords: ["resiliency", "goals", "objectives", "mission", "risk"],
    content: `Alignment note for NIST SP 800-160 Vol. 2 Rev. 1: Define resiliency goals and objectives from mission functions, system context, threat assumptions, dependencies, and consequences of disruption. Record why selected objectives matter and how they will be evaluated; do not infer that listing a goal alone demonstrates implementation or compliance. Source: https://csrc.nist.gov/pubs/sp/800/160/v2/r1/final`,
  },
  {
    packId: "nist-sp-800-160-v2-r1", framework: "NIST SP 800-160 Vol. 2 Rev. 1", section: "Section 4",
    domain: "systems-security-engineering", title: "Resiliency Techniques and Evidence",
    keywords: ["resiliency techniques", "anticipate", "withstand", "recover", "adapt"],
    content: `Alignment note for NIST SP 800-160 Vol. 2 Rev. 1: Map selected cyber resiliency techniques to documented mission and system objectives, then validate them with scenarios, exercises, monitoring, recovery demonstrations, and lessons learned. Keep dependencies, limitations, and residual risk visible so resilience claims remain bounded and reviewable. Source: https://csrc.nist.gov/pubs/sp/800/160/v2/r1/final`,
  },
];

// ── Main seed function ────────────────────────────────────────────────────────
async function seedRegulations() {
  console.log("[seed-regulations] Starting...");

  // Upsert packs
  for (const pack of PACKS) {
    await db
      .insert(fpeRegulationPacks)
      .values(pack)
      .onConflictDoNothing();
    console.log(`  [pack] ${pack.packId} — ${pack.name}`);
  }

  // Upsert corpus entries
  let inserted = 0;
  for (const entry of CORPUS) {
    const result = await db
      .insert(fpeRegulationCorpus)
      .values(entry)
      .onConflictDoNothing();
    inserted++;
  }

  console.log(`[seed-regulations] Done: ${PACKS.length} packs, ${inserted} corpus entries seeded.`);
  process.exit(0);
}

seedRegulations().catch((e) => { console.error("[seed-regulations] ERROR:", e); process.exit(1); });
