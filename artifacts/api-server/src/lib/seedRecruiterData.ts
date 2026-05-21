/**
 * Boot-time idempotent seed for the Talent Scout subsystem so a fresh
 * production deploy isn't a blank slate.
 *
 *   1. Ingests the bundled DOE-decommissioning JD rate-schedule into
 *      knowledge_bank under category "Recruiter JDs" (only if zero rows).
 *   2. Creates the "Sample · Project Controls Engineer (DOE Decommissioning)"
 *      scout if no recruiter_sequences exist yet.
 *
 * Both steps are no-ops once data is present, so this is safe to call on
 * every boot in dev and prod.
 */

import { db, recruiterSequencesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { ingestJdKnowledge } from "../scripts/ingest-jd-knowledge.js";
import { importSamplePCE4 } from "./importSamplePCE4.js";
import { extractTags } from "../services/scoutScoring.js";
import { classifyTags, DEFAULT_BEM_CELL_WEIGHTS } from "../services/bem.js";

const SEED_SCOUT_NAME = "Sample · Project Controls Engineer (DOE Decommissioning)";

async function seedSampleScout(): Promise<{ created: boolean }> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(recruiterSequencesTable);
  if (count > 0) return { created: false };

  const roleTitle = "Project Controls Engineer";
  const brief =
    "Sourcing a senior Project Controls Engineer to support a DOE-funded " +
    "nuclear decommissioning project. The role owns Earned Value Management " +
    "System (EVMS) reporting per ANSI/EIA-748 — control account planning, " +
    "schedule integration in Primavera P6, cost performance index (CPI) and " +
    "schedule performance index (SPI) trend analysis, variance root cause " +
    "narratives, and estimate at completion (EAC) forecasting. Comfortable " +
    "with DOE Order 413.3B reporting cadence and contractor performance " +
    "reviews. Must have hands-on experience on actinide or legacy waste " +
    "facility scopes (e.g. plutonium operations, glove-box D&D, tank " +
    "remediation) — not just commercial construction.";
  const requirements =
    "EVMS · ANSI/EIA-748 · Primavera P6 · cost engineering · DOE 413.3B · " +
    "actinide / D&D experience · US person preferred for cleared site access.";
  const tags = extractTags(brief, requirements);
  const { tagToCell } = classifyTags(tags);
  await db.insert(recruiterSequencesTable).values({
    name: SEED_SCOUT_NAME,
    roleTitle,
    brief,
    requirements,
    tagsJson: tags,
    weightsJson: {},
    bemClassificationJson: tagToCell,
    bemCellWeightsJson: DEFAULT_BEM_CELL_WEIGHTS,
    createdBy: "boot-seed",
  });
  return { created: true };
}

