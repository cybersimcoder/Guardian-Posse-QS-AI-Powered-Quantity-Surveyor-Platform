/**
 * Idempotent seeder for the canonical Calculator Workflow Kits.
 *
 * Runs on every API server boot, immediately after createIndexes(). Each kit
 * is keyed by `slug` — if a workflow with that slug already exists, the seed
 * is skipped entirely (no overwriting user edits to a seeded kit's metadata).
 * If the workflow is new, the workflow row + all of its steps are inserted
 * inside a single transaction so a partial seed can never persist.
 *
 * Calc paths in `steps` must match real routes mirrored from kojie-tools into
 * guardian-qs at /calc/*. The list below was reconciled against the live route
 * inventory in artifacts/kojie-tools/src/App.tsx at seed-design time.
 */

import { db } from "@workspace/db";
import {
  calcWorkflowsTable,
  calcWorkflowStepsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";

interface SeedKit {
  slug: string;
  name: string;
  description: string;
  discipline: string;
  steps: { calcPath: string; label?: string }[];
}

const SEEDS: SeedKit[] = [
  {
    slug: "decom-survey",
    name: "Decommissioning Survey",
    description:
      "End-to-end MARSSIM-aligned survey workflow: plan scan coverage, evaluate hotspots, set ALARA targets, derive DCGLs, classify waste, then estimate volume, method, and schedule.",
    discipline: "Nuclear D&D",
    steps: [
      { calcPath: "/scan-planner",         label: "Scan Planner" },
      { calcPath: "/hotspot-evaluator",    label: "Hotspot Evaluator" },
      { calcPath: "/alara-calculator",     label: "ALARA" },
      { calcPath: "/dcgl-calculator",      label: "DCGL Derivation" },
      { calcPath: "/waste-classification", label: "Waste Class" },
      { calcPath: "/volume-estimator",     label: "Volume Estimator" },
      { calcPath: "/decon-method-selector",label: "Decon Method" },
      { calcPath: "/timeline-estimator",   label: "Timeline" },
    ],
  },
  {
    slug: "data-center-sizing",
    name: "Data Center Power & Cooling",
    description:
      "Greenfield/retrofit sizing chain: grid feasibility, battery backup sizing, PUE target, cooling load, liquid cooling cross-check, UPS runtime.",
    discipline: "Data Center",
    steps: [
      { calcPath: "/dc-grid-feasibility",     label: "Grid Feasibility" },
      { calcPath: "/bess-sizing",             label: "BESS Sizing" },
      { calcPath: "/pue-calculator",          label: "PUE Target" },
      { calcPath: "/dc-cooling-calculator",   label: "Cooling Load" },
      { calcPath: "/direct-liquid-cooling",   label: "Liquid Cooling" },
      { calcPath: "/ups-runtime-calculator",  label: "UPS Runtime" },
    ],
  },
  {
    slug: "pqc-migration",
    name: "PQC Migration Readiness",
    description:
      "Post-quantum cryptography migration: inventory current crypto, score agility, pick PQC suites, plan rollout, size bandwidth impact, quantify harvest-now-decrypt-later adversary cost.",
    discipline: "PQC / Cyber",
    steps: [
      { calcPath: "/pqc-inventory",            label: "Crypto Inventory" },
      { calcPath: "/crypto-agility-scorecard", label: "Agility Scorecard" },
      { calcPath: "/pqc-suite-recommender",   label: "Suite Recommender" },
      { calcPath: "/pqc-migration-roadmap",   label: "Migration Roadmap" },
      { calcPath: "/pqc-bandwidth",            label: "Bandwidth Impact" },
      { calcPath: "/hndl-adversary-cost",      label: "HNDL Cost" },
    ],
  },
];

// Concurrency-safe under simultaneous boots (rolling restarts, multi-instance
// deploys): every insert is `ON CONFLICT (slug) DO NOTHING`, so the loser of a
// race silently no-ops instead of throwing a unique-violation that would crash
// `main()`. Steps are only inserted when the workflow row was actually created
// by this process (RETURNING is empty on conflict), guaranteeing no orphaned
// or duplicate step rows. The pre-check SELECT remains as a fast-path so the
// common boot case (rows already present) skips the insert round-trip entirely.
export async function seedCalcWorkflows(): Promise<void> {
  for (const kit of SEEDS) {
    const [existing] = await db
      .select({ id: calcWorkflowsTable.id })
      .from(calcWorkflowsTable)
      .where(eq(calcWorkflowsTable.slug, kit.slug));
    if (existing) continue;

    try {
      await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(calcWorkflowsTable)
          .values({
            slug: kit.slug,
            name: kit.name,
            description: kit.description,
            discipline: kit.discipline,
            isSeed: true,
          })
          .onConflictDoNothing({ target: calcWorkflowsTable.slug })
          .returning();
        // Lost the race — another booting instance already inserted this kit.
        // Skip step insertion entirely; their transaction will handle it.
        if (inserted.length === 0) return;
        const row = inserted[0]!;
        await tx.insert(calcWorkflowStepsTable).values(
          kit.steps.map((s, i) => ({
            workflowId: row.id,
            calcPath: s.calcPath,
            label: s.label ?? null,
            sortOrder: i,
          })),
        );
        console.log(`[seedCalcWorkflows] inserted "${kit.slug}" with ${kit.steps.length} steps`);
      });
    } catch (err) {
      // Defense-in-depth: if anything unexpected happens, log but never abort
      // server boot for a seed kit — the user-facing flows fail gracefully on
      // missing kits, but the server going down is a much worse failure mode.
      console.error(`[seedCalcWorkflows] failed to seed "${kit.slug}":`, err);
    }
  }
}
