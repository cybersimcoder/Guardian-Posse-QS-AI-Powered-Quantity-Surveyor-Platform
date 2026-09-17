import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import GuardianGovernor from '../pages/GuardianGovernor';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useGuardianPolicies } from '@/hooks/use-guardian-governor';

const { mockPolicyData, mockProposalsData } = vi.hoisted(() => {
  return {
    mockPolicyData: {
      policies: [{
        id: 1, projectId: 123, version: 1, digest: 'abc', createdAt: '2023-01-01',
        document: { allowedAgentIds: [], allowedToolActions: {}, riskByAction: {}, approvalRequired: {}, maxPayloadBytes: 1024, enabled: false },
        enabled: true
      }]
    },
    mockProposalsData: {
      proposals: [
        { id: 1, proposalId: 'prop-fail', state: 'failed', agentId: 'test-agent', toolId: 'echo.record', action: 'record' },
        { id: 2, proposalId: 'prop-inv', state: 'invalidated', agentId: 'test-agent', toolId: 'echo.record', action: 'record' },
        { id: 3, proposalId: 'prop-exec', state: 'executed', agentId: 'test-agent', toolId: 'echo.record', action: 'record' }
      ]
    }
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  // reset to active
  mockPolicyData.policies[0].enabled = true;
});

vi.mock('@/hooks/use-guardian-governor', () => ({
  useGuardianAgents: vi.fn(() => ({ data: { agents: [{ id: 1, agentId: 'test-agent', status: 'active' }] }, isLoading: false })),
  useCreateGuardianAgent: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useRevokeGuardianAgent: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useGuardianTools: vi.fn(() => ({ data: { tools: [{ id: 1, toolId: 'echo.record', actionScopes: ['record'], status: 'active' }] }, isLoading: false })),
  useCreateGuardianTool: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useRevokeGuardianTool: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useGuardianPolicies: vi.fn(() => ({ data: mockPolicyData, isLoading: false })),
  useCreateGuardianPolicy: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useActivateGuardianPolicy: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useGuardianProposals: vi.fn(() => ({ data: mockProposalsData, isLoading: false })),
  useProposeAction: vi.fn(() => ({ 
    mutateAsync: vi.fn().mockResolvedValue({ 
      proposal: { 
        proposalId: 'prop-123', 
        leaseId: 'lease-456', 
        leaseExpiresAt: new Date(Date.now() + 60000).toISOString(),
        policyDigest: 'test-digest',
        payloadHash: 'test-hash-123',
        approvalRequired: true,
        action: 'record',
        policyVersion: 1
      } 
    }), 
    isPending: false 
  })),
  useApproveAction: vi.fn(() => ({ 
    mutateAsync: vi.fn().mockResolvedValue({ 
      leaseExpiresAt: new Date(Date.now() + 120000).toISOString() 
    }), 
    isPending: false 
  })),
  useExecuteAction: vi.fn(() => ({ 
    mutateAsync: vi.fn().mockResolvedValue({ 
      executionReceiptId: 'rcpt-123', 
      executionReceiptHash: 'hash-abc', 
      result: { ok: true } 
    }), 
    isPending: false 
  })),
  useExportGuardianEvidence: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>
  );
}

describe('GuardianGovernor UI', () => {
  it('renders sign-in/access wall initially', () => {
    renderWithClient(<GuardianGovernor />);
    expect(screen.getByText('AI Governor Console')).toBeDefined();
    expect(screen.getByPlaceholderText('Project ID')).toBeDefined();
  });

  it('progresses past access wall and renders tabs', async () => {
    renderWithClient(<GuardianGovernor />);
    
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    await waitFor(() => {
      expect(screen.getByText('Guardian Posse AI Governor')).toBeDefined();
      expect(screen.getByText('Execution Runtime')).toBeDefined();
    });
  });

  it('locks payload after proposal and shows approval step', async () => {
    renderWithClient(<GuardianGovernor />);
    
    // Bypass auth
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    // Wait for the select elements to be available
    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(2); // agent and tool
    });

    const selects = screen.getAllByRole('combobox');
    // Set Agent
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    // Set Tool
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });

    const payloadTextarea = screen.getByPlaceholderText('Enter JSON or text payload...');
    fireEvent.change(payloadTextarea, { target: { value: '{"test": true}' } });

    // Click propose
    fireEvent.click(screen.getByText('Propose Execution'));

    // Wait for state transition
    await waitFor(() => {
      expect(screen.getByText('Locked for execution')).toBeDefined();
      // Ensure textarea is locked
      expect(payloadTextarea.hasAttribute('disabled')).toBe(true);
      
      // Ensure approval step is visible (test id from component)
      expect(screen.getByTestId('approval-step')).toBeDefined();
      expect(screen.getByText('Authorize Payload')).toBeDefined();
    });
  });

  it('shows evidence download with offline verify instructions', async () => {
    renderWithClient(<GuardianGovernor />);
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    await waitFor(() => {
      expect(screen.getByText('Download Evidence')).toBeDefined();
      expect(screen.getByText('Offline Verification Notice')).toBeDefined();
      // Label check
      expect(screen.getByLabelText('Offline Verification Status')).toBeDefined();
    });
  });

  it('blocks proposals when no active policy exists', async () => {
    // Override policies to only return an inactive policy
    mockPolicyData.policies[0].enabled = false;

    renderWithClient(<GuardianGovernor />);
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    await waitFor(() => {
      expect(screen.getByText('Execution Runtime')).toBeDefined();
    });

    // In runtime tab, should see disabled state
    expect(screen.getByText(/No active policy found/i)).toBeDefined();
    
    // Select agent/tool
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });
    
    // Propose button should be disabled because no active policy
    const proposeBtn = screen.getByText('Propose Execution');
    expect(proposeBtn.hasAttribute('disabled')).toBe(true);
  });

  it('displays history labels correctly for invalidated and failed states', async () => {
    renderWithClient(<GuardianGovernor />);
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    await waitFor(() => {
      expect(screen.getByText('prop-fail')).toBeDefined();
    });

    expect(screen.getByText('FAILED')).toBeDefined();
    expect(screen.getByText('INVALIDATED')).toBeDefined();
    expect(screen.getByText('EXECUTED')).toBeDefined();
  });

  it('updates lease expiry on approval and allows execution with receipt display', async () => {
    renderWithClient(<GuardianGovernor />);
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(2);
    });

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });
    fireEvent.click(screen.getByText('Propose Execution'));

    await waitFor(() => {
      expect(screen.getByText('Authorize Payload')).toBeDefined();
    });

    // Approve the payload
    fireEvent.click(screen.getByText('Authorize Payload'));

    // Should transition to execution ready state
    await waitFor(() => {
      expect(screen.getByText('Execute Authorized Action')).toBeDefined();
      expect(screen.getByText('Ready for Execution')).toBeDefined();
    });

    // Execute the action
    fireEvent.click(screen.getByText('Execute Authorized Action'));

    // Verify receipt appears
    await waitFor(() => {
      expect(screen.getByText('Execution Complete')).toBeDefined();
      expect(screen.getByText(/Receipt ID: rcpt-123/)).toBeDefined();
      expect(screen.getByText(/Hash: hash-abc/)).toBeDefined();
    });
  });

  it('disables Authorize Payload and shows expired message when lease is expired before approval', async () => {
    const { useProposeAction } = await import('@/hooks/use-guardian-governor');
    const mockPropose = vi.fn(() => ({
      mutateAsync: vi.fn().mockResolvedValue({
        proposal: {
          proposalId: 'prop-exp',
          leaseId: 'lease-exp',
          leaseExpiresAt: new Date(Date.now() - 10000).toISOString(),
          policyDigest: 'test-digest',
          payloadHash: 'test-hash-exp',
          approvalRequired: true,
          action: 'record',
          policyVersion: 1
        }
      }),
      isPending: false
    }));
    vi.mocked(useProposeAction).mockImplementation(mockPropose as any);

    renderWithClient(<GuardianGovernor />);
    fireEvent.change(screen.getByPlaceholderText('Project ID'), { target: { value: '123' } });
    fireEvent.click(screen.getByText('Access'));

    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(2);
    });

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });
    
    // Propose
    fireEvent.click(screen.getByText('Propose Execution'));

    await waitFor(() => {
      expect(screen.getByText(/Lease Expired/i)).toBeDefined();
    });

    const authorizeBtn = screen.getByText('Expired');
    expect(authorizeBtn.hasAttribute('disabled')).toBe(true);

    // Reset mock implementation to original for safety
    vi.mocked(useProposeAction).mockRestore();
  });
});
