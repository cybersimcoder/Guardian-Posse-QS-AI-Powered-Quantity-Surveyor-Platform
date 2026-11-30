import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NucleusBusinessCase } from "@workspace/brand-tokens/NucleusBusinessCase";
import {
  BUSINESS_CASE_FIELDS, computeBusinessCase, formatSignedUsd,
  type BusinessCaseInput, type BusinessCaseContract,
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
    expect(rows).toHaveLength(8);
    expect(rows[0].textContent).toContain("Simple marginal rates");
    BUSINESS_CASE_FIELDS.forEach((field, index) => {
      expect(rows[index + 1].querySelector("td")!.textContent).toContain(String(values[field]));
      expect(rows[index + 1].querySelector("th")!.getAttribute("scope")).toBe("row");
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

// Deliberately synthetic tariffs. Never used as defaults in the estimator.
const contract: BusinessCaseContract = {
  storageTiers: [{ upToGb: 100, usdPerGb: 2 }, { upToGb: "", usdPerGb: 1 }],
  transferTiers: [{ upToGb: 100, usdPerGb: 4 }, { upToGb: "", usdPerGb: 2 }],
  committedMinimumUsdPerMonth: 0,
};
function contracted(patch: Partial<BusinessCaseInput> = {}) {
  return calculate({
    storedGbMonth: 200, transferredGbMonth: 200, reductionPercent: 75,
    storageRateUsdPerGbMonth: "", transferRateUsdPerGb: "",
    operationsUsdPerMonth: 10, licenseUsdPerMonth: 20, contract, ...patch,
  });
}
describe("customer-supplied graduated contract", () => {
  it("crosses storage and transfer tiers using the same schedules before and after", () => {
    const r = contracted();
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("Invalid fixture");
    expect(r.value).toMatchObject({
      billingMode: "contract", baselineVariableUsdPerMonth: 900,
      reducedStoredGbMonth: 50, reducedTransferredGbMonth: 50,
      reducedVariableUsdPerMonth: 300, baselineBilledUsdPerMonth: 900,
      reducedBilledUsdPerMonth: 300, grossAvoidedUsdPerMonth: 600,
      operationsUsdPerMonth: 10, licenseUsdPerMonth: 20, netProjectedUsdPerMonth: 570,
    });
  });
  it.each([
    [0, 100, 600], [50, 50, 300], [100, 0, 0], [-50, 150, 750],
  ])("handles reduction %s and exact tier boundaries", (reductionPercent, volume, charge) => {
    const r = contracted({ storedGbMonth: 100, transferredGbMonth: 100, reductionPercent });
    expect(r.ok && r.value.reducedStoredGbMonth).toBe(volume);
    expect(r.ok && r.value.reducedVariableUsdPerMonth).toBe(charge);
  });
  it.each([
    [500, 500, 400, 370], [1000, 1000, 0, -30],
  ])("applies a shared committed floor of %s without adding it as a fee", (floor, after, gross, net) => {
    const r = contracted({ contract: { ...contract, committedMinimumUsdPerMonth: floor } });
    expect(r.ok && r.value.reducedBilledUsdPerMonth).toBe(after);
    expect(r.ok && r.value.grossAvoidedUsdPerMonth).toBe(gross);
    expect(r.ok && r.value.netProjectedUsdPerMonth).toBe(net);
  });
  it("reports no benefit below the floor, even at 100% byte reduction", () => {
    const r = contracted({ reductionPercent: 100, operationsUsdPerMonth: 0, licenseUsdPerMonth: 0,
      contract: { ...contract, committedMinimumUsdPerMonth: 1000 } });
    expect(r.ok && r.value.outcome).toBe("zero");
    expect(r.ok && r.value.grossAvoidedUsdPerMonth).toBe(0);
  });
  it("does not treat expansion as savings and can expand out of a floor", () => {
    const r = contracted({ storedGbMonth: 50, transferredGbMonth: 50, reductionPercent: -200,
      contract: { ...contract, committedMinimumUsdPerMonth: 500 } });
    expect(r.ok && r.value.baselineBilledUsdPerMonth).toBe(500);
    expect(r.ok && r.value.reducedBilledUsdPerMonth).toBe(750);
    expect(r.ok && r.value.grossAvoidedUsdPerMonth).toBe(-250);
    expect(r.ok && r.value.netProjectedUsdPerMonth).toBe(-280);
  });
  it("accepts a single unlimited zero-rate tier and zero volume in one service", () => {
    const r = contracted({ transferredGbMonth: 0, contract: {
      ...contract, storageTiers: [{ upToGb: "", usdPerGb: 0 }],
    } });
    expect(r.ok && r.value.baselineBilledUsdPerMonth).toBe(0);
  });
  it.each([
    [], [{ upToGb: 100, usdPerGb: 1 }],
    [{ upToGb: "", usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: 0, usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: -1, usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: "abc", usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: Infinity, usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: 1e16, usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: 100, usdPerGb: 1 }, { upToGb: 100, usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    [{ upToGb: 100, usdPerGb: 1 }, { upToGb: 50, usdPerGb: 1 }, { upToGb: "", usdPerGb: 1 }],
    ...["", -1, NaN, Infinity, "abc", 1e16].map(usdPerGb => [{ upToGb: "", usdPerGb }]),
  ])("rejects invalid schedules %#", (...tiers) => {
    // it.each spreads each fixture array into callback arguments.
    for (const key of ["storageTiers", "transferTiers"] as const) {
      const r = contracted({ contract: { ...contract, [key]: tiers } });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.contract).toBeTruthy();
    }
  });
  it.each(["", null, undefined, -1, Infinity, "abc", 1e16])("rejects missing or invalid floors %s", floor => {
    const r = contracted({ contract: { ...contract, committedMinimumUsdPerMonth: floor } });
    expect(r.ok).toBe(false);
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
  it("edits tiers, removes invalid results, switches modes and clears all contract inputs", () => {
    render(<NucleusBusinessCase />);
    enter(baseline);
    fireEvent.change(screen.getByLabelText("Billing model"), { target: { value: "contract" } });
    expect(screen.queryByTestId("input-storageRateUsdPerGbMonth")).toBeNull();
    expect(screen.queryByTestId("text-net")).toBeNull();
    expect((screen.getByLabelText("Storage tier 1 rate") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByText("Add storage tier"));
    fireEvent.change(screen.getByLabelText("Storage tier 1 cumulative limit (GB)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Storage tier 1 rate"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Storage tier 2 rate"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Transfer tier 1 rate"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Committed minimum spend (USD / month)"), { target: { value: "1000" } });
    expect(screen.getByTestId("text-baseline-bill").textContent).toContain("$1,100.00");
    expect(screen.getByTestId("text-reduced-bill").textContent).toContain("$1,000.00");
    expect(screen.getByTestId("text-net").textContent).toContain("+$70.00");
    expect(screen.getByRole("list", { name: "Formulas and substitutions" }).textContent).toContain("net = gross − operations − license");
    fireEvent.click(screen.getByRole("button", { name: "Print / save PDF" }));
    const frame = document.querySelector("iframe")!;
    const report = new DOMParser().parseFromString(frame.srcdoc, "text/html");
    expect(report.body.textContent).toContain("Explicit tiered contract (graduated marginal tiers)");
    expect(report.body.textContent).toContain("Storage tier 1 cumulative limit100 GB");
    expect(report.body.textContent).toContain("Storage tier 2 cumulative limitUnlimited");
    expect(report.body.textContent).toContain("Storage tier 2 rate1 USD / GB-month");
    expect(report.body.textContent).toContain("Transfer tier 1 rate0 USD / GB");
    expect(report.body.textContent).toContain("Shared committed minimum spend1000 USD / month");
    expect(report.body.textContent).not.toContain("Storage rate0.02");
    expect(report.body.textContent).toContain("+$70.00");
    frame.remove();
    fireEvent.change(screen.getByLabelText("Storage tier 1 cumulative limit (GB)"), { target: { value: "0" } });
    expect(screen.queryByTestId("text-net")).toBeNull();
    fireEvent.click(screen.getByText("Show the arithmetic"));
    expect(screen.getByRole("alert").textContent).toContain("increasing positive");
    fireEvent.click(screen.getByText("Remove storage tier 1"));
    expect((screen.getByLabelText("Storage tier 1 cumulative limit (GB)") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId("text-net").textContent).toContain("−$30.00");
    fireEvent.change(screen.getByLabelText("Billing model"), { target: { value: "simple" } });
    expect(screen.getByTestId("text-net").textContent).toContain("+$25.00");
    fireEvent.change(screen.getByLabelText("Billing model"), { target: { value: "contract" } });
    fireEvent.click(screen.getByText("Clear"));
    expect(screen.queryByTestId("text-net")).toBeNull();
    expect((screen.getByLabelText("Committed minimum spend (USD / month)") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Storage tier 1 rate") as HTMLInputElement).value).toBe("");
    expect(screen.queryByLabelText("Storage tier 2 rate")).toBeNull();
    expect(document.body.textContent).toContain("Inputs stay in this browser unless you choose to print or save them");
    expect(document.body.textContent).toContain("Not a measured result or a quote");
  });
});