// ── Example nuclear scouts ───────────────────────────────────────────────────
// A curated set of example scouts drawn from the ingested DOE rate-schedule
// JDs — covering health physics, safety basis, RCT, TRU waste, nuclear
// materials, environmental cleanup, and industrial hygiene. Intentionally
// excludes cybersecurity / IT roles and any LANL-specific framing — the
// briefs are written for the broader NNSA / DOE-EM decommissioning market
// (Hanford, SRS, INL, Idaho CPP, Oak Ridge, Pantex, Y-12, WIPP, Paducah,
// Portsmouth, etc.) so a recruiter can run them site-agnostically.
//
// Each entry is inserted only if a scout with the same name doesn't already
// exist — per-row idempotent, safe to call on every boot.
const EXAMPLE_NUCLEAR_SCOUTS: Array<{
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
}> = [
  {
    name: "Example · Senior Health Physicist (DOE EM)",
    roleTitle: "Senior Health Physicist",
    brief:
      "Sourcing a Senior Health Physicist to lead radiation-protection " +
      "programs at a DOE Environmental Management decommissioning site " +
      "(Hanford, SRS, Idaho, Oak Ridge, or Portsmouth/Paducah profile). " +
      "Owns ALARA planning, internal/external dose assessment, " +
      "bioassay program oversight, instrument calibration QA, and " +
      "10 CFR 835 compliance. Reviews radiological work permits (RWPs), " +
      "performs source-term and shielding analyses, and signs off on " +
      "entry plans for high-contamination glovebox and hot-cell " +
      "evolutions. Interfaces with the Facility Safety Basis group on " +
      "DSA/TSR-driven radiological controls.",
    requirements:
      "MS Health Physics or equivalent · 10 CFR 835 · ALARA · MicroShield · " +
      "MCNP a plus · NRRPT or ABHP certification preferred · DOE Q clearance " +
      "eligible (US person) · prior site experience: Hanford / SRS / INL / ORNL / " +
      "Pantex / Y-12 / WIPP.",
  },
  {
    name: "Example · Safety Basis Analyst (DSA / TSR)",
    roleTitle: "Safety Basis Analyst",
    brief:
      "Sourcing a Safety Basis Analyst to author and maintain Documented " +
      "Safety Analyses (DSAs) and Technical Safety Requirements (TSRs) " +
      "for Hazard Category 2 and 3 nuclear facilities under 10 CFR 830 " +
      "Subpart B and DOE-STD-3009. Performs hazard identification, " +
      "accident analysis (MAR / DR / LPF / ARF), and consequence " +
      "calculations using MACCS2 or equivalent. Develops controls " +
      "(SC / SS SSCs, specific administrative controls) and supports " +
      "Unreviewed Safety Question (USQ) determinations and Annual " +
      "Updates. Interfaces with DOE facility representatives and the " +
      "site Operations / Engineering organizations during readiness " +
      "reviews.",
    requirements:
      "BS Nuclear / Mechanical / Chemical Engineering · DOE-STD-3009 · " +
      "10 CFR 830 · MACCS2 · USQ process · DSA/TSR authoring · " +
      "DOE Q clearance eligible · ORR / MSA / readiness-review experience a " +
      "plus.",
  },
  {
    name: "Example · Radiation Control Technician — Lead",
    roleTitle: "Radiation Control Technician (Lead)",
    brief:
      "Sourcing a Lead Radiation Control Technician (Lead RCT) for " +
      "field operations at a DOE EM cleanup site. Leads RCT crew " +
      "coverage of contamination-area entries, surveys, posting and " +
      "release, smear and air-sample analysis, and contamination " +
      "control during D&D evolutions. Trains and qualifies junior " +
      "RCTs, signs off on RWP postings, and bridges field operations " +
      "with the Health Physics organization on dose-rate trends and " +
      "ALARA pre-job briefs.",
    requirements:
      "DOE Core RCT qualification (NRRPT a plus) · 5+ yrs field RCT " +
      "experience · contamination control / decon · Eberline / Ludlum " +
      "instruments · prior site experience: Hanford tank farms, SRS, INL, " +
      "Y-12, Pantex, Portsmouth/Paducah, WIPP · US person.",
  },
  {
    name: "Example · TRU Waste Certification Specialist (WIPP)",
    roleTitle: "TRU Waste Certification Specialist",
    brief:
      "Sourcing a TRU Waste Certification Specialist to certify " +
      "contact-handled and remote-handled transuranic (CH-TRU / RH-TRU) " +
      "waste containers for shipment to WIPP under the WIPP Waste " +
      "Acceptance Criteria (WAC) and the CCP / SWP certification " +
      "program. Performs Acceptable Knowledge (AK) documentation, " +
      "Visual Examination (VE), Real-Time Radiography (RTR) and Headspace " +
      "Gas review, and resolves Non-Conformance Reports (NCRs) with the " +
      "generator site. Coordinates with TRUPACT-II / HalfPACT loading " +
      "and the carrier for shipment campaigns.",
    requirements:
      "TRU waste characterization · WIPP WAC · CH-TRU / RH-TRU · AK · RTR / " +
      "VE · HSG · CCP / Savannah River / Idaho CPP / Hanford CWC experience · " +
      "DOT 49 CFR 173 Subpart I familiarity · DOE Q clearance eligible.",
  },
  {
    name: "Example · Nuclear Materials Specialist (MC&A)",
    roleTitle: "Nuclear Materials Specialist",
    brief:
      "Sourcing a Nuclear Materials Control & Accountability (MC&A) " +
      "Specialist for a Category I or II Special Nuclear Material (SNM) " +
      "facility (plutonium, HEU, U-233). Owns material balance areas, " +
      "physical inventories, item control, and Nuclear Materials " +
      "Management and Safeguards System (NMMSS) transactions. Performs " +
      "shipper-receiver difference resolution, holdup measurements, and " +
      "inventory-difference (ID) analysis under DOE Order 474.2. Supports " +
      "the IAEA / DOE inspection cycle and interfaces with NDA " +
      "(non-destructive assay) for HRGS, neutron coincidence, and " +
      "calorimetry measurements.",
    requirements:
      "DOE Order 474.2 · NMMSS · MBA / material balance · NDA (HRGS, " +
      "neutron coincidence, calorimetry) · holdup measurement · IAEA " +
      "safeguards · DOE Q clearance · plutonium / HEU site experience " +
      "(Pantex, Y-12, SRS, Idaho, Hanford).",
  },
  {
    name: "Example · Environmental Project Engineer (CERCLA / RCRA)",
    roleTitle: "Environmental Project Engineer",
    brief:
      "Sourcing an Environmental Project Engineer for soil and " +
      "groundwater remediation at a DOE EM legacy site under CERCLA / " +
      "RCRA. Owns Remedial Investigation / Feasibility Study (RI/FS) " +
      "scopes, Engineering Evaluation / Cost Analysis (EE/CA) packages, " +
      "Record of Decision (ROD) implementation, and post-ROD operation " +
      "and maintenance of pump-and-treat or PRB systems. Coordinates " +
      "with EPA Region and state environmental regulators, and " +
      "interfaces with the radiological controls organization on " +
      "rad-contaminated soil and demolition debris handling.",
    requirements:
      "BS Environmental / Civil / Chemical Engineering · CERCLA · RCRA · " +
      "RI/FS · EE/CA · ROD implementation · groundwater modeling (MODFLOW) " +
      "a plus · DOE EM site experience (Hanford, SRS, Oak Ridge, Idaho, " +
      "Portsmouth, Paducah) · PE preferred.",
  },
  {
    name: "Example · Industrial Hygiene & Safety Professional (Nuclear)",
    roleTitle: "Industrial Hygiene & Safety Professional",
    brief:
      "Sourcing an Industrial Hygiene & Safety Professional for a DOE " +
      "nuclear site. Owns IH exposure assessments for beryllium, " +
      "asbestos, lead, hexavalent chromium, silica, and chemical " +
      "stressors in D&D environments; chronic beryllium disease " +
      "prevention program (CBDPP) under 10 CFR 850; respiratory " +
      "protection program; and integration with the Integrated " +
      "Safety Management System (ISMS) per DOE P 450.4A. Performs " +
      "Job Hazard Analyses (JHAs) for high-hazard glovebox, hot-cell, " +
      "and demolition evolutions.",
    requirements:
      "CIH or CSP preferred · 10 CFR 850 (CBDPP) · 29 CFR 1910 · ISMS · " +
      "JHA · respiratory protection · beryllium / asbestos / Cr(VI) IH " +
      "monitoring · DOE site experience (Rocky Flats legacy, Y-12, Hanford, " +
      "SRS, Pantex).",
  },
  {
    name: "Example · D&D Construction Manager (Nuclear Demolition)",
    roleTitle: "D&D Construction Manager",
    brief:
      "Sourcing a Construction Manager to lead deactivation, " +
      "decontamination, and decommissioning (D&D) of legacy nuclear " +
      "facilities — glovebox lines, hot cells, reactor support " +
      "buildings, tank farms ancillary structures. Owns field " +
      "execution: subcontractor management, daily plan-of-the-day " +
      "(POD), pre-job briefs, and integration with Radiological " +
      "Control, Safety Basis, and Waste Management. Drives schedule " +
      "and cost performance per the contractor Performance Evaluation " +
      "and Measurement Plan (PEMP). Manages size-reduction, " +
      "fixative application, asbestos / lead / Cr(VI) abatement, and " +
      "low-level / TRU waste packaging campaigns.",
    requirements:
      "15+ yrs nuclear D&D · OSHA 30 / HAZWOPER 40 · DOE-STD-1120 " +
      "decommissioning · subcontractor management · prior site experience: " +
      "Rocky Flats, Fernald, Hanford River Corridor, SRS, Oak Ridge ETTP / " +
      "K-25, Idaho · PMP or equivalent preferred · US person.",
  },
  {
    name: "Example · Criticality Safety Engineer (CSE)",
    roleTitle: "Criticality Safety Engineer",
    brief:
      "Sourcing a Criticality Safety Engineer (CSE) for a Category I/II " +
      "fissile-material facility. Performs Nuclear Criticality Safety " +
      "Evaluations (NCSEs) per ANSI/ANS-8.1, .3, .7, .15, .19 and " +
      "DOE-STD-3007. Models systems in MCNP, SCALE/KENO, or COG to " +
      "derive subcritical limits, then translates limits into Criticality " +
      "Safety Approvals (CSAs) and posted controls. Performs CAAS " +
      "(criticality accident alarm system) coverage analyses, " +
      "double-contingency reviews, and supports infraction investigations.",
    requirements:
      "BS / MS Nuclear Engineering · MCNP · SCALE / KENO · ANSI/ANS-8 " +
      "series · DOE-STD-3007 · NCSE authoring · prior facility: Pantex, " +
      "Y-12, SRS, LANL legacy, Idaho CPP, NFS Erwin · DOE Q clearance " +
      "eligible.",
  },
  {
    name: "Example · NQA-1 Quality Assurance Engineer",
    roleTitle: "Nuclear Quality Assurance Engineer",
    brief:
      "Sourcing a Quality Assurance Engineer to own the NQA-1-2008/1a-2009 " +
      "(or later) QA program for a DOE nuclear contractor. Implements " +
      "10 CFR 830 Subpart A Quality Assurance Requirements, " +
      "DOE O 414.1D, and ASME NQA-1 Part I/II. Performs supplier " +
      "qualification (CGD — Commercial Grade Dedication), audits and " +
      "surveillances, NCR / CAR management, and supports DOE QA " +
      "Program approval. Mentors procurement and engineering on " +
      "safety-related vs. general-service classification.",
    requirements:
      "ASME NQA-1 · 10 CFR 830 Subpart A · DOE O 414.1D · CGD process · " +
      "supplier audits · lead auditor certification preferred · " +
      "ASQ CQE / CQA · DOE site experience.",
  },
  {
    name: "Example · Decommissioning Engineer (Reactor / Facility)",
    roleTitle: "Decommissioning Engineer",
    brief:
      "Sourcing a Decommissioning Engineer to develop end-state " +
      "characterization, decommissioning plans, and final status " +
      "surveys (MARSSIM / MARSAME) for retired nuclear facilities and " +
      "shutdown research reactors. Performs source-term and waste " +
      "estimating, segmentation and removal sequencing, and " +
      "regulator interface (NRC Subpart E or DOE-STD-1120 path, as " +
      "applicable). Develops engineering bases for size-reduction " +
      "technologies (diamond wire, plasma arc, mechanical shearing) " +
      "and remote tooling for high-dose-rate environments.",
    requirements:
      "BS Nuclear / Mechanical Engineering · MARSSIM · DOE-STD-1120 · " +
      "characterization · source-term · prior projects: SAFSTOR / DECON " +
      "reactor, Rocky Flats, Hanford 100/300 area, SRS, Oak Ridge ETTP · " +
      "PE preferred · DOE Q clearance eligible.",
  },
  {
    name: "Example · Conduct of Operations Coordinator",
    roleTitle: "Conduct of Operations Coordinator",
    brief:
      "Sourcing a Conduct of Operations (ConOps) Coordinator for a " +
      "Hazard Category 2/3 nuclear facility. Owns implementation of " +
      "DOE Order 422.1 Conduct of Operations — shift turnover, " +
      "logkeeping, operator rounds, control of equipment status, " +
      "tagout/lockout discipline, control room professionalism, and " +
      "communication standards (3-way, phonetic). Drives observation " +
      "and coaching program, performs operations performance trending, " +
      "and supports ORR / Management Self-Assessment readiness.",
    requirements:
      "DOE O 422.1 · prior nuclear operations (Navy NR, commercial " +
      "reactor, DOE Cat 2/3 facility) · SRO / RO background a strong " +
      "plus · ORR / MSA experience · DOE Q clearance eligible.",
  },
  {
    name: "Example · Mechanical Engineer (Glovebox / Hot Cell Design)",
    roleTitle: "Mechanical Engineer",
    brief:
      "Sourcing a Mechanical Engineer to design and modify " +
      "containment-grade gloveboxes and hot cells for plutonium, " +
      "actinide, and high-dose research operations. Performs " +
      "structural and seismic qualification per DOE-STD-1020, " +
      "ASME AG-1 ventilation design, leak-tightness analysis, and " +
      "shielding integration with health physics. Generates fabrication " +
      "and inspection packages under NQA-1, and supports vendor " +
      "first-article inspection and field installation. Coordinates " +
      "with safety basis on confinement function classification.",
    requirements:
      "BS / MS Mechanical Engineering · DOE-STD-1020 (seismic) · ASME " +
      "AG-1 / N509 (HEPA / ventilation) · NQA-1 · SolidWorks or Creo · " +
      "ANSYS · glovebox / hot-cell project experience · PE preferred · " +
      "DOE Q clearance eligible.",
  },
  {
    name: "Example · Senior Cost Estimator (Nuclear / D&D)",
    roleTitle: "Senior Cost Estimator",
    brief:
      "Sourcing a Senior Cost Estimator to develop bottom-up and " +
      "parametric cost estimates for nuclear D&D, environmental " +
      "remediation, and capital line-item projects under DOE Order " +
      "413.3B. Estimate classes per AACE International RP 18R-97 " +
      "(Class 5 through Class 1), with risk-based contingency derived " +
      "from Monte Carlo / @RISK or Crystal Ball. Builds Basis of " +
      "Estimate (BOE) documents, supports Independent Cost Estimate " +
      "(ICE) / Independent Cost Review (ICR), and integrates with " +
      "Primavera P6 and Cobra for EVMS baseline.",
    requirements:
      "DOE Order 413.3B · AACE RP 18R-97 · CCP / CEP certification " +
      "preferred · @RISK or Crystal Ball · Primavera P6 · Cobra · BOE " +
      "authoring · nuclear D&D / EM project experience · ICE / ICR " +
      "participation.",
  },
];

