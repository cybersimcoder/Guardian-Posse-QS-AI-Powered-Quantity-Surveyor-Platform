import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { GovernorSetupDialog, type GovernorSetupDialogProps } from './GovernorSetupDialog';
import { assessReadiness, buildSetupPolicyDocument, classifyAgentId, planTools } from '@/lib/governorSetup';

const m = vi.hoisted(() => ({
  createAgent: vi.fn(), createTool: vi.fn(), createPolicy: vi.fn(), activate: vi.fn(),
}));
vi.mock('@/hooks/use-guardian-governor', () => ({
  useCreateGuardianAgent: () => ({ mutateAsync: m.createAgent, isPending: false }),
  useCreateGuardianTool: () => ({ mutateAsync: m.createTool, isPending: false }),
  useCreateGuardianPolicy: () => ({ mutateAsync: m.createPolicy, isPending: false }),
  useActivateGuardianPolicy: () => ({ mutateAsync: m.activate, isPending: false }),
}));

const agent = (agentId: string, status: 'active' | 'revoked' = 'active') => ({ id: 1, projectId: 7, agentId, metadata: null, status, revokedAt: null, createdAt: '' });
const tool = (toolId: string, actionScopes: string[], status: 'active' | 'revoked' = 'active') => ({ id: 1, projectId: 7, toolId, actionScopes, status, revokedAt: null, createdAt: '' });
const policy = (version: number, document: any, enabled = false) => ({ id: version, projectId: 7, version, digest: `d${version}`, document, enabled, createdAt: '' });

function base(over: Partial<GovernorSetupDialogProps> = {}): GovernorSetupDialogProps {
  return {
    open: true, onOpenChange: vi.fn(), projectId: 7, projectLabel: 'Hangar Ops #7',
    agents: [], tools: [], policies: [], proposals: [],
    sourcesLoading: false, sourcesError: false, onRetrySources: vi.fn(), onReady: vi.fn(), ...over,
  };
}

function toPolicyStep(agentId = 'analyst-01') {
  fireEvent.change(screen.getByLabelText('Logical agent ID'), { target: { value: agentId } });
  fireEvent.click(screen.getByLabelText('Confirm logical agent'));
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Next'));
}

