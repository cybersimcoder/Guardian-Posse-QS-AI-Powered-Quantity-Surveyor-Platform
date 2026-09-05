import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import GuardianConnectionFabric from "../GuardianConnectionFabric";
import { AuthContext } from "@/lib/authContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

beforeAll(() => {
  // Mock pointer capture for Radix UI in jsdom
  if (!HTMLElement.prototype.hasPointerCapture) {
    HTMLElement.prototype.hasPointerCapture = () => false;
  }
  if (!HTMLElement.prototype.setPointerCapture) {
    HTMLElement.prototype.setPointerCapture = () => {};
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = () => {};
  }
});

afterEach(() => {
  cleanup();
});

vi.mock("@clerk/react", () => ({
  useClerk: () => ({ signOut: vi.fn() }),
  useUser: () => ({ user: { primaryEmailAddress: { emailAddress: "operator@example.com" } }, isLoaded: true }),
  ClerkProvider: ({ children }: any) => <div>{children}</div>
}));

// Mock hooks to control API responses
vi.mock("@/hooks/use-guardian-fabric", () => ({
  useGetProjects: () => ({ data: [{ id: 1, name: "Project One" }], isLoading: false }),
  useGetFabricStatus: (id: number | null) => {
    if (!id) return { data: null, isLoading: false, error: null };
    return {
      data: {
        status: [
          {
            partnerId: "nrc-region-1",
            pilotId: "pilot-A",
            state: "INCOMPATIBLE",
            reason: "discovery contract incompatible",
            nextOperatorAction: "correct the partner discovery contract",
            manifestPinnedMatch: false,
            pendingInboxCount: 0,
            pendingOutboxCount: 0,
            submittedUnknownCount: 0
          },
          {
            partnerId: "nrc-region-2",
            pilotId: "pilot-B",
            state: "CONNECTED",
            reason: "pinned contract has a recent verified signed exchange",
            nextOperatorAction: "no action required",
            manifestPinnedMatch: true,
            activeKeyFingerprint: "deadbeefdeadbeef",
            manifestDigest: "cafebabecafebabe",
            pendingInboxCount: 1,
            pendingOutboxCount: 2,
            submittedUnknownCount: 1
          }
        ]
      },
      isLoading: false,
      error: null
    };
  },
  useGetFabricAudit: (id: number | null) => {
    if (!id) return { data: null, isLoading: false };
    return {
      data: {
        continuity: { valid: true, head: "hash12345" },
        envelopes: [
          { id: 1, messageId: "msg-inbound-1", direction: "INBOUND", state: "ACK_PENDING", classification: "CUI", purpose: "Test Inbound", payloadSha256: "hashin", sender: "nrc-region-2", recipient: "local" },
          { id: 2, messageId: "msg-inbound-2", direction: "INBOUND", state: "ACKNOWLEDGED_REVIEW", classification: "PUBLIC", purpose: "Test Handoff", payloadSha256: "hashin2", sender: "nrc-region-2", recipient: "local", evidenceProjectionId: null },
          { id: 3, messageId: "msg-outbound-1", direction: "OUTBOUND", state: "SUBMITTED", classification: "INTERNAL", purpose: "Test Poll", payloadSha256: "hashout", sender: "local", recipient: "nrc-region-2" }
        ],
        events: [
          { id: 1, occurredAt: "2024-10-01T12:00:00Z", eventType: "inbound.acknowledged", actorId: "operator@example.com", entityId: "msg-inbound-1", eventSha256: "eventhash1" }
        ]
      },
      isLoading: false
    };
  },
  useEnrolPartnerKey: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDiscoverPartner: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePinConnection: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateDraft: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useApproveEnvelope: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAttachSignature: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useQueueEnvelope: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDispatchEnvelope: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePollAck: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useProjectEvidence: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateAckDraft: () => ({ mutateAsync: vi.fn().mockResolvedValue({ canonicalPreimage: "mock_preimage" }), isPending: false }),
  useAttachAckSignature: () => ({ mutateAsync: vi.fn(), isPending: false })
}));

