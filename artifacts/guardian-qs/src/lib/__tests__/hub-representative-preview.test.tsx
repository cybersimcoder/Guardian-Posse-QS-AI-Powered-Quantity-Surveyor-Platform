// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CandidateReview } from "@/pages/VeriGateAdmission";
import { GpRtosLivePanel } from "@/components/GpRtosLivePanel";
import LsoaDashboard from "@/pages/LsoaDashboard";

vi.mock("@/components/NativeBridgeResults", () => ({ NativeBridgeResults: () => null }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
vi.mock("@/lib/api", () => ({
  getApiBase: () => "/api",
  apiHeaders: () => ({}),
}));

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Opt-in representative preview and live GP_RTOS runtime", () => {
  it("toggles representative candidate review on VeriGateAdmission without claiming acceptance", () => {
    render(
      <CandidateReview
        s={{
          source: "hosted",
          data: null,
          loading: false,
          error: null,
          stale: false,
          lastFetchedAt: null,
          refresh: () => {},
        }}
      />,
    );

    expect(screen.getByTestId("admission-hosted")).toBeTruthy();
    fireEvent.click(screen.getByTestId("admission-preview-toggle"));

    expect(screen.getByTestId("admission-preview-badge")).toBeTruthy();
    expect(screen.getByTestId("admission-status-preview-job-nc2-01").textContent).toBe("candidate_for_review");
    expect(screen.getByTestId("admission-status-preview-job-nc2-02").textContent).toBe("signature_gap");
    expect(screen.getByTestId("admission-accepted-preview-job-nc2-01").textContent).toContain("no (candidate only");

    fireEvent.click(screen.getByTestId("admission-preview-toggle"));
    expect(screen.getByTestId("admission-hosted")).toBeTruthy();
  });

  it("loads representative LSOA monitor data on opt-in without mutating localStorage or calling API", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<LsoaDashboard />);

    fireEvent.click(screen.getByTestId("lsoa-preview-toggle"));
    expect(screen.getByTestId("lsoa-preview-banner")).toBeTruthy();
    expect(await screen.findByText(/5 actions recorded/i)).toBeTruthy();
    expect(screen.getByText("CMMC 2.0 Level 2")).toBeTruthy();
    expect(screen.getByText("NIST SP 800-53 Rev 5")).toBeTruthy();
    expect(localStorage.getItem("lsoa_session_id")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("renders live GP_RTOS Hub runtime status and dispatches a task", async () => {
    let dispatches = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/api/gp-rtos/status")) {
          return new Response(
            JSON.stringify({
              ok: true,
              version: "1.0.0-sovereign",
              uptimeHuman: "6h 18m",
              taskCount: 15,
              readyTasks: 15,
              runningTasks: 0,
              totalDispatches: dispatches,
              hostArch: "x64",
              hostCpus: 8,
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/gp-rtos/tasks")) {
          return new Response(
            JSON.stringify({
              tasks: [{ id: "task-crta-01", name: "CRTA Integrity Sweep", priority: 1, state: "READY" }],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/gp-rtos/dispatch") && init?.method === "POST") {
          dispatches += 1;
          return new Response(
            JSON.stringify({ ok: true, taskId: "task-crta-01", latencyUs: 42, crtaHash: "abc123def4567890" }),
            { status: 200 },
          );
        }
        return new Response("{}", { status: 404 });
      }),
    );

    render(<GpRtosLivePanel />);
    expect(await screen.findByText("1.0.0-sovereign")).toBeTruthy();
    expect(screen.getByTestId("gp-rtos-dispatch-count").textContent).toBe("0");

    fireEvent.click(screen.getByRole("button", { name: /Dispatch/i }));
    expect(await screen.findByTestId("gp-rtos-dispatch-receipt")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("gp-rtos-dispatch-count").textContent).toBe("1"));
  });
});
