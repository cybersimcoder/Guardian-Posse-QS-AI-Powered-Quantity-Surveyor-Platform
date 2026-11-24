import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

describe("explicit local procurement printing", () => {
  function enter(values: BusinessCaseInput) {
    for (const field of BUSINESS_CASE_FIELDS) {
      fireEvent.change(screen.getByTestId(`input-${field}`), { target: { value: values[field] } });
    }
  }
  function printSummary() {
    fireEvent.click(screen.getByRole("button", { name: "Print / save PDF" }));
    const frame = document.querySelector("iframe")!;
    expect(frame).toBeTruthy();
    vi.spyOn(frame.contentWindow!, "focus").mockImplementation(() => {});
    vi.spyOn(frame.contentWindow!, "print").mockImplementation(() => {});
    return { frame, doc: new DOMParser().parseFromString(frame.srcdoc, "text/html") };
  }

  it("does not print automatically and refuses incomplete, invalid or cleared inputs", () => {
    render(<NucleusBusinessCase />);
    const button = screen.getByRole("button", { name: "Print / save PDF" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(document.querySelector("iframe")).toBeNull();
    enter(baseline);
    expect(button.disabled).toBe(false);
    expect(document.querySelector("iframe")).toBeNull();
    enter({ ...baseline, reductionPercent: 101 });
    expect(button.disabled).toBe(true);
    enter(baseline);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(button.disabled).toBe(true);
  });

  it.each([
    ["savings", {}],
    ["expansion", { reductionPercent: "-25" }],
    ["positive reduction with net cost", { licenseUsdPerMonth: "100" }],
    ["break-even", { operationsUsdPerMonth: "35" }],
    ["zero rates", { storageRateUsdPerGbMonth: "0", transferRateUsdPerGb: "0", operationsUsdPerMonth: "0", licenseUsdPerMonth: "0" }],
    ["fractional rates", { storageRateUsdPerGbMonth: "0.000000123456789", transferRateUsdPerGb: "1e-8" }],
  ] as const)("prints all inputs and the same arithmetic for %s", (_label, patch) => {
    render(<><aside>Unrelated private page content</aside><NucleusBusinessCase /></>);
    const values = { ...baseline, ...patch };
    enter(values);
    const { doc } = printSummary();
    const result = computeBusinessCase(values);
    if (!result.ok) throw new Error("Expected valid fixture");
    const rows = doc.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(7);
    BUSINESS_CASE_FIELDS.forEach((field, index) => {
      expect(rows[index].querySelector("td")!.textContent).toContain(String(values[field]));
      expect(rows[index].querySelector("th")!.getAttribute("scope")).toBe("row");
    });
    for (const id of ["text-baseline", "text-gross", "text-net"]) {
      expect(doc.querySelector(`[data-testid="${id}"]`)!.textContent).toBe(screen.getByTestId(id).textContent);
    }
    expect(doc.querySelector('[data-testid="text-net"]')!.textContent).toContain(formatSignedUsd(result.value.netProjectedUsdPerMonth));
    expect(doc.querySelector(".gp-nbc-math")!.textContent).toBe(screen.getByRole("list", { name: "Formulas and substitutions" }).textContent);
    expect(doc.querySelector(".gp-nbc-math")!.textContent).toContain("net = gross − operations − license");
    expect(doc.body.textContent).toContain("1 GB = 1,000,000,000 bytes");
    expect(doc.body.textContent).toContain("monthly USD");
    expect(doc.body.textContent).toContain("not a measured result or a quote");
    expect(doc.body.textContent).toContain("fixed-price, committed or tiered bill");
    expect(doc.body.textContent).toContain("Excluded: one-time integration, migration, re-hydration, egress for migration, hardware, taxes and contract penalties.");
    expect(doc.body.textContent).toContain("full volume and period");
    expect(doc.body.textContent).toContain("Evaluate different storage and transfer profiles separately");
    expect(doc.body.textContent).toContain("unrounded inputs and intermediate values");
    expect(doc.body.textContent).not.toContain("Unrelated private page content");
    expect(doc.querySelector("form, input, button, a, img, script")).toBeNull();
    expect(doc.querySelector("style")!.textContent).toMatch(/@page/);
    expect(doc.querySelector("style")!.textContent).toMatch(/break-inside: avoid/);
  });

  it("prints only on request, cleans up after cancel/print, and includes fresh edits on retry", () => {
    const { unmount } = render(<NucleusBusinessCase />);
    enter(baseline);
    const { frame } = printSummary();
    const target = frame.contentWindow!;
    const print = vi.spyOn(target, "print").mockImplementation(() => {});
    vi.spyOn(target, "focus").mockImplementation(() => {});
    fireEvent.load(frame);
    expect(print).toHaveBeenCalledTimes(1);
    target.dispatchEvent(new Event("afterprint"));
    expect(document.querySelector("iframe")).toBeNull();
    enter({ ...baseline, reductionPercent: "-25" });
    const retry = printSummary();
    expect(retry.doc.body.textContent).toContain("−$85.00");
    unmount();
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("shows an actionable error if the browser refuses printing", () => {
    render(<NucleusBusinessCase />);
    enter(baseline);
    const { frame } = printSummary();
    vi.spyOn(frame.contentWindow!, "focus").mockImplementation(() => {});
    vi.spyOn(frame.contentWindow!, "print").mockImplementation(() => { throw new Error("Blocked"); });
    fireEvent.load(frame);
    expect(screen.getByRole("alert").textContent).toContain("Allow printing in your browser and try again");
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("does not retain inputs or submit data while preparing the summary", () => {
    const store = vi.spyOn(Storage.prototype, "setItem");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { unmount } = render(<NucleusBusinessCase />);
    enter(baseline);
    const { doc } = printSummary();
    expect(store).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(doc.querySelector("meta[http-equiv='Content-Security-Policy']")!.getAttribute("content")).toContain("default-src 'none'");
    unmount();
    render(<NucleusBusinessCase />);
    for (const field of BUSINESS_CASE_FIELDS) {
      expect((screen.getByTestId(`input-${field}`) as HTMLInputElement).value).toBe("");
    }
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
