#!/usr/bin/env node
/**
 * Seed Regulation-Intelligence notes on project 4 (LANL EVMS Demo —
 * AP-354 Compliance Suite) from the actual content of the 10 ingested
 * AP-354 / SD354 PDFs.
 *
 * Each note is a real finding mined from the documents (variance
 * thresholds, CCB authority levels, OTB/OTS rules, subcontract EV
 * flowdown, indirect-rate cadence, etc.), citing the relevant
 * regulation IDs from `lib/db/regulations.ts` in `tags`, and linking
 * to the source PDF's knowledge_bank UUID in `linkedDocs`.
 */

import fs from "node:fs";

const API = process.env.API_BASE_URL ?? "http://localhost:8080";
const TOKEN = fs.readFileSync("/tmp/kojie_token.txt", "utf8").trim();
const PROJECT_ID = 4;

// KB UUIDs for project 4's ingested PDFs (pulled fresh from DB).
const KB = {
  AP01: "50a31511-ca19-4f17-9858-ff7f042a3326",
  AP02: "3a69b0d3-eed7-4f75-aa3e-58151d2b3ad3",
  AP03: "b89420b7-6068-44ac-8c0c-db92ae0dc885",
  AP04: "ee79d534-e6d0-40e6-b489-0d2ef192e938",
  AP05: "c256f5fe-3000-4fed-83bd-417d2c5de2e7",
  AP06: "32090dda-acbd-4cf7-a647-97812a1002c8",
  AP07: "549672ec-b84b-416e-affb-ca9f76441a2a",
  AP08: "d9e92015-18fc-4383-b5ce-6ec0a91a544c",
  AP09: "d394b827-1776-4137-8bdf-44d365e45f9a",
  SD:   "8fe4d742-87c1-43c0-b99b-a393b033a260",
};

