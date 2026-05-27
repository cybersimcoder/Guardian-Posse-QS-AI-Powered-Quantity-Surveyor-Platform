// ─────────────────────────────────────────────────────────────────────────────
//  Smith-East / KU Med — minimal labor rate-card seeder
//
//  Boot-time idempotent seeder for the qs_labor_rate_card table. Inserts a
//  baseline set of crafts at both merit and Davis-Bacon (Wyandotte County, KS
//  — KCK) rates so the Variations editor at /projects/:id/variations has
//  something to pick from on first load. Real numbers must be confirmed
//  against the active DOL wage decision before any approval workflow.
//
//  Strategy:
//    1. Find a Smith-East / KUMC project by clientName match. If none
//       exists, no-op (project owner will see an empty rate card and the
//       seeder will fire on next boot once the project is created).
//    2. For each (project, craft, rateType, effectiveDate) tuple, insert
//       only if the unique index isn't already populated. Drizzle's
//       onConflictDoNothing keys off the existing
//       qs_labor_rate_card_key_uniq index, so re-runs are no-ops.
//
//  Numbers are illustrative public references; tuning per real wage
//  decision happens in the rate-card editor.
// ─────────────────────────────────────────────────────────────────────────────

import { db } from "@workspace/db";
import { projectsTable, laborRateCardTable } from "@workspace/db/schema";
import { or, ilike } from "drizzle-orm";

type SeedRow = {
  craft: string;
  rateType: "merit" | "davis_bacon";
  baseRate: number;
  burdenPct: number;
  fringePct: number;
  notes?: string;
};

const EFFECTIVE_DATE = "2026-01-01";
const WAGE_DECISION_REF = "KS20240028 (Wyandotte Co., General Bldg)";
const COUNTY = "Wyandotte County, KS";

const ROWS: SeedRow[] = [
  // Merit — open-shop reference (no DOL wage decision)
  { craft: "Electrician",       rateType: "merit", baseRate: 42.00, burdenPct: 38, fringePct: 0 },
  { craft: "Pipefitter",        rateType: "merit", baseRate: 44.50, burdenPct: 38, fringePct: 0 },
  { craft: "Carpenter",         rateType: "merit", baseRate: 36.00, burdenPct: 36, fringePct: 0 },
  { craft: "Laborer",           rateType: "merit", baseRate: 24.00, burdenPct: 34, fringePct: 0 },
  { craft: "General Foreman",   rateType: "merit", baseRate: 52.00, burdenPct: 40, fringePct: 0 },

  // Davis-Bacon — DOL Wage Decision Wyandotte Co. KS (illustrative)
  { craft: "Electrician",       rateType: "davis_bacon", baseRate: 46.85, burdenPct: 18, fringePct: 24.10 },
  { craft: "Pipefitter",        rateType: "davis_bacon", baseRate: 48.20, burdenPct: 18, fringePct: 26.40 },
  { craft: "Carpenter",         rateType: "davis_bacon", baseRate: 40.55, burdenPct: 17, fringePct: 20.80 },
  { craft: "Laborer",           rateType: "davis_bacon", baseRate: 28.40, burdenPct: 17, fringePct: 17.50 },
  { craft: "General Foreman",   rateType: "davis_bacon", baseRate: 56.10, burdenPct: 20, fringePct: 26.40 },
];

export async function seedSmithEastRateCard(): Promise<void> {
  // Match any project that looks like Smith-East / KUMC. The demo seeder
  // creates "Elk Creek" by default, so this stays a no-op until an actual
  // Smith-East project is created.
  const candidates = await db
    .select({ id: projectsTable.id, name: projectsTable.name, clientName: projectsTable.clientName })
    .from(projectsTable)
    .where(
      or(
        ilike(projectsTable.name, "%smith-east%"),
        ilike(projectsTable.name, "%smith east%"),
        ilike(projectsTable.clientName, "%KUMC%"),
        ilike(projectsTable.clientName, "%KU Med%"),
        ilike(projectsTable.clientName, "%University of Kansas Medical%"),
      ),
    );

  if (candidates.length === 0) {
    console.log("[seed-rate-card] Smith-East/KUMC project not present — skipping (will retry on next boot).");
    return;
  }

  let inserted = 0;
  let skipped = 0;
  for (const p of candidates) {
    for (const r of ROWS) {
      const result = await db
        .insert(laborRateCardTable)
        .values({
          projectId: p.id,
          craft: r.craft,
          rateType: r.rateType,
          baseRate: r.baseRate,
          burdenPct: r.burdenPct,
          fringePct: r.fringePct,
          effectiveDate: EFFECTIVE_DATE,
          wageDecisionRef: r.rateType === "davis_bacon" ? WAGE_DECISION_REF : "",
          county: r.rateType === "davis_bacon" ? COUNTY : "",
          notes: r.notes ?? "",
        })
        .onConflictDoNothing({
          target: [
            laborRateCardTable.projectId,
            laborRateCardTable.craft,
            laborRateCardTable.rateType,
            laborRateCardTable.effectiveDate,
          ],
        })
        .returning({ id: laborRateCardTable.id });
      if (result.length > 0) inserted++; else skipped++;
    }
  }
  console.log(`[seed-rate-card] Smith-East/KUMC rate card — projects=${candidates.length} inserted=${inserted} skipped=${skipped}`);
}
