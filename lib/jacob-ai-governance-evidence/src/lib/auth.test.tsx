import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiHeaders, getStoredToken } from './api';
import { authRetryDelayMs, CLERK_EXCHANGE_TIMEOUT_MS, ClerkExchangeError, clerkExchangeFailureMessage, clerkProxyUrlForEnvironment, exchangeClerkSession, getToken, hasClerkProviderConfig, setToken, clearToken } from './auth';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('API auth session', () => {
  it.each([
    [503, 'clerk_token_unavailable', /active session credential/],
    [403, 'verified_email_required', /verify an email/i],
    [401, 'clerk_session_required', /HTTP 401/],
    [503, 'clerk_identity_unavailable', /temporarily unavailable/],
    [503, 'backend_temporarily_unavailable', /not a password rejection/],
    [500, 'internal_server_error', /not a password rejection/],
    [502, 'clerk_exchange_invalid_response', /unexpected response/],
  ])('explains handoff failure %s/%s without exposing provider details', (status, code, expected) => {
    expect(clerkExchangeFailureMessage(new ClerkExchangeError(status as number, code as string))).toMatch(expected as RegExp);
  });

  it('rejects an HTML or malformed session response explicitly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => { throw new SyntaxError('HTML response'); },
    }));
    await expect(exchangeClerkSession('', undefined, async () => 'sdk-credential'))
      .rejects.toMatchObject({ status: 502, message: 'clerk_exchange_invalid_response' });
  });
  it('selects the local auth path when no Clerk provider key is configured', () => {
    expect(hasClerkProviderConfig(undefined)).toBe(false);
    expect(hasClerkProviderConfig('')).toBe(false);
    expect(hasClerkProviderConfig('  ')).toBe(false);
    expect(hasClerkProviderConfig('pk_test_configured')).toBe(true);
  });

  it('ignores the managed Clerk proxy only in Vite development previews', () => {
    expect(clerkProxyUrlForEnvironment(true, 'https://managed-proxy.example')).toBeUndefined();
    expect(clerkProxyUrlForEnvironment(false, 'https://managed-proxy.example')).toBe('https://managed-proxy.example');
    expect(clerkProxyUrlForEnvironment(false, undefined)).toBeUndefined();
  });

  it('never imports, overwrites or deletes the host session when evidence mounts or signs out', () => {
    localStorage.setItem('gp_token', 'host-api-token');
    expect(getStoredToken()).toBeNull();
    expect(localStorage.getItem('gp_session_token')).toBeNull();
    expect(localStorage.getItem('gp_token')).toBe('host-api-token');

    setToken('verified-api-token');
    expect(apiHeaders().Authorization).toBe('Bearer verified-api-token');
    expect(localStorage.getItem('gp_session_token')).toBe('verified-api-token');
    expect(localStorage.getItem('gp_token')).toBe('host-api-token');
    clearToken({ requestClerkSignOut: false });
    expect(getStoredToken()).toBeNull();
    expect(apiHeaders().Authorization).toBeUndefined();
    expect(localStorage.getItem('gp_token')).toBe('host-api-token');
  });

  it('exchanges only the verified browser session cookie without client identity fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ token: 'server-issued-api-token' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(exchangeClerkSession('/api-base')).resolves.toBe('server-issued-api-token');
    expect(fetchMock).toHaveBeenCalledWith('/api-base/api/auth/clerk-exchange', {
      method: 'POST',
      credentials: 'same-origin',
      signal: expect.any(AbortSignal),
    });
  });

  it('does not send an API token when no session is present', () => {
    expect(getToken()).toBeNull();
    expect(apiHeaders().Authorization).toBeUndefined();
  });

  it('honors the larger header/body cooldown, including HTTP dates', () => {
    expect(authRetryDelayMs({ status: 429, headers: new Headers({ 'Retry-After': '90' }) }, { retryAfterMs: 60000 })).toBe(90000);
    const date = new Date(Date.now() + 120000).toUTCString();
    expect(authRetryDelayMs({ status: 429, headers: new Headers({ 'Retry-After': date }) })).toBeGreaterThan(118000);
    expect(authRetryDelayMs({ status: 429, headers: new Headers({ 'Retry-After': 'invalid' }) }, { retryAfterMs: -1 })).toBe(60000);
    expect(authRetryDelayMs({ status: 401, headers: new Headers() })).toBeNull();
  });

  it('passes cancellation and rate-limit delay through the cookie-only exchange', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false, status: 429, headers: new Headers({ 'Retry-After': '70' }),
      json: async () => ({ error: 'too_many_requests', retryAfterMs: 60000 }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await exchangeClerkSession('', controller.signal);
      expect.fail('throttled exchange should fail');
    } catch (error) {
      expect(error).toBeInstanceOf(ClerkExchangeError);
      expect((error as ClerkExchangeError).retryAfterMs).toBe(70000);
    }
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/clerk-exchange', {
      method: 'POST', credentials: 'same-origin', signal: expect.any(AbortSignal),
    });
  });

  it('sends the SDK session credential, never a stored API token or client identity', async () => {
    setToken('older-platform-token');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ token: 'exchanged-api-token' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(exchangeClerkSession('', undefined, async () => 'sdk-credential')).resolves.toBe('exchanged-api-token');
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/clerk-exchange', {
      method: 'POST', credentials: 'same-origin', signal: expect.any(AbortSignal),
      headers: { Authorization: 'Bearer sdk-credential' },
    });
  });

  it.each(['credential', 'network', 'body'])('bounds a stalled %s step', async (step) => {
    vi.useFakeTimers();
    const pending = new Promise<never>(() => {});
    const fetchMock = vi.fn().mockImplementation(() => step === 'network'
      ? pending : Promise.resolve({ ok: true, json: () => pending }));
    vi.stubGlobal('fetch', fetchMock);
    const request = exchangeClerkSession('', undefined,
      () => step === 'credential' ? pending : Promise.resolve('sdk-credential'));
    const result = expect(request).rejects.toMatchObject({ status: 408, message: 'clerk_exchange_timeout' });
    await vi.advanceTimersByTimeAsync(CLERK_EXCHANGE_TIMEOUT_MS);
    await result;
    if (step === 'credential') expect(fetchMock).not.toHaveBeenCalled();
    else expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels on an account switch even when token acquisition is stalled', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    let resolveToken!: (token: string) => void;
    const request = exchangeClerkSession('', controller.signal, () => new Promise(resolve => { resolveToken = resolve; }));
    const result = expect(request).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await result;
    resolveToken('previous-account-credential');
    await Promise.resolve();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not exchange when the signed-in SDK cannot supply a credential', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(exchangeClerkSession('', undefined, async () => null))
      .rejects.toMatchObject({ status: 503, message: 'clerk_token_unavailable' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});