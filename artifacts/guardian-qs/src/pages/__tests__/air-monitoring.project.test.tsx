import React from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { webcrypto } from "node:crypto";
import { Buffer } from "node:buffer";
import AirMonitoringPage from "../air-monitoring";
import { parseIcamRows } from "@/lib/icam-workbook";
import { AuthContext } from "@/lib/authContext";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CartesianGrid: () => null, Line: () => null, ReferenceLine: () => null,
  Tooltip: () => null, XAxis: () => null, YAxis: () => null,
}));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));

const parsed = parseIcamRows([
  ["Time/Date", "Entry Type", "Settings", "Units", "CT Alpha Reading", "CT Alpha Std. Dev.",
    "LT Alpha Reading", "LT Alpha Std. Dev.", "CT Beta Reading", "CT Beta Std. Dev."],
  ["00:00:00 Nov 02 2026", "Measurement", null, "DACh", -0.02, 0.001, -0.03, 0.002, 0.0001, 0.00001],
  [120, "Serial Number", 118], [157, "Archive Interval s", 60],
], "raw trial");

type Call = { url: string; init?: RequestInit };
const res = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300, status,
  json: async () => body, arrayBuffer: async () => body as ArrayBuffer,
});
const rec = (id: string, sha256: string) => ({ id, filename: "raw-trial.xlsx", bytes: 10, sha256, storageMode: "hub-local", createdAt: "2026-11-09T14:03:00Z", status: "retained-draft" });

let calls: Call[] = [];
let saved: ReturnType<typeof rec>[] = [];
let failComplete = false;

function mount(projectId = 42) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><AirMonitoringPage projectId={projectId} /></QueryClientProvider>);
}

beforeEach(() => {
  sessionStorage.clear(); calls = []; saved = []; failComplete = false;
  localStorage.setItem("gp_token", "synthetic-air-project-session");
  localStorage.setItem("platform_token", "synthetic-air-project-session");
  vi.stubGlobal("crypto", webcrypto);
  window.history.replaceState({}, "", "/projects/42/air-monitoring");
  vi.stubGlobal("Worker", class {
    onmessage: ((event: unknown) => void) | null = null; onerror: (() => void) | null = null;
    terminate() {}
    postMessage() { queueMicrotask(() => this.onmessage?.({ data: { ok: true, workbook: parsed } })); }
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const m = init?.method ?? "GET";
    if (m === "GET" && /uploads\?offset=/.test(url)) return res(200, { uploads: [...saved].reverse(), hasMore: false, storageMode: "hub-local" });
    if (m === "POST" && /uploads$/.test(url)) {
      const id = `u${saved.length + 1}`;
      return res(201, { id, uploadUrl: `/api/projects/42/air-monitoring/uploads/${id}/bytes`, storageMode: "hub-local" });
    }
    if (m === "PUT") return res(204, {});
    if (m === "POST" && /complete$/.test(url)) {
      if (failComplete) return res(500, { error: "storage offline" });
      const body = JSON.parse(String(init?.body));
      const draft = JSON.parse(body.draftJson);
      const r = { ...rec(`u${saved.length + 1}`, draft.sourceSha256),
        ...draft.rawContext?.assignment, instrumentSerial: draft.rawContext?.serial };
      saved.push(r); return res(200, r);
    }
    return res(404, {});
  }));
});
afterEach(() => {
  cleanup(); localStorage.removeItem("gp_token"); localStorage.removeItem("platform_token"); vi.unstubAllGlobals();
});

async function admitWorkbook(bytes = 10) {
  const file = { name: "raw-trial.xlsx", size: bytes, arrayBuffer: async () => Buffer.alloc(bytes).buffer };
  fireEvent.change(screen.getByTestId("icam-xlsx-file"), { target: { files: [file] } });
  await waitFor(() => expect(screen.getByTestId("icam-workbook-preview")).toBeTruthy());
  fireEvent.change(screen.getByTestId("icam-alpha-field"), { target: { value: "ctAlpha" } });
  fireEvent.change(screen.getByTestId("icam-location"), { target: { value: "North fence" } });
  fireEvent.click(screen.getByTestId("icam-attestation"));
  fireEvent.click(screen.getByTestId("icam-apply"));
}

