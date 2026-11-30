import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const hook = vi.fn();
vi.mock('@workspace/api-client-react', () => ({
  useGetGovernanceProvenance: (...a: unknown[]) => hook(...a),
  getGetGovernanceProvenanceQueryKey: (p: unknown) => ['/api/governance/provenance', p],
}));
import { SourceChainPanel } from './SourceChainPanel';

const rec = (id: string, origin: string, custody: string, extra: Record<string, unknown> = {}) => ({
  id, kind: 'report_revision', source: 'gp-report-studio', label: `Record ${id}`, sha256: 'a'.repeat(64),
  recordedAt: '2026-01-02T00:00:00Z', origin, custody, ...extra,
});
const chain = (over: Record<string, unknown> = {}) => ({
  projectId: 3, projectName: 'Guardian Posse Platform — Internal CM', scope: 'owner', status: 'available',
  truncated: false, otcomplyBinding: 'configured', sourceErrors: [], items: [], ...over,
});
const result = (over: Record<string, unknown>) => ({ data: undefined, isLoading: false, isError: false, isFetching: false, refetch: vi.fn(), ...over });

beforeEach(() => hook.mockReset());
afterEach(cleanup);

describe('SourceChainPanel', () => {
  it('shows GP-generated and OTComply-recorded origins separately from handoff', () => {
    hook.mockReturnValue(result({ data: chain({ items: [
      rec('g1', 'gp_generated', 'gp_retained', { recordedBy: 'owner@gp.test' }),
      rec('o1', 'otcomply_recorded', 'otcomply_handoff_recorded', { kind: 'evidence_artifact' }),
    ] }) }));
    render(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('origin-g1').textContent).toContain('GP generated');
    expect(screen.getByTestId('custody-g1').textContent).toContain('Retained by GP');
    expect(screen.getByTestId('origin-o1').textContent).toContain('OTComply recorded');
    expect(screen.getByTestId('custody-o1').textContent).toContain('OTComply handoff recorded');
    expect(screen.getByTestId('panel-source-chain').textContent).not.toMatch(/unknown origin|unknown author/i);
    expect(screen.getByText(/recorded by owner@gp.test/)).toBeTruthy();
    expect(screen.getByText(/creator not recorded/)).toBeTruthy();
  });

  it('labels uploaded / unconfirmed handoff honestly', () => {
    hook.mockReturnValue(result({ data: chain({ items: [rec('u1', 'uploaded', 'handoff_unconfirmed')] }) }));
    render(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('origin-u1').textContent).toContain('Uploaded');
    expect(screen.getByTestId('custody-u1').textContent).toContain('Handoff unconfirmed');
    expect(screen.getByText(/supply separate source evidence/)).toBeTruthy();
  });

  it('renders loading, empty, partial, truncated and unavailable states', () => {
    hook.mockReturnValue(result({ isLoading: true }));
    const { rerender } = render(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('status-source-chain-loading')).toBeTruthy();
    hook.mockReturnValue(result({ data: chain() }));
    rerender(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('status-source-chain-empty')).toBeTruthy();
    hook.mockReturnValue(result({ data: chain({ status: 'partial', truncated: true, sourceErrors: ['otcomply timeout'], items: [rec('g1', 'gp_recorded', 'gp_retained')] }) }));
    rerender(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('status-source-chain-partial').textContent).toContain('otcomply timeout');
    expect(screen.getByTestId('status-source-chain-truncated')).toBeTruthy();
    hook.mockReturnValue(result({ data: chain({ status: 'unavailable', otcomplyBinding: 'unavailable' }) }));
    rerender(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('status-source-chain-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('status-source-chain-empty')).toBeNull();
  });

  it('shows failure with working retry', () => {
    const refetch = vi.fn();
    hook.mockReturnValue(result({ isError: true, refetch }));
    render(<SourceChainPanel projectId={3} />);
    expect(screen.getByTestId('error-source-chain')).toBeTruthy();
    fireEvent.click(screen.getByTestId('button-retry-source-chain'));
    expect(refetch).toHaveBeenCalled();
  });

  it('scopes by project and exact file digest, ignoring stale other-project data', () => {
    hook.mockReturnValue(result({ data: chain({ projectId: 3, items: [rec('g1', 'gp_generated', 'gp_retained')] }) }));
    const { rerender } = render(<SourceChainPanel projectId={3} />);
    expect(hook).toHaveBeenLastCalledWith({ projectId: 3 }, expect.anything());
    rerender(<SourceChainPanel projectId={7} />);
    expect(hook).toHaveBeenLastCalledWith({ projectId: 7 }, expect.anything());
    expect(screen.queryByTestId('row-source-g1')).toBeNull();
    const digest = 'b'.repeat(64);
    rerender(<SourceChainPanel projectId={7} sha256={digest} />);
    expect(hook).toHaveBeenLastCalledWith({ projectId: 7, sha256: digest }, expect.objectContaining({ query: expect.objectContaining({
      queryKey: ['/api/governance/provenance', { projectId: 7, sha256: digest }, 'anonymous'],
      enabled: false, refetchInterval: 30_000,
    }) }));
  });
});

describe('SourceChainPanel stale scope', () => {
  it('drops prior items while pending or errored and filters to the exact digest', () => {
    const items = [rec('g1', 'gp_generated', 'gp_retained'), rec('x1', 'gp_recorded', 'gp_retained', { sha256: 'c'.repeat(64) })];
    hook.mockReturnValue(result({ data: chain({ items }), isLoading: true }));
    const { rerender } = render(<SourceChainPanel projectId={3} />);
    expect(screen.queryByTestId('row-source-g1')).toBeNull();
    hook.mockReturnValue(result({ data: chain({ items }), isError: true }));
    rerender(<SourceChainPanel projectId={3} />);
    expect(screen.queryByTestId('row-source-g1')).toBeNull();
    expect(screen.getByTestId('error-source-chain')).toBeTruthy();
    hook.mockReturnValue(result({ data: chain({ items }) }));
    rerender(<SourceChainPanel projectId={3} sha256={'a'.repeat(64)} />);
    expect(screen.getByTestId('row-source-g1')).toBeTruthy();
    expect(screen.queryByTestId('row-source-x1')).toBeNull();
  });
});

describe('SourceChainPanel OTComply mapping', () => {
  it('separates platform connection from per-project mapping and links to existing status', () => {
    hook.mockReturnValue(result({ data: chain({ otcomplyBinding: 'not_configured' }) }));
    render(<SourceChainPanel projectId={3} />);
    const t = screen.getByTestId('text-otcomply-binding').textContent ?? '';
    expect(t).toMatch(/not configured for this project/);
    expect(t).toMatch(/administrator must confirm/);
    expect(t).not.toMatch(/disconnected/i);
    expect(screen.getByTestId('link-otcomply-status').getAttribute('href')).toBe('/dashboard');
    expect(screen.getByTestId('status-source-chain-empty').textContent).toMatch(/no source or author is shown/);
  });
});
