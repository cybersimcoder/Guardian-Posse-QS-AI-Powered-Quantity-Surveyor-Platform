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
import { sql } from "drizzle-orm";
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
}
