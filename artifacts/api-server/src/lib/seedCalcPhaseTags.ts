/**
 * Idempotent seeder for high-confidence Calculator Phase Tags.
 *
 * Phase types match those produced by the project-phase template endpoint
 * (characterization | regulatory | decontamination | fss | license_termination)
 * plus the conventional engineering project phases (planning | design |
 * construction | commissioning | operations | closeout) that user-defined
 * custom phases tend to fall back to.
 *
 * HONESTY rule: we only seed tags for calcs where the mapping is
 * uncontroversial (the calc is unambiguously useful in that phase).
 * Of the 274 mirrored calcs, the rest stay UNTAGGED — they simply never
 * appear in phase-relevant recommendations rather than being faked into
 * relevance. Users can add tags via POST /api/calc-phase-tags.
 *
 * Re-seeding is concurrency-safe: every row uses
 * ON CONFLICT (calc_path, phase_type) DO NOTHING. Removing or editing a seed
 * here does not retroactively remove an existing tag (intentional — preserves
 * any user-edited weights/notes).
 */

import { db } from "@workspace/db";
import { calcPhaseTagsTable } from "@workspace/db";

interface SeedTag {
  calcPath: string;
  phaseType: string;
  weight?: number; // 0-100, default 50
}

const SEEDS: SeedTag[] = [
  // ── Nuclear D&D — characterization ────────────────────────────────────────
  { calcPath: "/scan-planner",            phaseType: "characterization", weight: 90 },
  { calcPath: "/hotspot-evaluator",       phaseType: "characterization", weight: 80 },
  { calcPath: "/contamination-mapper",    phaseType: "characterization", weight: 85 },
  { calcPath: "/bayesian-source-term",    phaseType: "characterization", weight: 70 },
  { calcPath: "/activation-inverse-solver",phaseType: "characterization", weight: 70 },
  { calcPath: "/air-sample-calculator",   phaseType: "characterization", weight: 75 },
  { calcPath: "/dac-calculator",          phaseType: "characterization", weight: 75 },
  { calcPath: "/adaptive-survey-adequacy",phaseType: "characterization", weight: 65 },
  { calcPath: "/alara-calculator",        phaseType: "characterization", weight: 60 },

  // ── Nuclear D&D — decontamination ─────────────────────────────────────────
  { calcPath: "/decon-method-selector",   phaseType: "decontamination",  weight: 95 },
  { calcPath: "/alara-calculator",        phaseType: "decontamination",  weight: 85 },
  { calcPath: "/alara-dose-budget",       phaseType: "decontamination",  weight: 80 },
  { calcPath: "/volume-estimator",        phaseType: "decontamination",  weight: 75 },
  { calcPath: "/collective-dose-sequencer",phaseType: "decontamination", weight: 70 },

  // ── Nuclear D&D — Final Status Survey (MARSSIM) ───────────────────────────
  { calcPath: "/dcgl-calculator",         phaseType: "fss",              weight: 95 },
  { calcPath: "/scan-planner",            phaseType: "fss",              weight: 85 },
  { calcPath: "/adaptive-survey-adequacy",phaseType: "fss",              weight: 85 },
  { calcPath: "/baseline-comparison",     phaseType: "fss",              weight: 80 },
  { calcPath: "/hotspot-evaluator",       phaseType: "fss",              weight: 70 },

  // ── Nuclear D&D — license termination / closeout ──────────────────────────
  { calcPath: "/dcgl-calculator",         phaseType: "license_termination", weight: 85 },
  { calcPath: "/waste-classification",    phaseType: "license_termination", weight: 90 },
  { calcPath: "/cfr-5059-screener",       phaseType: "license_termination", weight: 85 },
  { calcPath: "/baseline-comparison",     phaseType: "license_termination", weight: 75 },

  // ── Regulatory / compliance ───────────────────────────────────────────────
  { calcPath: "/cfr-5059-screener",       phaseType: "regulatory",       weight: 90 },
  { calcPath: "/cfr-part-11-assessor",    phaseType: "regulatory",       weight: 85 },
  { calcPath: "/compliance-checker",      phaseType: "regulatory",       weight: 85 },
  { calcPath: "/change-control",          phaseType: "regulatory",       weight: 70 },
  { calcPath: "/audit-trail",             phaseType: "regulatory",       weight: 75 },

  // ── Generic engineering phases — design ───────────────────────────────────
  { calcPath: "/bess-sizing",             phaseType: "design",           weight: 90 },
  { calcPath: "/pue-calculator",          phaseType: "design",           weight: 85 },
  { calcPath: "/dc-cooling-calculator",   phaseType: "design",           weight: 90 },
  { calcPath: "/dc-grid-feasibility",     phaseType: "design",           weight: 85 },
  { calcPath: "/direct-liquid-cooling",   phaseType: "design",           weight: 80 },
  { calcPath: "/ups-runtime-calculator",  phaseType: "design",           weight: 75 },
  { calcPath: "/crypto-agility-scorecard",phaseType: "design",           weight: 70 },
  { calcPath: "/pqc-suite-recommender",   phaseType: "design",           weight: 85 },
  { calcPath: "/pqc-bandwidth",           phaseType: "design",           weight: 70 },
  { calcPath: "/beam-calculator",         phaseType: "design",           weight: 75 },
  { calcPath: "/column-buckling",         phaseType: "design",           weight: 75 },
  { calcPath: "/concrete-mix-design",     phaseType: "design",           weight: 80 },
  { calcPath: "/conduit-fill-calculator", phaseType: "design",           weight: 80 },
  { calcPath: "/arc-flash-calculator",    phaseType: "design",           weight: 80 },

  // ── Generic engineering phases — planning ─────────────────────────────────
  { calcPath: "/volume-estimator",        phaseType: "planning",         weight: 85 },
  { calcPath: "/timeline-estimator",      phaseType: "planning",         weight: 90 },
  { calcPath: "/construction-feasibility",phaseType: "planning",         weight: 80 },
  { calcPath: "/pqc-inventory",           phaseType: "planning",         weight: 90 },
  { calcPath: "/pqc-migration-roadmap",   phaseType: "planning",         weight: 90 },
  { calcPath: "/hndl-adversary-cost",     phaseType: "planning",         weight: 70 },
  { calcPath: "/crypto-agility-scorecard",phaseType: "planning",         weight: 80 },

  // ── Generic engineering phases — construction ────────────────────────────
  { calcPath: "/concrete-mix-design",     phaseType: "construction",     weight: 85 },
  { calcPath: "/beam-calculator",         phaseType: "construction",     weight: 70 },
  { calcPath: "/conduit-fill-calculator", phaseType: "construction",     weight: 75 },
  { calcPath: "/construction-management", phaseType: "construction",     weight: 85 },

  // ── Generic engineering phases — commissioning ───────────────────────────
  { calcPath: "/control-loop-response",   phaseType: "commissioning",    weight: 90 },
  { calcPath: "/cooling-tower-sizing",    phaseType: "commissioning",    weight: 80 },
  { calcPath: "/chilled-water-system",    phaseType: "commissioning",    weight: 80 },
  { calcPath: "/compressor-calculator",   phaseType: "commissioning",    weight: 75 },

  // ── Generic engineering phases — operations ──────────────────────────────
  { calcPath: "/hotspot-evaluator",       phaseType: "operations",       weight: 80 },
  { calcPath: "/alara-calculator",        phaseType: "operations",       weight: 80 },
  { calcPath: "/ups-runtime-calculator",  phaseType: "operations",       weight: 75 },
  { calcPath: "/bow-tie-analyzer",        phaseType: "operations",       weight: 80 },
  { calcPath: "/bearing-life-calculator", phaseType: "operations",       weight: 70 },
  { calcPath: "/api-754-classifier",      phaseType: "operations",       weight: 80 },
  { calcPath: "/confined-space-classifier",phaseType: "operations",      weight: 85 },

  // ── Generic engineering phases — closeout ────────────────────────────────
  { calcPath: "/change-control",          phaseType: "closeout",         weight: 75 },
  { calcPath: "/compliance-checker",      phaseType: "closeout",         weight: 80 },
  { calcPath: "/audit-trail",             phaseType: "closeout",         weight: 80 },
];

export async function seedCalcPhaseTags(): Promise<void> {
  try {
    // Single batched insert — ON CONFLICT skips any pair (calc_path, phase_type)
    // that already exists, preserving user edits to weight/createdBy on those
    // rows. The unique index drives the conflict resolution.
    const result = await db
      .insert(calcPhaseTagsTable)
      .values(
        SEEDS.map((s) => ({
          calcPath: s.calcPath,
          phaseType: s.phaseType,
          weight: s.weight ?? 50,
          isSeed: true,
        })),
      )
      .onConflictDoNothing({
        target: [calcPhaseTagsTable.calcPath, calcPhaseTagsTable.phaseType],
      })
      .returning({ id: calcPhaseTagsTable.id });
    if (result.length > 0) {
      console.log(`[seedCalcPhaseTags] inserted ${result.length} new tags (${SEEDS.length} total in seed list)`);
    }
  } catch (err) {
    // Defense-in-depth: never let seeding crash boot.
    console.error("[seedCalcPhaseTags] failed:", err);
  }
}