beforeEach(() => {
  m.createAgent.mockReset().mockResolvedValue({ ok: true });
  m.createTool.mockReset().mockResolvedValue({ ok: true });
  m.createPolicy.mockReset().mockResolvedValue({ ok: true, policy: { version: 1 } });
  m.activate.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe('GovernorSetupDialog', () => {
  it('performs no writes on open and shows the exact project', () => {
    render(<GovernorSetupDialog {...base()} />);
    expect(screen.getByTestId('setup-project').textContent).toBe('Hangar Ops #7');
    expect(m.createAgent).not.toHaveBeenCalled();
    expect(m.createTool).not.toHaveBeenCalled();
    expect(m.createPolicy).not.toHaveBeenCalled();
  });

  it('fresh project: registers, creates approval-required policy, activates explicitly, returns valid selection', async () => {
    const props = base();
    const { rerender } = render(<GovernorSetupDialog {...props} />);
    toPolicyStep();
    expect(screen.getByTestId('setup-review').textContent).toContain('Hangar Ops #7');
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await screen.findByTestId('setup-activate');
    expect(m.createAgent).toHaveBeenCalledTimes(1);
    expect(m.createTool).toHaveBeenCalledWith({ projectId: 7, toolId: 'echo.record', actionScopes: ['record'] });
    expect(m.createPolicy).toHaveBeenCalledWith({ projectId: 7, document: buildSetupPolicyDocument('analyst-01', ['echo.record']) });
    expect(m.createPolicy.mock.calls[0][0].document.approvalRequired).toEqual({ record: true });
    expect(m.activate).not.toHaveBeenCalled();

    rerender(<GovernorSetupDialog {...props}
      agents={[agent('analyst-01')]} tools={[tool('echo.record', ['record'])]}
      policies={[policy(1, buildSetupPolicyDocument('analyst-01', ['echo.record']))]}
      proposals={[{ proposalId: 'old', state: 'pending', policyVersion: 0, policyDigest: 'x' } as any]} />);
    expect(screen.getByTestId('setup-activation-effect').textContent).toContain('1 pending proposal');
    const act = screen.getByTestId('button-setup-activate') as HTMLButtonElement;
    expect(act.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Confirm activation'));
    fireEvent.click(act);
    await waitFor(() => expect(m.activate).toHaveBeenCalledWith({ projectId: 7, version: 1 }));
    expect(props.onReady).toHaveBeenCalledWith('analyst-01', 'echo.record');
  });

  it('partial failure: retry resumes without re-registering acknowledged rows', async () => {
    m.createTool.mockRejectedValueOnce(new Error('network down'));
    render(<GovernorSetupDialog {...base()} />);
    toPolicyStep();
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await waitFor(() => expect(screen.getByTestId('setup-status').textContent).toMatch(/network down/));
    expect(m.createPolicy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Retry'));
    await screen.findByTestId('setup-activate');
    expect(m.createAgent).toHaveBeenCalledTimes(1);
    expect(m.createTool).toHaveBeenCalledTimes(2);
    expect(m.createPolicy).toHaveBeenCalledTimes(1);
  });

  it('ambiguous policy failure reconciles against a refreshed list instead of creating a duplicate', async () => {
    m.createPolicy.mockRejectedValueOnce(new Error('timeout'));
    const props = base({ agents: [agent('analyst-01')], tools: [tool('echo.record', ['record'])] });
    const { rerender } = render(<GovernorSetupDialog {...props} />);
    toPolicyStep();
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await waitFor(() => expect(props.onRetrySources).toHaveBeenCalled());
    expect(m.createAgent).not.toHaveBeenCalled();
    rerender(<GovernorSetupDialog {...props} policies={[policy(4, buildSetupPolicyDocument('analyst-01', ['echo.record']))]} />);
    fireEvent.click(screen.getByText('Retry'));
    await screen.findByText(/Activate v4/);
    expect(m.createPolicy).toHaveBeenCalledTimes(1);
  });

  it('discards an in-flight result after project/account change (remount) and never continues', async () => {
    let resolve!: (v: unknown) => void;
    m.createAgent.mockReturnValue(new Promise(r => { resolve = r; }));
    const { rerender } = render(<GovernorSetupDialog key="7:me" {...base()} />);
    toPolicyStep();
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    expect(m.createAgent).toHaveBeenCalledTimes(1);
    rerender(<GovernorSetupDialog key="8:me" {...base({ projectId: 8, projectLabel: 'Other #8' })} />);
    resolve({ ok: true });
    await new Promise(r => setTimeout(r, 0));
    expect(m.createTool).not.toHaveBeenCalled();
    expect(m.createPolicy).not.toHaveBeenCalled();
  });

  it('can explicitly activate an existing inactive policy instead of creating one', async () => {
    const doc = { ...buildSetupPolicyDocument('analyst-01', ['echo.record']), maxPayloadBytes: 2048 };
    const props = base({ agents: [agent('analyst-01')], tools: [tool('echo.record', ['record'])], policies: [policy(2, doc)] });
    render(<GovernorSetupDialog {...props} />);
    toPolicyStep();
    fireEvent.click(screen.getByLabelText('Use policy v2'));
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await screen.findByTestId('setup-activate');
    fireEvent.click(screen.getByLabelText('Confirm activation'));
    fireEvent.click(screen.getByText('Activate v2'));
    await waitFor(() => expect(m.activate).toHaveBeenCalledWith({ projectId: 7, version: 2 }));
    expect(m.createPolicy).not.toHaveBeenCalled();
    expect(m.createAgent).not.toHaveBeenCalled();
  });

  it('refuses revoked agent IDs and revoked tools', () => {
    render(<GovernorSetupDialog {...base({ agents: [agent('old-bot', 'revoked')], tools: [tool('echo.record', ['record'], 'revoked')] })} />);
    fireEvent.change(screen.getByLabelText('Logical agent ID'), { target: { value: 'old-bot' } });
    expect(screen.getByTestId('setup-agent-error').textContent).toMatch(/revoked/);
    expect((screen.getByText('Next') as HTMLButtonElement).disabled).toBe(true);
    expect(planTools(['echo.record'], [tool('echo.record', ['record'], 'revoked')])[0].status).toBe('blocked');
  });

  it('shows source failure distinctly with retry', () => {
    const props = base({ sourcesError: true, agents: undefined });
    render(<GovernorSetupDialog {...props} />);
    fireEvent.click(screen.getByText('Retry loading'));
    expect(props.onRetrySources).toHaveBeenCalled();
  });
});

describe('GovernorSetupDialog hardening', () => {
  it('suggests a stable editable project-based agent ID without writing', () => {
    render(<GovernorSetupDialog {...base()} />);
    expect((screen.getByLabelText('Logical agent ID') as HTMLInputElement).value).toBe('project-7-governor-agent');
    expect(screen.getByTestId('setup-agent-suggested')).toBeDefined();
    expect(m.createAgent).not.toHaveBeenCalled();
  });

  it('editing the selection after prepare drops the acknowledged policy and never activates the stale one', async () => {
    const docA = buildSetupPolicyDocument('analyst-01', ['echo.record']);
    const props = base({ agents: [agent('analyst-01')], tools: [tool('echo.record', ['record']), tool('hash.sha256', ['hash'])], policies: [policy(3, docA)] });
    render(<GovernorSetupDialog {...props} />);
    toPolicyStep();
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await screen.findByText(/Activate v3/);
    fireEvent.click(screen.getByLabelText('Confirm activation'));
    // Go back and add a tool: v3 no longer covers the choice.
    fireEvent.click(screen.getByText('Back'));
    fireEvent.click(screen.getByText('Back'));
    fireEvent.click(screen.getByLabelText('Tool hash.sha256'));
    fireEvent.click(screen.getByText('Next'));
    expect(screen.queryByLabelText('Use policy v3')).toBeNull();
    expect(screen.getByTestId('button-setup-prepare').textContent).toBe('Register and create policy');
    expect(m.activate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await screen.findByTestId('setup-activate');
    expect(m.createPolicy).toHaveBeenCalledWith({ projectId: 7, document: buildSetupPolicyDocument('analyst-01', ['echo.record', 'hash.sha256']) });
  });

  it('discloses removal of active task/math constraints and requires affirmative review', async () => {
    const strict = { ...buildSetupPolicyDocument('analyst-01', ['echo.record']), engineeringMathRules: [{ toolId: 'echo.record' }],
      taskResourceRules: [{ agentId: 'analyst-01', toolId: 'echo.record', action: 'record', taskId: 't1', resourceIds: ['r1'] }] };
    const props = base({ agents: [agent('analyst-01')], tools: [tool('echo.record', ['record'])], policies: [policy(5, strict, true)] });
    const { rerender } = render(<GovernorSetupDialog {...props} />);
    toPolicyStep();
    fireEvent.click(screen.getByLabelText('Create new policy'));
    fireEvent.click(screen.getByTestId('button-setup-prepare'));
    await screen.findByTestId('setup-activate');
    rerender(<GovernorSetupDialog {...props} policies={[policy(5, strict, true), policy(1, buildSetupPolicyDocument('analyst-01', ['echo.record']))]} />);
    const effect = screen.getByTestId('setup-activation-effect').textContent ?? '';
    expect(effect).toMatch(/Removes a limit: Engineering-math constraints removed/);
    expect(effect).toMatch(/Removes a limit: Task\/resource scope removed/);
    expect(screen.getByTestId('setup-weakens')).toBeDefined();
    expect(screen.getByTestId('setup-target-json').textContent).toContain('allowedAgentIds');
    expect((screen.getByTestId('button-setup-activate') as HTMLButtonElement).disabled).toBe(true);
  });

  it('treats proposal list failure as unknown, not zero invalidations', () => {
    render(<GovernorSetupDialog {...base({ proposals: undefined })} />);
    expect(screen.getByTestId('setup-sources-loading')).toBeDefined();
  });
});

describe('assessReadiness', () => {
  it('only offers agents/tools allowed by the active policy', () => {
    const doc = buildSetupPolicyDocument('a1', ['echo.record']);
    const r = assessReadiness([agent('a1'), agent('a2'), agent('a3', 'revoked')],
      [tool('echo.record', ['record']), tool('hash.sha256', ['hash'])], [policy(1, doc, true), policy(2, buildSetupPolicyDocument('a2', ['hash.sha256']))]);
    expect(r.ready).toBe(true);
    expect(r.eligibleAgents.map(a => a.agentId)).toEqual(['a1']);
    expect(r.eligibleTools.map(t => t.toolId)).toEqual(['echo.record']);
  });
  it('reports missing policy when nothing is active', () => {
    expect(assessReadiness([agent('a1')], [tool('echo.record', ['record'])], []).missing).toEqual(['policy']);
    expect(classifyAgentId('bad id', []).ok).toBe(false);
  });
});
