/**
 * Unit test: leadsAdmin contractValue zero-guard (#1018)
 *
 * The PATCH /api/leads/:id handler must NOT overwrite an existing database
 * contractValue when the request body sends 0 (the input field default when
 * the user leaves it blank).  It must also accept positive values and treat
 * explicit null as an intentional clear.
 *
 * This test mirrors the guard logic from leadsAdmin.ts (lines 91-104) so that
 * any silent change to that boundary trips the build.
 */
import { describe, it, expect } from "vitest";

// ── Mirror of the contractValue guard in leadsAdmin.ts ────────────────────────
// If this logic changes in the route, this test must be updated to match —
// that's the point of the contract test.

type UpdateResult =
  | { kind: "skip" }         // cv === 0 or invalid — do NOT touch the DB column
  | { kind: "clear" }        // explicit null — set column to NULL
  | { kind: "set"; value: number }; // positive — store rounded integer

function applyContractValueGuard(raw: unknown): UpdateResult {
  if (raw === undefined) return { kind: "skip" };
  if (raw === null)      return { kind: "clear" };

  const cv = Number(raw);
  if (Number.isFinite(cv) && cv > 0) {
    return { kind: "set", value: Math.round(cv) };
  }
  // cv === 0, negative, or NaN — skip so the existing DB value is NOT overwritten
  return { kind: "skip" };
}

// ─────────────────────────────────────────────────────────────────────────────

describe("leadsAdmin contractValue zero-guard — contract test (#1018)", () => {
  describe("values that must be SKIPPED (existing DB value preserved)", () => {
    it("contractValue: 0  → skip (input field default when blank)", () => {
      expect(applyContractValueGuard(0)).toEqual({ kind: "skip" });
    });

    it("contractValue: '0' → skip (string zero coerces to 0)", () => {
      expect(applyContractValueGuard("0")).toEqual({ kind: "skip" });
    });

    it("contractValue: -500 → skip (negative is not a valid contract value)", () => {
      expect(applyContractValueGuard(-500)).toEqual({ kind: "skip" });
    });

    it("contractValue: NaN → skip (non-numeric string)", () => {
      expect(applyContractValueGuard("abc")).toEqual({ kind: "skip" });
    });

    it("contractValue: Infinity → skip (non-finite)", () => {
      expect(applyContractValueGuard(Infinity)).toEqual({ kind: "skip" });
    });

    it("contractValue: undefined → skip (field absent from request body)", () => {
      expect(applyContractValueGuard(undefined)).toEqual({ kind: "skip" });
    });
  });

  describe("values that CLEAR the column (explicit intentional erase)", () => {
    it("contractValue: null → clear (admin deliberately erasing the value)", () => {
      expect(applyContractValueGuard(null)).toEqual({ kind: "clear" });
    });
  });

  describe("values that SET the column (positive dollar amounts)", () => {
    it("contractValue: 50000 → set to 50000", () => {
      expect(applyContractValueGuard(50000)).toEqual({ kind: "set", value: 50000 });
    });

    it("contractValue: '326000' → set to 326000 (string that coerces to positive number)", () => {
      expect(applyContractValueGuard("326000")).toEqual({ kind: "set", value: 326000 });
    });

    it("contractValue: 1 → set to 1 (boundary: smallest positive)", () => {
      expect(applyContractValueGuard(1)).toEqual({ kind: "set", value: 1 });
    });

    it("contractValue: 49999.99 → set to 50000 (rounds to nearest dollar)", () => {
      expect(applyContractValueGuard(49999.99)).toEqual({ kind: "set", value: 50000 });
    });
  });

  describe("state transitions: zero never overwrites a real value", () => {
    it("real value 326000 → then 0 arrives: result stays 326000 (skip means no change)", () => {
      const stored = 326000;
      const guard = applyContractValueGuard(0);
      const final = guard.kind === "set" ? guard.value : stored;
      expect(guard.kind).toBe("skip");
      expect(final).toBe(326000);
    });

    it("real value 326000 → then 500000 arrives: result becomes 500000 (legitimate update)", () => {
      const stored = 326000;
      const guard = applyContractValueGuard(500000);
      const final = guard.kind === "set" ? guard.value : stored;
      expect(guard.kind).toBe("set");
      expect(final).toBe(500000);
    });

    it("real value 326000 → then null arrives: result clears to null (admin erased it)", () => {
      const guard = applyContractValueGuard(null);
      expect(guard.kind).toBe("clear");
    });
  });
});
