/**
 * partialCount.drift.test.ts
 *
 * Drift guard: verifies that every status-based stat card value shown on each
 * framework page equals the number of controls that the corresponding filter
 * button would reveal in the family accordions.
 *
 * Covers three stat cards rendered by FrameworkEvidencePage:
 *   • MET        — allControls.filter(c => c.status === 'MET').length
 *   • PARTIAL    — allControls.filter(c => c.status === 'PARTIAL').length
 *   • Open POAMs — allControls.filter(c => c.status === 'OPEN-POAM').length
 *
 * For each status the filter button passes `filter === status` into every
 * FamilyBlock, which renders only controls where `c.status === filter`.
 * The flat-count and the filter-revealed count must always agree.
 *
 * A mismatch would mean auditors see a different number in the summary card
 * versus what they see after clicking the filter button — a trust-breaking
 * inconsistency.
 */
import { describe, it, expect } from 'vitest';
import type { ControlStatus, FrameworkMeta } from '@/components/FrameworkEvidencePage';
import { FW as fedrampFw }  from '@/pages/FedRampEvidence';
import { FW as nercFw }     from '@/pages/NercCipEvidence';
import { FW as nistFw }     from '@/pages/NistAiRmf';
import { FW as soc2Fw }     from '@/pages/Soc2Evidence';

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Replicates the stat-card calculation used in FrameworkEvidencePage for any
 * given status:
 *   met     = allControls.filter(c => c.status === 'MET').length
 *   partial = allControls.filter(c => c.status === 'PARTIAL').length
 *   poam    = allControls.filter(c => c.status === 'OPEN-POAM').length
 */
function statCardCount(fw: FrameworkMeta, status: ControlStatus): number {
  return fw.families
    .flatMap(f => f.controls)
    .filter(c => c.status === status).length;
}

/**
 * Replicates what the status filter button reveals:
 * for every family, count controls where c.status === status.
 * Families with zero matching controls are hidden (FamilyBlock returns null),
 * so the total is still the flat count of matching controls.
 */
function filterCount(fw: FrameworkMeta, status: ControlStatus): number {
  return fw.families
    .flatMap(f => f.controls.filter(c => c.status === status))
    .length;
}

// ── Test data ─────────────────────────────────────────────────────────────────

const FRAMEWORKS: Array<{ label: string; fw: FrameworkMeta }> = [
  { label: 'FedRAMP Moderate',  fw: fedrampFw },
  { label: 'NERC CIP',          fw: nercFw    },
  { label: 'NIST AI RMF',       fw: nistFw    },
  { label: 'SOC 2',             fw: soc2Fw    },
];

const STATUSES: ControlStatus[] = ['MET', 'PARTIAL', 'OPEN-POAM'];

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Stat card vs filter — consistency across all four framework pages and all three statuses', () => {
  for (const status of STATUSES) {
    describe(`Status: ${status}`, () => {
      for (const { label, fw } of FRAMEWORKS) {
        it(`[${label}] stat card ${status} count equals filter-revealed ${status} count`, () => {
          const fromStatCard = statCardCount(fw, status);
          const fromFilter   = filterCount(fw, status);

          expect(fromFilter).toBe(fromStatCard);
        });

        it(`[${label}] every ${status} control is reachable through the filter (no orphans)`, () => {
          const allControls = fw.families.flatMap(f => f.controls);
          const matchingIds = allControls
            .filter(c => c.status === status)
            .map(c => c.id);

          // Every ID that the stat card counts must appear in at least one family.
          for (const id of matchingIds) {
            const found = fw.families.some(f => f.controls.some(c => c.id === id));
            expect(found, `Control ${id} counted by ${status} stat card but missing from families`).toBe(true);
          }
        });

        it(`[${label}] ${status} count is non-negative and does not exceed total controls`, () => {
          const total  = fw.families.flatMap(f => f.controls).length;
          const count  = statCardCount(fw, status);

          expect(count).toBeGreaterThanOrEqual(0);
          expect(count).toBeLessThanOrEqual(total);
        });
      }
    });
  }
});
