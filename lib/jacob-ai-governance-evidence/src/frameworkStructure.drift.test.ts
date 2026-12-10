/**
 * frameworkStructure.drift.test.ts
 *
 * Structural guard: asserts that every framework page ships with at least one
 * control per family, and that every control carries the four fields auditors
 * rely on.  An empty controls array or a missing field would cause the posture
 * score to silently show 0% with no visible error.
 */
import { describe, it, expect } from 'vitest';
import type { FrameworkMeta } from '@/components/FrameworkEvidencePage';
import { FW as fedrampFw } from '@/pages/FedRampEvidence';
import { FW as nercFw }    from '@/pages/NercCipEvidence';
import { FW as nistFw }    from '@/pages/NistAiRmf';
import { FW as soc2Fw }    from '@/pages/Soc2Evidence';

const FRAMEWORKS: Array<{ label: string; fw: FrameworkMeta }> = [
  { label: 'FedRAMP Moderate', fw: fedrampFw },
  { label: 'NERC CIP',        fw: nercFw    },
  { label: 'NIST AI RMF',     fw: nistFw    },
  { label: 'SOC 2',           fw: soc2Fw    },
];

describe('Framework structural integrity — no empty families or malformed controls', () => {
  for (const { label, fw } of FRAMEWORKS) {
    it(`[${label}] has at least one family defined`, () => {
      expect(fw.families.length).toBeGreaterThanOrEqual(1);
    });

    it(`[${label}] every family has at least one control (controls.length >= 1)`, () => {
      for (const family of fw.families) {
        expect(
          family.controls.length,
          `Family "${family.name}" (${family.abbrev}) has zero controls`,
        ).toBeGreaterThanOrEqual(1);
      }
    });

    it(`[${label}] every control has a non-empty id`, () => {
      for (const family of fw.families) {
        for (const control of family.controls) {
          expect(
            typeof control.id === 'string' && control.id.trim().length > 0,
            `A control in family "${family.abbrev}" has a missing or empty id`,
          ).toBe(true);
        }
      }
    });

    it(`[${label}] every control has a non-empty title`, () => {
      for (const family of fw.families) {
        for (const control of family.controls) {
          expect(
            typeof control.title === 'string' && control.title.trim().length > 0,
            `Control "${control.id}" in family "${family.abbrev}" has a missing or empty title`,
          ).toBe(true);
        }
      }
    });

    it(`[${label}] every control has a non-empty mechanism`, () => {
      for (const family of fw.families) {
        for (const control of family.controls) {
          expect(
            typeof control.mechanism === 'string' && control.mechanism.trim().length > 0,
            `Control "${control.id}" in family "${family.abbrev}" has a missing or empty mechanism`,
          ).toBe(true);
        }
      }
    });

    it(`[${label}] every control has a non-empty gpReceipt`, () => {
      for (const family of fw.families) {
        for (const control of family.controls) {
          expect(
            typeof control.gpReceipt === 'string' && control.gpReceipt.trim().length > 0,
            `Control "${control.id}" in family "${family.abbrev}" has a missing or empty gpReceipt`,
          ).toBe(true);
        }
      }
    });

    it(`[${label}] control ids are unique within the framework`, () => {
      const allIds = fw.families.flatMap(f => f.controls.map(c => c.id));
      const unique = new Set(allIds);
      expect(
        unique.size,
        `Framework "${label}" has duplicate control ids`,
      ).toBe(allIds.length);
    });
  }
});
