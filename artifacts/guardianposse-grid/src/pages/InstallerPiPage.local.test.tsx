import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import InstallerPiPage, { isInstallerSession } from "./InstallerPiPage";

const clerk = vi.hoisted(() => ({ user: vi.fn(), auth: vi.fn() }));
vi.mock("@clerk/react", () => ({
  useUser: clerk.user.mockImplementation(() => { throw Error("No Clerk provider"); }),
  useAuth: clerk.auth.mockImplementation(() => { throw Error("No Clerk provider"); }),
}));

describe("InstallerPi local/public rendering without Clerk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, status: 500, json: async () => ({ error: "private server details" }),
    }));
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("renders the simulation and operator navigation without calling hosted hooks or starting a device/session", async () => {
    render(<InstallerPiPage />);
    expect(screen.getByText(/Simulation only — not a production installer/i)).toBeInTheDocument();
    expect(screen.getByText(/Local\/public view — no hosted Clerk session is assumed/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Pi Fleet → Add a Pi/i })).toHaveAttribute("href", "/pi-fleet");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Package catalogue unavailable"));
    expect(screen.queryByText("private server details")).not.toBeInTheDocument();
    expect(clerk.user).not.toHaveBeenCalled();
    expect(clerk.auth).not.toHaveBeenCalled();
    for (const [url, init] of vi.mocked(fetch).mock.calls) {
      expect(String(url)).toMatch(/installer-pi\/packages$/);
      expect(init?.method ?? "GET").toBe("GET");
    }
  });

  it("keeps the catalogue visible on a successful public read, without inferring a signed-in operator", async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => [] } as Response);
    render(<InstallerPiPage />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Local\/public view/)).toBeInTheDocument();
    expect(screen.queryByText(/Gov Training Control Center/i)).not.toBeInTheDocument();
    expect(clerk.user).not.toHaveBeenCalled();
    expect(clerk.auth).not.toHaveBeenCalled();
  });
});

describe("simulation status contract", () => {
  const valid = {
    sessionId: "simulation-1", status: "running", phase: "IDLE", phaseIndex: 0,
    nodes: ["illustrative-pi"], log: [], receipts: [], elapsedMs: 0,
  };
  it("recognizes a structurally valid simulation without granting physical installation authority", () => {
    expect(isInstallerSession(valid)).toBe(true);
  });
  it.each([
    null, {}, { ...valid, phase: "CONNECTED_TO_REAL_PI" },
    { ...valid, nodes: null }, { ...valid, log: [{}] },
    { ...valid, receipts: [{}] }, { ...valid, elapsedMs: NaN },
  ])("rejects a malformed response before rendering it", value => {
    expect(isInstallerSession(value)).toBe(false);
  });
});
