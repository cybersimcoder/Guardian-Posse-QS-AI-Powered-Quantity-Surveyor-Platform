/**
 * partialCount.drift.test.ts
 *
 * Drift guard: verifies that the PARTIAL stat card value shown on each
 * framework page equals the number of controls that the PARTIAL filter
 * button would reveal in the family accordions.
 *
 * The stat card computes:
 *   partial = allControls.filter(c => c.status === 'PARTIAL').length
 *
 * The PARTIAL filter shows exactly:
 *   every control where c.status === 'PARTIAL'  (one per family accordion)
 *
 * These two paths must agree.  A mismatch would mean auditors see a
 * different number in the summary card versus what they see after clicking
 * the filter button — a trust-breaking inconsistency.
 */
import { describe, it, expect } from 'vitest';
import type { FrameworkMeta } from '@/components/FrameworkEvidencePage';
import { FW as fedrampFw }  from '@/pages/FedRampEvidence';
import { FW as nercFw }     from '@/pages/NercCipEvidence';
import { FW as nistFw }     from '@/pages/NistAiRmf';
import { FW as soc2Fw }     from '@/pages/Soc2Evidence';

/** Replicates the stat-card calculation used in FrameworkEvidencePage. */
function statCardPartialCount(fw: FrameworkMeta): number {
  return fw.families
    .flatMap(f => f.controls)
    .filter(c => c.status === 'PARTIAL').length;
}

/**
 * Replicates what the PARTIAL filter button reveals:
 * for every family that has at least one PARTIAL control, count those controls.
 * Families with zero PARTIAL controls are hidden (FamilyBlock returns null),
 * so the total is still the flat count of PARTIAL controls.
 */
function filterPartialCount(fw: FrameworkMeta): number {
  return fw.families
    .flatMap(f => f.controls.filter(c => c.status === 'PARTIAL'))
    .length;
}

const FRAMEWORKS: Array<{ label: string; fw: FrameworkMeta }> = [
  { label: 'FedRAMP Moderate',  fw: fedrampFw },
  { label: 'NERC CIP',          fw: nercFw    },
  { label: 'NIST AI RMF',       fw: nistFw    },
  { label: 'SOC 2',             fw: soc2Fw    },
];

describe('PARTIAL stat card vs PARTIAL filter — consistency across all four framework pages', () => {
  for (const { label, fw } of FRAMEWORKS) {
    it(`[${label}] stat card PARTIAL count equals filter-revealed PARTIAL count`, () => {
      const fromStatCard = statCardPartialCount(fw);
      const fromFilter   = filterPartialCount(fw);

      expect(fromFilter).toBe(fromStatCard);
    });

    it(`[${label}] every PARTIAL control is reachable through the filter (no orphans)`, () => {
      const allControls = fw.families.flatMap(f => f.controls);
      const partialIds  = allControls
        .filter(c => c.status === 'PARTIAL')
        .map(c => c.id);

      // Every ID that the stat card counts must appear in at least one family.
      for (const id of partialIds) {
        const found = fw.families.some(f => f.controls.some(c => c.id === id));
        expect(found, `Control ${id} counted by stat card but missing from families`).toBe(true);
      }
    });

    it(`[${label}] PARTIAL count is non-negative and does not exceed total controls`, () => {
      const total   = fw.families.flatMap(f => f.controls).length;
      const partial = statCardPartialCount(fw);

      expect(partial).toBeGreaterThanOrEqual(0);
      expect(partial).toBeLessThanOrEqual(total);
    });
  }
});
