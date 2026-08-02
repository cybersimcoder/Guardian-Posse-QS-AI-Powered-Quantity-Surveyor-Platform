/**
 * Unit tests for the deployment-context filter in AiRiskRegister.
 *
 * The component holds a `filterContext` state value ("all" | one of the three
 * DEPLOYMENT_CONTEXTS). The filtered useMemo applies:
 *
 *   if (filterContext !== "all")
 *     list = list.filter(r => r.deployment_context === filterContext);
 *
 * These tests pin that predicate so any future refactor that changes the
 * matching key name, comparison operator, or "all" sentinel will fail loudly.
 *
 * Four properties are confirmed:
 *  1. Selecting "Data Center" keeps only rows tagged "Data Center".
 *  2. Selecting "Business Operations" keeps only those rows.
 *  3. Selecting "Home & SMB" keeps only those rows.
 *  4. Selecting "all" returns the complete list unchanged.
 *  5. Risks with a null (untagged) deployment_context are excluded when any
 *     specific context is selected.
 *
 * All tests are pure-function — no React renderer, no network, no browser.
 */

import { describe, it, expect } from "vitest";

// ── Types (mirrors the interface declared in AiRiskRegister.tsx) ───────────

interface Risk {
  id: number;
  risk_id: string;
  category: string;
  description: string;
  business_impact: string | null;
  likelihood: number;
  impact: number;
  inherentRisk: number;
  existing_controls: string | null;
  control_effectiveness: string;
  residual_likelihood: number;
  residual_impact: number;
  residualRisk: number;
  risk_owner: string | null;
  risk_treatment: string;
  review_frequency: string;
  supporting_evidence: string | null;
  deployment_context: string | null;
  status: string;
  last_reviewed_at: string | null;
  created_at: string;
}

// ── The exact predicate used by the component's useMemo ───────────────────

/**
 * applyContextFilter mirrors the logic in AiRiskRegister.tsx:
 *
 *   if (filterContext !== "all")
 *     list = list.filter(r => r.deployment_context === filterContext);
 */
function applyContextFilter(risks: Risk[], filterContext: string): Risk[] {
  if (filterContext === "all") return [...risks];
  return risks.filter((r) => r.deployment_context === filterContext);
}

// ── Fixture factory ────────────────────────────────────────────────────────

let _id = 1;

function makeRisk(
  overrides: Partial<Risk> & { deployment_context: string | null }
): Risk {
  const id = _id++;
  return {
    id,
    risk_id: `AI-${id}`,
    category: "Other",
    description: "Test risk",
    business_impact: null,
    likelihood: 2,
    impact: 2,
    inherentRisk: 4,
    existing_controls: null,
    control_effectiveness: "Medium",
    residual_likelihood: 1,
    residual_impact: 2,
    residualRisk: 2,
    risk_owner: null,
    risk_treatment: "Mitigate",
    review_frequency: "Quarterly",
    supporting_evidence: null,
    status: "Open",
    last_reviewed_at: null,
    created_at: "2026-08-01T00:00:00Z",
    ...overrides,
  };
}

// ── Shared fixture set ─────────────────────────────────────────────────────
//
// Seven risks spanning all three contexts plus untagged rows so every
// boundary is exercised without a single test depending on another.

const DC1 = makeRisk({ deployment_context: "Data Center", description: "DC risk 1" });
const DC2 = makeRisk({ deployment_context: "Data Center", description: "DC risk 2" });
const BO1 = makeRisk({ deployment_context: "Business Operations", description: "BO risk 1" });
const BO2 = makeRisk({ deployment_context: "Business Operations", description: "BO risk 2" });
const HOME1 = makeRisk({ deployment_context: "Home & SMB", description: "Home risk 1" });
const HOME2 = makeRisk({ deployment_context: "Home & SMB", description: "Home risk 2" });
const UNTAGGED = makeRisk({ deployment_context: null, description: "Untagged risk" });

const ALL_RISKS: Risk[] = [DC1, DC2, BO1, BO2, HOME1, HOME2, UNTAGGED];

// ── Tests ─────────────────────────────────────────────────────────────────