describe("air monitoring project mode", () => {
  it("starts empty, never loads synthetic data and hides sandbox-only actions", async () => {
    mount();
    await waitFor(() => expect(screen.getByTestId("status-history-empty")).toBeTruthy());
    expect(screen.queryByText("SYNTHETIC fixture — not user data")).toBeNull();
    expect(screen.queryByTestId("panel-source")).toBeNull();
    expect(screen.queryByTestId("button-synthetic")).toBeNull();
    expect(screen.queryByTestId("button-upload")).toBeNull();
    expect(screen.queryByTestId("input-file")).toBeNull();
    expect(screen.getByTestId("icam-xlsx-file").getAttribute("accept")).toContain(".xlsx");
    expect(screen.getByTestId("status-project").textContent).toContain("PROJECT DRAFT");
    expect(screen.getByTestId("text-project-disclosure").textContent).toContain("unvalidated equal-per-sample trial method");
    expect(screen.getByTestId("button-save-draft")).toBeDisabled();
    expect(calls.every(c => (c.init?.method ?? "GET") === "GET")).toBe(true);
  });

  it("accepts a 6.85 MB XLSX and saves its actual original bytes with the project draft", async () => {
    mount();
    await admitWorkbook(6_850_000);
    await waitFor(() => expect(screen.getByTestId("button-save-draft")).toBeEnabled());
    fireEvent.click(screen.getByTestId("button-save-draft"));
    await waitFor(() => expect(screen.getByTestId("text-save-success")).toBeTruthy());
    const put = calls.find(c => c.init?.method === "PUT")!;
    expect((put.init!.body as File).size).toBe(6_850_000);
    expect((await (put.init!.body as File).arrayBuffer()).byteLength).toBe(6_850_000);
    cleanup();
    mount();
    await waitFor(() => expect(screen.getByTestId("row-air-upload-u1")).toBeTruthy());
    expect(screen.queryByTestId("panel-source")).toBeNull();
  });

  it("rejects workbooks over 50 MB without parsing, saving or loading fallback readings", async () => {
    mount();
    const arrayBuffer = vi.fn();
    fireEvent.change(screen.getByTestId("icam-xlsx-file"), {
      target: { files: [{ name: "too-large.xlsx", size: 50_000_001, arrayBuffer }] },
    });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("50 MB"));
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(screen.queryByTestId("panel-source")).toBeNull();
    expect(screen.getByTestId("button-save-draft")).toBeDisabled();
    expect(calls.every(c => (c.init?.method ?? "GET") === "GET")).toBe(true);
  });

  it("saves thirteen separate monitor downloads in one project and keeps them after remount", async () => {
    mount();
    for (let i = 1; i <= 13; i++) {
      await admitWorkbook();
      const id = `ICAM-${String(i).padStart(2, "0")}`;
      fireEvent.change(screen.getByTestId("icam-monitor"), { target: { value: id } });
      fireEvent.change(screen.getByTestId("icam-building"), { target: { value: i <= 6 ? "Building A" : "Building B" } });
      fireEvent.click(screen.getByTestId("icam-attestation"));
      fireEvent.click(screen.getByTestId("icam-apply"));
      fireEvent.click(screen.getByTestId("button-save-draft"));
      await waitFor(() => expect(screen.getByTestId(`row-air-upload-u${i}`)).toBeTruthy());
    }
    expect(saved).toHaveLength(13);
    expect(calls.filter(c => c.init?.method === "POST" && /uploads$/.test(c.url))).toHaveLength(13);
    expect(calls.filter(c => c.init?.method === "POST" && /uploads$/.test(c.url)).every(c => c.url.includes("/projects/42/"))).toBe(true);
    cleanup(); mount();
    await waitFor(() => expect(screen.getByTestId("text-monitor-coverage")).toHaveTextContent("13 monitor aliases represented by 13 saved downloads"));
    expect(screen.getByTestId("monitor-card-ICAM-01")).toHaveTextContent("Building A");
    expect(screen.getByTestId("monitor-card-ICAM-13")).toHaveTextContent("Building B");
    fireEvent.click(screen.getByTestId("monitor-card-ICAM-13"));
    expect(screen.getByTestId("row-air-upload-u13")).toBeTruthy();
    expect(screen.queryByTestId("row-air-upload-u1")).toBeNull();
    fireEvent.click(screen.getByTestId("button-all-monitors"));
    expect(screen.getByTestId("row-air-upload-u1")).toBeTruthy();
  });

  it.each([3, 4])("builds a %i-monitor project without treating unused fleet monitors as missing", async count => {
    saved = Array.from({ length: count }, (_, i) => ({ ...rec(`u${i + 1}`, "a".repeat(64)),
      monitorId: `ICAM-${String(i + 1).padStart(2, "0")}`, building: i < 2 ? "North" : "South" }));
    mount();
    await waitFor(() => expect(screen.getByTestId("text-monitor-coverage")).toHaveTextContent(`${count} monitor aliases represented by ${count} saved downloads`));
    expect(screen.getByTestId("monitor-roster").querySelectorAll("[data-testid^='monitor-card-']").length).toBe(count);
    expect(screen.queryByTestId("monitor-card-ICAM-13")).toBeNull();
    expect(screen.queryByText("ABSENT")).toBeNull();
    fireEvent.change(screen.getByTestId("select-history-building"), { target: { value: "building:North" } });
    expect(screen.getByTestId("text-monitor-coverage")).toHaveTextContent("2 monitor aliases represented by 2 saved downloads");
    expect(screen.queryByTestId("row-air-upload-u3")).toBeNull();
    fireEvent.click(screen.getByTestId("button-all-monitors"));
    expect(screen.getByTestId("row-air-upload-u3")).toBeTruthy();
    cleanup(); mount();
    await waitFor(() => expect(screen.getByTestId("row-air-upload-u3")).toBeTruthy());
    expect(screen.getByTestId("text-monitor-coverage")).toHaveTextContent(`${count} monitor aliases`);
  });

  it("keeps a six-building project separate from a seven-building project", async () => {
    const group = (start: number, count: number) => Array.from({ length: count }, (_, i) => ({
      ...rec(`u${start + i}`, "a".repeat(64)), monitorId: `ICAM-${String(start + i).padStart(2, "0")}`,
      building: `Building ${start + i}`,
    }));
    const groups: Record<number, ReturnType<typeof group>> = { 42: group(1, 6), 43: group(7, 7) };
    vi.mocked(fetch).mockImplementation(async (url) => {
      const project = Number(String(url).match(/projects\/(\d+)/)?.[1]);
      return res(200, { uploads: groups[project] ?? [], hasMore: false, storageMode: "hub-local" }) as Response;
    });
    mount(42);
    await waitFor(() => expect(screen.getByTestId("text-monitor-coverage")).toHaveTextContent("6 monitor aliases"));
    expect(screen.queryByTestId("row-air-upload-u7")).toBeNull();
    cleanup(); mount(43);
    await waitFor(() => expect(screen.getByTestId("text-monitor-coverage")).toHaveTextContent("7 monitor aliases"));
    expect(screen.queryByTestId("row-air-upload-u1")).toBeNull();
    expect(screen.getByTestId("row-air-upload-u13")).toBeTruthy();
  });

  it("shows only the current assigned monitor in the source roster, without full-fleet absence warnings", async () => {
    mount();
    await admitWorkbook();
    expect(screen.getByTestId("button-monitor-ICAM-01")).toBeTruthy();
    expect(screen.queryByTestId("button-monitor-ICAM-02")).toBeNull();
    expect(screen.queryByText(/monitors absent from source/)).toBeNull();
  });

  it("accepts an individual workbook over 20 MB", async () => {
    mount();
    await admitWorkbook(25_000_000);
    expect(screen.getByTestId("button-save-draft")).toBeEnabled();
    fireEvent.click(screen.getByTestId("button-save-draft"));
    await waitFor(() => expect(screen.getByTestId("text-save-success")).toBeTruthy());
    expect((calls.find(c => c.init?.method === "PUT")!.init!.body as File).size).toBe(25_000_000);
  });

  it("reports save failure without claiming saved, then succeeds and reloads history", async () => {
    failComplete = true;
    mount();
    await admitWorkbook();
    await waitFor(() => expect(screen.getByTestId("button-save-draft")).toBeEnabled());
    fireEvent.click(screen.getByTestId("button-save-draft"));
    await waitFor(() => expect(screen.getByTestId("text-save-error").textContent).toContain("Save not confirmed"));
    expect(screen.queryByTestId("text-save-success")).toBeNull();

    failComplete = false;
    fireEvent.click(screen.getByTestId("button-save-retry"));
    await waitFor(() => expect(screen.getByTestId("text-save-success")).toBeTruthy());
    const complete = calls.filter(c => /complete$/.test(c.url)).pop()!;
    const draft = JSON.parse(JSON.parse(String(complete.init!.body)).draftJson);
    expect(draft).toMatchObject({ version: 1, status: "unapproved", method: "equal-per-sample" });
    expect(draft.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(draft).not.toHaveProperty("samples");
    expect(draft.daily.length).toBeGreaterThan(0);
    const put = calls.find(c => c.init?.method === "PUT")!;
    expect((put.init!.headers as Record<string, string>)["Content-Type"]).toBe("application/octet-stream");
    await waitFor(() => expect(screen.getByTestId("row-air-upload-u1")).toBeTruthy());
    expect(screen.getByTestId("row-air-upload-u1").textContent).toContain("Hub-local disk");
  });

  it("refuses to open a saved original whose bytes do not match the recorded hash", async () => {
    saved = [rec("u9", "0".repeat(64))];
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    const base = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<unknown>;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      /u9\/bytes$/.test(url) ? res(200, new TextEncoder().encode("tampered").buffer) : base(url, init));
    mount();
    await waitFor(() => expect(screen.getByTestId("button-open-u9")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-open-u9"));
    await waitFor(() => expect(screen.getByTestId("text-row-error-u9").textContent).toContain("Not opened"));
    expect(screen.queryByTestId("icam-workbook-preview")).toBeNull();
  });

  it("shows a saved calculation table read-only and refuses a snapshot bound to another source", async () => {
    const sha = "a".repeat(64);
    saved = [rec("u2", sha), rec("u3", sha)];
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    const base = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<unknown>;
    const snap = (src: string) => ({ draftJson: JSON.stringify({ version: 1, status: "unapproved", sourceSha256: src, method: "equal-per-sample", generatedAt: "2026-11-09T00:00:00Z",
      daily: [{ date: "2026-11-02", location: "North fence", alpha: -0.02, beta: 0.0001, samples: 1, flags: [] }] }) });
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      /u2\/calculation$/.test(url) ? res(200, snap(sha)) : /u3\/calculation$/.test(url) ? res(200, snap("b".repeat(64))) : base(url, init));
    mount();
    await waitFor(() => expect(screen.getByTestId("button-view-calc-u2")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-view-calc-u2"));
    await waitFor(() => expect(screen.getByTestId("table-saved-daily").textContent).toContain("North fence"));
    expect(screen.getByTestId("panel-saved-calc").textContent).toContain("unapproved");
    expect(screen.queryByTestId("panel-source")).toBeNull();
    fireEvent.click(screen.getByTestId("button-view-calc-u3"));
    await waitFor(() => expect(screen.getByTestId("text-row-error-u3").textContent).toContain("does not match"));
    expect(screen.queryByTestId("panel-saved-calc")).toBeNull();
  });

  it("clears the admitted workbook and calculation when the signed-in account changes", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrap = (userId: string) => (
      <AuthContext.Provider value={{ userEmail: `${userId}@x.test`, userId } as React.ContextType<typeof AuthContext>}>
        <QueryClientProvider client={qc}><AirMonitoringPage projectId={42} /></QueryClientProvider>
      </AuthContext.Provider>);
    const view = render(wrap("alice"));
    await admitWorkbook();
    await waitFor(() => expect(screen.getByTestId("panel-source")).toBeTruthy());
    view.rerender(wrap("bob"));
    await waitFor(() => expect(screen.queryByTestId("panel-source")).toBeNull());
    expect(screen.queryByTestId("icam-workbook-preview")).toBeNull();
    expect(screen.getByTestId("button-save-draft")).toBeDisabled();
    expect(sessionStorage.getItem("gp-air-project-config-42")).not.toContain("North fence");
  });
});
