import React from "react";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import IcamProcedure from "./IcamProcedure";
import type { ProcedureSource } from "@/lib/icam-procedure";

afterEach(cleanup);
const source: ProcedureSource = {
  name: "trial.xlsx", sha256: "a".repeat(64), provenance: "imported",
  alphaField: "LT Alpha Reading", betaField: "CT Beta Reading", units: "DACh", clock: "Eastern; DST unverified",
  rows: Array.from({ length: 8 }, (_, i) => ({
    sourceRow: i + 2, monitorId: "ICAM-01", location: "North", timestamp: `2026-11-0${i + 1}T00:00:00`,
    sampleDate: `2026-11-0${i + 1}`, alpha: i - 2, beta: i / 2, durationMinutes: 0, unit: "DAC-h", quality: "unreviewed",
  })),
};
const chart = vi.fn(() => "<svg></svg>");
function mount() {
  const download = vi.fn();
  render(<IcamProcedure sources={[source]} end="2026-11-08" setEnd={vi.fn()} busy={false} renderChart={chart} download={download} />);
  return download;
}
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const advance = () => {
  click("Confirm seven-day row worksheet");
  click("Calculate reviewed daily means");
  click("Prepare available draft chart views");
  click("Prepare dated Chart Updates copy");
  click("Confirm lagged source rows and gaps");
  click("Prepare Johnston Weekly Data copy");
  click("Prepare two attachment sets for review");
};
describe("ordered iCAM procedure", () => {
  it("requires prerequisites and produces two separate traceable attachment sets", () => {
    const download = mount();
    expect(screen.getAllByTestId(/^icam-procedure-step-/)).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Calculate reviewed daily means" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Prepare two attachment sets for review" })).toBeDisabled();
    advance();
    click("Download attachment review manifest");
    const manifest = JSON.parse(download.mock.calls[0][1]);
    expect(manifest.dispatched).toBe(false);
    expect(manifest.sets[0].period).toEqual(["2026-11-02", "2026-11-08"]);
    expect(manifest.sets[1].period).toEqual(["2026-11-01", "2026-11-07"]);
    expect(manifest.sets[0].attachments[0]).not.toBe(manifest.sets[1].attachments[0]);
    const copies = screen.getAllByRole("button", { name: "Download prepared copy" });
    fireEvent.click(copies[0]); fireEvent.click(copies[1]);
    expect(download.mock.calls[1][1]).toContain("Quarter history and facility chart template not supplied");
    expect(download.mock.calls[2][1]).toContain("One calendar day behind");
  });
  it("clears calculated means, charts, copies and attachment readiness after row changes", () => {
    mount(); advance();
    fireEvent.change(screen.getByRole("spinbutton", { name: "2026-11-08 ICAM-01 trial.xlsx first source row" }), { target: { value: "2" } });
    expect(screen.queryByRole("button", { name: "Download attachment review manifest" })).toBeNull();
    expect(screen.queryAllByRole("button", { name: "Download prepared copy" })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Calculate reviewed daily means" })).toBeDisabled();
    expect(within(screen.getByTestId("icam-procedure-step-2")).queryByRole("table")).toBeNull();
    expect(screen.getByRole("button", { name: "Confirm seven-day row worksheet" })).toBeDisabled();
  });
  it("invalidates only lagged copies when the extra prior day changes", () => {
    mount(); advance();
    fireEvent.change(screen.getByRole("spinbutton", { name: "2026-11-01 ICAM-01 trial.xlsx first source row" }), { target: { value: "3" } });
    expect(screen.getAllByRole("button", { name: "Download prepared copy" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Download attachment review manifest" })).toBeNull();
    expect(screen.getByRole("button", { name: "Prepare Johnston Weekly Data copy" })).toBeDisabled();
  });
  it("keeps outputs blocked on empty source input", () => {
    render(<IcamProcedure sources={[]} end="2026-11-08" setEnd={vi.fn()} busy={false} renderChart={chart} download={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Confirm seven-day row worksheet" })).toBeDisabled();
    expect(screen.getByText(/Open and assign a monitor file/)).toBeTruthy();
  });
});
