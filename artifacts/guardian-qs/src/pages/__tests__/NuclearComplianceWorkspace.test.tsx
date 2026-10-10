import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import NuclearComplianceWorkspace from "../NuclearComplianceWorkspace";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";


vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children, disabled }: any) => (
    <select data-testid="mock-select" value={value || ""} onChange={(e) => onValueChange(e.target.value)} disabled={disabled}>
      {children}
    </select>
  ),
  SelectTrigger: ({ children }: any) => <>{children}</>,
  SelectValue: ({ placeholder }: any) => <option value="">{placeholder}</option>,
  SelectContent: ({ children }: any) => <>{children}</>,
  SelectItem: ({ value, children }: any) => <option value={value}>{children}</option>,
}));

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: any) => <div data-testid="mock-tabs">{children}</div>,
  TabsList: ({ children }: any) => <div>{children}</div>,
  TabsTrigger: ({ children, value }: any) => <button onClick={() => {}}>{children}</button>,
  TabsContent: ({ children, value }: any) => <div data-testid={"tab-" + value}>{children}</div>,
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: any) => <div>{children}</div>,
  DialogTrigger: ({ children }: any) => <div>{children}</div>,
  DialogContent: ({ children }: any) => <div role="dialog">{children}</div>,
  DialogHeader: ({ children }: any) => <div>{children}</div>,
  DialogTitle: ({ children }: any) => <div>{children}</div>,
  DialogDescription: ({ children }: any) => <div>{children}</div>,
  DialogFooter: ({ children }: any) => <div>{children}</div>,
}));

const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast })
}));

vi.mock("@/lib/authContext", () => ({
  useAuth: vi.fn(() => ({ userEmail: "test@example.com" })),
}));

const mockGetProjects = vi.fn();
const mockGetPilots = vi.fn();
const mockGetPilotStatus = vi.fn();
const mockGetFrameworks = vi.fn();
const mockGetFrameworkRequirements = vi.fn();
const mockGetBrokerSources = vi.fn();
const mockGetPilotEvidence = vi.fn();
const mockCreatePilot = { mutateAsync: vi.fn(), isPending: false };
const mockExportPilot = { mutateAsync: vi.fn(), isPending: false };
const mockCreateApplicability = { mutateAsync: vi.fn(), isPending: false };
const mockCreateVerification = { mutateAsync: vi.fn(), isPending: false };
const mockReviewVerification = { mutateAsync: vi.fn(), isPending: false };
const mockCreatePoam = { mutateAsync: vi.fn(), isPending: false };
const mockClosePoam = { mutateAsync: vi.fn(), isPending: false };

vi.mock("@/hooks/use-nuclear-compliance", () => ({
  useCmmcL2SourceCustody: () => ({ data: undefined, isLoading: false }),
  useImportCmmcL2Sources: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReverifyCmmcL2Sources: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useGetProjects: (...args: any) => mockGetProjects(...args),
  useGetPilots: (...args: any) => mockGetPilots(...args),
  useCreatePilot: () => mockCreatePilot,
  useGetPilotStatus: (...args: any) => mockGetPilotStatus(...args),
  useGetFrameworks: (...args: any) => mockGetFrameworks(...args),
  useGetFrameworkRequirements: (...args: any) => mockGetFrameworkRequirements(...args),
  useCreateApplicability: () => mockCreateApplicability,
  useCreateVerification: () => mockCreateVerification,
  useReviewVerification: () => mockReviewVerification,
  useCreatePoam: () => mockCreatePoam,
  useClosePoam: () => mockClosePoam,
  useExportPilot: () => mockExportPilot,
  useGetBrokerSources: (...args: any) => mockGetBrokerSources(...args),
  useGetPilotEvidence: (...args: any) => mockGetPilotEvidence(...args),
}));

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
      
    </QueryClientProvider>
  );
};

