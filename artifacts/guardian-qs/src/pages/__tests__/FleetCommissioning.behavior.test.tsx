import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

const mockMutate = vi.fn();

vi.mock("@tanstack/react-query", () => ({
  useQuery: (opts: any) => {
    if (opts.queryKey[0] === "pi-commissioning" && opts.queryKey[1] === "alerts") {
      return {
        data: {
          ok: true,
          alerts: [{
            role: "harvest-pi",
            alertType: "action_required",
            severity: "critical",
            message: "Action required on Harvest Pi",
            reportedNodeId: "1234",
            observedAt: new Date().toISOString(),
            resolvedAt: null
          }]
        },
        isLoading: false,
        isError: false
      };
    }
    return {
      data: {
        ok: true,
        fleet: [
          {
            role: "harvest-pi",
            name: "FPE-HARVEST-Pi",
            installerTarget: "fpe-harvest-pi",
            state: "ACTION_REQUIRED",
            installerIssuedAt: null,
            firstTelemetryAt: null,
            lastTelemetryAt: null,
            reportedNodeId: "1234",
            receiptType: "FPEH-CR",
            telemetryAccepted: true
          }
        ],
        events: []
      },
      isLoading: false,
      isError: false
    };
  },
  useMutation: () => ({ mutate: mockMutate, isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient: class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
  useSearch:   () => ({}),
}));

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../FleetCommissioning"); Cmp = m.default; }
  return Cmp;
}

describe("FleetCommissioning — behavior", () => {
  it("renders fleet nodes correctly", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText("FPE-HARVEST-Pi")).not.toBeNull();
    expect(screen.getByTestId("card-node-harvest-pi")).not.toBeNull();
  });

  it("can run health sweep", async () => {
    const C = await load();
    render(<C />);
    const btn = screen.getByTestId("button-health-sweep");
    fireEvent.click(btn);
    expect(mockMutate).toHaveBeenCalled();
  });
});
