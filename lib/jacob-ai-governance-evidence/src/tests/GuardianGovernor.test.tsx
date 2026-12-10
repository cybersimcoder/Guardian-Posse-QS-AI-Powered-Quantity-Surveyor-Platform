import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import GuardianGovernor from '../pages/GuardianGovernor';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useExecuteAction, useGuardianPolicies, useCreateGuardianPolicy } from '@/hooks/use-guardian-governor';

const { mockPolicyData, mockProposalsData, mockExecuteAsync, mockToolData, mockAuthUser } = vi.hoisted(() => {
  return {
    mockPolicyData: {
      policies: [{
        id: 1, projectId: 123, version: 1, digest: 'test-digest', createdAt: '2023-01-01',
        document: { allowedAgentIds: ['test-agent'], allowedToolActions: { 'echo.record': ['record'] }, riskByAction: { record: 'medium' }, approvalRequired: { record: true }, maxPayloadBytes: 1048576 },
        enabled: true
      }]
    },
    mockExecuteAsync: vi.fn().mockResolvedValue({
      executionReceiptId: 'rcpt-123',
      executionReceiptHash: 'hash-abc',
      result: { ok: true }
    }),
    mockToolData: {
      tools: [{ id: 1, toolId: 'echo.record', actionScopes: ['record'], status: 'active' }]
    },
    mockAuthUser: { user: { id: 'test-user' } },
    mockProposalsData: {
      proposals: [
        { id: 1, proposalId: 'prop-fail', state: 'failed', agentId: 'test-agent', toolId: 'echo.record', action: 'record' },
        { id: 2, proposalId: 'prop-inv', state: 'invalidated', agentId: 'test-agent', toolId: 'echo.record', action: 'record' },
        { id: 3, proposalId: 'prop-exec', state: 'executed', agentId: 'test-agent', toolId: 'echo.record', action: 'record' },
        {
          id: 4, projectId: 123, proposalId: 'prop-123', agentId: 'test-agent', toolId: 'echo.record', action: 'record',
          payload: { test: true }, payloadHash: 'test-hash-123', policyDigest: 'test-digest', policyVersion: 1,
          approvalRequired: true, approvalGranted: false, leaseId: 'lease-456',
          leaseExpiresAt: new Date(Date.now() + 60000).toISOString(), state: 'pending', createdAt: '2023-01-01'
        }
      ]
    }
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
  // reset to active
  mockPolicyData.policies[0].enabled = true;
  const pendingProposal = mockProposalsData.proposals.find(proposal => proposal.proposalId === 'prop-123')!;
  pendingProposal.approvalGranted = false;
  pendingProposal.leaseId = 'lease-456';
  pendingProposal.leaseExpiresAt = new Date(Date.now() + 60000).toISOString();
  mockToolData.tools[0].actionScopes = ['record'];
  mockPolicyData.policies[0].document.allowedToolActions['echo.record'] = ['record'];
  mockAuthUser.user = { id: 'test-user' };
});

vi.mock('@/lib/governanceContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/governanceContext')>();
  return {
    ...actual,
    useGovernanceContext: vi.fn(() => ({
      data: mockGovCtx, isLoading: false, isError: false, refetch: vi.fn(), scope: mockAuthUser.user?.id ?? 'anonymous',
    })),
  };
});

const mockGovCtx = {
  projects: [{ id: 123, name: 'Test Project' }, { id: 456, name: 'Other Project' }],
  approvers: [{ email: 'me@gp.test', label: 'Me Self' }, { email: 'other@gp.test', label: 'Other Admin' }],
  actorEmail: 'me@gp.test', canApprove: true, templateSet: 'gp-existing-v1',
};

const workCombos = () => screen.getAllByRole('combobox').filter(el => !['select-governance-project', 'select-approver'].includes(el.getAttribute('data-testid') ?? ''));

vi.mock('@clerk/react', () => ({
  useUser: vi.fn(() => ({ user: mockAuthUser.user, isLoaded: true }))
}));

