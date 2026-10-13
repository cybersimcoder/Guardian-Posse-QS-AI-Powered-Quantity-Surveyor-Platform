/**
 * Boot-time idempotent seed for the Talent Scout subsystem so a fresh
 * production deploy isn't a blank slate.
 *
 *   1. Ingests the bundled DOE-decommissioning JD rate-schedule into
 *      knowledge_bank under category "Recruiter JDs" (only if zero rows).
 *   2. Creates the "Project Controls Engineer (DOE Decommissioning)" scout
 *      if no recruiter_sequences exist yet.
 *
 * Both steps are no-ops once data is present, so this is safe to call on
 * every boot in dev and prod.
 */

import { db, recruiterSequencesTable, recruitingJobsTable, pool } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { ingestJdKnowledge } from "../scripts/ingest-jd-knowledge.js";
import { importSamplePCE4 } from "./importSamplePCE4.js";
import { extractTags } from "../services/scoutScoring.js";
import { classifyTags, DEFAULT_BEM_CELL_WEIGHTS } from "../services/bem.js";
import { archiveApprovedProductionDemoScouts, approvedDemoArchiveDigest, automaticRecruiterDemosDisabled, closeApprovedPartnerJobs, isPublishedRecruiterRuntime } from "./recruiterDemoCleanup.js";

/**
 * Heal historical seed-data prefixes that shipped to production before the
 * rename in commit fad1bf5 ("Sample · X" / "Example · X" → "X"). The old
 * seeders were name-based-idempotent, so the prefixed rows still exist in
 * any prod database that booted on an older deploy and the new seeder
 * (which keys off the new clean name) never touches them — leaving a
 * Scouts page littered with "Example ·" titles forever.
 *
 * This migration is a per-row UPDATE that:
 *   1. Strips a known historical prefix.
 *   2. Refuses to rename a row if a clean-named row already exists (we
 *      can't safely merge two scouts — their runs/messages/drafts diverged
 *      after the deploy), and instead leaves the prefixed row alone and
 *      logs a warning so an operator can decide manually.
 *   3. Also normalizes the stale `created_by = 'boot-seed-examples'` audit
 *      tag to the current `'boot-seed-starters'` for grep-ability.
 *
 * Safe on every boot — the WHERE clauses naturally no-op once the rows
 * have been renamed.
 */
const HISTORICAL_PREFIXES = ["Example · ", "Sample · "] as const;

async function healHistoricalScoutPrefixes(): Promise<{
  renamed: number;
  skippedConflict: number;
  createdByNormalized: number;
}> {
  const client = await pool.connect();
  let renamed = 0;
  let skippedConflict = 0;
  let createdByNormalized = 0;
  try {
    for (const prefix of HISTORICAL_PREFIXES) {
      // Find rows that still carry the prefix.
      const { rows: prefixed } = await client.query<{ id: number; name: string }>(
        `SELECT id, name FROM recruiter_sequences WHERE name LIKE $1`,
        [`${prefix}%`],
      );
      for (const row of prefixed) {
        const cleanName = row.name.slice(prefix.length);
        // Conflict guard: only rename if no row already owns the clean
        // name. If both exist we leave the prefixed row alone — merging
        // two scouts that have independent runs/messages would silently
        // lose data.
        const { rows: conflict } = await client.query<{ id: number }>(
          `SELECT id FROM recruiter_sequences WHERE name = $1 AND id <> $2 LIMIT 1`,
          [cleanName, row.id],
        );
        if (conflict.length > 0) {
          skippedConflict++;
          console.warn(
            `[seed-recruiter] heal-prefix: refusing to rename id=${row.id} ` +
            `"${row.name}" → "${cleanName}" — id=${conflict[0]!.id} already owns the clean name. ` +
            `Resolve manually (delete one, or pick which carries the run history).`,
          );
          continue;
        }
        await client.query(
          `UPDATE recruiter_sequences SET name = $1, updated_at = NOW() WHERE id = $2`,
          [cleanName, row.id],
        );
        renamed++;
      }
    }
    // Normalize the audit tag in the same transaction window so the rename
    // and the tag fix can't end up half-applied across crashes.
    const { rowCount } = await client.query(
      `UPDATE recruiter_sequences SET created_by = 'boot-seed-starters'
         WHERE created_by = 'boot-seed-examples'`,
    );
    createdByNormalized = rowCount ?? 0;
  } finally {
    client.release();
  }
  return { renamed, skippedConflict, createdByNormalized };
}

const SEED_SCOUT_NAME = "Project Controls Engineer (DOE Decommissioning)";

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
  const tags = extractTags([SEED_SCOUT_NAME, roleTitle, brief].join("\n"), requirements);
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

