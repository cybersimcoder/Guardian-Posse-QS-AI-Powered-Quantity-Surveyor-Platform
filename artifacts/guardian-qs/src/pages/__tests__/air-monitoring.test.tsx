import React from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { Blob as NodeBlob } from "node:buffer";
import AirMonitoringPage from "../air-monitoring";
import { AIR_HEADERS } from "@/lib/air-monitoring";
import { parseIcamRows } from "@/lib/icam-workbook";
import { airChartPng, downloadAirChartBlob } from "@/lib/air-chart-download";

vi.mock("@/lib/air-chart-download", () => ({
  airChartPng: vi.fn(),
  downloadAirChartBlob: vi.fn(),
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CartesianGrid: () => null, Line: () => null, ReferenceLine: () => null,
  Tooltip: () => null, XAxis: () => null, YAxis: () => null,
}));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("TextEncoder", globalThis.TextEncoder);
  window.history.replaceState({}, "", "/air-monitoring-sandbox");
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function ready() {
  render(<AirMonitoringPage />);
  await waitFor(() => expect(screen.getByTestId("text-hash").textContent).toMatch(/^[a-f0-9]{64}$/));
}
const data = `${AIR_HEADERS}\nICAM-01,North,2026-11-02T00:00:00-05:00,60,0,-0.02,DAC-h,valid\n`;
function upload(text: string, name = "trial.csv") {
  const file = { name, size: text.length, arrayBuffer: async () => new TextEncoder().encode(text).buffer };
  fireEvent.change(screen.getByTestId("input-file"), { target: { files: [file] } });
}