vi.mock('@/hooks/use-guardian-governor', () => ({
  useGuardianAgents: vi.fn(() => ({ data: { agents: [{ id: 1, agentId: 'test-agent', status: 'active' }] }, isLoading: false })),
  useCreateGuardianAgent: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useRevokeGuardianAgent: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useGuardianTools: vi.fn(() => ({ data: mockToolData, isLoading: false })),
  useCreateGuardianTool: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useRevokeGuardianTool: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useGuardianPolicies: vi.fn(() => ({ data: mockPolicyData, isLoading: false })),
  useCreateGuardianPolicy: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useActivateGuardianPolicy: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useGuardianProposals: vi.fn(() => ({ data: mockProposalsData, isLoading: false })),
  useProposeAction: vi.fn(() => ({ 
    mutateAsync: vi.fn().mockResolvedValue({ 
      proposal: { 
        id: 4,
        projectId: 123,
        proposalId: 'prop-123', 
        agentId: 'test-agent',
        toolId: 'echo.record',
        payload: { test: true },
        state: 'pending',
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
  useExecuteAction: vi.fn(() => ({ mutateAsync: mockExecuteAsync, isPending: false })),
  useExportGuardianEvidence: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return {
    ...render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>
    ),
    queryClient
  };
}

describe('GuardianGovernor UI', () => {
  it('replaces project-specific manual drafts when switching authorized projects', async () => {
    renderWithClient(<GuardianGovernor />);
    await waitFor(() => expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value).toContain('Test Project'));
    fireEvent.change(screen.getByLabelText('Payload Data'), { target: { value: '{"private":"project-one-manual-input"}' } });
    fireEvent.change(screen.getByTestId('select-governance-project'), { target: { value: '456' } });
    await waitFor(() => expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value).toContain('Other Project'));
    expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value).not.toContain('project-one-manual-input');
  });

  it('does not retain manual payload text after authenticated identity changes', async () => {
    const original = mockAuthUser.user;
    try {
      const { rerender, queryClient } = renderWithClient(<GuardianGovernor />);
      await waitFor(() => expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value).toContain('projectInputs'));
      fireEvent.change(screen.getByLabelText('Payload Data'), { target: { value: '{"private":"actor-one-manual-input"}' } });
      mockAuthUser.user = { id: 'another-payload-actor' };
      rerender(<QueryClientProvider client={queryClient}><GuardianGovernor /></QueryClientProvider>);
      expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value).not.toContain('actor-one-manual-input');
    } finally { mockAuthUser.user = original; }
  });

  it('blocks oversized drafts without truncating project inputs', async () => {
    const original = mockPolicyData.policies[0].document.maxPayloadBytes;
    try {
      mockPolicyData.policies[0].document.maxPayloadBytes = 16;
      renderWithClient(<GuardianGovernor />);
      const selects = workCombos();
      fireEvent.change(selects[0], { target: { value: 'test-agent' } });
      fireEvent.change(selects[1], { target: { value: 'echo.record' } });
      await waitFor(() => expect(screen.getByText(/Payload exceeds the active policy limit/)).toBeDefined());
      expect((screen.getByRole('button', { name: 'Propose Execution' }) as HTMLButtonElement).disabled).toBe(true);
      expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value).toContain('humanReviewChecklist');
    } finally { mockPolicyData.policies[0].document.maxPayloadBytes = original; }
  });

  it('defaults to the first authorized project by name and ID, without raw ID entry', () => {
    renderWithClient(<GuardianGovernor />);
    expect(screen.queryByPlaceholderText('Project ID')).toBeNull();
    expect(screen.getByTestId('text-governance-project').textContent).toMatch(/Test Project\s*#123/);
    expect(screen.getByRole('option', { name: 'Other Project · #456' })).toBeDefined();
  });

  it('progresses past access wall and renders tabs', async () => {
    renderWithClient(<GuardianGovernor />);

    await waitFor(() => {
      expect(screen.getByText('Guardian Posse AI Governor')).toBeDefined();
      expect(screen.getByText('Execution Runtime')).toBeDefined();
    });
  });

  it('locks payload after proposal and shows approval step', async () => {
    renderWithClient(<GuardianGovernor />);
    
    // Bypass auth

    // Wait for the select elements to be available
    await waitFor(() => {
      expect(workCombos()).toHaveLength(2); // agent and tool
    });

    const selects = workCombos();
    // Set Agent
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    // Set Tool
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });

    const payloadTextarea = screen.getByLabelText('Payload Data');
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

    await waitFor(() => {
      expect(screen.getByText('Execution Runtime')).toBeDefined();
    });

    // In runtime tab, should see disabled state
    expect(screen.getByText(/No active policy found/i)).toBeDefined();
    
    // Select agent/tool
    const selects = workCombos();
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });
    
    // Propose button should be disabled because no active policy
    const proposeBtn = screen.getByText('Propose Execution');
    expect(proposeBtn.hasAttribute('disabled')).toBe(true);
  });

  it('displays history labels correctly for invalidated and failed states', async () => {
    renderWithClient(<GuardianGovernor />);

    await waitFor(() => {
      expect(screen.getByText('prop-fail')).toBeDefined();
    });

    expect(screen.getByText('FAILED')).toBeDefined();
    expect(screen.getByText('INVALIDATED')).toBeDefined();
    expect(screen.getByText('EXECUTED')).toBeDefined();
  });

  it('allows terminal history inspection without offering execution', async () => {
    renderWithClient(<GuardianGovernor />);

    await waitFor(() => expect(screen.getAllByText('Inspect').length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByText('Inspect')[0]);

    expect(screen.getByText(/Proposal is terminal/i)).toBeDefined();
    expect(screen.queryByText('Execute Authorized Action')).toBeNull();
  });

  it('resumes pending proposals from server history with their stored payload metadata', async () => {
    renderWithClient(<GuardianGovernor />);

    await waitFor(() => expect(screen.getByText('Resume')).toBeDefined());
    fireEvent.click(screen.getByText('Resume'));

    expect(screen.getAllByText('prop-123').length).toBeGreaterThan(0);
    expect(screen.getByText('test-hash-123')).toBeDefined();
    expect(screen.getByText('Authorize Payload')).toBeDefined();
  });

  it('accepts tool scopes qualified by the exact tool and action', async () => {
    mockToolData.tools[0].actionScopes = ['echo.record:record'];
    mockPolicyData.policies[0].document.allowedToolActions['echo.record'] = ['record'];

    renderWithClient(<GuardianGovernor />);
    await waitFor(() => expect(screen.getByText('Resume')).toBeDefined());
    fireEvent.click(screen.getByText('Resume'));

    expect(screen.getByText('Authorize Payload')).toBeDefined();
    expect(screen.queryByText(/no longer matches this proposal/i)).toBeNull();
  });

  it('clears proposal flow state when switching projects', async () => {
    renderWithClient(<GuardianGovernor />);
    await waitFor(() => expect(screen.getByText('Resume')).toBeDefined());
    fireEvent.click(screen.getByText('Resume'));
    expect(screen.getByText('Locked for execution')).toBeDefined();
    expect(screen.getByText(/does not revoke server authority/i)).toBeDefined();
    expect(screen.getByText('Clear Selection & Start Over')).toBeDefined();
    fireEvent.change(screen.getByTestId('select-governance-project'), { target: { value: '456' } });

    await waitFor(() => expect(screen.getByText('Awaiting action proposal...')).toBeDefined());
    expect(screen.queryByText('Locked for execution')).toBeNull();
  });

  it('clears the active selection immediately when authenticated identity changes', async () => {
    const { rerender, queryClient } = renderWithClient(<GuardianGovernor />);
    await waitFor(() => expect(screen.getByText('Resume')).toBeDefined());
    fireEvent.click(screen.getByText('Resume'));
    expect(screen.getByText('Locked for execution')).toBeDefined();

    mockAuthUser.user = { id: 'another-user' };
    rerender(<QueryClientProvider client={queryClient}><GuardianGovernor /></QueryClientProvider>);

    await waitFor(() => expect(screen.getByText('Awaiting action proposal...')).toBeDefined());
    expect(screen.queryByText('Locked for execution')).toBeNull();
  });

  it('blocks execution when the matching active policy changes', async () => {
    const { rerender, queryClient } = renderWithClient(<GuardianGovernor />);
    await waitFor(() => expect(screen.getByText('Resume')).toBeDefined());
    fireEvent.click(screen.getByText('Resume'));
    mockProposalsData.proposals.find(proposal => proposal.proposalId === 'prop-123')!.approvalGranted = true;
    mockPolicyData.policies[0].enabled = false;

    rerender(<QueryClientProvider client={queryClient}><GuardianGovernor /></QueryClientProvider>);

    const execute = await screen.findByText('Scope or Policy Changed');
    expect(execute.hasAttribute('disabled')).toBe(true);
  });

  it('refreshes approval and same-state renewed lease before execution', async () => {
    const { rerender, queryClient } = renderWithClient(<GuardianGovernor />);

    await waitFor(() => {
      expect(workCombos()).toHaveLength(2);
    });

    const selects = workCombos();
    fireEvent.change(selects[0], { target: { value: 'test-agent' } });
    fireEvent.change(selects[1], { target: { value: 'echo.record' } });
    fireEvent.click(screen.getByText('Propose Execution'));

    await waitFor(() => {
      expect(screen.getByText('Authorize Payload')).toBeDefined();
    });

    // Approve the payload
    fireEvent.click(screen.getByText('Authorize Payload'));

    // A successful mutation alone does not grant approval in the UI; wait for the server-backed list.
    await waitFor(() => expect(screen.getByTestId('approval-step')).toBeDefined());
    const renewedExpiry = new Date(Date.now() + 120000).toISOString();
    const approvedProposal = mockProposalsData.proposals.find(proposal => proposal.proposalId === 'prop-123')!;
    approvedProposal.approvalGranted = true;
    approvedProposal.leaseId = 'lease-renewed';
    approvedProposal.leaseExpiresAt = renewedExpiry;
    rerender(<QueryClientProvider client={queryClient}><GuardianGovernor /></QueryClientProvider>);

    // Should transition to execution ready state
    await waitFor(() => {
      expect(screen.getByText('Execute Authorized Action')).toBeDefined();
      expect(screen.getByText('Ready to Submit')).toBeDefined();
      expect(screen.getByText('lease-renewed')).toBeDefined();
      expect(screen.getByText(new Date(renewedExpiry).toLocaleTimeString())).toBeDefined();
    });

    // Execute the action
    fireEvent.click(screen.getByText('Execute Authorized Action'));

    // Verify receipt appears
    await waitFor(() => {
      expect(screen.getByText('Execution Endpoint Response')).toBeDefined();
      expect(screen.getByText(/Receipt ID: rcpt-123/)).toBeDefined();
      expect(screen.getByText(/Hash: hash-abc/)).toBeDefined();
    });
    expect(mockExecuteAsync).toHaveBeenCalledWith({
      projectId: 123,
      proposalId: 'prop-123',
      leaseId: 'lease-renewed',
      payload: { test: true }
    });
  });

  it('disables Authorize Payload and shows expired message when lease is expired before approval', async () => {
    const { useProposeAction } = await import('@/hooks/use-guardian-governor');
    const mockPropose = vi.fn(() => ({
      mutateAsync: vi.fn().mockResolvedValue({
        proposal: {
          proposalId: 'prop-exp',
          state: 'pending',
          agentId: 'test-agent',
          toolId: 'echo.record',
          payload: { test: true },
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

    await waitFor(() => {
      expect(workCombos()).toHaveLength(2);
    });

    const selects = workCombos();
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

it('snapshots explicit engineering constraints without granting a hash bypass or auto-activating', async () => {
  const snapshot = vi.fn().mockResolvedValue({ ok: true });
  vi.mocked(useCreateGuardianPolicy).mockReturnValue({ mutateAsync: snapshot, isPending: false } as any);
  renderWithClient(<GuardianGovernor />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Policy Management' }), { key: 'Enter' });
  fireEvent.click(screen.getByLabelText('Require engineering-math constraints'));
  const rules = [{ toolId: 'echo.record', action: 'record', constraints: [{
    id: 'load', unit: 'kN', terms: [{ metric: 'load', coefficient: '1' }], min: '0', max: '100',
  }] }];
  fireEvent.change(screen.getByLabelText('Engineering-math rules (JSON array)'), { target: { value: '{bad' } });
  expect(screen.getByText('Snapshot New Policy').hasAttribute('disabled')).toBe(true);
  fireEvent.change(screen.getByLabelText('Engineering-math rules (JSON array)'), { target: { value: JSON.stringify(rules) } });
  fireEvent.click(screen.getByText('Snapshot New Policy'));
  await waitFor(() => expect(snapshot).toHaveBeenCalledOnce());
  const document = snapshot.mock.calls[0][0].document;
  expect(document.engineeringMathRules).toEqual(rules);
  expect(document.allowedToolActions['hash.sha256']).toBeUndefined();
  expect(document.approvalRequired.record).toBe(true);
    fireEvent.change(screen.getByTestId('select-governance-project'), { target: { value: '456' } });
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Policy Management' }), { key: 'Enter' });
  expect((screen.getByLabelText('Require engineering-math constraints') as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByLabelText('Engineering-math rules (JSON array)')).toBeNull();
});

it('sends an explicit scoped policy snapshot without silently granting other agents or hash actions', async () => {
  const snapshot = vi.fn().mockResolvedValue({ ok: true });
  vi.mocked(useCreateGuardianPolicy).mockReturnValue({ mutateAsync: snapshot, isPending: false } as any);
  renderWithClient(<GuardianGovernor />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Policy Management' }), { key: 'Enter' });
  fireEvent.click(screen.getByLabelText('Require explicit task/resource scope'));
  expect(screen.getByText('Snapshot New Policy').hasAttribute('disabled')).toBe(true);
  fireEvent.change(screen.getByLabelText('Scoped agent'), { target: { value: 'test-agent' } });
  fireEvent.change(screen.getByLabelText('Approved task ID'), { target: { value: 'task-a' } });
  fireEvent.change(screen.getByLabelText('Approved resource IDs (comma-separated)'), { target: { value: 'resource-a, resource-a, resource-b' } });
  fireEvent.click(screen.getByText('Snapshot New Policy'));
  await waitFor(() => expect(snapshot).toHaveBeenCalledTimes(1));
  expect(snapshot.mock.calls[0][0]).toEqual({
    projectId: 123,
    document: {
      allowedAgentIds: ['test-agent'], allowedToolActions: { 'echo.record': ['record'] },
      riskByAction: { record: 'medium' }, approvalRequired: { record: true }, maxPayloadBytes: 1048576,
      taskResourceRules: [{ agentId: 'test-agent', toolId: 'echo.record', action: 'record', taskId: 'task-a', resourceIds: ['resource-a', 'resource-b'] }],
    },
  });
});

it('refuses wildcard scoped snapshots and clears task inputs when switching projects', async () => {
  const snapshot = vi.fn();
  vi.mocked(useCreateGuardianPolicy).mockReturnValue({ mutateAsync: snapshot, isPending: false } as any);
  renderWithClient(<GuardianGovernor />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Policy Management' }), { key: 'Enter' });
  fireEvent.click(screen.getByLabelText('Require explicit task/resource scope'));
  fireEvent.change(screen.getByLabelText('Scoped agent'), { target: { value: 'test-agent' } });
  fireEvent.change(screen.getByLabelText('Approved task ID'), { target: { value: 'task-a' } });
  fireEvent.change(screen.getByLabelText('Approved resource IDs (comma-separated)'), { target: { value: '*' } });
  expect(screen.getByText('Snapshot New Policy').hasAttribute('disabled')).toBe(true);
  expect(snapshot).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('select-governance-project'), { target: { value: '456' } });
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Policy Management' }), { key: 'Enter' });
  expect((screen.getByLabelText('Require explicit task/resource scope') as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByLabelText('Approved task ID')).toBeNull();
});

describe('GuardianGovernor approvals', () => {
  it('lists qualified super admins, defaults to self, and blocks approving as another identity', async () => {
    const approve = vi.fn().mockResolvedValue({});
    const { useApproveAction } = await import('@/hooks/use-guardian-governor');
    vi.mocked(useApproveAction).mockReturnValue({ mutateAsync: approve, isPending: false } as any);
    renderWithClient(<GuardianGovernor />);
    await waitFor(() => expect(screen.getByText('Resume')).toBeDefined());
    fireEvent.click(screen.getByText('Resume'));
    const approver = await screen.findByTestId('select-approver') as HTMLSelectElement;
    expect(approver.value).toBe('me@gp.test');
    fireEvent.change(approver, { target: { value: 'other@gp.test' } });
    expect(screen.getByText(/signed in as themselves/)).toBeDefined();
    expect((screen.getByText('Authorize Payload').closest('button') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(approver, { target: { value: 'me@gp.test' } });
    fireEvent.click(screen.getByText('Authorize Payload'));
    await waitFor(() => expect(approve).toHaveBeenCalledWith(expect.objectContaining({ projectId: 123, approverEmail: 'me@gp.test' })));
  });
});

describe('GuardianGovernor setup entry', () => {
  it('leads with readiness when ready and offers guided setup without writes when no policy is active', async () => {
    const { useCreateGuardianAgent } = await import('@/hooks/use-guardian-governor');
    const create = vi.fn();
    vi.mocked(useCreateGuardianAgent).mockReturnValue({ mutateAsync: create, isPending: false } as any);
    const first = renderWithClient(<GuardianGovernor />);
    expect(screen.getByTestId('governor-readiness-ready').textContent).toMatch(/Ready to propose under policy v1/);
    first.unmount();
    mockPolicyData.policies[0].enabled = false;
    renderWithClient(<GuardianGovernor />);
    fireEvent.click(screen.getByTestId('button-open-governor-setup'));
    expect(await screen.findByTestId('governor-setup-dialog')).toBeDefined();
    expect(screen.getByTestId('setup-project').textContent).toBe('Test Project #123');
    expect(create).not.toHaveBeenCalled();
  });
});
