import React from "react";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import IcamProcedure from "./IcamProcedure";
import type { ProcedureSource } from "@/lib/icam-procedure";
import * as excel from "@/lib/icam-excel";
vi.mock("@/lib/air-chart-download", () => ({
  airChartPng: vi.fn(async () => ({
    arrayBuffer: async () => Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aObcAAAAASUVORK5CYII="), c => c.charCodeAt(0)).buffer,
  })),
}));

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
  it("downloads real calculation and reporting XLSX files and includes successful copies in the correct attachment set", async () => {
    const download = mount();
    expect(screen.getByRole("button", { name: "Download calculations (Excel)" })).toBeDisabled();
    click("Confirm seven-day row worksheet"); click("Calculate reviewed daily means");
    click("Download calculations (Excel)");
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1), { timeout: 10000 });
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(download.mock.calls[0][1]);
    expect(download.mock.calls[0][0]).toMatch(/^iCAM-Calculations_.*\.xlsx$/);
    expect(download.mock.calls[0][2]).toBe(excel.ICAM_EXCEL_MIME);
    expect(wb.getWorksheet("Daily calculations")!.getCell("E2").result).toBe(5);
    click("Prepare available draft chart views"); click("Prepare dated Chart Updates copy");
    click("Download Chart Updates Excel");
    await waitFor(() => expect(download).toHaveBeenCalledTimes(2), { timeout: 10000 });
    click("Confirm lagged source rows and gaps"); click("Prepare Johnston Weekly Data copy");
    click("Download Johnston Weekly Data Excel");
    await waitFor(() => expect(download).toHaveBeenCalledTimes(3), { timeout: 10000 });
    click("Prepare two attachment sets for review"); click("Download attachment review manifest");
    const manifest = JSON.parse(download.mock.calls[3][1]);
    expect(manifest.sets[0].attachments).toEqual([expect.stringMatching(/\.html$/), download.mock.calls[1][0]]);
    expect(manifest.sets[1].attachments).toEqual([expect.stringMatching(/\.html$/), download.mock.calls[2][0]]);
    expect(manifest.approved).toBe(false); expect(manifest.dispatched).toBe(false);
    const lagged = new ExcelJS.Workbook(); await lagged.xlsx.load(download.mock.calls[2][1]);
    expect(lagged.getWorksheet("Read me")!.getCell("B4").value).toBe("2026-11-01");
    expect(lagged.getWorksheet("Read me")!.getCell("B5").value).toBe("2026-11-07");
  });
  it("reports Excel generation errors without creating a fictional attachment and allows retry", async () => {
    const download = mount(); advance();
    vi.spyOn(excel, "buildIcamExcel").mockRejectedValueOnce(new Error("Excel assembly failed. Retry the download."));
    click("Download Chart Updates Excel");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Retry the download"));
    expect(download).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Download Chart Updates Excel" })).toBeEnabled();
    click("Download attachment review manifest");
    expect(JSON.parse(download.mock.calls[0][1]).sets[0].attachments).toHaveLength(1);
  });
  it("cancels a pending Excel download when reviewed row inputs change", async () => {
    const download = mount(); advance();
    let resolve!: (buffer: ArrayBuffer) => void;
    vi.spyOn(excel, "buildIcamExcel").mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    click("Download Chart Updates Excel");
    fireEvent.change(screen.getByRole("spinbutton", { name: "2026-11-08 ICAM-01 trial.xlsx first source row" }), { target: { value: "2" } });
    await act(async () => { resolve(new ArrayBuffer(2)); });
    expect(download).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Download Chart Updates Excel" })).toBeNull();
  });
});
