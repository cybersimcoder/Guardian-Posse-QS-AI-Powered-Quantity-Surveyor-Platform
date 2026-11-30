import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
const state = vi.hoisted(() => ({
  projectId: null as number | null,
  projects: [{ id: 7, name: 'Approved environment' }],
  query: { data: undefined as any, error: null as any, isLoading: false, isSuccess: false, refetch: vi.fn() },
  requested: vi.fn(),
}));
vi.mock('@/lib/cyberSourcesApi', () => ({ useSessionScope: () => 'test-owner' }));
vi.mock('@/lib/evidenceProjectScope', () => ({
  useEvidenceProjectScope: () => ({ projectId: state.projectId, select: vi.fn(), restoredDenied: false }),
}));
vi.mock('@/pages/NuclearCompliance/api', () => ({
  useCollectionProjects: () => ({ data: state.projects, isLoading: false, isError: false }),
  useCollectionArtifacts: (id: number | null) => { state.requested(id); return state.query; },
}));
import EvidenceWorkspace from './EvidenceWorkspace';
beforeEach(() => {
  cleanup(); state.projectId = null; state.projects = [{ id: 7, name: 'Approved environment' }];
  state.query = { data: undefined, error: null, isLoading: false, isSuccess: false, refetch: vi.fn() };
  state.requested.mockClear();
});
describe('private evidence inventory presentation', () => {
  it('does not show an invented zero before selection', () => {
    render(<EvidenceWorkspace />);
    expect(screen.getByTestId('count-artifacts').textContent).toBe('No scope');
    expect(state.requested).toHaveBeenLastCalledWith(null);
  });
  it('does not request a project missing from the authorized list', () => {
    state.projectId = 99;
    render(<EvidenceWorkspace />);
    expect(state.requested).toHaveBeenLastCalledWith(null);
    expect(screen.getByTestId('count-artifacts').textContent).toBe('No scope');
  });
  it('distinguishes confirmed empty from unavailable and denied', () => {
    state.projectId = 7;
    state.query.data = { artifacts: [], summary: { total: 0, accepted: 0, suggested: 0, stale: 0 } };
    state.query.isSuccess = true;
    const view = render(<EvidenceWorkspace />);
    expect(screen.getByTestId('count-artifacts').textContent).toBe('0');
    state.query.error = new Error('HTTP 500');
    view.rerender(<EvidenceWorkspace />);
    expect(screen.getByTestId('count-artifacts').textContent).toBe('Unavailable');
    state.query.error = new Error('HTTP 403');
    view.rerender(<EvidenceWorkspace />);
    expect(screen.getByTestId('count-artifacts').textContent).toBe('No access');
  });
  it('shows retained counts without claiming freshness or assessment', () => {
    state.projectId = 7;
    state.query.isSuccess = true;
    state.query.data = { artifacts: [{ createdAt: '2026-01-01T00:00:00Z' }],
      summary: { total: 1, accepted: 0, suggested: 2, stale: 1 } };
    render(<EvidenceWorkspace />);
    expect(screen.getByTestId('count-artifacts').textContent).toBe('1');
    expect(screen.getByText('Without an accepted mapping')).toBeTruthy();
    expect(screen.getByTestId('count-pending').textContent).toBe('2');
    expect(screen.queryByText('Stale evidence')).toBeNull();
  });
});
