import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { Pi2VerigatePostureCard } from "../Pi2VerigatePostureCard";

vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ userId: "test-user" }) }));
const hubFetchMock = vi.fn();
vi.mock("@/lib/hubToken", () => ({ hubFetch: (...args: unknown[]) => hubFetchMock(...args) }));

describe("Pi2VerigatePostureCard", () => {
  afterEach(() => {
    hubFetchMock.mockReset();
  });

  it("renders unconfigured guidance when VERIGATE_PI2_URL is unset", async () => {
    hubFetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ configured: false, reachable: false, pi2Url: null, posture: null }),
    });
    render(<Pi2VerigatePostureCard />);
    await waitFor(() => {
      expect(screen.getByText(/Not configured/i)).toBeTruthy();
    });
  });

  it("renders live posture counts and receipts when Pi 2 is reachable", async () => {
    hubFetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        configured: true,
        reachable: true,
        pi2Url: "http://100.118.119.65:7440",
        posture: {
          contractVersion: "0.1.0",
          verifier: "pi2-verigate-verifier",
          totalReceipts: 2,
          verified: 1,
          caveated: 0,
          rejected: 1,
          chainIntegrity: "intact",
          chainBreakReason: null,
          recentReceipts: [
            {
              receiptId: "vg-pi2-1",
              sequence: 1,
              kind: "nc2-envelope",
              nodeId: "sovereign-pi-1",
              verdict: "verified",
              ed25519Verified: true,
              latencyMicros: 317,
              issuedAt: "2026-12-21T21:52:19.083Z",
            },
          ],
        },
      }),
    });
    render(<Pi2VerigatePostureCard />);
    await waitFor(() => {
      expect(screen.getByText(/Chain: intact/i)).toBeTruthy();
      expect(screen.getByText("sovereign-pi-1")).toBeTruthy();
      expect(screen.getByText("317 µs")).toBeTruthy();
    });
  });
});
