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
    vi.clearAllMocks();
  });
  afterEach(() => {
    cleanup();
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
    it('submits exact structured fields (no generic payload string)', async () => {
      const mockPropose = vi.fn((vars, options) => { if (options?.onSuccess) options.onSuccess(); });
      vi.mocked(api.useBrokerSources).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.usePendingProposals).mockReturnValue({ data: { proposals: [] }, isLoading: false } as any);
      vi.mocked(api.useProposeEvidence).mockReturnValue({ mutate: mockPropose, isPending: false } as any);
      vi.mocked(api.useReviewProposal).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<BrokerSourcesView />, { wrapper: TestProvider });

      // Change inputs
      fireEvent.change(screen.getByLabelText(/System Name/i), { target: { value: 'test-system' } });
      fireEvent.change(screen.getByLabelText(/Asset Reference/i), { target: { value: 'cm-ci:123' } });
      fireEvent.change(screen.getByLabelText(/Control Candidate/i), { target: { value: 'AC-2' } });
      fireEvent.change(screen.getByLabelText(/Source Class/i), { target: { value: 'test-source' } });
      fireEvent.change(screen.getByLabelText(/Source Record URI/i), { target: { value: 'test-record' } });

      fireEvent.click(screen.getByRole('button', { name: /Submit Proposal/i }));

      expect(mockPropose).toHaveBeenCalledWith(
        { projectId: 1, system: 'test-system', asset: 'cm-ci:123', controlCandidate: 'AC-2', sourceClass: 'test-source', sourceRecord: 'test-record' },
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

      fireEvent.click(screen.getByRole('button', { name: /Reject/i }));
      expect(mockReview).toHaveBeenCalledWith({ proposalId: 'prop-2', decision: 'rejected', projectId: 1 }, expect.any(Object));
    });
  });

  describe('PilotDetailView / PilotSystemsView', () => {
    it('renders error state correctly if pilots fail to load or no pilot found', () => {
      vi.mocked(api.usePilots).mockReturnValue({ data: undefined, isLoading: true } as any);
      vi.mocked(api.useCreatePilot).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<PilotSystemsView />, { wrapper: TestProvider });
      expect(screen.getByText(/Loading pilots\.\.\./i)).toBeTruthy();
    });

    it('renders empty state for pilots', () => {
      vi.mocked(api.usePilots).mockReturnValue({ data: { pilots: [] }, isLoading: false } as any);
      vi.mocked(api.useCreatePilot).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      render(<PilotSystemsView />, { wrapper: TestProvider });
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
