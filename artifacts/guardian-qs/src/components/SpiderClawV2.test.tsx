import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SpiderClawV2 } from "./SpiderClawV2";

let token: string | null;
vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
  getStoredToken: () => token,
  apiHeaders: () => ({ "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }),
}));
const artifact = { id: "readonly-command", label: "Read-only command policy", path: "allowed/source.ts", digest: "a".repeat(64) };
const baseline = { id: "baseline-fixture", version: 1, manifestDigest: "b".repeat(64), artifacts: [artifact], approvedAt: "2026-01-01T00:00:00Z", expiresAt: "2026-01-02T00:00:00Z" };
const finding = { artifactId: artifact.id, path: artifact.path, expectedDigest: artifact.digest, actualDigest: artifact.digest, status: "verified", sourceRef: "baseline-fixture:readonly-command" };
const makeJob = (status: string) => ({ id: `${status}-job`, baselineId: baseline.id, operation: "verify-baseline", status, reason: `${status} fixture reason`, findings: status === "completed" || status === "denied" ? [finding] : [], updatedAt: "2026-01-01T12:00:00Z", receipt: { policy: "integrity-readonly-v2", digest: "c".repeat(64) } });
let jobs: ReturnType<typeof makeJob>[];
let baselines: typeof baseline[];
let calls: { path: string; body: Record<string, unknown> }[];
let unavailable: boolean;
let relaySupported: boolean;
const response = (data: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data } as Response);
beforeEach(() => {
  token = "isolated-owner-session"; jobs = []; baselines = []; calls = []; unavailable = false;
  relaySupported = false;
  vi.stubGlobal("fetch", vi.fn((input: string, init?: RequestInit) => {
    const suffix = input.replace("/api/vgs/spiderclaw-v2", "");
    if (!init?.method) return unavailable ? response({ error: "Unavailable: provision independent signing key." }, 503) : response({ artifacts: [artifact], baselines, jobs, capabilities: { relay: relaySupported ? "signed-manifest-read-supported" : "unavailable" }, gaps: ["Receiver custody requires qualification."] });
    const body = JSON.parse(String(init.body)); calls.push({ path: suffix, body });
    if (suffix === "/baselines/preview") return response({ preview: { ...baseline, id: "preview-fixture" } }, 201);
    if (suffix === "/baselines") { baselines = [baseline]; return response({ baseline }, 201); }
    if (suffix === "/jobs") { const job = makeJob("running"); jobs.push(job); return response({ job }, 202); }
    if (suffix.endsWith("/stop")) { jobs = jobs.map(j => j.id === "running-job" ? { ...j, status: "stopped", reason: "Stopped by owner" } : j); return response({ job: jobs[0] }); }
    if (suffix.endsWith("/jacob")) { jobs = jobs.map(j => ({ ...j, handoff: { status: "prepared-locally-not-delivered", response: null } })); return response({ handoff: { status: "prepared-locally-not-delivered" } }, 201); }
    return response({ error: "Unexpected test request" }, 400);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("SpiderClaw V2 bridge controls", () => {
  it("reads passive Pi evidence only after consent and separates approval from acknowledgement", async () => {
    const upstream = vi.mocked(fetch).getMockImplementation()!;
    const capturedAt = new Date().toISOString();
    const handoffCode = "fixture-id.fixture-digest";
    vi.mocked(fetch).mockImplementation((url, init) => {
      const input = String(url);
      if (input.endsWith("/pi-inventory/preview")) {
        expect(JSON.parse(String(init?.body))).toEqual({ approved: true });
        return response({ id: "fixture-id", expiresAt: new Date(Date.now() + 120_000).toISOString(), workspaceScope: "fixture-workspace",
          inventory: { source: "local-hub-verified-pi-telemetry", hubId: "fixture-hub", capturedAt, observations: [
            { nodeId: "pi1-sovereign", label: "Pi 1 Sovereign", identity: "verified-enrolled", observation: {
              keyId: "pi1-key", receiptHash: "1".repeat(64), issuedAt: capturedAt, receivedAt: capturedAt, verifiedAt: capturedAt,
              freshUntil: new Date(Date.now() + 149_000).toISOString(),
            } },
            { nodeId: "pi2-pentesting", label: "Pi 2 Pen Testing", identity: "not-verified", observation: null },
          ] },
        }, 201);
      }
      if (input.endsWith("/pi-inventory/fixture-id/recipient")) {
        expect(JSON.parse(String(init?.body))).toEqual({ approved: true, publicKey: "fixture-public-key" });
        return response({ handoffCode, fingerprint: "fixture-fingerprint", status: "prepared-locally-not-delivered" }, 201);
      }
      if (input.endsWith("/pi-inventory/fixture-id/status")) return response({ status: "recipient-acknowledged", acknowledgedAt: capturedAt });
      return upstream(url, init);
    });
    render(<SpiderClawV2 />);
    const read = screen.getByRole("button", { name: "Read local Pi inventory" }) as HTMLButtonElement;
    expect(read.disabled).toBe(true);
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/pi-inventory"))).toBe(false);
    fireEvent.click(screen.getByLabelText("I approve reading signed Pi inventory in this workspace."));
    fireEvent.click(read);
    expect(await screen.findByText("Pi 1 Sovereign")).toBeTruthy();
    expect(screen.getByText("Pi 2 Pen Testing").parentElement?.textContent).toMatch(/Identity not verified/);
    const approve = screen.getByRole("button", { name: "Approve Jacob handoff" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("Intended Jacob session public key"), { target: { value: "fixture-public-key" } });
    expect(approve.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("I approve sharing this exact snapshot with this Jacob session only."));
    fireEvent.click(approve);
    expect(await screen.findByDisplayValue(handoffCode)).toBeTruthy();
    expect(screen.getByText("Prepared locally · not delivered")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check acknowledgement" }));
    expect(await screen.findByText(`Jacob acknowledged this snapshot at ${capturedAt}`)).toBeTruthy();
  });
  it("does not query owner data while signed out", () => {
    token = null; render(<SpiderClawV2 />);
    expect(screen.getByTestId("status-spiderclaw-signed-out").textContent).toMatch(/Sign in/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("surfaces unavailable source service without fabricated baselines/jobs", async () => {
    unavailable = true; render(<SpiderClawV2 />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/independent signing key/);
    expect(screen.queryByTestId("button-start-spiderclaw")).toBeNull();
    expect(screen.getByTestId("status-spiderclaw-capability").textContent).toMatch(/relay reads unavailable/);
  });
  it("previews exact digests, explicitly approves a version, starts and stops the real job contract", async () => {
    render(<SpiderClawV2 />);
    fireEvent.click(await screen.findByTestId("input-artifact-readonly-command"));
    fireEvent.click(screen.getByTestId("button-preview-manifest"));
    expect((await screen.findByTestId("text-manifest-preview")).textContent).toContain(artifact.digest);
    expect(calls[0]).toEqual({ path: "/baselines/preview", body: { artifactIds: ["readonly-command"] } });
    fireEvent.click(screen.getByTestId("button-approve-baseline"));
    await waitFor(() => expect((screen.getByTestId("select-spiderclaw-baseline") as HTMLSelectElement).value).toBe(baseline.id));
    expect(calls[1]).toEqual({ path: "/baselines", body: { previewId: "preview-fixture", approved: true, policy: "integrity-readonly-v2" } });
    expect((screen.getByTestId("button-start-spiderclaw") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId("button-approve-baseline")).toBeNull();
    fireEvent.click(screen.getByTestId("input-authorize-spiderclaw"));
    await waitFor(() => expect((screen.getByTestId("button-start-spiderclaw") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-start-spiderclaw"));
    expect((await screen.findByTestId("status-spiderclaw-running-job")).textContent).toBe("running");
    expect(calls[2].body).toMatchObject({ baselineId: baseline.id, operation: "verify-baseline", approved: true, requestId: expect.any(String) });
    await waitFor(() => expect((screen.getByTestId("button-stop-running-job") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-stop-running-job"));
    await waitFor(() => expect(screen.getByTestId("status-spiderclaw-running-job").textContent).toBe("stopped"));
  });
  it("requires fresh approval for the supported signed read and sends the selected operation", async () => {
    relaySupported = true; baselines = [baseline];
    render(<SpiderClawV2 />);
    await screen.findByTestId("select-spiderclaw-baseline");
    fireEvent.change(screen.getByTestId("select-spiderclaw-baseline"), { target: { value: baseline.id } });
    fireEvent.click(screen.getByTestId("input-authorize-spiderclaw"));
    fireEvent.change(screen.getByLabelText("Authorized operation"), { target: { value: "relay-readonly" } });
    expect((screen.getByTestId("input-authorize-spiderclaw") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("button-start-spiderclaw") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("input-authorize-spiderclaw"));
    fireEvent.click(screen.getByTestId("button-start-spiderclaw"));
    await waitFor(() => expect(calls.some(c => c.path === "/jobs" && c.body.operation === "relay-readonly" && c.body.approved === true)).toBe(true));
    expect(screen.getByTestId("status-spiderclaw-capability").textContent).toMatch(/relay reads supported/);
  });
  it.each([390, 1280])("renders all real lifecycle states and evidence at %ipx with wrap-safe details", async width => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    baselines = [baseline]; jobs = ["running", "completed", "denied", "failed", "unavailable", "stopped"].map(makeJob);
    render(<SpiderClawV2 />);
    for (const job of jobs) expect((await screen.findByTestId(`status-spiderclaw-${job.id}`)).textContent).toBe(job.status);
    expect(screen.getByTestId("text-receipt-completed-job").className).toMatch(/break-all/);
    expect(screen.getByTestId("finding-completed-job-readonly-command").textContent).toContain(finding.sourceRef);
    expect(screen.getByTestId("status-relay-unavailable").textContent).toMatch(/Receiver-side evidence writes require separate qualification/);
    expect(document.body.textContent).toMatch(/not.*prevention of copying/);
  });
  it("requires separate sanitized Jacob approval and shows no delivery or response claim", async () => {
    baselines = [baseline]; jobs = [makeJob("completed")]; render(<SpiderClawV2 />);
    const button = await screen.findByTestId("button-jacob-completed-job");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("input-jacob-approval-completed-job")); fireEvent.click(button);
    expect((await screen.findByTestId("text-jacob-status-completed-job")).textContent).toMatch(/prepared locally, not delivered.*advisory only/);
    expect(calls[0]).toEqual({ path: "/jobs/completed-job/jacob", body: { approved: true } });
  });
  it("rehydrates ledger on mount and clears all owner state on account changes", async () => {
    baselines = [baseline]; jobs = [makeJob("completed")]; render(<SpiderClawV2 />);
    await screen.findByTestId("status-spiderclaw-completed-job");
    act(() => { token = null; window.dispatchEvent(new Event("storage")); });
    await waitFor(() => expect(screen.queryByTestId("status-spiderclaw-completed-job")).toBeNull());
    expect(screen.getByTestId("status-spiderclaw-signed-out")).toBeTruthy();
  });
  it("does not restore a previous session's refresh error after signing out", async () => {
    render(<SpiderClawV2 />);
    await screen.findByTestId("input-artifact-readonly-command");
    let reject!: (reason: Error) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise((_resolve, no) => { reject = no; }));
    fireEvent.click(screen.getByTestId("button-spiderclaw-refresh"));
    act(() => { token = null; window.dispatchEvent(new Event("storage")); });
    await screen.findByTestId("status-spiderclaw-signed-out");
    await act(async () => { reject(new Error("Previous owner request failed")); });
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("rejects a late snapshot even when the same token returns in a new session generation", async () => {
    render(<SpiderClawV2 />);
    await screen.findByTestId("input-artifact-readonly-command");
    let resolve!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(yes => { resolve = yes; }));
    fireEvent.click(screen.getByTestId("button-spiderclaw-refresh"));
    act(() => { token = null; window.dispatchEvent(new Event("storage")); });
    await screen.findByTestId("status-spiderclaw-signed-out");
    act(() => { token = "isolated-owner-session"; window.dispatchEvent(new Event("storage")); });
    await screen.findByTestId("input-artifact-readonly-command");
    await act(async () => { resolve(await response({ artifacts: [artifact], baselines: [baseline], jobs: [makeJob("completed")], gaps: [] })); });
    expect(screen.queryByTestId("status-spiderclaw-completed-job")).toBeNull();
  });
});
