import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useOwnerSessionScope } from './owner-session';
import { useGetSignedPiFleet } from './api';

function ScopeView() {
  const scope = useOwnerSessionScope();
  return <div data-testid="scope">{scope}</div>;
}
function OwnerFleetView() {
  const query = useGetSignedPiFleet();
  return <div data-testid="fleet-data">{query.isFetchedAfterMount && !query.isFetching && !query.isError ? query.data?.nodes[0]?.nodeId : 'restricted or loading'}</div>;
}

describe('owner cache partition', () => {
  afterEach(() => { vi.useRealTimers(); document.cookie = '__session=; Max-Age=0; Path=/'; localStorage.removeItem('gp_token'); });
  it('changes A to B in-place without navigation when only the Clerk session cookie changes', async () => {
    document.cookie = '__session=clerk-A; Path=/';
    vi.useFakeTimers();
    render(<ScopeView />);
    const a = screen.getByTestId('scope').textContent;
    expect(a).toMatch(/^clerk-cookie:/);
    document.cookie = '__session=clerk-B; Path=/';
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    const b = screen.getByTestId('scope').textContent;
    expect(b).toMatch(/^clerk-cookie:/);
    expect(b).not.toBe(a);
  });
  it('suppresses owner A data immediately on a Clerk-only A to B switch, until B fetch resolves', async () => {
    document.cookie = '__session=clerk-A; Path=/';
    let resolveB: ((value: Response) => void) | undefined;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      const owner = document.cookie.includes('clerk-B') ? 'B' : 'A';
      if (owner === 'B') return new Promise<Response>(resolve => { resolveB = resolve; });
      return Promise.resolve({ ok: true, json: async () => ({ nodes: [{nodeId:'owner-A',role:'pentest',lastVerifiedAt:null,lastReceivedAt:null,receiptHash:null,status:'enrolled'}], capturedAt: new Date().toISOString(), freshnessSeconds:150 }) } as Response);
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(<QueryClientProvider client={client}><OwnerFleetView /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId('fleet-data').textContent).toBe('owner-A'));
    document.cookie = '__session=clerk-B; Path=/';
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(screen.getByTestId('fleet-data').textContent).toBe('restricted or loading');
    await waitFor(() => expect(resolveB).toBeDefined());
    await act(async () => { resolveB?.({ ok: true, json: async () => ({ nodes: [{nodeId:'owner-B',role:'pentest',lastVerifiedAt:null,lastReceivedAt:null,receiptHash:null,status:'enrolled'}], capturedAt: new Date().toISOString(), freshnessSeconds:150 }) } as Response); });
    await waitFor(() => expect(screen.getByTestId('fleet-data').textContent).toBe('owner-B'));
    view.unmount();
    fetchMock.mockRestore();
  });
});