function renderComponent() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ userEmail: "operator@example.com", signOut: () => {}, isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" }}>
        <TooltipProvider>
          <GuardianConnectionFabric />
        </TooltipProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("GuardianConnectionFabric", () => {
  it("renders connection posture, including INCOMPATIBLE degraded states", async () => {
    renderComponent();
    
    // Select project to load fabric status
    const selectTrigger = screen.getByRole("combobox");
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.click(selectTrigger);
    const option = screen.getByRole("option", { name: /Project One/i });
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(option);
    fireEvent.click(option);
    
    // Wait for statuses to render
    await waitFor(() => {
      expect(screen.getByText("nrc-region-1")).toBeInTheDocument();
      expect(screen.getByText("INCOMPATIBLE")).toBeInTheDocument();
      expect(screen.getByText("correct the partner discovery contract")).toBeInTheDocument();
    });
  });

  it("renders audit DTO correctly including occurredAt, eventType, actorId, entityId, and continuity", async () => {
    renderComponent();
    
    const selectTrigger = screen.getByRole("combobox");
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.click(selectTrigger);
    const option = screen.getByRole("option", { name: /Project One/i });
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(option);
    fireEvent.click(option);
    
    // Switch to Audit Log tab
    const tab = screen.getByRole("tab", { name: /Cryptographic Audit Log/i });
    tab.focus();
    fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
    fireEvent.keyUp(tab, { key: "Enter", code: "Enter" });
    fireEvent.click(tab);
    
    
    expect(await screen.findByText("Chain Verified")).toBeInTheDocument();
    expect(screen.getByText(/HEAD: hash12345/)).toBeInTheDocument();
    expect(screen.getByText("inbound.acknowledged")).toBeInTheDocument();
    expect(screen.getByText("By: operator@example.com")).toBeInTheDocument();
    expect(screen.getByText("ID: msg-inbound-1")).toBeInTheDocument();
  });

  it("shows poll availability only for SUBMITTED states", async () => {
    renderComponent();
    
    const selectTrigger = screen.getByRole("combobox");
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.click(selectTrigger);
    
    const option = screen.getByRole("option", { name: /Project One/i });
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(option);
    fireEvent.click(option);
    
    // Outbox has a SUBMITTED envelope, so Poll Ack should be visible
    await waitFor(() => {
      screen.debug(undefined, 300000);
      expect(screen.getByRole("button", { name: /Poll Ack/i })).toBeInTheDocument();
    });
  });

  it("handles the ack flow (drafting and signing) without private key input", async () => {
    renderComponent();
    
    const selectTrigger = screen.getByRole("combobox");
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.click(selectTrigger);
    const option = screen.getByRole("option", { name: /Project One/i });
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(option);
    fireEvent.click(option);
    
    const tab = screen.getByRole("tab", { name: /Inbox & Acknowledgements/i });
    tab.focus();
    fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
    fireEvent.keyUp(tab, { key: "Enter", code: "Enter" });
    fireEvent.click(tab);
    
    // Inbound has ACK_PENDING -> should have Acknowledge button
    const ackButton = await screen.findByRole("button", { name: /Acknowledge/i });
    fireEvent.click(ackButton);
    
    // Draft step
    await waitFor(() => {
      expect(screen.getByText("Draft Acknowledgement")).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByRole("button", { name: /Generate Preimage/i }));
    
    // Sign step: verify preimage is shown and only signature is asked for (no private key)
    await waitFor(() => {
      expect(screen.getByText("mock_preimage")).toBeInTheDocument();
      expect(screen.getByPlaceholderText("Offline-generated signature...")).toBeInTheDocument();
      expect(screen.queryByLabelText(/Private Key/i)).not.toBeInTheDocument();
    });
  });

  it("allows system-of-record handoff for ACKNOWLEDGED_REVIEW inbound envelopes", async () => {
    renderComponent();
    
    const selectTrigger = screen.getByRole("combobox");
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.pointerDown(selectTrigger);
    fireEvent.pointerUp(selectTrigger);
    fireEvent.click(selectTrigger);
    const option = screen.getByRole("option", { name: /Project One/i });
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(option);
    fireEvent.click(option);
    
    const tab = screen.getByRole("tab", { name: /Inbox & Acknowledgements/i });
    tab.focus();
    fireEvent.keyDown(tab, { key: "Enter", code: "Enter" });
    fireEvent.keyUp(tab, { key: "Enter", code: "Enter" });
    fireEvent.click(tab);
    
    // Inbound has ACKNOWLEDGED_REVIEW -> should have Handoff button
    expect(await screen.findByRole("button", { name: /Handoff/i })).toBeInTheDocument();
  });
});