describe("NuclearComplianceWorkspace", () => {
  afterEach(() => { queryClient.clear(); });
  beforeEach(() => {
    mockToast.mockClear();
    vi.clearAllMocks();
    
    mockGetProjects.mockReturnValue({ data: [{ id: 1, name: "Project Alpha" }], isLoading: false });
    mockGetPilots.mockReturnValue({ data: { pilots: [{ id: 101, systemName: "Test Pilot Boundary" }] }, isLoading: false });
    mockGetPilotStatus.mockReturnValue({ 
      data: { 
        pilot: { id: 101, systemName: "Test Pilot Boundary" },
        requirements: [
          {
            requirement: { id: 1, controlKey: "AC-1", title: "Access Control" },
            applicability: { id: 1, decision: "APPLICABLE", pilotSystemId: 101 },
            status: "missing",
            rationale: "Requires enforcement",
            poam: { id: 99, status: "OPEN", description: "Fix this", ownerActorId: "admin", dueDate: "2026-01-01" }
          }
        ] 
      }, 
      isLoading: false 
    });
    mockGetFrameworks.mockReturnValue({ data: { frameworks: [] }, isLoading: false });
    mockGetFrameworkRequirements.mockReturnValue({ data: { requirements: [] }, isLoading: false });
    mockGetBrokerSources.mockReturnValue({ 
      data: { 
        priority: ["cmmc-collector"], 
        unsupported: [{ sourceClass: "calculator", diagnostic: "not_implemented_direct_tools_first" }] 
      }, 
      isLoading: false 
    });
    mockGetPilotEvidence.mockReturnValue({ data: { evidence: [{ id: 42, sourceSystem: "cmmc-collector", externalReference: "doc-123", sha256: "abcd", signature: "sig123", signatureAlgorithm: "ed25519", observedAt: "2025-01-01T00:00:00Z", lastReverifiedAt: "2025-01-02T00:00:00Z", sourceVerificationStatus: "VERIFIED", revokedAt: null }] }, isLoading: false });
  });

  it("handles the export action", async () => {
    mockExportPilot.mutateAsync.mockResolvedValue({ manifestSha256: "abc12345", manifest: { pilotId: 101 } });
    
    global.URL.createObjectURL = vi.fn(() => "blob:test-url");
    const mockClick = vi.fn();
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = mockClick;

    renderWithProviders(<NuclearComplianceWorkspace />);
    
    const selects = screen.getAllByTestId("mock-select");
    fireEvent.change(selects[0], { target: { value: "1" } });
    fireEvent.change(selects[1], { target: { value: "101" } });
    
    const exportBtn = await screen.findByText(/Export Ledger Snapshot/i);
    fireEvent.click(exportBtn);
    
    expect(mockExportPilot.mutateAsync).toHaveBeenCalledWith(101);
    
    await waitFor(() => expect(global.URL.createObjectURL).toHaveBeenCalled());
    expect(mockClick).toHaveBeenCalled();
    HTMLAnchorElement.prototype.click = originalClick;
  });

  it("VerifyDialog prevents PASS without evidence and submits with evidenceReferenceId", async () => {
    mockGetPilotStatus.mockReturnValue({ 
      data: { 
        pilot: { id: 101, systemName: "Test Pilot Boundary" },
        requirements: [
          {
            requirement: { id: 1, controlKey: "AC-1", title: "Access Control" },
            applicability: { id: 1, decision: "APPLICABLE", pilotSystemId: 101 },
            status: "missing",
            rationale: "Requires enforcement",
            poam: null
          }
        ] 
      }, 
      isLoading: false 
    });

    renderWithProviders(<NuclearComplianceWorkspace />);
    
    const selects = screen.getAllByTestId("mock-select");
    fireEvent.change(selects[0], { target: { value: "1" } });
    fireEvent.change(selects[1], { target: { value: "101" } });
    
    expect(await screen.findByText(/Pilot Control: Test Pilot Boundary/i)).toBeInTheDocument();
    
    const verifyBtn = await screen.findByText("Log Verification");
    fireEvent.click(verifyBtn);
    
    expect(await screen.findByText(/Passing states require evidence binding/i)).toBeInTheDocument();
    
    const allSelects = screen.getAllByTestId("mock-select");
    const evidenceSelect = allSelects.find(s => s.innerHTML.includes("doc-123"));
    expect(evidenceSelect).toBeInTheDocument();
    
    const submitBtn = screen.getByRole("button", { name: "Submit Verification" });
    const findingsInput = screen.getByPlaceholderText("Detailed findings...");
    fireEvent.change(findingsInput, { target: { value: "All good" } });
    
    fireEvent.submit(submitBtn.closest('form')!);
    
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringMatching(/Passing verifications must be bound to a canonical evidence reference/i) }));
    
    fireEvent.change(evidenceSelect!, { target: { value: "42" } });
    
    fireEvent.click(submitBtn);
    
    expect(mockCreateVerification.mutateAsync).toHaveBeenCalledWith({
      applicabilityId: 1,
      data: {
        outcome: "PASS",
        findings: "All good",
        evidenceReferenceId: 42
      }
    });
  });

  it("ReviewDialog shows bound evidence provenance", async () => {
    mockGetPilotStatus.mockReturnValue({ 
      data: { 
        pilot: { id: 101, systemName: "Test Pilot Boundary" },
        requirements: [
          {
            requirement: { id: 1, controlKey: "AC-1", title: "Access Control" },
            applicability: { id: 1, decision: "APPLICABLE", pilotSystemId: 101 },
            status: "missing",
            rationale: "Requires enforcement",
            verification: { id: 10, outcome: "PASS", verifierActorId: "other@example.com" },
            implementations: [{ ownerActorId: "other@example.com" }],
            evidence: {
              sourceSystem: "cmmc-collector",
              externalReference: "doc-999",
              sha256: "cafe123",
              signature: "testsig",
              signatureAlgorithm: "rsa",
              observedAt: "2025-02-01T00:00:00Z",
              lastReverifiedAt: null,
              sourceVerificationStatus: "VERIFIED",
              revokedAt: null
            },
            poam: null
          }
        ] 
      }, 
      isLoading: false 
    });

    renderWithProviders(<NuclearComplianceWorkspace />);
    
    const selects = screen.getAllByTestId("mock-select");
    fireEvent.change(selects[0], { target: { value: "1" } });
    fireEvent.change(selects[1], { target: { value: "101" } });
    
    expect(await screen.findByText(/Pending Verification:/i)).toBeInTheDocument();
    
    const reviewBtn = screen.getByRole("button", { name: /Independent Review/i });
    expect(reviewBtn).not.toBeDisabled();
    fireEvent.click(reviewBtn);
    
    expect(await screen.findByText(/Bound Evidence Provenance/i)).toBeInTheDocument();
    expect(screen.getByText(/Source: cmmc-collector/i)).toBeInTheDocument();
    expect(screen.getByText(/Record: doc-999/i)).toBeInTheDocument();
    expect(screen.getByText(/Hash: cafe123/i)).toBeInTheDocument();
    expect(screen.getByText(/Signature: testsig... \(rsa\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Observed: .*2025/i)).toBeInTheDocument();
    expect(screen.getByText(/Reverified: N\/A/i)).toBeInTheDocument();
  });
});