// ── Starter nuclear scouts ───────────────────────────────────────────────────
// A curated set of starter scouts drawn from the ingested DOE rate-schedule
// JDs — covering health physics, safety basis, RCT, TRU waste, nuclear
// materials, environmental cleanup, and industrial hygiene. Intentionally
// excludes cybersecurity / IT roles and any LANL-specific framing — the
// briefs are written for the broader NNSA / DOE-EM decommissioning market
// (Hanford, SRS, INL, Idaho CPP, Oak Ridge, Pantex, Y-12, WIPP, Paducah,
// Portsmouth, etc.) so a recruiter can run them site-agnostically.
//
// Each entry is inserted only if a scout with the same name doesn't already
// exist — per-row idempotent, safe to call on every boot.
const STARTER_NUCLEAR_SCOUTS: Array<{
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
  vertical?: string;
}> = [
  {
    name: "Senior Health Physicist (DOE EM)",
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
    name: "Safety Basis Analyst (DSA / TSR)",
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
    name: "Radiation Control Technician — Lead",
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
    name: "TRU Waste Certification Specialist (WIPP)",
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
    name: "Nuclear Materials Specialist (MC&A)",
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
    name: "Environmental Project Engineer (CERCLA / RCRA)",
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
    name: "Industrial Hygiene & Safety Professional (Nuclear)",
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
    name: "D&D Construction Manager (Nuclear Demolition)",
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
    name: "Criticality Safety Engineer (CSE)",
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
    name: "NQA-1 Quality Assurance Engineer",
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
    name: "Decommissioning Engineer (Reactor / Facility)",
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
    name: "Conduct of Operations Coordinator",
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
    name: "Mechanical Engineer (Glovebox / Hot Cell Design)",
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
    name: "Senior Cost Estimator (Nuclear / D&D)",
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

// ── Starter nuclear C-suite scouts ───────────────────────────────────────────
// Executive-search briefs for the senior leadership team that reports to the
// CEO of a nuclear operator, advanced-reactor developer, or DOE-EM prime
// contractor. These are deliberately C-suite (not individual-contributor)
// roles — the brief language carries real board-level / fleet-level vocabulary
// (NRC licence accountability, INPO/WANO indices, EVMS, 10 CFR 73.54 cyber
// plan, decommissioning trust funds) so the tag-extraction layer scores
// executive résumés — not staff engineers — against them.
//
// Grouped under the "nuclear" vertical so they sit alongside the nuclear
// starter set in the Scouts and Inbox vertical grouping. Per-row idempotent
// via name match, same as every other starter set.
const STARTER_NUCLEAR_CSUITE_SCOUTS: Array<{
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
  vertical?: string;
}> = [
  {
    name: "Chief Nuclear Officer (CNO)",
    roleTitle: "Chief Nuclear Officer",
    brief:
      "Sourcing a Chief Nuclear Officer to serve as the senior-most " +
      "nuclear executive reporting directly to the CEO. Holds ultimate " +
      "accountability for nuclear safety, operational excellence, and " +
      "regulatory standing across the fleet — the company's 10 CFR Part 50 " +
      "/ Part 52 operating licences, the nuclear safety culture, and the " +
      "corrective action program. Owns the relationship with the NRC, " +
      "INPO, and WANO; drives capacity factor, forced-loss-rate, and " +
      "INPO Performance Indicator improvement; and chairs the senior " +
      "nuclear oversight / safety review body. Translates board-level risk " +
      "appetite into operating discipline at every site.",
    requirements:
      "20+ yrs nuclear operations · former Site VP / Plant Manager · " +
      "NRC SRO licence (held or eligible) · INPO / WANO leadership · " +
      "10 CFR 50 / 52 licence accountability · nuclear safety culture · " +
      "corrective action program (CAP) · executive / board-facing " +
      "experience.",
  },
  {
    name: "Chief Technology Officer (Nuclear / Reactor)",
    roleTitle: "Chief Technology Officer",
    brief:
      "Sourcing a Chief Technology Officer to own the reactor technology " +
      "roadmap for an advanced-reactor developer or operating fleet, " +
      "reporting to the CEO. Sets the design-basis strategy across SMR / " +
      "Gen-IV concepts (neutronics, thermal-hydraulics, fuel, materials) " +
      "under 10 CFR 50 Appendix A, leads the R&D portfolio and IP " +
      "strategy, and owns NRC pre-application and design-certification " +
      "engagement. Builds and steers DOE, national-lab, and EPC " +
      "partnerships; chairs the engineering review board; and is " +
      "accountable for the technical credibility of the company's first-" +
      "of-a-kind deployment plan.",
    requirements:
      "MS / PhD Nuclear or Mechanical Engineering · reactor design " +
      "leadership · SMR / Gen-IV / advanced reactor programs · 10 CFR 50 " +
      "design basis · NRC pre-application / design certification · DOE / " +
      "national-lab partnerships · R&D portfolio + IP strategy · executive " +
      "leadership.",
  },
  {
    name: "Chief Information Security Officer (Nuclear)",
    roleTitle: "Chief Information Security Officer",
    brief:
      "Sourcing a Chief Information Security Officer to own enterprise IT " +
      "and OT/ICS cybersecurity for a nuclear operator, reporting to the " +
      "CEO. Accountable for the 10 CFR 73.54 cyber security plan and the " +
      "NEI 08-09 control baseline protecting Critical Digital Assets " +
      "(CDAs), plus NERC CIP compliance on the balance-of-plant side. " +
      "Owns the security architecture spanning the Purdue model from " +
      "enterprise IT down to safety-related digital I&C, leads the SOC and " +
      "incident-response program, and is the executive interface to the " +
      "NRC, NEI, and E-ISAC on cyber posture.",
    requirements:
      "CISSP / CISM · OT / ICS security leadership · 10 CFR 73.54 cyber " +
      "security plan · NEI 08-09 · NERC CIP · Critical Digital Asset (CDA) " +
      "program · Purdue-model architecture · SOC / incident response · " +
      "NRC-facing executive experience.",
  },
  {
    name: "Chief Operating Officer (Nuclear Fleet)",
    roleTitle: "Chief Operating Officer",
    brief:
      "Sourcing a Chief Operating Officer to own day-to-day operational " +
      "performance of a multi-unit nuclear fleet, reporting to the CEO. " +
      "Accountable for capacity factor, online and refueling-outage " +
      "execution, work management, equipment reliability, and the " +
      "operating budget across sites. Drives INPO Performance Indicator " +
      "and Maintenance Rule (10 CFR 50.65) outcomes, integrates " +
      "engineering, operations, and maintenance, and holds Site VPs " +
      "accountable to fleet standards while preserving each plant's " +
      "licence basis.",
    requirements:
      "Nuclear plant operations leadership · former Site VP / Plant " +
      "Manager · NRC SRO background · outage + work management · " +
      "equipment reliability / Maintenance Rule · INPO indicators · " +
      "multi-site / fleet P&L · executive leadership.",
  },
  {
    name: "Chief Financial Officer (Nuclear / Energy)",
    roleTitle: "Chief Financial Officer",
    brief:
      "Sourcing a Chief Financial Officer for a nuclear operator, " +
      "advanced-reactor developer, or DOE-EM prime contractor, reporting " +
      "to the CEO. Owns capital-project finance for large nuclear builds, " +
      "the decommissioning trust-fund strategy, and the rate-base / " +
      "regulated-utility or government-contract revenue model. Leads " +
      "Earned Value Management System (EVMS) discipline on capital " +
      "line-item projects, investor and rating-agency relations, and " +
      "financing structures (DOE loan guarantees, PPAs, project finance) " +
      "for first-of-a-kind deployments.",
    requirements:
      "CPA and/or MBA · regulated-utility or DOE-contractor finance · " +
      "large capital-project finance · EVMS · decommissioning trust funds · " +
      "DOE loan guarantee / project finance · investor + rating-agency " +
      "relations · executive leadership.",
  },
  {
    name: "Chief Regulatory & Compliance Officer (Nuclear)",
    roleTitle: "Chief Regulatory Officer",
    brief:
      "Sourcing a Chief Regulatory & Compliance Officer to own the " +
      "company's regulatory strategy and standing before the NRC and DOE, " +
      "reporting to the CEO. Leads licensing strategy — License Amendment " +
      "Requests (LARs), 10 CFR 50.59 / 50.90 processes, and design-" +
      "certification or COL filings — and owns the enterprise compliance " +
      "program across 10 CFR. Directs the regulatory-affairs organization, " +
      "manages NRC inspection and enforcement (ROP, the Action Matrix, " +
      "and escalated enforcement), and advises the board on regulatory " +
      "risk.",
    requirements:
      "Senior NRC / DOE regulatory-affairs leadership · licensing strategy " +
      "(LAR, 10 CFR 50.59 / 50.90, COL) · Reactor Oversight Process (ROP) " +
      "+ enforcement · enterprise compliance program · technical degree " +
      "or JD · executive / board-facing experience.",
  },
  {
    name: "Chief Nuclear Safety Officer",
    roleTitle: "Chief Nuclear Safety Officer",
    brief:
      "Sourcing a Chief Nuclear Safety Officer to provide independent, " +
      "executive-level nuclear safety oversight, reporting to the CEO " +
      "(with a dotted line to the board). Owns the Integrated Safety " +
      "Management System (ISMS), independent safety review, and the safety-" +
      "conscious work environment (SCWE) program. Monitors safety-culture " +
      "health, trends the corrective action program for adverse signals, " +
      "and holds line management accountable without owning the work being " +
      "judged — preserving the independence the role exists to provide.",
    requirements:
      "Senior nuclear safety leadership · ISMS (DOE P 450.4A) or NRC " +
      "equivalent · independent safety review · safety-conscious work " +
      "environment (SCWE) · corrective action program trending · nuclear " +
      "safety culture · executive independence / board-facing experience.",
  },
  {
    name: "General Counsel (Nuclear / Energy)",
    roleTitle: "General Counsel",
    brief:
      "Sourcing a General Counsel / Chief Legal Officer for a nuclear " +
      "operator or advanced-reactor developer, reporting to the CEO. Owns " +
      "nuclear regulatory law and the Price-Anderson Act indemnity " +
      "framework, NRC enforcement and hearing matters, and the legal side " +
      "of DOE contracts and large EPC agreements. Leads M&A, financing, " +
      "and project-development legal work, manages outside counsel and " +
      "litigation, and advises the board on governance, disclosure, and " +
      "enterprise legal risk for first-of-a-kind nuclear deployments.",
    requirements:
      "JD + active bar admission · nuclear / energy regulatory law · " +
      "Price-Anderson Act · NRC enforcement + hearings · DOE / EPC " +
      "contracts · M&A + project finance · board governance · senior " +
      "in-house leadership.",
  },
];

// ── Starter nuclear engineering-management scouts ─────────────────────────────
// Middle-management roles that sit between the C-suite and the individual
// engineers / technicians in the nuclear starter set: engineering field
// managers, discipline leads, and project/section managers at an operating
// plant, DOE-EM site, or advanced-reactor program. The brief language carries
// people-leadership + delivery vocabulary (direct reports, schedule/cost
// accountability, ECP/ECN ownership, 10 CFR 50.59 screening authority,
// outage scope) so the tag-extraction layer scores managers — not staff ICs
// and not C-suite executives — against them.
//
// Grouped under the "nuclear" vertical so they sit alongside the nuclear
// starter set in the Scouts and Inbox vertical grouping. Per-row idempotent
// via name match, same as every other starter set.
const STARTER_NUCLEAR_MANAGEMENT_SCOUTS: Array<{
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
  vertical?: string;
}> = [
  {
    name: "Engineering Field Manager (Nuclear)",
    roleTitle: "Engineering Field Manager",
    brief:
      "Sourcing an Engineering Field Manager to lead the at-the-jobsite " +
      "engineering presence for nuclear construction, modification, or D&D " +
      "execution. Owns field engineering coverage of installation work " +
      "packages, resolves field-routed Engineering Change Notices (ECNs) " +
      "and Requests for Information (RFIs) against the design basis, and " +
      "supervises a team of field engineers across shifts. Drives " +
      "constructability, walks down work fronts with Operations and " +
      "Construction, and is accountable for the field engineering schedule " +
      "and rework rate during outages and major modification windows.",
    requirements:
      "BS Engineering · 10+ yrs nuclear field engineering · people-" +
      "management (5+ direct reports) · ECN / RFI / NCR disposition · " +
      "10 CFR 50.59 screening familiarity · outage / modification field " +
      "execution · DOE Q or NRC-site unescorted access eligible · PE a " +
      "plus.",
  },
  {
    name: "Engineering Manager (Design / Modifications)",
    roleTitle: "Engineering Manager",
    brief:
      "Sourcing an Engineering Manager to own a design / modifications " +
      "engineering group at an operating nuclear plant or DOE facility. " +
      "Accountable for the modification package backlog, 10 CFR 50.59 " +
      "evaluations and screening authority, design-basis configuration " +
      "control, and the engineering-program health indicators. Manages " +
      "engineering supervisors and discipline leads, owns the group budget " +
      "and resource plan, and is the engineering interface to the Plant " +
      "Health Committee and the corrective action program for design-" +
      "related conditions.",
    requirements:
      "BS Engineering (PE strongly preferred) · 10+ yrs nuclear " +
      "engineering · prior engineering supervisor / manager role · " +
      "10 CFR 50.59 · modification process · configuration / design-basis " +
      "management · budget + resource accountability · INPO engineering " +
      "indicators.",
  },
  {
    name: "Engineering Supervisor (Systems Engineering)",
    roleTitle: "Engineering Supervisor",
    brief:
      "Sourcing an Engineering Supervisor to lead a systems-engineering " +
      "team at an operating reactor. Supervises System Engineers across " +
      "assigned plant systems, owns system health reports, the Maintenance " +
      "Rule (10 CFR 50.65) (a)(1)/(a)(2) status, and long-term asset / " +
      "obsolescence planning. Reviews operability and functionality " +
      "assessments, mentors junior engineers, and holds the team " +
      "accountable for system-health trending and corrective action " +
      "timeliness.",
    requirements:
      "BS Engineering · 8+ yrs nuclear systems engineering · prior lead / " +
      "supervisor experience · Maintenance Rule (10 CFR 50.65) · system " +
      "health reporting · operability / functionality assessments · SRO " +
      "certification a plus · NRC-site access eligible.",
  },
  {
    name: "Project Engineering Manager (Nuclear Projects)",
    roleTitle: "Project Engineering Manager",
    brief:
      "Sourcing a Project Engineering Manager to own engineering delivery " +
      "for a portfolio of nuclear capital and modification projects. " +
      "Accountable for engineering scope, schedule, and cost across the " +
      "project lifecycle under DOE Order 413.3B or a utility project-" +
      "controls framework, with Earned Value Management (EVMS) reporting. " +
      "Leads project engineers and discipline leads, manages EPC and " +
      "AE-firm interfaces, and integrates engineering deliverables with " +
      "procurement, construction, and the readiness / turnover process.",
    requirements:
      "BS Engineering · 10+ yrs nuclear projects · project / engineering " +
      "management · EVMS · DOE O 413.3B or utility project controls · " +
      "Primavera P6 familiarity · EPC / AE interface management · PMP or " +
      "PE preferred · DOE Q clearance eligible.",
  },
  {
    name: "Maintenance Engineering Manager (Nuclear)",
    roleTitle: "Maintenance Engineering Manager",
    brief:
      "Sourcing a Maintenance Engineering Manager to lead the maintenance-" +
      "engineering and reliability function at an operating nuclear plant. " +
      "Owns predictive / preventive maintenance program ownership, " +
      "equipment reliability (the AP-913 / INPO equipment reliability " +
      "process), root-cause and apparent-cause evaluations on equipment " +
      "failures, and the long-range maintenance plan. Manages maintenance " +
      "engineers and planners, drives critical-component classification, " +
      "and partners with Operations and Work Management on outage and " +
      "online maintenance scope.",
    requirements:
      "BS Engineering · 10+ yrs nuclear maintenance / reliability · " +
      "people management · INPO AP-913 equipment reliability · PM / PdM " +
      "program ownership · root-cause analysis · work management / outage " +
      "scope · CMRP a plus · NRC-site access eligible.",
  },
  {
    name: "Radiation Protection Manager (Nuclear)",
    roleTitle: "Radiation Protection Manager",
    brief:
      "Sourcing a Radiation Protection Manager to lead the RP / health-" +
      "physics organization at an operating plant or DOE-EM site. " +
      "Accountable for the radiation protection program under 10 CFR 20 " +
      "(or 10 CFR 835 at DOE sites), collective-dose (ALARA) goals, the " +
      "RP technician staffing and qualification pipeline, and outage RP " +
      "coverage. Manages RP supervisors and the lead RCTs, owns the " +
      "as-low-as-reasonably-achievable committee, and is the RP interface " +
      "to Operations, the NRC / DOE, and the corrective action program.",
    requirements:
      "BS Health Physics / Engineering (MS a plus) · 10+ yrs RP / health " +
      "physics · prior RP supervisor / manager role · 10 CFR 20 or 10 CFR " +
      "835 · ALARA program ownership · outage RP coverage · NRRPT / ABHP " +
      "a plus · DOE Q or NRC-site access eligible.",
  },
  {
    name: "Plant Engineering Director (Nuclear Site)",
    roleTitle: "Plant Engineering Director",
    brief:
      "Sourcing a Plant Engineering Director (site Engineering Director) to " +
      "lead the entire site engineering organization at an operating " +
      "nuclear station, reporting to the Site Vice President. Accountable " +
      "for design, systems, programs, and field engineering functions; the " +
      "engineering programs health (50.65, 50.59, ISI/IST, flow-accelerated " +
      "corrosion, etc.); the engineering budget and staffing plan; and the " +
      "site's INPO / NRC engineering performance. Leads engineering " +
      "managers and supervisors and chairs the Plant Health Committee.",
    requirements:
      "BS Engineering (PE / MS preferred) · 15+ yrs nuclear engineering · " +
      "senior engineering leadership (managers as direct reports) · " +
      "engineering programs (50.59 / 50.65 / ISI / IST / FAC) · budget + " +
      "org accountability · INPO engineering indicators · SRO certification " +
      "a plus · NRC-site access eligible.",
  },
];

// ── Starter medical scouts ───────────────────────────────────────────────────
// Curated set of physician + advanced-practice provider roles a medical
// recruiter (hospital system, locum agency, group practice, or contract
// physician staffing firm) would actually source for. Each brief is written
// with real specialty-board language, real workflow context, and real
// credentialing requirements so the tag-extraction layer picks up
// profession-specific keywords (board-certified, ACGME, locum tenens, CME,
// MIPS, EMR, telehealth, etc.) and resumes for actual MDs/DOs/NPs score
// against them just as cleanly as nuclear engineers do against the DOE
// scouts above.
//
// Per-row idempotent via name match, same as the nuclear starter set.
const STARTER_MEDICAL_SCOUTS: Array<{
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
  vertical: string;
}> = [
  {
    name: "Family Medicine Physician (Outpatient)",
    roleTitle: "Family Medicine Physician",
    brief:
      "Sourcing a board-certified or board-eligible Family Medicine " +
      "physician for an outpatient primary-care panel of ~1,800–2,200 " +
      "patients across all ages. Owns continuity care: well-child visits, " +
      "adult chronic-disease management (diabetes, hypertension, CHF, " +
      "COPD), women's health, in-office procedures (skin biopsies, joint " +
      "injections, IUDs, colposcopy), and care coordination with " +
      "specialists. Documents in Epic or Cerner under value-based-care " +
      "contracts (MIPS, HEDIS, ACO REACH) and participates in patient-" +
      "centered medical home (PCMH) workflows. Comfortable with same-day " +
      "access, team-based care with RN/LPN/MA support, and a 1:4 " +
      "telehealth mix.",
    requirements:
      "MD or DO · board-certified or board-eligible in Family Medicine · " +
      "active state medical license · DEA · ACGME-accredited residency · " +
      "Epic or Cerner experience · MIPS / HEDIS familiarity · Spanish a plus · " +
      "outpatient procedural experience preferred.",
    vertical: "medical",
  },
  {
    name: "Emergency Medicine Physician (Level II Trauma)",
    roleTitle: "Emergency Medicine Physician",
    brief:
      "Sourcing a board-certified Emergency Medicine physician for a " +
      "Level II trauma center with 65,000+ annual visits. Twelve-hour " +
      "shifts with double-coverage during peak; runs medical and " +
      "surgical resuscitations, performs RSI airway management, " +
      "ultrasound-guided central lines, FAST and bedside echo, " +
      "pericardiocentesis, and chest tube placement. Works alongside " +
      "trauma surgery, neuro-IR for LVO stroke activation, and " +
      "interventional cardiology for STEMI. Documents in Cerner FirstNet " +
      "with door-to-disposition, door-to-needle, and door-to-balloon " +
      "metrics on the dashboard.",
    requirements:
      "MD or DO · ABEM or AOBEM board-certified · ATLS · ACLS · PALS · " +
      "active state license · DEA · ACGME EM residency · ultrasound " +
      "fellowship a plus · trauma-center experience required · " +
      "comfort with high-acuity shift volume.",
    vertical: "medical",
  },
  {
    name: "Hospitalist — Internal Medicine",
    roleTitle: "Hospitalist (Internal Medicine)",
    brief:
      "Sourcing a board-certified Internal Medicine hospitalist for a " +
      "7-on / 7-off block schedule with an average daily census of 16–18 " +
      "patients on a teaching service. Admits from the ED, manages " +
      "telemetry and step-down, runs RRT/code response, leads " +
      "multidisciplinary rounds with pharmacy, case management, and " +
      "physical therapy, and owns transitions of care to SNF/home with " +
      "medication reconciliation. Documents in Epic; uses APP partners " +
      "(NP/PA) for admissions and discharges. Quality metrics include " +
      "LOS, readmission, sepsis bundle compliance, and HCAHPS " +
      "communication scores.",
    requirements:
      "MD or DO · ABIM or AOBIM board-certified Internal Medicine · " +
      "active state license · DEA · ACGME IM residency · Epic experience · " +
      "sepsis / CHF / pneumonia core-measure familiarity · teaching-service " +
      "comfort · 7-on / 7-off block schedule willingness.",
    vertical: "medical",
  },
  {
    name: "Psychiatrist — Adult Outpatient (Telehealth Hybrid)",
    roleTitle: "Psychiatrist",
    brief:
      "Sourcing a board-certified adult Psychiatrist for an outpatient " +
      "panel split 60% telehealth / 40% in-person. Manages mood, " +
      "anxiety, PTSD, ADHD, and primary psychotic disorders; collaborates " +
      "with LCSW/LMFT/LPC therapists in a measured-care model using " +
      "PHQ-9, GAD-7, and PCL-5 at every visit. Handles controlled-" +
      "substance prescribing under state PDMP rules with documented " +
      "informed-consent and treatment agreements. Available for warm " +
      "hand-offs from the embedded primary-care behavioral-health " +
      "consultants.",
    requirements:
      "MD or DO · ABPN board-certified Psychiatry · active state license · " +
      "DEA with appropriate schedules · multi-state license / IMLC a plus · " +
      "ACGME Psychiatry residency · measurement-based-care experience · " +
      "telehealth platform fluency (Doxy, Zoom for Healthcare, etc.) · " +
      "PDMP compliance discipline.",
    vertical: "medical",
  },
  {
    name: "Diagnostic Radiologist (General + Body MRI)",
    roleTitle: "Diagnostic Radiologist",
    brief:
      "Sourcing a board-certified Diagnostic Radiologist for a " +
      "multi-hospital read pool with a mix of general radiography, CT, " +
      "ultrasound, mammography (DBT), and body MRI (prostate mpMRI, " +
      "rectal MRI, MRCP, MR enterography). Reads on a PACS workflow " +
      "(Visage, IntelePACS, or Sectra) with structured reporting in " +
      "PowerScribe; participates in tumor boards. ~80–100 RVU/day " +
      "expected with subspecialty over-reads triaged to fellowship-" +
      "trained partners. ACR-accredited program — peer-review and dose-" +
      "monitoring participation required.",
    requirements:
      "MD or DO · ABR board-certified Diagnostic Radiology · active " +
      "state license · ACGME residency · body MRI fellowship preferred · " +
      "PACS / PowerScribe fluency · mammography MQSA-qualified " +
      "interpreting physician · ACR accreditation familiarity · teleradiology " +
      "coverage flexibility a plus.",
    vertical: "medical",
  },
  {
    name: "General Surgeon (Acute Care Surgery)",
    roleTitle: "General Surgeon",
    brief:
      "Sourcing a board-certified General Surgeon for an acute-care " +
      "surgery service line covering emergency general surgery, surgical " +
      "critical care, and trauma backup at a Level II center. Operative " +
      "mix: appendectomy, cholecystectomy, hernia (open and " +
      "laparoscopic), small-bowel obstruction, bowel resection, " +
      "exploratory laparotomy, soft-tissue infections, and " +
      "tracheostomy. Takes 1:5 call, manages SICU patients alongside " +
      "intensivists, runs the EGS daily round, and participates in " +
      "M&M and trauma PIPS quality review.",
    requirements:
      "MD or DO · ABS board-certified General Surgery · active state " +
      "license · DEA · ACGME residency · ATLS · ACS-COT trauma center " +
      "experience · surgical critical care fellowship a plus · comfort " +
      "with 1:5 call · robotic / advanced laparoscopic skills preferred.",
    vertical: "medical",
  },
  {
    name: "Primary Care Nurse Practitioner (FNP)",
    roleTitle: "Family Nurse Practitioner",
    brief:
      "Sourcing a board-certified Family Nurse Practitioner (FNP-C or " +
      "FNP-BC) for an integrated primary-care team. Owns a continuity " +
      "panel of ~1,200 patients under collaborative-practice protocols, " +
      "with full-scope FNP services: well-child, women's health, " +
      "Medicare AWVs, chronic-disease management, behavioral-health " +
      "screening (PHQ-9/GAD-7), and minor procedures (sutures, " +
      "I&D, joint injections). Documents in Epic; participates in " +
      "MIPS / HEDIS quality reporting and addresses care-gap " +
      "registries proactively.",
    requirements:
      "MSN or DNP · AANP (FNP-C) or ANCC (FNP-BC) board certification · " +
      "active state APRN license + prescriptive authority · DEA · " +
      "Epic or Cerner experience · 2+ years primary-care practice · " +
      "MIPS / value-based-care familiarity · Spanish a plus.",
    vertical: "medical",
  },
];

async function seedStarterScouts(
  scouts: Array<{
    name: string;
    roleTitle: string;
    brief: string;
    requirements: string;
    vertical?: string;
  }>,
  defaultVertical: string,
  label: string,
): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;
  for (const ex of scouts) {
    // Per-row idempotency: skip if a scout with this exact name already exists.
    // We match on name (not id) so a re-deploy with new content can update the
    // brief in a follow-up migration without duplicating rows.
    const existing = await db
      .select({ id: recruiterSequencesTable.id })
      .from(recruiterSequencesTable)
      .where(eq(recruiterSequencesTable.name, ex.name))
      .limit(1);
    if (existing.length > 0) { skipped++; continue; }
    const tags = extractTags([ex.name, ex.roleTitle, ex.brief].filter(Boolean).join("\n"), ex.requirements);
    const { tagToCell } = classifyTags(tags);
    await db.insert(recruiterSequencesTable).values({
      name: ex.name,
      roleTitle: ex.roleTitle,
      brief: ex.brief,
      requirements: ex.requirements,
      vertical: ex.vertical ?? defaultVertical,
      tagsJson: tags,
      weightsJson: {},
      bemClassificationJson: tagToCell,
      bemCellWeightsJson: DEFAULT_BEM_CELL_WEIGHTS,
      createdBy: `boot-seed-starters-${label}`,
    });
    created++;
  }
  return { created, skipped };
}

// ── Starter driver / logistics scouts (VirtuoCFO partnership) ────────────────
// VirtuoCFO are the "Trucking Accounting Experts" (Dardanelle, AR) and their
// clients hire commercial drivers. These starter scouts source for that need.
// The requirements are carried VERBATIM from the partner's stated client
// brief: large-vehicle driving experience, an "F endorsement" (kept as given
// — a state-specific endorsement the client requires), customer-service
// skills, day-shift availability, and a clean driving record. No fabricated
// pay, employer, or certification claims — these are sourcing definitions,
// not job offers. Grouped under the free-form "logistics" vertical, which the
// Scouts/Inbox grouping renders as "Logistics" via verticalLabel().
const STARTER_DRIVER_SCOUTS: Array<{
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
  vertical?: string;
}> = [
  {
    name: "CDL Driver — Large Vehicle Operator (Day Shift)",
    roleTitle: "CDL Driver",
    brief:
      "Sourcing a professional driver with hands-on experience operating " +
      "large vehicles — tractor-trailer or heavy straight truck — on a " +
      "day-shift schedule. The role rewards safe, on-time operation, " +
      "disciplined DOT pre- and post-trip inspections, hours-of-service " +
      "compliance, and a courteous, customer-first manner at every pickup " +
      "and delivery. Predictable day-shift hours with home-time. A clean " +
      "driving record is required.",
    requirements:
      "Experience driving large vehicles · F endorsement (as specified by " +
      "the client) · strong customer-service skills · day-shift availability " +
      "· clean motor-vehicle record (MVR) · DOT medical card / HOS compliance.",
    vertical: "logistics",
  },
  {
    name: "Local Delivery Driver — Customer-Facing (Day Shift)",
    roleTitle: "Local Delivery Driver",
    brief:
      "Sourcing a customer-facing local delivery driver to run a day-shift " +
      "route in a box or straight truck. Beyond safe vehicle operation, this " +
      "driver is the face of the business at every stop — professional, " +
      "friendly, and reliable. Owns route sequencing, accurate drop " +
      "confirmation, and clean DOT inspections. Home daily on a steady " +
      "day-shift schedule. A clean driving record is required.",
    requirements:
      "Experience driving large vehicles · F endorsement (as specified by " +
      "the client) · excellent customer-service skills · day-shift " +
      "availability · clean motor-vehicle record (MVR).",
    vertical: "logistics",
  },
  {
    name: "Dedicated Route Driver — Clean MVR (Day Shift)",
    roleTitle: "Dedicated Route Driver",
    brief:
      "Sourcing a dependable driver for dedicated day-shift lanes operating " +
      "large vehicles. The role values consistency, safety, and " +
      "accountability — DOT-compliant logs, careful vehicle handling, and " +
      "respectful interactions with customers and dock teams. Predictable " +
      "day-shift hours with home-time. Requires proven large-vehicle " +
      "experience and a clean driving record.",
    requirements:
      "Proven large-vehicle driving experience · F endorsement (as specified " +
      "by the client) · customer-service skills · day-shift capable · clean " +
      "record (MVR) · safety-first mindset.",
    vertical: "logistics",
  },
];

async function seedStarterDriverScouts() {
  return seedStarterScouts(STARTER_DRIVER_SCOUTS, "logistics", "driver");
}

// ── Starter driver / logistics JOB POSTINGS (VirtuoCFO partnership) ──────────
// These are the public-board counterpart to the driver scouts above: real,
// browsable openings the platform hosts on VirtuoCFO's behalf. They surface on
// the Guardian Posse careers board (guardian-qs /careers) under the LOGISTICS
// vertical — never under a nuclear-mission heading. Honesty constraints:
//   • companyName is "VirtuoCFO" (the real partner), NOT the platform brand.
//   • requirements are carried VERBATIM from the partner's client brief; the
//     "F endorsement" is kept exactly as stated (a client-specified
//     endorsement) and no pay, benefits, or certifications are invented.
//   • Apply routes to the platform talent intake (mailto) — we don't fabricate
//     an external ATS link the partner hasn't given us.
// Seeded approved+open so they're publicly visible; idempotent by (title,
// companyName) so re-deploys don't duplicate rows.
const VIRTUOCFO_COMPANY = "VirtuoCFO";
const STARTER_DRIVER_JOBS: Array<{
  title: string;
  department: string;
  location: string;
  workType: string;
  employmentType: string;
  description: string;
  requirements: string;
}> = [
  {
    title: "CDL Driver — Large Vehicle Operator (Day Shift)",
    department: "Logistics & Transportation",
    location: "Dardanelle, AR",
    workType: "On-site",
    employmentType: "Full-time",
    description:
      "Operate large vehicles — tractor-trailer or heavy straight truck — on " +
      "a day-shift schedule. The role rewards safe, on-time operation, " +
      "disciplined DOT pre- and post-trip inspections, hours-of-service " +
      "compliance, and a courteous, customer-first manner at every pickup and " +
      "delivery. Predictable day-shift hours with home-time. A clean driving " +
      "record is required.",
    requirements:
      "Experience driving large vehicles · F endorsement (as specified by the " +
      "client) · strong customer-service skills · day-shift availability · " +
      "clean motor-vehicle record (MVR) · DOT medical card / HOS compliance.",
  },
  {
    title: "Local Delivery Driver — Customer-Facing (Day Shift)",
    department: "Logistics & Transportation",
    location: "Russellville, AR",
    workType: "On-site",
    employmentType: "Full-time",
    description:
      "Run a day-shift local delivery route in a box or straight truck. Beyond " +
      "safe vehicle operation, this driver is the face of the business at every " +
      "stop — professional, friendly, and reliable. Owns route sequencing, " +
      "accurate drop confirmation, and clean DOT inspections. Home daily on a " +
      "steady day-shift schedule. A clean driving record is required.",
    requirements:
      "Experience driving large vehicles · F endorsement (as specified by the " +
      "client) · excellent customer-service skills · day-shift availability · " +
      "clean motor-vehicle record (MVR).",
  },
  {
    title: "Dedicated Route Driver — Clean MVR (Day Shift)",
    department: "Logistics & Transportation",
    location: "Little Rock, AR",
    workType: "On-site",
    employmentType: "Full-time",
    description:
      "Drive dedicated day-shift lanes operating large vehicles. The role " +
      "values consistency, safety, and accountability — DOT-compliant logs, " +
      "careful vehicle handling, and respectful interactions with customers " +
      "and dock teams. Predictable day-shift hours with home-time. Requires " +
      "proven large-vehicle experience and a clean driving record.",
    requirements:
      "Proven large-vehicle driving experience · F endorsement (as specified " +
      "by the client) · customer-service skills · day-shift capable · clean " +
      "record (MVR) · safety-first mindset.",
  },
];

async function seedStarterDriverJobs(): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;
  for (const j of STARTER_DRIVER_JOBS) {
    const existing = await db
      .select({ id: recruitingJobsTable.id })
      .from(recruitingJobsTable)
      .where(and(
        eq(recruitingJobsTable.title, j.title),
        eq(recruitingJobsTable.companyName, VIRTUOCFO_COMPANY),
      ))
      .limit(1);
    if (existing.length > 0) { skipped++; continue; }
    await db.insert(recruitingJobsTable).values({
      title: j.title,
      department: j.department,
      location: j.location,
      workType: j.workType,
      employmentType: j.employmentType,
      description: j.description,
      requirements: j.requirements,
      status: "open",
      moderationStatus: "approved",
      companyName: VIRTUOCFO_COMPANY,
      postedBy: "boot-seed-virtuocfo",
      applyUrl: `mailto:talent@kojie.works?subject=${encodeURIComponent(`Application — ${j.title} (VirtuoCFO)`)}`,
    });
    created++;
  }
  return { created, skipped };
}