const notes = [
  {
    title: "Project organization must align OBS↔WBS by CD-2, with a single CAM per Control Account",
    noteType: "observation",
    body:
      "AP-354-01 requires that responsibility for every Control Account be assigned to a single Control Account Manager (CAM) who 'authorizes work, assigns budgets, monitors activity, and measures performance against the baseline.' " +
      "CAM assignments may be deferred at CD-1 but must be in place no later than the start of CD-2 to support detailed project planning. " +
      "The OBS is required to include the Finance organization as the authority for indirect-cost management, and to extend to critical suppliers / major subcontractors when applicable.",
    rationale:
      "Single-CAM accountability is the primary control that prevents budget/EV double-counting across the WBS. Deferring CAM assignment past CD-2 narrows the planning-package-to-work-package conversion window and weakens PMB auditability.",
    predictedImpact:
      "If CAM assignments slip past CD-2, EVMS certification surveillance findings against ANSI/EIA-748 guidelines 1–4 (organizational structure) and DOE O 413.3B critical-decision evidence gaps at the CD-3 review become more likely.",
    confidence: "high",
    dataSource: "AP-354-01 Project Organization, R1 (CAM R&Rs section; Table 2 EVMS Requirements; OBS guidance)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "ndia-ipmd-scalability", "EVMS_ORGANIZATION", "earned-value", "project-organization"],
    linkedDocs: [KB.AP01],
  },
  {
    title: "IMS must status weekly (or monthly minimum), with each activity tied to exactly one WP or PP",
    noteType: "observation",
    body:
      "AP-354-02 requires the Integrated Master Schedule to be statused weekly, or at a minimum monthly, with status data provided by IPTs / CAMs / SVT owners. " +
      "Every IMS activity 'must be associated with one and only one Work Package or Planning Package' — the lowest level of detail supporting start, forecast, and finish dates for each Control Account. " +
      "Schedule Risk Assessments are governed by AP-350-204 and are required at initial baseline, major replan, comprehensive EAC, and any OTB/OTS.",
    rationale:
      "1:1 activity-to-WP/PP mapping is the structural precondition for valid Earned Value: without it, BCWP cannot be unambiguously rolled up by CA, and SPI/CPI become meaningless. Weekly status cadence is what makes a forecast actionable rather than ceremonial.",
    predictedImpact:
      "Monthly-only status combined with many-to-one activity mappings is likely to draw ANSI/EIA-748 GL-6 (schedule the authorized work) and GL-7 (identify physical products & milestones) findings at the next DOE EVMS surveillance review.",
    confidence: "high",
    dataSource: "AP-354-02 Planning & Scheduling, R1 (IMS construction rules; statusing cadence; SRA reference to AP-350-204)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "EVMS_PLANNING_SCHEDULING", "scheduling", "earned-value"],
    linkedDocs: [KB.AP02],
  },
  {
    title: "Contingency / Management Reserve use requires formal DOE-NNSA change-control approval",
    noteType: "risk",
    body:
      "AP-354-03 states explicitly that 'DOE/NNSA approval through the change control process is required for use of contingency budget,' and that Over Target Budget (OTB) approval is governed by DOE O 413.3B. " +
      "Management Reserve is sized using risk identification, Monte-Carlo schedule risk simulation, or a percentage of total project budget — but is held outside the PMB and may not be used to mask variances. " +
      "Work-Package budgets must be time-phased in monthly increments per the approved LANL Accounting Calendar, organized by Element of Cost with appropriate indirect rates applied.",
    rationale:
      "Unauthorized MR draws are a common cause of EVMS decertification findings at DOE sites. The control point is the change-control gate, not the CAM-level reserve transfer.",
    predictedImpact:
      "Any CA-level MR draw executed without a DOE-approved BCP is likely to be flagged as an unauthorized revision under ANSI/EIA-748 GL-30/31 during surveillance, and may trigger a CAP / EAC reset.",
    confidence: "high",
    dataSource: "AP-354-03 Budgeting & Work Authorization, R1 (MR sizing; contingency approval; OTB clauses)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "EVMS_BUDGETING_WORK_AUTH", "cost-management", "change-control"],
    linkedDocs: [KB.AP03],
  },
  {
    title: "Estimated ACWP accruals require PC-Lead approval, reversed and re-accrued each month",
    noteType: "observation",
    body:
      "AP-354-04 establishes that estimated ACWP entries 'require the approval of the PC Lead and are reversed at the beginning of each month, and re-accrued as necessary in the subsequent month(s).' " +
      "Any change to accounting policy or procedure with a material effect on cost distribution requires prior written approval of the LASO Contracting Officer. " +
      "CAMs are accountable for analyzing cost variances, initiating cost corrections, and following through to closure when costs post incorrectly.",
    rationale:
      "The reverse-and-re-accrue pattern prevents accrual stacking from distorting CPI in subsequent periods. Skipping the monthly reversal can mask EV drift and is often invisible at the IPMR aggregate level.",
    predictedImpact:
      "Stale accruals carried more than one period tend to show up as period-over-period ACWP drift at the CA level — a common leading indicator for ANSI/EIA-748 GL-16 (record direct costs) findings.",
    confidence: "high",
    dataSource: "AP-354-04 Accounting, R0 (Estimated ACWP procedure; LASO CO approval clause)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "EVMS_ACCOUNTING", "cost-management"],
    linkedDocs: [KB.AP04],
  },
  {
    title: "Indirect rates published annually by Laboratory Director; CO retains final CADS authority",
    noteType: "observation",
    body:
      "AP-354-05 requires monthly indirect-cost variance analysis by FIN-CAT against approved thresholds, with results reported to the SLT and Budget Officer. " +
      "The Contracting Officer 'retains final approval authority for changes to the CADS' (Cost Accounting Disclosure Statement). " +
      "Rates are updated and published by the Laboratory Director for subsequent project planning use — meaning rate changes are forward-applied, not retroactive.",
    rationale:
      "Forward-only rate application protects historical EVMS data integrity but creates a planning-cycle dependency: any project depending on next-year rates for ETC must time its EAC update to the rate-publication window or risk forecast desync.",
    predictedImpact:
      "Projects with long-tail labor (>12 months) that fail to refresh ETC after annual rate publication will show artificial cost variances next FY — most visible at the indirect-pool level.",
    confidence: "medium",
    dataSource: "AP-354-05 Indirect Costs, R0 (FIN-CAT cadence; CO CADS authority; rate publication cycle)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "EVMS_ACCOUNTING", "indirect-rates", "cost-management"],
    linkedDocs: [KB.AP05],
  },
  {
    title: "Variance Analysis Reports triggered by exceeding project-specific CV/SV/VAC thresholds documented in the PEP",
    noteType: "observation",
    body:
      "Per SD354 §Variance Analysis Reports and AP-354-06: when any period or cumulative Cost Variance (CV), Schedule Variance (SV), or Variance At Completion (VAC) exceeds the project-specific threshold, a narrative VAR is required. " +
      "Thresholds are concurred with by the customer, approved by the PM, and documented in the Project Execution Plan (PEP) or customer requirements document — they are NOT a one-size-fits-all percentage. " +
      "CAMs maintain ETC/EAC monthly and validate EAC using statistical models such as the 'To-Complete Performance Index' (TCPI) approach. Comprehensive EAC (CEAC) is required at least annually with PM approval.",
    rationale:
      "Because thresholds are project-specific, the auditable artefact is the PEP entry, not the IPMR. Reviewers should pull the PEP first when assessing whether a missing VAR is a finding or compliant.",
    predictedImpact:
      "If the PEP threshold table is missing or stale, individual variance events can become potential surveillance findings under ANSI/EIA-748 GL-23 (analyze significant variances) and GL-25 (summarize for management).",
    confidence: "high",
    dataSource: "AP-354-06 Analysis & Management Reporting, R1; SD354 §Variance Analysis Reports (CEAC annual requirement)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "gao-20-195g", "EVMS_ANALYSIS_REPORTING", "earned-value", "cost-management"],
    linkedDocs: [KB.AP06, KB.SD],
  },
  {
    title: "Material EV uses price/usage variance decomposition; reclassification handled in monthly status",
    noteType: "observation",
    body:
      "AP-354-07 requires CAMs to assess monthly material performance, forecast, and variance with same-period BCWP/ACWP reporting. " +
      "Material cost variance is decomposed into price and usage components (Table 3 / Figure 5). " +
      "Any decision to reclassify material 'should be performed during the project's monthly status cycle with the impact reflected in an updated PD and the project schedule' — reclassification is never a back-dated adjustment.",
    rationale:
      "Same-period BCWP/ACWP for material is the only way to keep CPI material-true. Price-vs-usage decomposition tells the analyst WHICH driver to attack: vendor price escalation (procurement issue) or quantity overrun (design/scope issue).",
    predictedImpact:
      "Projects without price/usage decomposition often see material cost variances aggregated into 'material — other,' which is difficult to action and is commonly flagged by DOE EVMS reviewers under GL-22 (identify material commitments / EV).",
    confidence: "high",
    dataSource: "AP-354-07 Material Management, R0 (Table 3 Material Cost Variance Formulas; Figure 5; reclassification procedure)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "EVMS_MATERIAL", "material-management", "earned-value"],
    linkedDocs: [KB.AP07],
  },
  {
    title: "Subcontract EV flowdown required for Category 1 & 2 (Major) subcontracts via IPMR with CA-level VAR",
    noteType: "observation",
    body:
      "AP-354-08 requires that for Category 1 & 2 (Major) subcontracts, the CAM 'reviews applicable variance analysis and the EAC included in the IPMR and uses it to prepare the CA Variance Analysis Report,' including significant/pending changes affecting price or schedule. " +
      "Major subcontracts may be identified at the WBS, Control Account, or Work Package level (Table 4 clarification, R1). " +
      "The Subcontractor PMB requires PM acceptance and approval, with notification flowing back to the Subcontractor. Category 4 (FFP / T&M / Inter-Org) does not require EV flowdown.",
    rationale:
      "Subcontract EV flowdown is a frequent surveillance failure point because two systems-of-record (prime and subcontractor) must be reconciled monthly. The category-based scalability is a deliberate cost-risk tradeoff.",
    predictedImpact:
      "Missing or late subcontractor IPMRs on Cat-1/2 work tend to cascade into prime CA variances that are difficult to defend — elevated risk of ANSI/EIA-748 GL-12 (sum direct & indirect to CA) and GL-26 (implement corrective actions) findings.",
    confidence: "high",
    dataSource: "AP-354-08 Subcontract Management, R1 (Category table; IPMR/VAR flowdown procedure; PM PMB approval)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "EVMS_SUBCONTRACT", "subcontract-management", "earned-value"],
    linkedDocs: [KB.AP08],
  },
  {
    title: "Re-planning vs. reprogramming: distinct authority levels and a CV-elimination preference order",
    noteType: "risk",
    body:
      "AP-354-09 distinguishes re-planning (in-plan change to meet current customer requirements) from reprogramming (Over Target Baseline / Over Target Schedule when budgets/schedule are decidedly insufficient). " +
      "Reprogramming is only applicable to currently authorized work and within DOE's internally-approved funding for the project. " +
      "When eliminating Cost Variances, 'Option 1 is the most preferred method whereby cumulative BCWS is set equal to cumulative BCWP, which eliminates the schedule variance and sets SPI=1' — the procedure explicitly orders the methods to prevent variance masking. " +
      "FPM establishes baseline change levels/thresholds and may mandate a specific BCP form. A freeze period prevents re-planning of WP budgets to mask legitimate variances.",
    rationale:
      "The CV-elimination preference order exists specifically because analysts default to whichever method makes the chart look best — which is exactly what corrupts historical EV. Enforcing Option-1 first is a tripwire for that behaviour.",
    predictedImpact:
      "Any BCP that resets BCWP without first attempting Option-1 (re-baseline BCWS to BCWP) should be reviewed as a potential variance-masking attempt — both AP-354-09 and DOE G 413.3-20 treat this as a high-risk pattern.",
    confidence: "high",
    dataSource: "AP-354-09 Revisions & Data Maintenance, R0/R1 (CV elimination options; freeze period; FPM threshold authority)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-20", "doe-g-413-3-15a", "EVMS_REVISIONS", "change-control", "baseline-management"],
    linkedDocs: [KB.AP09],
  },
  {
    title: "SD354 invokes NDIA IPMD Scalability Guide and GAO Cost Estimating Guide as the framing references",
    noteType: "observation",
    body:
      "The LANL EVMS System Description (SD354) names its external references explicitly: the NDIA IPMD EVMS Guideline Scalability Guide (latest version), the NDIA EIA-748-D Intent Guide, the NDIA Planning and Scheduling Excellence Guide (PASEG), and the GAO Cost Estimating and Assessment Guide. " +
      "SD354 makes the Program Manager responsible for establishing and chairing the Baseline Change Control Board (BCCB) and approving the Comprehensive EAC (CEAC) at least annually. " +
      "External customer reporting-level requirements (IPMR variant, format, threshold) are defined by the Federal Project Director (FPD) or Federal Program Manager (FPM) — not by LANL internally. " +
      "SRA is required at initial baseline, major replan, comprehensive EAC, and any OTB/OTS.",
    rationale:
      "The cited external guides are the auditor's playbook — a reviewer arriving at LANL will start from NDIA Scalability and GAO-20-195G to assess whether the tailoring in SD354 is defensible. Knowing this lets the QS team pre-empt the audit narrative.",
    predictedImpact:
      "Any LANL tailoring decision not traceable to a specific NDIA Scalability Guide criterion or GAO-20-195G best-practice section is at elevated risk of being flagged as 'unsupported scaling' in DOE EVMS certification surveillance.",
    confidence: "high",
    dataSource: "SD354 Rev 0 EVMSD (External references list; BCCB roles; SRA triggers; IPMR customer-level requirements)",
    tags: ["regulation", "evms", "ansi-eia-748", "doe-413-3b", "doe-g-413-3-15a", "ndia-ipmd-scalability", "gao-20-195g", "EVMS_ORGANIZATION", "baseline-management"],
    linkedDocs: [KB.SD],
  },
];

async function main() {
  console.log(`Seeding ${notes.length} intel notes on project ${PROJECT_ID}…\n`);
  let ok = 0, fail = 0;
  for (const n of notes) {
    const res = await fetch(`${API}/api/projects/${PROJECT_ID}/intel-notes`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
      body:    JSON.stringify({ ...n, industry: "nuclear-dd", userEmail: "kojie@kojie.works" }),
    });
    const j = await res.json();
    if (res.ok && j.id) {
      console.log(`  ✔ #${j.id} — ${n.title.slice(0, 70)}`);
      ok++;
    } else {
      console.error(`  ✘ ${res.status} — ${n.title.slice(0, 60)} :: ${JSON.stringify(j).slice(0, 200)}`);
      fail++;
    }
  }
  console.log(`\nDone. ${ok} created, ${fail} failed.`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
