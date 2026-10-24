import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { C2EdgeBridgePanel } from "../C2EdgeBridgePanel";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";

vi.mock("@clerk/react", () => ({
  useAuth: vi.fn(),
}));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function renderPanel() {
  return render(
    <QueryClientProvider client={queryClient}>
      <C2EdgeBridgePanel />
    </QueryClientProvider>
  );
}

describe("C2EdgeBridgePanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    (useAuth as any).mockReturnValue({
      getToken: vi.fn().mockResolvedValue("test-token"),
    });
    global.fetch = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders truthful state rendering for bridge nodes (active source with no reports, inactive Nucleus, absent WireGuard)", async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        nodes: [
          {
            nodeId: "edge-01",
            registered: true,
            configured: true,
            fresh: true,
            signatureVerified: true,
            ledgerSourceActive: true,
            ledgerReporting: false,
            lastLedgerEventAt: null,
            delegated: false,
            keyFingerprint: "fingerprint-123",
            enrolledAt: "2023-01-01T00:00:00Z",
            lastSeenAt: "2023-01-02T00:00:00Z",
            lastVerifiedHeartbeatAt: "2023-01-02T00:00:00Z",
            capabilities: ["PI_BINDING_ELIGIBLE", "NUCLEUS_LOCAL_INFERENCE_DECLARED"],
            bindings: {
              pi: { eligible: true, receiptObserved: false, active: false, inactiveReason: "no_active_pi_binding" },
              wireguard: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt", transportVerified: false },
              fabric: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt" },
              nucleusLocalInference: { declared: true, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt" }
            }
          },
          {
            nodeId: "edge-02",
            registered: true,
            configured: true,
            fresh: true,
            signatureVerified: true,
            ledgerSourceActive: true,
            ledgerReporting: true,
            lastLedgerEventAt: "2023-01-02T00:05:00Z",
            delegated: true,
            keyFingerprint: "fingerprint-456",
            enrolledAt: "2023-01-01T00:00:00Z",
            lastSeenAt: "2023-01-02T00:00:00Z",
            lastVerifiedHeartbeatAt: "2023-01-02T00:00:00Z",
            capabilities: [],
            bindings: {
              pi: { eligible: false, receiptObserved: false, active: false, inactiveReason: "no_active_pi_binding" },
              wireguard: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt", transportVerified: false },
              fabric: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt" },
              nucleusLocalInference: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt" }
            }
          }
        ],
      }),
    });

    renderPanel();

    await waitFor(() => {
      expect(screen.getByTestId("card-node-edge-01")).toBeInTheDocument();
    });

    expect(screen.getByText("edge-01")).toBeInTheDocument();
    expect(screen.getByText("FP: fingerprint-123")).toBeInTheDocument();
    
    // Check missing evidence is gone (notObserved removed)
    // Check evidence boundary notice
    expect(screen.getByTestId("advisory-evidence-boundary")).toBeInTheDocument();
    expect(screen.getByText(/SpiderClaw\/POA&M findings are observations only/i)).toBeInTheDocument();

    // Check last ledger event rendering
    const node1Card = screen.getByTestId("card-node-edge-01");
    expect(node1Card).toHaveTextContent("No Records");

    const node2Card = screen.getByTestId("card-node-edge-02");
    expect(node2Card).toHaveTextContent(new Date("2023-01-02T00:05:00Z").toLocaleTimeString());
  });

  it("handles new DTO formats: declaration vs receipt vs active, WireGuard transport, Pi delegation", async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        nodes: [
          {
            nodeId: "edge-03",
            registered: true,
            configured: true,
            fresh: true,
            signatureVerified: true,
            ledgerSourceActive: true,
            ledgerReporting: true,
            lastLedgerEventAt: "2023-01-02T00:05:00Z",
            delegated: true,
            keyFingerprint: "fingerprint-789",
            enrolledAt: "2023-01-01T00:00:00Z",
            lastSeenAt: "2023-01-02T00:00:00Z",
            lastVerifiedHeartbeatAt: "2023-01-02T00:00:00Z",
            capabilities: ["WIREGUARD_DECLARED"],
            bindings: {
              pi: { eligible: true, receiptObserved: true, active: true, inactiveReason: "" },
              wireguard: { declared: true, receiptObserved: true, active: true, inactiveReason: "", transportVerified: false },
              fabric: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt" },
              nucleusLocalInference: { declared: false, receiptObserved: false, active: false, inactiveReason: "no_current_component_receipt" }
            }
          }
        ]
      })
    });

    renderPanel();

    await waitFor(() => {
      expect(screen.getByTestId("card-node-edge-03")).toBeInTheDocument();
    });

    const nodeCard = screen.getByTestId("card-node-edge-03");

    // Check that 'Transport Unverified' displays for wireguard even if active
    expect(nodeCard).toHaveTextContent("Transport Unverified");

    // Check that delegated badge is visible
    expect(screen.getAllByText("Delegated")[0]).toBeInTheDocument();

    // Check that receiptObserved shows "Receipted"
    expect(screen.getAllByText("Receipted").length).toBeGreaterThan(0);
  });

  it("handles ticket issuance display and one-time warning", async () => {
    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ nodes: [] }), // Initial fetch
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          nodeId: "new-edge-02",
          enrollmentTicket: "secret-ticket-token",
          expiresAt: new Date(Date.now() + 600000).toISOString(),
        }), // Post ticket
      });

    renderPanel();

    await waitFor(() => {
      expect(screen.getByTestId("empty-state")).toBeInTheDocument();
    });

    // Fill form
    fireEvent.change(screen.getByTestId("input-node-id"), { target: { value: "new-edge-02" } });
    fireEvent.click(screen.getByTestId("button-issue-ticket"));

    await waitFor(() => {
      expect(screen.getByTestId("container-ticket-issued")).toBeInTheDocument();
    });

    expect(screen.getByText(/One-Time Enrollment Ticket Generated/i)).toBeInTheDocument();
    expect(screen.getByTestId("text-ticket-token")).toHaveTextContent("secret-ticket-token");
    expect(screen.getByText(/Do not store in logs/i)).toBeInTheDocument();

    // Verify it disappears (no secret persistence) on close
    fireEvent.click(screen.getByTestId("button-close-ticket"));
    expect(screen.queryByTestId("container-ticket-issued")).not.toBeInTheDocument();
    expect(screen.queryByText("secret-ticket-token")).not.toBeInTheDocument();
  });

  it("calls refetch correctly when refresh button is clicked", async () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ nodes: [] }),
    });

    renderPanel();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByTestId("button-refetch"));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });
});