async function seedExampleNuclearScouts(): Promise<{
  created: number;
  skipped: number;
}> {
  let created = 0;
  let skipped = 0;
  for (const ex of EXAMPLE_NUCLEAR_SCOUTS) {
    // Per-row idempotency: skip if a scout with this exact name already exists.
    // We match on name (not id) so a re-deploy with new content can update the
    // brief in a follow-up migration without duplicating rows.
    const existing = await db
      .select({ id: recruiterSequencesTable.id })
      .from(recruiterSequencesTable)
      .where(eq(recruiterSequencesTable.name, ex.name))
      .limit(1);
    if (existing.length > 0) { skipped++; continue; }
    const tags = extractTags(ex.brief, ex.requirements);
    const { tagToCell } = classifyTags(tags);
    await db.insert(recruiterSequencesTable).values({
      name: ex.name,
      roleTitle: ex.roleTitle,
      brief: ex.brief,
      requirements: ex.requirements,
      tagsJson: tags,
      weightsJson: {},
      bemClassificationJson: tagToCell,
      bemCellWeightsJson: DEFAULT_BEM_CELL_WEIGHTS,
      createdBy: "boot-seed-examples",
    });
    created++;
  }
  return { created, skipped };
}

export async function seedRecruiterData(): Promise<void> {
  try {
    const jd = await ingestJdKnowledge();
    console.log(`[seed-recruiter] jd-knowledge: ${jd.status} inserted=${jd.inserted} priorExisting=${jd.existing}`);
  } catch (err) {
    console.error("[seed-recruiter] jd-knowledge ingest failed (non-fatal):", err);
  }
  try {
    const sc = await seedSampleScout();
    console.log(`[seed-recruiter] sample-scout: ${sc.created ? "created" : "skipped (scouts exist)"}`);
  } catch (err) {
    console.error("[seed-recruiter] sample-scout seed failed (non-fatal):", err);
  }
  try {
    const pce4 = await importSamplePCE4();
    console.log(`[seed-recruiter] pce4-import: ${pce4.status}${pce4.reason ? ` (${pce4.reason})` : ""} seqId=${pce4.seqId ?? "-"} contacts=${pce4.contacts ?? 0} messages=${pce4.messages ?? 0}`);
  } catch (err) {
    console.error("[seed-recruiter] pce4 import failed (non-fatal):", err);
  }
  try {
    const ex = await seedExampleNuclearScouts();
    console.log(`[seed-recruiter] example-nuclear-scouts: created=${ex.created} skipped(existing)=${ex.skipped}`);
  } catch (err) {
    console.error("[seed-recruiter] example-nuclear-scouts seed failed (non-fatal):", err);
  }
}