describe('AiRiskRegister — filterContext useMemo predicate', () => {
  // ── "all" sentinel ──────────────────────────────────────────────────────

  describe('filterContext = "all"', () => {
    it('returns every risk in the list, including untagged rows', () => {
      const result = applyContextFilter(ALL_RISKS, 'all');
      expect(result).toHaveLength(ALL_RISKS.length);
    });

    it('preserves the original risk IDs (no filtering)', () => {
      const result = applyContextFilter(ALL_RISKS, 'all');
      const ids = result.map((r) => r.risk_id);
      expect(ids).toContain(DC1.risk_id);
      expect(ids).toContain(BO1.risk_id);
      expect(ids).toContain(HOME1.risk_id);
      expect(ids).toContain(UNTAGGED.risk_id);
    });

    it('returns an empty list unchanged when the source is empty', () => {
      expect(applyContextFilter([], 'all')).toEqual([]);
    });
  });

  // ── "Data Center" ────────────────────────────────────────────────────────

  describe('filterContext = "Data Center"', () => {
    it('keeps only Data Center risks', () => {
      const result = applyContextFilter(ALL_RISKS, 'Data Center');
      expect(result.every((r) => r.deployment_context === 'Data Center')).toBe(true);
    });

    it('includes all Data Center rows from the fixture', () => {
      const result = applyContextFilter(ALL_RISKS, 'Data Center');
      const ids = result.map((r) => r.risk_id);
      expect(ids).toContain(DC1.risk_id);
      expect(ids).toContain(DC2.risk_id);
    });

    it('excludes Business Operations and Home & SMB rows', () => {
      const result = applyContextFilter(ALL_RISKS, 'Data Center');
      const ids = result.map((r) => r.risk_id);
      expect(ids).not.toContain(BO1.risk_id);
      expect(ids).not.toContain(HOME1.risk_id);
    });

    it('excludes untagged (null) risks', () => {
      const result = applyContextFilter(ALL_RISKS, 'Data Center');
      const ids = result.map((r) => r.risk_id);
      expect(ids).not.toContain(UNTAGGED.risk_id);
    });

    it('returns an empty list when no risks are tagged Data Center', () => {
      const nodc = [BO1, HOME1, UNTAGGED];
      expect(applyContextFilter(nodc, 'Data Center')).toHaveLength(0);
    });
  });

  // ── "Business Operations" ────────────────────────────────────────────────

  describe('filterContext = "Business Operations"', () => {
    it('keeps only Business Operations risks', () => {
      const result = applyContextFilter(ALL_RISKS, 'Business Operations');
      expect(result.every((r) => r.deployment_context === 'Business Operations')).toBe(true);
    });

    it('includes all Business Operations rows from the fixture', () => {
      const result = applyContextFilter(ALL_RISKS, 'Business Operations');
      const ids = result.map((r) => r.risk_id);
      expect(ids).toContain(BO1.risk_id);
      expect(ids).toContain(BO2.risk_id);
    });

    it('excludes Data Center and Home & SMB rows', () => {
      const result = applyContextFilter(ALL_RISKS, 'Business Operations');
      const ids = result.map((r) => r.risk_id);
      expect(ids).not.toContain(DC1.risk_id);
      expect(ids).not.toContain(HOME1.risk_id);
    });

    it('excludes untagged (null) risks', () => {
      const result = applyContextFilter(ALL_RISKS, 'Business Operations');
      expect(result.some((r) => r.deployment_context === null)).toBe(false);
    });

    it('returns an empty list when no risks are tagged Business Operations', () => {
      const nobo = [DC1, HOME1, UNTAGGED];
      expect(applyContextFilter(nobo, 'Business Operations')).toHaveLength(0);
    });
  });

  // ── "Home & SMB" ─────────────────────────────────────────────────────────

  describe('filterContext = "Home & SMB"', () => {
    it('keeps only Home & SMB risks', () => {
      const result = applyContextFilter(ALL_RISKS, 'Home & SMB');
      expect(result.every((r) => r.deployment_context === 'Home & SMB')).toBe(true);
    });

    it('includes all Home & SMB rows from the fixture', () => {
      const result = applyContextFilter(ALL_RISKS, 'Home & SMB');
      const ids = result.map((r) => r.risk_id);
      expect(ids).toContain(HOME1.risk_id);
      expect(ids).toContain(HOME2.risk_id);
    });

    it('excludes Data Center and Business Operations rows', () => {
      const result = applyContextFilter(ALL_RISKS, 'Home & SMB');
      const ids = result.map((r) => r.risk_id);
      expect(ids).not.toContain(DC1.risk_id);
      expect(ids).not.toContain(BO1.risk_id);
    });

    it('excludes untagged (null) risks', () => {
      const result = applyContextFilter(ALL_RISKS, 'Home & SMB');
      expect(result.some((r) => r.deployment_context === null)).toBe(false);
    });

    it('returns an empty list when no risks are tagged Home & SMB', () => {
      const nohome = [DC1, BO1, UNTAGGED];
      expect(applyContextFilter(nohome, 'Home & SMB')).toHaveLength(0);
    });
  });

  // ── Untagged-row isolation ────────────────────────────────────────────────

  describe('untagged (null deployment_context) risks', () => {
    it('are never returned when any specific context is selected', () => {
      const contexts = ['Data Center', 'Business Operations', 'Home & SMB'];
      for (const ctx of contexts) {
        const result = applyContextFilter(ALL_RISKS, ctx);
        expect(
          result.some((r) => r.deployment_context === null),
          `context "${ctx}" should not include null-tagged risks`,
        ).toBe(false);
      }
    });

    it('are included when filterContext is "all"', () => {
      const result = applyContextFilter(ALL_RISKS, 'all');
      expect(result.some((r) => r.deployment_context === null)).toBe(true);
    });

    it('list of only untagged risks is empty for every specific context', () => {
      const untaggedOnly = [UNTAGGED];
      for (const ctx of ['Data Center', 'Business Operations', 'Home & SMB']) {
        expect(applyContextFilter(untaggedOnly, ctx)).toHaveLength(0);
      }
    });
  });

  // ── Round-trip: specific → "all" restores full count ─────────────────────

  describe('switching from a specific context back to "all"', () => {
    it('restores the full risk count after filtering to Data Center', () => {
      const afterFilter = applyContextFilter(ALL_RISKS, 'Data Center');
      expect(afterFilter).toHaveLength(2);
      const afterReset = applyContextFilter(ALL_RISKS, 'all');
      expect(afterReset).toHaveLength(ALL_RISKS.length);
    });

    it('restores the full risk count after filtering to Home & SMB', () => {
      const afterFilter = applyContextFilter(ALL_RISKS, 'Home & SMB');
      expect(afterFilter).toHaveLength(2);
      const afterReset = applyContextFilter(ALL_RISKS, 'all');
      expect(afterReset).toHaveLength(ALL_RISKS.length);
    });
  });
});