async function seedStarterNuclearScouts() {
  return seedStarterScouts(STARTER_NUCLEAR_SCOUTS, "nuclear", "nuclear");
}

async function seedStarterNuclearCsuiteScouts() {
  return seedStarterScouts(STARTER_NUCLEAR_CSUITE_SCOUTS, "nuclear", "nuclear-csuite");
}

async function seedStarterNuclearManagementScouts() {
  return seedStarterScouts(STARTER_NUCLEAR_MANAGEMENT_SCOUTS, "nuclear", "nuclear-management");
}

async function seedStarterMedicalScouts() {
  return seedStarterScouts(STARTER_MEDICAL_SCOUTS, "medical", "medical");
}

// Cluster-wide advisory lock key for the boot-time seed+heal sequence.
// Two-arg pg_try_advisory_lock(classid, objid) — `942101` is the namespace
// we reserve for the recruiter subsystem (predictionEngine already uses
// 942100), `1` is the boot-seed slot. Held by ONE instance at a time across
// the whole autoscale pool, so we never get two boots racing the per-row
// healer's select+update or the seeders' name-idempotency check.
const SEED_LOCK_CLASSID = 942101;
const SEED_LOCK_OBJID = 1;

export async function seedRecruiterData(): Promise<void> {
  // Acquire the lock-holder client inside the try guard so a transient pool
  // exhaustion at boot (autoscale cold-start, DB connection-budget pressure)
  // degrades to a logged skip rather than crashing the process via the
  // unhandled rejection in main()'s top-level await. Architect-flagged.
  let lockClient: Awaited<ReturnType<typeof pool.connect>> | null = null;
  let acquired = false;
  try {
    try {
      lockClient = await pool.connect();
    } catch (err) {
      console.error("[seed-recruiter] could not acquire DB client for boot seed; skipping (will retry on next boot):", err);
      return;
    }
    const r = await lockClient.query<{ locked: boolean }>(
      `SELECT pg_try_advisory_lock($1, $2) AS locked`,
      [SEED_LOCK_CLASSID, SEED_LOCK_OBJID],
    );
    acquired = r.rows[0]?.locked === true;
    if (!acquired) {
      // Another instance is already running the boot seed. Skip — when this
      // instance starts serving traffic the other will have finished and the
      // DB will already be in the desired state.
      console.log("[seed-recruiter] another instance holds the boot-seed lock; skipping");
      return;
    }

    const publishedRuntime = isPublishedRecruiterRuntime();
    const demosDisabled = automaticRecruiterDemosDisabled();
    if (demosDisabled) {
      try {
        const cleanup = await archiveApprovedProductionDemoScouts(lockClient);
        console.info(JSON.stringify({
          type: "RECRUITER_DEMO_ARCHIVE", scope: publishedRuntime ? "approved-production-snapshot" : "approved-preview-snapshot",
          planDigest: publishedRuntime ? approvedDemoArchiveDigest : undefined,
          archivedCount: cleanup.archivedIds.length, remainingIds: cleanup.remainingIds,
        }));
        if (cleanup.remainingIds.length) {
          console.warn("[seed-recruiter] approved demos changed since review; preserved those records for renewed review");
        }
        const jobs = await closeApprovedPartnerJobs(lockClient);
        console.info(JSON.stringify({
          type: "RECRUITER_PARTNER_JOBS_CLOSED", closedCount: jobs.closedIds.length,
          remainingIds: jobs.remainingIds,
        }));
      } catch (err) {
        console.error("[seed-recruiter] approved production archive failed; no cleanup success claimed:", err);
      }
      console.log("[seed-recruiter] automatic demo scouts and sample recruiting imports disabled in approved cloud runtime");
    }

    // Run the historical-prefix heal FIRST so the per-name idempotency check
    // in seedSampleScout/seedStarterNuclearScouts sees the clean names. If
    // it ran after, an old prod row "Example · Senior Health Physicist (DOE EM)"
    // would coexist with a fresh insert "Senior Health Physicist (DOE EM)"
    // and the heal would then skip the rename to avoid the conflict — locking
    // the bad data in forever.
    //
    // The heal is now a GATE on downstream seeding: if it throws (e.g.
    // schema drift, DB connectivity), we abort instead of producing the
    // permanent-duplicate state described above. Architect-flagged.
    if (!demosDisabled) try {
      const heal = await healHistoricalScoutPrefixes();
      if (heal.renamed || heal.skippedConflict || heal.createdByNormalized) {
        console.log(
          `[seed-recruiter] heal-prefix: renamed=${heal.renamed} skippedConflict=${heal.skippedConflict} createdByNormalized=${heal.createdByNormalized}`,
        );
      }
    } catch (err) {
      console.error("[seed-recruiter] heal-prefix failed — aborting downstream seeders to avoid creating permanent name duplicates:", err);
      return;
    }
    try {
      const jd = await ingestJdKnowledge();
      console.log(`[seed-recruiter] jd-knowledge: ${jd.status} inserted=${jd.inserted} priorExisting=${jd.existing}`);
    } catch (err) {
      console.error("[seed-recruiter] jd-knowledge ingest failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const sc = await seedSampleScout();
      console.log(`[seed-recruiter] sample-scout: ${sc.created ? "created" : "skipped (scouts exist)"}`);
    } catch (err) {
      console.error("[seed-recruiter] sample-scout seed failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const pce4 = await importSamplePCE4();
      console.log(`[seed-recruiter] pce4-import: ${pce4.status}${pce4.reason ? ` (${pce4.reason})` : ""} seqId=${pce4.seqId ?? "-"} contacts=${pce4.contacts ?? 0} messages=${pce4.messages ?? 0}`);
    } catch (err) {
      console.error("[seed-recruiter] pce4 import failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const ex = await seedStarterNuclearScouts();
      console.log(`[seed-recruiter] starter-nuclear-scouts: created=${ex.created} skipped(existing)=${ex.skipped}`);
    } catch (err) {
      console.error("[seed-recruiter] starter-nuclear-scouts seed failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const cs = await seedStarterNuclearCsuiteScouts();
      console.log(`[seed-recruiter] starter-nuclear-csuite-scouts: created=${cs.created} skipped(existing)=${cs.skipped}`);
    } catch (err) {
      console.error("[seed-recruiter] starter-nuclear-csuite-scouts seed failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const mg = await seedStarterNuclearManagementScouts();
      console.log(`[seed-recruiter] starter-nuclear-management-scouts: created=${mg.created} skipped(existing)=${mg.skipped}`);
    } catch (err) {
      console.error("[seed-recruiter] starter-nuclear-management-scouts seed failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const md = await seedStarterMedicalScouts();
      console.log(`[seed-recruiter] starter-medical-scouts: created=${md.created} skipped(existing)=${md.skipped}`);
    } catch (err) {
      console.error("[seed-recruiter] starter-medical-scouts seed failed (non-fatal):", err);
    }
    if (!demosDisabled) try {
      const dr = await seedStarterDriverScouts();
      console.log(`[seed-recruiter] starter-driver-scouts: created=${dr.created} skipped(existing)=${dr.skipped}`);
    } catch (err) {
      console.error("[seed-recruiter] starter-driver-scouts seed failed (non-fatal):", err);
    }
    // Retired partner postings must never be recreated on startup.
  } finally {
    // Always release the advisory lock + connection. Unlock on the SAME
    // connection that took the lock — pg_advisory_unlock is connection-
    // scoped, and releasing the client back to the pool also drops any
    // locks held on that session as a safety net.
    if (lockClient) {
      if (acquired) {
        try {
          await lockClient.query(`SELECT pg_advisory_unlock($1, $2)`, [SEED_LOCK_CLASSID, SEED_LOCK_OBJID]);
        } catch (err) {
          console.error("[seed-recruiter] pg_advisory_unlock failed (lock will release on client close):", err);
        }
      }
      lockClient.release();
    }
  }
}
