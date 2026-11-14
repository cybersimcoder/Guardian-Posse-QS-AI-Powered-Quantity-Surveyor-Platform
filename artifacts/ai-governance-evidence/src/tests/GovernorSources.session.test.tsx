import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const session = vi.hoisted(() => ({ scope: 'actor-one', token: 'fixture-token' }));
vi.mock('@/lib/api', () => ({ getApiBase: () => '', apiHeaders: () => session.token ? { Authorization: `Bearer ${session.token}` } : {} }));
vi.mock('@/lib/cyberSourcesApi', () => ({ useSessionScope: () => session.scope }));
import { useGuardianAgents, useGuardianTools, useGuardianPolicies, useGuardianProposals } from '@/hooks/use-guardian-governor';
const clients: QueryClient[] = [];
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  return renderHook(() => ({
    agents: useGuardianAgents(4), tools: useGuardianTools(4), policies: useGuardianPolicies(4), proposals: useGuardianProposals(4),
  }), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}
afterEach(() => { cleanup(); clients.splice(0).forEach(c => c.clear()); vi.unstubAllGlobals(); session.scope = 'actor-one'; session.token = 'fixture-token'; });
describe('Governor source requests', () => {
  it('does not issue anonymous registry requests', () => {
    session.scope = 'anonymous'; session.token = '';
    const send = vi.fn(); vi.stubGlobal('fetch', send); show(); expect(send).not.toHaveBeenCalled();
  });
  it('loads all four project sources using the selected bearer', async () => {
    const send = vi.fn<typeof fetch>(async input => {
      const field = String(input).split('/').at(-1)!.split('?')[0];
      return new Response(JSON.stringify({ ok: true, [field]: [] }));
    }); vi.stubGlobal('fetch', send);
    const view = show();
    await waitFor(() => expect(view.result.current.proposals.isSuccess).toBe(true));
    expect(send).toHaveBeenCalledTimes(4);
    for (const [url, options] of send.mock.calls) {
      expect(String(url)).toContain('projectId=4');
      expect(options).toMatchObject({ credentials: 'omit', headers: { Authorization: 'Bearer fixture-token' } });
    }
  });
  it('keeps source data separate when the actor changes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, agents: [{ agentId: 'first-actor' }], tools: [], policies: [], proposals: [] }))));
    const view = show();
    await waitFor(() => expect(view.result.current.agents.isSuccess).toBe(true));
    session.scope = 'actor-two'; session.token = 'second-fixture';
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    view.rerender();
    expect(view.result.current.agents.data).toBeUndefined();
  });
  it('surfaces the failed HTTP status instead of returning an empty registry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"listing unavailable"}', { status: 503 })));
    const view = show();
    await waitFor(() => expect(view.result.current.proposals.isError).toBe(true));
    expect(view.result.current.proposals.error?.message).toContain('HTTP 503');
    expect(view.result.current.proposals.data).toBeUndefined();
  });
});
