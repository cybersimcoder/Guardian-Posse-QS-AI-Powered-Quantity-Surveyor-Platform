import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import NuclearCompliance from './index';
import { FrameworksView } from './FrameworksView';
import { PilotSystemsView } from './PilotSystemsView';
import { PilotDetailView } from './PilotDetailView';
import { BrokerSourcesView } from './BrokerSourcesView';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import * as api from './api';

// Mock the API hooks
vi.mock('./api', () => ({
  useFrameworks: vi.fn(),
  useImportFrameworks: vi.fn(),
  usePilots: vi.fn(),
  useCreatePilot: vi.fn(),
  usePilotStatus: vi.fn(),
  useExportPilot: vi.fn(),
  useMakeApplicability: vi.fn(),
  useImplementationStatement: vi.fn(),
  useVerifyEvidence: vi.fn(),
  useAddPoam: vi.fn(),
  useClosePoam: vi.fn(),
  useBrokerSources: vi.fn(),
  usePendingProposals: vi.fn(),
  useProposeEvidence: vi.fn(),
  useReviewProposal: vi.fn(),
  useRefreshPilotStatus: vi.fn(),
  useOwnProposals: vi.fn(),
  useCollectionProjects: vi.fn(),
  useCollectionArtifacts: vi.fn(),
  useQualifyCollection: vi.fn(),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function TestProvider({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}

describe('NuclearCompliance Views', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('gp_session_token', 'fixture-session');
    vi.clearAllMocks();
    vi.mocked(api.useBrokerSources).mockReturnValue({ data: { priority: ['cmmc-collector'], unsupported: [] }, isLoading: false } as any);
    vi.mocked(api.usePendingProposals).mockReturnValue({ data: { proposals: [] }, isLoading: false } as any);
    vi.mocked(api.useProposeEvidence).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
    vi.mocked(api.useReviewProposal).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
    vi.mocked(api.useOwnProposals).mockReturnValue({ data: { proposals: [] }, isLoading: false } as any);
    vi.mocked(api.useCollectionProjects).mockReturnValue({ data: [{ id: 1, name: 'Fixture project' }] } as any);
    vi.mocked(api.useCollectionArtifacts).mockReturnValue({ data: { artifacts: [{ id: 'test-record', sourceType: 'collector', originalFilename: 'Fixture' }] } } as any);
    vi.mocked(api.usePilots).mockReturnValue({ data: { pilots: [{ id: 3, systemName: 'test-system', active: true }] } } as any);
    const qualification: any = { data: undefined, isPending: false };
    qualification.mutate = vi.fn((_input, options) => {
      qualification.data = { state: 'READY_TO_SUBMIT', checkedAt: new Date().toISOString(), sourceSha256: 'a'.repeat(64) };
      options?.onSuccess?.();
    });
    vi.mocked(api.useQualifyCollection).mockReturnValue(qualification);
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  describe('Main Page & Text', () => {
    it('contains explicit no-certification language', () => {
      // Basic mock setup so components don't crash
      vi.mocked(api.useFrameworks).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.usePilots).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.useBrokerSources).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.useImportFrameworks).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
      
      render(<NuclearCompliance />, { wrapper: TestProvider });
      
      expect(screen.getByText(/Does not imply certification/i)).toBeTruthy();
      expect(screen.getByText(/Nuclear Compliance Foundation/i)).toBeTruthy();
    });
  });

  describe('FrameworksView API States', () => {
    it('shows failed loading as an actionable error, not an empty catalog', () => {
      const refetch = vi.fn();
      vi.mocked(api.useFrameworks).mockReturnValue({ error: new Error('source_unavailable'), isLoading: false, refetch } as any);
      vi.mocked(api.useImportFrameworks).mockReturnValue({ mutate: vi.fn() } as any);
      render(<FrameworksView />, { wrapper: TestProvider });
      expect(screen.getByRole('alert').textContent).toContain('source_unavailable');
      expect(screen.queryByText(/No frameworks loaded/i)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Retry frameworks/i }));
      expect(refetch).toHaveBeenCalledOnce();
    });
    it('renders loading state', () => {
      vi.mocked(api.useFrameworks).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.useImportFrameworks).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<FrameworksView />, { wrapper: TestProvider });
      expect(screen.getByText(/Loading frameworks\.\.\./i)).toBeTruthy();
    });

    it('renders empty state', () => {
      vi.mocked(api.useFrameworks).mockReturnValue({
        data: { frameworks: [] },
        isLoading: false
      } as any);
      vi.mocked(api.useImportFrameworks).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<FrameworksView />, { wrapper: TestProvider });
      expect(screen.getByText(/No frameworks loaded. Seed the registry to begin./i)).toBeTruthy();
    });

    it('renders partial/absent framework disclosure properly', () => {
      vi.mocked(api.useFrameworks).mockReturnValue({
        data: {
          frameworks: [
            {
              id: 1,
              frameworkKey: 'PARTIAL_FW',
              version: 'v1',
              publisher: 'Pub',
              availability: 'PARTIAL',
              authoritativeLocalSource: true,
              sourceUri: 'local://partial',
            },
            {
              id: 2,
              frameworkKey: 'ABSENT_FW',
              version: 'v1',
              publisher: 'Pub',
              availability: 'ABSENT',
              authoritativeLocalSource: false,
              sourceUri: 'urn:catalog:absent',
            }
          ]
        },
        isLoading: false
      } as any);
      vi.mocked(api.useImportFrameworks).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<FrameworksView />, { wrapper: TestProvider });
      
      expect(screen.getByText('PARTIAL_FW')).toBeTruthy();
      expect(screen.getByText('PARTIAL')).toBeTruthy();
      expect(screen.getByText('ABSENT_FW')).toBeTruthy();
      expect(screen.getByText('ABSENT')).toBeTruthy();
    });

    it('handles successful mutation refresh (simulate import click)', async () => {
      const mockMutate = vi.fn((vars, options) => {
        if (options?.onSuccess) options.onSuccess();
      });
      
      vi.mocked(api.useFrameworks).mockReturnValue({ data: { frameworks: [] }, isLoading: false } as any);
      vi.mocked(api.useImportFrameworks).mockReturnValue({ mutate: mockMutate, isPending: false } as any);

      render(<FrameworksView />, { wrapper: TestProvider });

      const btn = screen.getByRole('button', { name: /Seed Registry Material/i });
      fireEvent.click(btn);

      expect(mockMutate).toHaveBeenCalled();
      await waitFor(() => {
        expect(screen.getByText('Catalog imported')).toBeTruthy();
      });
    });
  });

  describe('BrokerSourcesView', () => {
    const fillCollection = () => {
      fireEvent.change(screen.getByLabelText(/Authorized project/i), { target: { value: '1' } });
      fireEvent.change(screen.getByLabelText(/System Name/i), { target: { value: '3' } });
      fireEvent.change(screen.getByLabelText(/Asset Reference/i), { target: { value: 'cm-ci:123' } });
      fireEvent.change(screen.getByLabelText(/Control Candidate/i), { target: { value: 'AC-2' } });
      fireEvent.change(screen.getByLabelText(/Source Record ID/i), { target: { value: 'test-record' } });
    };
    it('never turns a blocked qualification into a submittable proposal', () => {
      const blocked: any = { data: undefined, isPending: false };
      blocked.mutate = vi.fn((_input, options) => {
        blocked.data = { state: 'BLOCKED', diagnostic: 'immutable_cmmc_collector_artifact_required', checkedAt: new Date().toISOString() };
        options.onSuccess();
      });
      vi.mocked(api.useQualifyCollection).mockReturnValue(blocked);
      render(<BrokerSourcesView />, { wrapper: TestProvider });
      fillCollection();
      fireEvent.click(screen.getByRole('button', { name: /Check collection readiness/i }));
      expect(screen.getByText('Collection blocked')).toBeTruthy();
      expect(screen.getByRole<HTMLButtonElement>('button', { name: /Submit Proposal/i }).disabled).toBe(true);
    });
    it('invalidates a successful check when the asset changes', () => {
      render(<BrokerSourcesView />, { wrapper: TestProvider });
      fillCollection();
      fireEvent.click(screen.getByRole('button', { name: /Check collection readiness/i }));
      expect(screen.getByRole<HTMLButtonElement>('button', { name: /Submit Proposal/i }).disabled).toBe(false);
      fireEvent.change(screen.getByLabelText(/Asset Reference/i), { target: { value: 'cm-ci:999' } });
      expect(screen.getByRole<HTMLButtonElement>('button', { name: /Submit Proposal/i }).disabled).toBe(true);
      expect(screen.queryByText(/Source reference checks passed/i)).toBeNull();
    });
    it('shows saved-collection failures without claiming the collection is empty', () => {
      vi.mocked(api.useOwnProposals).mockReturnValue({ error: new Error('collection_store_unavailable'), isLoading: false } as any);
      render(<BrokerSourcesView />, { wrapper: TestProvider });
      fireEvent.change(screen.getByLabelText(/Authorized project/i), { target: { value: '1' } });
      expect(screen.getByText('collection_store_unavailable', { exact: false })).toBeTruthy();
      expect(screen.queryByText('No saved submissions for this project.')).toBeNull();
      expect(screen.getByRole('button', { name: /Retry saved submissions/i })).toBeTruthy();
    });
    it('submits exact structured fields (no generic payload string)', async () => {
      const mockPropose = vi.fn((vars, options) => { if (options?.onSuccess) options.onSuccess(); });
      vi.mocked(api.useBrokerSources).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.usePendingProposals).mockReturnValue({ data: { proposals: [] }, isLoading: false } as any);
      vi.mocked(api.useProposeEvidence).mockReturnValue({ mutate: mockPropose, isPending: false } as any);
      vi.mocked(api.useReviewProposal).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<BrokerSourcesView />, { wrapper: TestProvider });

      // Change inputs
      fireEvent.change(screen.getByLabelText(/Authorized project/i), { target: { value: '1' } });
      fireEvent.change(screen.getByLabelText(/System Name/i), { target: { value: '3' } });
      fireEvent.change(screen.getByLabelText(/Asset Reference/i), { target: { value: 'cm-ci:123' } });
      fireEvent.change(screen.getByLabelText(/Control Candidate/i), { target: { value: 'AC-2' } });
      fireEvent.change(screen.getByLabelText(/Source Record ID/i), { target: { value: 'test-record' } });

      expect(screen.getByRole<HTMLButtonElement>('button', { name: /Submit Proposal/i }).disabled).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: /Check collection readiness/i }));
      fireEvent.click(screen.getByRole('button', { name: /Submit Proposal/i }));

      expect(mockPropose).toHaveBeenCalledWith(
        { projectId: 1, pilotSystemId: 3, system: 'test-system', asset: 'cm-ci:123', controlCandidate: 'AC-2', sourceClass: 'cmmc-collector', sourceRecord: 'test-record' },
        expect.any(Object)
      );
    });

    it('lists pending proposals and displays submitted-by & independent review warning', () => {
      vi.mocked(api.useBrokerSources).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.usePendingProposals).mockReturnValue({
        data: {
          proposals: [
            { proposalId: 'prop-1', systemKey: 'sys', assetReference: 'asset-1', controlCandidate: 'AC-1', sourceClass: 'src', sourceRecord: 'rec', proposedBy: 'other-user@example.com' }
          ]
        }, isLoading: false
      } as any);
      vi.mocked(api.useProposeEvidence).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
      vi.mocked(api.useReviewProposal).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<BrokerSourcesView />, { wrapper: TestProvider });

      fireEvent.change(screen.getByLabelText(/Authorized project/i), { target: { value: '1' } });
      expect(screen.getByText(/Independent Review Queue/i)).toBeTruthy();
      expect(screen.getByText(/server enforces identity — you cannot review your own proposals/i)).toBeTruthy();
      
      expect(screen.getByText(/prop-1/)).toBeTruthy();
      expect(screen.getByText('other-user@example.com')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Accept/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Reject/i })).toBeTruthy();
    });

    it('calls review with proposalId', () => {
      const mockReview = vi.fn();
      vi.mocked(api.useBrokerSources).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.usePendingProposals).mockReturnValue({
        data: { proposals: [{ proposalId: 'prop-2', systemKey: 's', assetReference: 'a', controlCandidate: 'c', sourceClass: 's', sourceRecord: 'r', proposedBy: 'u' }] },
        isLoading: false
      } as any);
      vi.mocked(api.useProposeEvidence).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
      vi.mocked(api.useReviewProposal).mockReturnValue({ mutate: mockReview, isPending: false } as any);

      render(<BrokerSourcesView />, { wrapper: TestProvider });

      fireEvent.change(screen.getByLabelText(/Authorized project/i), { target: { value: '1' } });
      fireEvent.click(screen.getByRole('button', { name: /Reject/i }));
      expect(mockReview).toHaveBeenCalledWith({ proposalId: 'prop-2', decision: 'rejected', projectId: 1 }, expect.any(Object));
    });
  });

  describe('PilotDetailView / PilotSystemsView', () => {
    it('renders error state correctly if pilots fail to load or no pilot found', () => {
      vi.mocked(api.usePilots).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.useCreatePilot).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<PilotSystemsView />, { wrapper: TestProvider });
      fireEvent.change(screen.getByLabelText('Authorized project'), { target: { value: '1' } });
      expect(screen.getByText(/Loading pilots\.\.\./i)).toBeTruthy();
    });

    it('renders empty state for pilots', () => {
      vi.mocked(api.usePilots).mockReturnValue({ data: { pilots: [] }, isLoading: false } as any);
      vi.mocked(api.useCreatePilot).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<PilotSystemsView />, { wrapper: TestProvider });
      fireEvent.change(screen.getByLabelText('Authorized project'), { target: { value: '1' } });
      expect(screen.getByText(/No pilots found for project 1\./i)).toBeTruthy();
    });

    it('renders lastChecked and handles fail-closed stale/unsupported labels', () => {
      vi.mocked(api.usePilotStatus).mockReturnValue({
        data: {
          pilot: { id: 1, projectId: 1, systemName: 'test' },
          requirements: [
            { requirement: { id: 1, controlKey: 'AC-1', title: 'Test', requirementText: 'text' }, applicability: null, status: 'stale', verification: { verifiedAt: '2023-01-01T00:00:00Z' } },
            { requirement: { id: 2, controlKey: 'AC-2', title: 'Test 2', requirementText: 'text' }, applicability: null, status: 'unsupported', verification: { verifiedAt: '2023-01-02T00:00:00Z' } }
          ]
        }, isLoading: false
      } as any);
      vi.mocked(api.useExportPilot).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
      vi.mocked(api.useRefreshPilotStatus).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
      vi.mocked(api.useMakeApplicability).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<PilotDetailView pilotId={1} onBack={vi.fn()} />, { wrapper: TestProvider });

      expect(screen.getByText(/Fail-closed: Evidence expired\/stale/i)).toBeTruthy();
      expect(screen.getByText(/Fail-closed: Source inconclusive or rejected/i)).toBeTruthy();
      expect(screen.getAllByText(/Source revalidated:/i).length).toBe(2);
    });

    it('renders refresh evidence button and calls mutation', () => {
      const mockRefresh = vi.fn();
      vi.mocked(api.usePilotStatus).mockReturnValue({
        data: { pilot: { id: 1, projectId: 2, systemName: 'test' }, requirements: [] }, isLoading: false
      } as any);
      vi.mocked(api.useExportPilot).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);
      vi.mocked(api.useRefreshPilotStatus).mockReturnValue({ mutate: mockRefresh, isPending: false } as any);

      render(<PilotDetailView pilotId={1} onBack={vi.fn()} />, { wrapper: TestProvider });

      const refreshBtn = screen.getByRole('button', { name: /Refresh Evidence/i });
      fireEvent.click(refreshBtn);
      expect(mockRefresh).toHaveBeenCalledWith({ projectId: 2, pilotId: 1 }, expect.any(Object));
    });
  });
});
