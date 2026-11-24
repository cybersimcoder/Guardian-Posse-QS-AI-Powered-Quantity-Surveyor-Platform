import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NucleusBusinessCase } from "@workspace/brand-tokens/NucleusBusinessCase";
import {
  BUSINESS_CASE_FIELDS, computeBusinessCase, formatSignedUsd,
  type BusinessCaseInput,
} from "@workspace/brand-tokens/nucleus-business-case";

afterEach(cleanup);

// Synthetic test fixtures, not public workload benchmarks or customer rates.
const baseline: BusinessCaseInput = {
  storedGbMonth: "1000", transferredGbMonth: "2000", reductionPercent: "25",
  storageRateUsdPerGbMonth: "0.02", transferRateUsdPerGb: "0.1",
  operationsUsdPerMonth: "10", licenseUsdPerMonth: "20",
};
function calculate(patch: Partial<BusinessCaseInput> = {}) {
  return computeBusinessCase({ ...baseline, ...patch });
}

describe("monthly decimal-GB customer-input arithmetic", () => {
  it("separates storage, transfer, gross avoided cost and net benefit", () => {
    const result = calculate();
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Expected valid synthetic inputs");
    expect(result.value.baselineVariableUsdPerMonth).toBe(220);
    expect(result.value.grossAvoidedUsdPerMonth).toBe(55);
    expect(result.value.netProjectedUsdPerMonth).toBe(25);
    expect(result.value.outcome).toBe("savings");
  });
  it("does not hide expansion or additional processing/license costs", () => {
    const r = calculate({ reductionPercent: "-25" });
    expect(r.ok && r.value.grossAvoidedUsdPerMonth).toBe(-55);
    expect(r.ok && r.value.netProjectedUsdPerMonth).toBe(-85);
  });
  it("allows positive byte savings to produce a negative business case", () => {
    const r = calculate({ licenseUsdPerMonth: "100" });
    expect(r.ok && r.value.grossAvoidedUsdPerMonth).toBe(55);
    expect(r.ok && r.value.netProjectedUsdPerMonth).toBe(-55);
  });
  it("keeps break-even distinct from savings", () => {
    const r = calculate({ operationsUsdPerMonth: "35" });
    expect(r.ok && r.value.netProjectedUsdPerMonth).toBe(0);
    expect(r.ok && r.value.outcome).toBe("zero");
  });
  it("accepts zero rates/costs and a storage-only workload", () => {
    const r = calculate({ transferredGbMonth: 0, transferRateUsdPerGb: 0, storageRateUsdPerGbMonth: 0, operationsUsdPerMonth: 0, licenseUsdPerMonth: 0 });
    expect(r.ok && r.value.netProjectedUsdPerMonth).toBe(0);
  });
  it("accepts transfer-only workloads and 100 percent boundary", () => {
    const r = calculate({ storedGbMonth: 0, reductionPercent: 100 });
    expect(r.ok && r.value.grossAvoidedUsdPerMonth).toBe(200);
  });
  it("allows zero reduction and large negative expansion", () => {
    expect(calculate({ reductionPercent: 0 }).ok).toBe(true);
    expect(calculate({ reductionPercent: -500 }).ok).toBe(true);
  });
  it.each(BUSINESS_CASE_FIELDS)("requires %s rather than silently assuming zero", field => {
    for (const value of ["", "  ", undefined, null]) {
      const r = calculate({ [field]: value });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[field]).toBe("Required.");
    }
  });
  it.each(["abc", "1,000", "0x10", "Infinity", "NaN", "1e999", Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid/nonfinite %s", value => {
    expect(calculate({ reductionPercent: value }).ok).toBe(false);
  });
  it("rejects impossible reduction, negative rates, no volume and unbounded inputs", () => {
    expect(calculate({ reductionPercent: 100.001 }).ok).toBe(false);
    for (const field of BUSINESS_CASE_FIELDS.filter(f => f !== "reductionPercent")) {
      expect(calculate({ [field]: -1 }).ok).toBe(false);
    }
    expect(calculate({ storedGbMonth: 0, transferredGbMonth: 0 }).ok).toBe(false);
    expect(calculate({ storedGbMonth: Number.MAX_VALUE }).ok).toBe(false);
  });
  it("formats signed figures without converting cost to positive savings", () => {
    expect(formatSignedUsd(25)).toBe("+$25.00");
    expect(formatSignedUsd(-85)).toBe("−$85.00");
    expect(formatSignedUsd(-0)).toBe("$0.00");
  });
});

describe("buyer estimator interaction", () => {
  function enter(values: BusinessCaseInput) {
    for (const field of BUSINESS_CASE_FIELDS) {
      fireEvent.change(screen.getByTestId(`input-${field}`), { target: { value: values[field] } });
    }
  }
  it("starts empty, validates blanks and displays no implied benchmark", () => {
    render(<NucleusBusinessCase />);
    for (const field of BUSINESS_CASE_FIELDS) expect((screen.getByTestId(`input-${field}`) as HTMLInputElement).value).toBe("");
    expect(screen.queryByTestId("text-net")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show the arithmetic" }));
    for (const field of BUSINESS_CASE_FIELDS) expect(screen.getByTestId(`error-${field}`).textContent).toMatch(/Required/);
  });
  it("renders formulas, recomputes after edits, clears stale results on invalid input and resets", () => {
    render(<NucleusBusinessCase />);
    enter(baseline);
    expect(screen.getByTestId("text-baseline").textContent).toContain("$220.00");
    expect(screen.getByTestId("text-net").textContent).toContain("+$25.00");
    expect(screen.getByRole("list", { name: "Formulas and substitutions" }).textContent).toContain("1,000 × 0.02 + 2,000 × 0.1");
    fireEvent.change(screen.getByTestId("input-reductionPercent"), { target: { value: "-25" } });
    expect(screen.getByTestId("text-net").textContent).toContain("−$85.00");
    expect(screen.getByTestId("text-outcome-flag").textContent).toContain("costs more");
    fireEvent.change(screen.getByTestId("input-reductionPercent"), { target: { value: "101" } });
    expect(screen.queryByTestId("text-net")).toBeNull();
    expect(screen.getByTestId("input-reductionPercent").getAttribute("aria-invalid")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByTestId("error-reductionPercent")).toBeNull();
    expect(screen.queryByTestId("text-net")).toBeNull();
  });
  it("shows zero, volume errors, and the fixed-bill and estimate limitations", () => {
    render(<NucleusBusinessCase />);
    enter({ ...baseline, operationsUsdPerMonth: 35 });
    expect(screen.getByText("Projected break-even")).toBeTruthy();
    expect(screen.getByTestId("text-net").textContent).toContain("$0.00");
    enter({ ...baseline, storedGbMonth: 0, transferredGbMonth: 0 });
    expect(screen.getByRole("alert").textContent).toMatch(/At least one volume/);
    expect(screen.queryByTestId("text-net")).toBeNull();
    expect(document.body.textContent).toMatch(/fixed-price, committed or tiered bill/);
    expect(document.body.textContent).toMatch(/Not a measured result or a quote/);
  });
});