describe("air-monitoring sandbox operator flow", () => {
  it("starts with labeled synthetic data and all 13 monitors; acknowledgement requires a note", async () => {
    await ready();
    expect(screen.getByText("SYNTHETIC fixture — not user data")).toBeTruthy();
    expect(screen.getAllByTestId(/^button-monitor-ICAM/)).toHaveLength(13);
    expect(screen.getByTestId("button-acknowledge")).toBeDisabled();
    expect(screen.getByTestId("input-reference")).toHaveValue("");
    expect(screen.getByTestId("button-template")).toBeEnabled();
  });
  it("imports real normalized rows, preserves relocation history and source drilldown", async () => {
    await ready();
    upload(data + "ICAM-01,South,2026-11-02T01:00:00-05:00,60,0.1,0.2,DAC-h,valid\n");
    await waitFor(() => expect(screen.getByTestId("panel-source").textContent).toContain("trial.csv"));
    expect(screen.getByTestId("table-history").textContent).toContain("North");
    expect(screen.getByTestId("table-history").textContent).toContain("South");
    expect(screen.getByTestId("button-monitor-ICAM-02").textContent).toContain("ABSENT");
    fireEvent.click(screen.getByTestId("row-daily-2026-11-02-North"));
    expect(screen.getByTestId("panel-drilldown").textContent).toContain("-2.000e-2");
    fireEvent.change(screen.getByTestId("input-start"), { target: { value: "2026-11-03" } });
    expect(screen.queryByTestId("panel-drilldown")).toBeNull();
  });
  it("invalidates local acknowledgement on settings, notes and source changes", async () => {
    await ready();
    const acknowledge = () => {
      fireEvent.change(screen.getByTestId("input-review-note"), { target: { value: "Sandbox screening inspected." } });
      fireEvent.click(screen.getByTestId("button-acknowledge"));
      expect(screen.getByTestId("status-review").textContent).toContain("Locally acknowledged");
    };
    acknowledge();
    fireEvent.change(screen.getByTestId("select-method"), { target: { value: "sample" } });
    expect(screen.getByTestId("status-review").textContent).toContain("No current acknowledgement");
    acknowledge();
    fireEvent.change(screen.getByTestId("input-review-note"), { target: { value: "Changed note" } });
    expect(screen.getByTestId("status-review").textContent).toContain("No current acknowledgement");
    acknowledge(); upload(data);
    await waitFor(() => expect(screen.getByTestId("panel-source").textContent).toContain("trial.csv"));
    expect(screen.getByTestId("status-review").textContent).toContain("No current acknowledgement");
  });
  it("rejects bad imports with no synthetic or stale summary fallback", async () => {
    await ready(); upload("not,a,monitor,file");
    await waitFor(() => expect(screen.getByTestId("text-error").textContent).toContain("Rejected"));
    expect(screen.queryByTestId("panel-source")).toBeNull();
    expect(screen.getByTestId("button-export-csv")).toBeDisabled();
    expect(screen.getByTestId("button-export-json")).toBeDisabled();
    expect(screen.getByTestId("button-export-svg")).toBeDisabled();
    expect(screen.getByTestId("button-export-png")).toBeDisabled();
  });
  it("clear cancels an in-flight file read rather than restoring it later", async () => {
    await ready();
    let resolve!: (value: ArrayBuffer) => void;
    const deferred = new Promise<ArrayBuffer>(r => { resolve = r; });
    fireEvent.change(screen.getByTestId("input-file"), { target: { files: [{ name: "late.csv", size: 40, arrayBuffer: () => deferred }] } });
    fireEvent.click(screen.getByTestId("button-clear"));
    resolve(new TextEncoder().encode(data).buffer as ArrayBuffer);
    await waitFor(() => expect(screen.getByTestId("button-upload")).toBeEnabled());
    expect(screen.queryByTestId("panel-source")).toBeNull();
    expect(screen.getByTestId("button-export-json")).toBeDisabled();
  });
  it("disables reports on invalid settings and does not truncate excessive date ranges silently", async () => {
    await ready();
    fireEvent.change(screen.getByTestId("input-end"), { target: { value: "2028-01-01" } });
    expect(screen.getByTestId("text-config-error").textContent).toContain("366");
    expect(screen.getByTestId("button-export-svg")).toBeDisabled();
    expect(screen.getByTestId("button-export-json")).toBeDisabled();
  });
  it("does not retain readings on reload or treat a project query as authorization", async () => {
    window.history.replaceState({}, "", "/air-monitoring-sandbox?projectId=123&projectName=Nuclear+trial");
    await ready();
    expect(screen.getByTestId("input-project-name")).toHaveValue("Nuclear trial");
    expect(JSON.parse(sessionStorage.getItem("gp-air-sandbox-config")!)).not.toHaveProperty("readings");
    expect(sessionStorage.length).toBe(1);
    expect(screen.getByTestId("status-sandbox").textContent).toContain("SANDBOX");
  });
  it("downloads traceable draft CSV, SVG and JSON rather than claiming release approval", async () => {
    const blobs: NodeBlob[] = [];
    const NativeURL = URL;
    vi.stubGlobal("Blob", NodeBlob);
    vi.stubGlobal("URL", class extends NativeURL {
      static createObjectURL(blob: unknown) { blobs.push(blob as NodeBlob); return "blob:air-test"; }
      static revokeObjectURL() {}
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await ready(); upload(data);
    await waitFor(() => expect(screen.getByTestId("panel-source").textContent).toContain("trial.csv"));
    fireEvent.change(screen.getByTestId("input-project-name"), { target: { value: '<script>alert("x")</script>' } });
    fireEvent.change(screen.getByTestId("input-review-note"), { target: { value: "Inspected trial data." } });
    fireEvent.click(screen.getByTestId("button-acknowledge"));
    fireEvent.click(screen.getByTestId("button-export-csv"));
    fireEvent.click(screen.getByTestId("button-export-svg"));
    fireEvent.click(screen.getByTestId("button-export-json"));
    expect(blobs).toHaveLength(3);
    const [csv, svg, json] = await Promise.all(blobs.map(b => b.text()));
    expect(csv).toContain(screen.getByTestId("text-hash").textContent);
    expect(csv).toContain("duration"); expect(csv).toContain("SANDBOX DRAFT");
    expect(svg).toContain("SANDBOX DRAFT"); expect(svg).toContain("&lt;script&gt;");
    expect(svg).not.toContain("<script>");
    const evidence = JSON.parse(json);
    expect(evidence.signature).toBeNull(); expect(evidence.release).toBeNull();
    expect(evidence.review).toMatchObject({ status: "local-acknowledgement", approved: false, identityVerified: false });
    expect(evidence.source.provenance).toBe("imported");
    expect(evidence.config.projectName).toBe('<script>alert("x")</script>');
  });
  it("downloads the current chart as PNG with source and draft metadata", async () => {
    vi.mocked(airChartPng).mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    await ready(); upload(data);
    await waitFor(() => expect(screen.getByTestId("panel-source").textContent).toContain("trial.csv"));
    fireEvent.click(screen.getByTestId("button-export-png"));
    await waitFor(() => expect(downloadAirChartBlob).toHaveBeenCalledOnce());
    const svg = vi.mocked(airChartPng).mock.calls[0][0];
    expect(svg).toContain("SANDBOX DRAFT - UNAPPROVED");
    expect(svg).toContain("trial.csv");
    expect(svg).toContain(screen.getByTestId("text-hash").textContent);
    expect(svg).toContain("North");
    expect(downloadAirChartBlob).toHaveBeenCalledWith(expect.stringMatching(/^air-chart-.*\.png$/), expect.any(Blob));
    fireEvent.click(screen.getByTestId("checkbox-alpha"));
    fireEvent.click(screen.getByTestId("checkbox-beta"));
    expect(screen.getByTestId("button-export-png")).toBeDisabled();
    expect(screen.getByTestId("button-export-svg")).toBeDisabled();
  });
  it("shows an actionable image export error and allows retry", async () => {
    vi.mocked(airChartPng).mockRejectedValue(new Error("PNG creation failed. Try the SVG download."));
    await ready();
    fireEvent.click(screen.getByTestId("button-export-png"));
    await waitFor(() => expect(screen.getByTestId("text-chart-export-error")).toHaveTextContent("Try the SVG download"));
    expect(screen.getByTestId("button-export-png")).toBeEnabled();
    expect(downloadAirChartBlob).not.toHaveBeenCalled();
  });
  it.each([
    ["icam-location", "Changed assignment"],
    ["icam-monitor", "ICAM-02"],
    ["icam-building", "New building"],
    ["icam-alpha-field", "ctAlpha"],
    ["icam-start", "2026-11-03"],
    ["icam-end", "2026-11-04"],
  ])("invalidates the reviewed workflow when %s changes", async (field, value) => {
    const parsed = parseIcamRows([
      ["Time/Date", "Entry Type", "Settings", "Units", "CT Alpha Reading", "CT Alpha Std. Dev.",
        "LT Alpha Reading", "LT Alpha Std. Dev.", "CT Beta Reading", "CT Beta Std. Dev."],
      ["00:00:00 Nov 02 2026", "Measurement", null, "DACh", -0.02, 0.001, -0.03, 0.002, 0.0001, 0.00001],
      ["00:01:00 Nov 02 2026", "FAULT: High/Low Air Flow"],
      [120, "Serial Number", 118], [157, "Archive Interval s", 60],
    ], "raw trial");
    vi.stubGlobal("Worker", class {
      onmessage: ((event: unknown) => void) | null = null;
      onerror: (() => void) | null = null;
      terminate() {}
      postMessage() { queueMicrotask(() => this.onmessage?.({ data: { ok: true, workbook: parsed } })); }
    });
    await ready();
    const file = { name: "raw-trial.xlsx", size: 10, arrayBuffer: async () => new TextEncoder().encode("trial-data").buffer };
    fireEvent.change(screen.getByTestId("icam-xlsx-file"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByTestId("icam-workbook-preview").textContent).toContain("instrument serial 118"));
    expect(screen.queryByTestId("panel-source")).toBeNull();
    expect(screen.getByTestId("icam-apply")).toBeDisabled();
    fireEvent.change(screen.getByTestId("icam-alpha-field"), { target: { value: "ltAlpha" } });
    fireEvent.change(screen.getByTestId("icam-location"), { target: { value: "Operator test north" } });
    fireEvent.click(screen.getByTestId("icam-attestation"));
    fireEvent.click(screen.getByTestId("icam-apply"));
    expect(screen.getByTestId("panel-source").textContent).toContain("raw-trial.xlsx");
    expect(screen.getByTestId("select-method")).toHaveValue("sample");
    expect(screen.getByTestId("select-timezone")).toBeDisabled();
    expect(screen.getByTestId("list-observations").textContent).toContain("LT Alpha Reading");
    expect(screen.getByTestId("raw-icam-events").textContent).toContain("FAULT: High/Low Air Flow");
    fireEvent.click(screen.getByTestId("row-daily-2026-11-02-Operator test north"));
    expect(screen.getByTestId("panel-drilldown").textContent).toContain("unreviewed");
    expect(screen.getByTestId("panel-drilldown").textContent).toContain("Unknown");
    fireEvent.click(screen.getByRole("button", { name: "Confirm seven-day row worksheet" }));
    fireEvent.click(screen.getByRole("button", { name: "Calculate reviewed daily means" }));
    fireEvent.click(screen.getByRole("button", { name: "Prepare available draft chart views" }));
    fireEvent.click(screen.getByRole("button", { name: "Prepare dated Chart Updates copy" }));
    expect(screen.getByRole("button", { name: "Download prepared copy" })).toBeEnabled();
    fireEvent.change(screen.getByTestId(field), { target: { value } });
    expect(screen.getByTestId("icam-attestation")).not.toBeChecked();
    expect(screen.getByTestId("icam-apply")).toBeDisabled();
    expect(screen.queryByTestId("panel-source")).toBeNull();
    expect(screen.queryByRole("button", { name: "Download prepared copy" })).toBeNull();
    expect(screen.getByRole("button", { name: "Calculate reviewed daily means" })).toBeDisabled();
  });

  it("invalidates attachments on report-date and source changes without uploading sandbox files", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await ready();
    const complete = () => {
      for (const name of ["Confirm seven-day row worksheet", "Calculate reviewed daily means", "Prepare available draft chart views",
        "Prepare dated Chart Updates copy", "Confirm lagged source rows and gaps", "Prepare Johnston Weekly Data copy",
        "Prepare two attachment sets for review"]) fireEvent.click(screen.getByRole("button", { name }));
    };
    complete();
    expect(screen.getByRole("button", { name: "Download attachment review manifest" })).toBeEnabled();
    fireEvent.change(screen.getByTestId("input-end"), { target: { value: "2026-11-07" } });
    expect(screen.queryByRole("button", { name: "Download attachment review manifest" })).toBeNull();
    expect(screen.getByRole("button", { name: "Calculate reviewed daily means" })).toBeDisabled();
    complete();
    upload(data);
    await waitFor(() => expect(screen.getByTestId("panel-source")).toHaveTextContent("trial.csv"));
    expect(screen.queryByRole("button", { name: "Download attachment review manifest" })).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
