import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/auth', () => ({ getToken: () => null }));
import { apiFetch } from './api';

afterEach(() => vi.restoreAllMocks());
describe('nuclear evidence request recovery', () => {
  it('gives every request a finite abort deadline', async () => {
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    expect(await apiFetch('/test')).toEqual({ ok: true });
    expect(fetcher.mock.calls[0][0]).toBe('/api/test');
    expect(fetcher.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });
  it('makes expired sessions actionable rather than showing empty evidence', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"error":"auth_required"}', { status: 401 }));
    await expect(apiFetch('/test')).rejects.toThrow('Sign in again');
  });
  it('does not conceal source or permission failures as an empty success', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"error":"project_access_denied"}', { status: 403 }));
    await expect(apiFetch('/test')).rejects.toThrow('project_access_denied');
  });
  it('turns an expired request into an explicit unavailable result', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    await expect(apiFetch('/test')).rejects.toThrow('No readiness result is available');
  });
});
