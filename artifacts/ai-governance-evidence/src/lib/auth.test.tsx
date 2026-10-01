import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiHeaders, getStoredToken } from './api';
import { clerkProxyUrlForEnvironment, exchangeClerkSession, getToken, hasClerkProviderConfig, setToken } from './auth';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('API auth session', () => {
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

  it('stores one canonical token key and attaches it to API requests', () => {
    localStorage.setItem('gp_token', 'legacy-api-token');
    expect(getStoredToken()).toBe('legacy-api-token');
    expect(localStorage.getItem('gp_session_token')).toBe('legacy-api-token');
    expect(localStorage.getItem('gp_token')).toBeNull();

    setToken('verified-api-token');
    expect(apiHeaders().Authorization).toBe('Bearer verified-api-token');
    expect(localStorage.getItem('gp_session_token')).toBe('verified-api-token');
    expect(localStorage.getItem('gp_token')).toBeNull();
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
    });
  });

  it('does not send an API token when no session is present', () => {
    expect(getToken()).toBeNull();
    expect(apiHeaders().Authorization).toBeUndefined();
  });
});