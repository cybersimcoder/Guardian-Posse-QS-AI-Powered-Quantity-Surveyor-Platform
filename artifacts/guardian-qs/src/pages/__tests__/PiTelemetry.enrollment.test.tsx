import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" }),
}));
vi.mock("@/components/HubEdgeActivity", () => ({
  HubEdgeActivity: () => <div>Owner fleet</div>,
}));
vi.mock("@/components/ClusterAdminReport", () => ({
  ClusterAdminReport: () => null,
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function setupRequests(kitStatus: number) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    const url = String(input);
    if (url.includes("/pi2/enrollment-kit")) {
      expect(options?.credentials).toBe("include");
      expect(options?.cache).toBe("no-store");
      return {
        ok: kitStatus === 200, status: kitStatus,
        blob: async () => new Blob(["review kit"], { type: "application/octet-stream" }),
      };
    }
    if (url.includes("/api/telemetry/nodes")) return { ok: true, json: async () => ({ nodes: [] }) };
    if (url.includes("/api/telemetry/packets")) return { ok: true, json: async () => ({ packets: [] }) };
    return { ok: false, status: 401 };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Pi enrollment boundary", () => {
  it("replaces legacy execution instructions with operator kit and verified-owner guidance", async () => {
    const fetchMock = setupRequests(403);
    const Page = (await import("../PiTelemetry")).default;
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Pi Enrollment" }));
    expect(screen.getByTestId("pi-enrollment-warning").textContent).toContain("deprecated");
    expect(screen.getByTestId("pi-enrollment-scope").textContent).toContain("no ticket issuance");
    expect(screen.getByText(/Confirm a Hub-verified enrolled-device signature/)).toBeTruthy();
    expect(screen.queryByText(/curl -fsSL/)).toBeNull();
    expect(screen.queryByText(/Download install-field-agent/)).toBeNull();
    fireEvent.click(screen.getByTestId("button-download-pi-enrollment-kit"));
    await waitFor(() => expect(screen.getByTestId("pi-enrollment-kit-error").textContent).toContain("403"));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/telemetry/install-script"))).toBe(false);
  });

  it("downloads the authenticated kit without claiming enrollment or hardware presence", async () => {
    setupRequests(200);
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const createObjectURL = vi.fn(() => "blob:kit");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    const Page = (await import("../PiTelemetry")).default;
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Pi Enrollment" }));
    fireEvent.click(screen.getByTestId("button-download-pi-enrollment-kit"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("No enrollment or signature verification"));
    expect(createObjectURL).toHaveBeenCalled();
    expect(screen.getByTestId("pi-enrollment-scope").textContent).toContain("Physical connection and execution remain unknown");
    click.mockRestore();
  });
});