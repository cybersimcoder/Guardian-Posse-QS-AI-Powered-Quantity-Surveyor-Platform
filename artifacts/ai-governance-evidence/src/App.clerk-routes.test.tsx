import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const clerkState = vi.hoisted(() => ({
  realDashboard: false,
  providerProps: null as Record<string, unknown> | null,
  user: null as { id: string } | null,
  isLoaded: true,
  sdkUser: undefined as { id: string } | null | undefined,
  initialListenerUser: undefined as { id: string } | null | undefined,
  listener: null as ((state: { user: { id: string } | null }) => void) | null,
  getToken: vi.fn<(options?: { skipCache?: boolean }) => Promise<string | null>>(),
}));

vi.mock('@clerk/react', async () => {
  const ReactModule = await import('react');
  const WouterModule = await import('wouter');
  const clerk = {
    get user() { return clerkState.sdkUser === undefined ? clerkState.user : clerkState.sdkUser; },
    addListener: (callback: (state: { user: { id: string } | null }) => void) => {
      const emit = (state: { user: { id: string } | null }) => {
        clerkState.sdkUser = state.user;
        callback(state);
      };
      clerkState.listener = emit;
      if (clerkState.initialListenerUser !== undefined) {
        callback({ user: clerkState.initialListenerUser });
      }
      return () => {
        if (clerkState.listener === emit) clerkState.listener = null;
      };
    },
    signOut: vi.fn(),
  };
  return {
    ClerkProvider: ({ children, ...props }: { children: React.ReactNode } & Record<string, unknown>) => {
      clerkState.providerProps = props;
      const [location] = WouterModule.useLocation();
      return ReactModule.createElement(ReactModule.Fragment, null,
        ReactModule.createElement('span', { 'data-testid': 'clerk-router-path' }, location),
        children,
      );
    },
    SignIn: (props: { path: string; routing: string; forceRedirectUrl?: string; fallbackRedirectUrl?: string }) =>
      ReactModule.createElement('div', {
        'data-testid': 'clerk-sign-in',
        'data-path': props.path,
        'data-routing': props.routing,
        'data-force-redirect': props.forceRedirectUrl,
        'data-fallback-redirect': props.fallbackRedirectUrl,
      }, 'Clerk sign-in UI'),
    SignUp: (props: { path: string; routing: string; forceRedirectUrl?: string; fallbackRedirectUrl?: string }) =>
      ReactModule.createElement('div', {
        'data-testid': 'clerk-sign-up',
        'data-path': props.path,
        'data-routing': props.routing,
        'data-force-redirect': props.forceRedirectUrl,
        'data-fallback-redirect': props.fallbackRedirectUrl,
      }, 'Clerk sign-up UI'),
    useClerk: () => clerk,
    useUser: () => ({ user: clerkState.user, isLoaded: clerkState.isLoaded }),
    useAuth: () => ({ getToken: clerkState.getToken }),
  };
});

vi.mock('@clerk/react/internal', () => ({
  publishableKeyFromHost: (_hostname: string, publishableKey: string) => publishableKey,
}));

vi.mock('@clerk/themes', () => ({ shadcn: {} }));
vi.mock('@/pages/Dashboard', async importOriginal => {
  const { default: Dashboard } = await importOriginal<typeof import('./pages/Dashboard')>();
  return {
    default: () => clerkState.realDashboard
      ? React.createElement(Dashboard)
      : React.createElement('div', { 'data-testid': 'dashboard-content' }, 'Verified dashboard'),
  };
});

const clerkRoutes = [
  ['/ai-governance-evidence/sign-in', 'clerk-sign-in', '/ai-governance-evidence/sign-in'],
  ['/ai-governance-evidence/sign-in/sso-callback', 'clerk-sign-in', '/ai-governance-evidence/sign-in'],
  ['/ai-governance-evidence/sign-up', 'clerk-sign-up', '/ai-governance-evidence/sign-up'],
  ['/ai-governance-evidence/sign-up/verify-email-address', 'clerk-sign-up', '/ai-governance-evidence/sign-up'],
] as const;

beforeEach(() => {
  vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_route-check');
  vi.stubEnv('VITE_CLERK_PROXY_URL', 'https://managed-proxy.example');
  vi.stubEnv('BASE_URL', '/ai-governance-evidence/');
  clerkState.providerProps = null;
  clerkState.realDashboard = false;
  clerkState.user = null;
  clerkState.isLoaded = true;
  clerkState.sdkUser = undefined;
  clerkState.initialListenerUser = undefined;
  clerkState.listener = null;
  clerkState.getToken.mockReset().mockResolvedValue('clerk-sdk-session-credential');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetModules();
});

function tokenForUser(userId: string, lifetimeSeconds = 3_600): string {
  const payload = btoa(JSON.stringify({
    source: 'clerk',
    clerkUserId: userId,
    exp: Math.floor(Date.now() / 1000) + lifetimeSeconds,
  })).replace(/=/g, '');
  return `header.${payload}.signature`;
}

function tokenForOfflineUser(): string {
  const payload = btoa(JSON.stringify({
    email: 'offline@example.test',
    exp: Math.floor(Date.now() / 1000) + 3_600,
  })).replace(/=/g, '');
  return `header.${payload}.signature`;
}

function expiredOfflineToken(): string {
  const payload = btoa(JSON.stringify({
    email: 'expired@example.test',
    exp: Math.floor(Date.now() / 1000) - 60,
  })).replace(/=/g, '');
  return `header.${payload}.signature`;
}

describe('configured Clerk routes', () => {
  it('opens review from the mobile menu and keeps the project entry signed out', async () => {
    window.history.replaceState({}, '', '/ai-governance-evidence/evidence-collection-center');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    const { default: App } = await import('./App');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('link', { name: 'Review & verify' }));
    expect(window.location.search).toBe('?tab=governance');
    expect(screen.queryByRole('tab', { name: 'Governance & review' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Sign in required' })).toBeTruthy();
    expect(screen.getByTestId('link-nav-Ask Jacob').getAttribute('aria-current')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Evidence workflows' })).toBeNull();

    fireEvent.click(screen.getByTestId('link-nav-Workspace'));
    expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard');
    expect(await screen.findByRole('heading', { name: 'Sign in required' })).toBeTruthy();
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
  }, 30_000);

  it('finishes the handoff into the real dashboard when catalog-unavailable posture omits sync details', async () => {
    const userId = 'real_dashboard_actor';
    clerkState.user = { id: userId };
    clerkState.realDashboard = true;
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (input.endsWith('/api/auth/clerk-exchange')) {
        return { ok: true, status: 200, json: async () => ({ token: tokenForUser(userId) }) };
      }
      if (input.includes('/intelligence/posture')) {
        return { ok: true, status: 200, json: async () => ({
          schema: 'cmmc-l2-evidence-posture/v1', certification: false,
          assessmentLabel: 'Evidence-backed self-assessment',
          selection: { projectId: null, pilotId: null, selectionRequired: true },
          available: { projects: [], pilots: [] },
          catalog: { sourceAuthority: { authoritative: false, current: false, reason: 'Official baseline unavailable.' } },
          score: null, stateCounts: null, families: [],
          poams: { active: 0, overdue: 0, open: [], closedCount: 0 },
          nextActions: ['Register and re-verify the official baseline.'],
        }) };
      }
      return { ok: false, status: 403, json: async () => ({ error: 'forbidden' }) };
    }));
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    expect(await screen.findByText('Catalog authority unavailable')).toBeTruthy();
    expect(screen.getByTestId('auth-protected-ready')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Finishing sign-in…' })).toBeNull();
    expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard');
    expect(screen.queryByTestId('session-handoff-diagnostics')).toBeNull();
  }, 15_000);

  it('starts the handoff when Clerk has advanced beyond the initial listener snapshot', async () => {
    const userId = 'listener_snapshot_actor';
    clerkState.isLoaded = false;
    clerkState.initialListenerUser = null;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ token: tokenForUser(userId) }),
    });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    const view = render(<App />);
    // The SDK's live account and React hook advance before this subscriber
    // receives a new notification. Its earlier null snapshot must not latch.
    clerkState.initialListenerUser = undefined;
    clerkState.user = { id: userId };
    clerkState.isLoaded = true;
    view.rerender(<App />);
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }, 15_000);

  it('lets Retry session restart a handoff whose identity reconciliation was deferred', async () => {
    const userId = 'deferred_retry_actor';
    clerkState.user = { id: userId };
    clerkState.initialListenerUser = null;
    clerkState.sdkUser = null;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ token: tokenForUser(userId) }),
    });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    expect(screen.getByText('Waiting for a verified API session for your signed-in account.')).toBeTruthy();
    const { readHandoffDiagnostics } = await import('./lib/sessionHandoffDiagnostics');
    const diagnostics = JSON.stringify(readHandoffDiagnostics());
    expect(screen.queryByTestId('session-handoff-diagnostics')).toBeNull();
    expect(diagnostics).toContain('identity-reconciliation-deferred');
    expect(diagnostics).not.toContain(userId);
    expect(diagnostics).not.toContain('clerk-sdk-session-credential');
    expect(fetchMock).not.toHaveBeenCalled();
    clerkState.initialListenerUser = undefined;
    clerkState.sdkUser = { id: userId };
    fireEvent.click(screen.getByRole('button', { name: 'Retry session' }));
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }, 15_000);

  it('bounds a deferred handoff and never exchanges a stale rendered account on retry', async () => {
    const userId = 'stale_render_actor';
    clerkState.user = { id: userId };
    clerkState.initialListenerUser = null;
    clerkState.sdkUser = null;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    render(<App />);
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(screen.getByRole('heading', { name: 'Could not finish sign-in' })).toBeTruthy();
    expect(screen.getAllByRole('alert').some(element =>
      /handoff did not complete/i.test(element.textContent ?? ''))).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry session' })[0]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(clerkState.getToken).not.toHaveBeenCalled();
    expect(localStorage.getItem('gp_session_token')).toBeNull();
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
  }, 15_000);

  it('retains internal handoff observations without displaying debug panels during session loss', async () => {
    const userId = 'navigation_diagnostic_actor';
    clerkState.user = { id: userId };
    let finish!: (response: unknown) => void;
    const fetchMock = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const { readHandoffDiagnostics } = await import('./lib/sessionHandoffDiagnostics');
    expect(screen.queryByTestId('session-handoff-diagnostics')).toBeNull();
    await act(async () => {
      finish({ ok: true, status: 200, json: async () => ({ token: tokenForUser(userId) }) });
    });
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    expect(screen.queryByTestId('session-handoff-diagnostics')).toBeNull();
    const { clearToken } = await import('./lib/auth');
    act(() => clearToken({ requestClerkSignOut: false }));
    await waitFor(() => expect(readHandoffDiagnostics().protectedGate).toBe('waiting'));
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    expect(screen.queryByTestId('session-handoff-diagnostics')).toBeNull();
    expect(JSON.stringify(readHandoffDiagnostics())).toContain('session-cleared');
    expect(JSON.stringify(readHandoffDiagnostics())).not.toContain(userId);
  }, 15_000);

  it('recovers when Clerk clears and restores the same account during an in-flight exchange', async () => {
    const userId = 'batched_identity_actor';
    clerkState.user = { id: userId };
    let finishFirst!: (response: unknown) => void;
    const fetchMock = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
      .mockResolvedValue({ ok: true, json: async () => ({ token: tokenForUser(userId) }) });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    act(() => {
      clerkState.listener?.({ user: null });
      clerkState.listener?.({ user: { id: userId } });
    });
    await act(async () => finishFirst({ ok: true, json: async () => ({ token: tokenForUser(userId) }) }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), { timeout: 1000 });
    await screen.findByTestId('dashboard-content');
  }, 15_000);

  it('does not restart a signed-out exchange when SDK notifications restore the previous account', async () => {
    const userId = 'signout_batched_identity_actor';
    clerkState.user = { id: userId };
    let finishFirst!: (response: unknown) => void;
    const fetchMock = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
      .mockResolvedValue({ ok: true, json: async () => ({ token: tokenForUser(userId) }) });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new CustomEvent('gp-auth-signout-request'));
      clerkState.listener?.({ user: null });
      clerkState.listener?.({ user: { id: userId } });
    });
    await act(async () => finishFirst({ ok: true, json: async () => ({ token: tokenForUser(userId) }) }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('gp_session_token')).toBeNull();
    expect(screen.queryByTestId('dashboard-content')).toBeNull();
  }, 15_000);

  it('keeps the actual 30-day API session when the browser clamps overflowing timers', async () => {
    const userId = 'user_long_lived_session';
    clerkState.user = { id: userId };
    window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
    vi.resetModules();
    const { default: App } = await import('./App');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-11-04T00:00:00.000Z'));
    const nativeTimer = window.setTimeout;
    const timers = vi.spyOn(window, 'setTimeout').mockImplementation((handler, delay, ...args) =>
      Reflect.apply(nativeTimer, window, [handler, Number(delay) > 2_147_483_647 ? 1 : delay, ...args]));
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ token: tokenForUser(userId, 30 * 86_400) }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      render(<App />);
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(clerkState.getToken).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('gp_session_token')).toBe(tokenForUser(userId, 30 * 86_400));
      expect(timers.mock.calls.every(([, delay]) => Number(delay) <= 2_147_483_647)).toBe(true);

      // A capped timer is a checkpoint, not permission to renew a still-fresh
      // session. Renew only when the original expiry is actually approaching.
      await act(async () => { await vi.advanceTimersByTimeAsync(2_147_483_647 - 100); });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      // JWT expiry is second-granular; allow the checkpoint's fractional second.
      await act(async () => { await vi.advanceTimersByTimeAsync((30 * 86_400 - 60) * 1000 - 2_147_483_647 + 1000); });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      timers.mockRestore();
    }
  }, 20_000);

  it('requests a fresh SDK credential on initial handoff and explicit retry', async () => {
    clerkState.user = { id: 'fresh_credential_actor' };
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false, status: 401, json: async () => ({ error: 'clerk_session_required' }),
    }).mockResolvedValueOnce({
      ok: true, json: async () => ({ token: tokenForUser('fresh_credential_actor') }),
    });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    await screen.findByRole('heading', { name: 'Could not finish sign-in' });
    expect(clerkState.getToken).toHaveBeenLastCalledWith({ skipCache: true });
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry session' })[0]);
    await screen.findByTestId('auth-protected-ready');
    expect(clerkState.getToken).toHaveBeenCalledTimes(2);
    expect(clerkState.getToken).toHaveBeenLastCalledWith({ skipCache: true });
    expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard');
  }, 20_000);
  it.each(clerkRoutes)('renders the Clerk UI at canonical path %s', async (path, testId, expectedComponentPath) => {
    window.history.replaceState({}, '', path);
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(clerkState.providerProps).not.toBeNull();
    expect(clerkState.providerProps?.publishableKey).toBe('pk_test_route-check');
    expect(clerkState.providerProps?.signInUrl).toBe('/ai-governance-evidence/sign-in');
    expect(clerkState.providerProps?.signUpUrl).toBe('/ai-governance-evidence/sign-up');
    expect(clerkState.providerProps?.proxyUrl).toBeUndefined();
    expect(screen.getByTestId('clerk-router-path').textContent).toBe(path.slice('/ai-governance-evidence'.length));
    const clerkUi = await screen.findByTestId(testId);
    expect(clerkUi.getAttribute('data-path')).toBe(expectedComponentPath);
    expect(clerkUi.getAttribute('data-routing')).toBe('path');
    expect(clerkUi.getAttribute('data-force-redirect')).toBe('/ai-governance-evidence/auth/complete');
    expect(clerkUi.getAttribute('data-fallback-redirect')).toBe('/ai-governance-evidence/auth/complete');
  });

  it.each([
    ['/ai-governance-evidence/auth/sign-in/sso-callback', 'clerk-sign-in', '/ai-governance-evidence/sign-in'],
    ['/ai-governance-evidence/auth/sign-up/verify-email-address', 'clerk-sign-up', '/ai-governance-evidence/sign-up'],
  ])('redirects legacy OAuth callback %s to a canonical Clerk route', async (legacyPath, testId, expectedComponentPath) => {
    window.history.replaceState({}, '', `${legacyPath}?redirect_url=%2Fdashboard#callback-fragment`);
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByTestId(testId)).toBeTruthy();
    await waitFor(() => {
      expect(window.location.pathname).toBe(legacyPath.replace('/auth/', '/'));
      expect(window.location.search).toBe('?redirect_url=%2Fdashboard');
      expect(window.location.hash).toBe('#callback-fragment');
    });
    expect(screen.getByTestId(testId).getAttribute('data-path')).toBe(expectedComponentPath);
  });

  it('stops on a rejected Clerk session until the user explicitly retries', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: 'verified_email_required' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'user_verified_subject' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText(/verify an email address/i).length).toBeGreaterThan(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByRole('button', { name: 'Retry session' })[0]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('limits transient Clerk exchange retries to three fixed-backoff attempts', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('network unavailable'));
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'user_transient_failure' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(fetchMock).toHaveBeenCalledTimes(attempt + 2);
    }

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(screen.getAllByRole('button', { name: 'Retry session' }).length).toBeGreaterThan(0);
  });

  it('honors server Retry-After and retryAfterMs without retrying before the requested delay', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? '10' : null },
        json: async () => ({ error: 'too_many_requests', retryAfterMs: 12_000 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: tokenForUser('user_rate_limited') }),
      });
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'user_rate_limited' };
    window.history.replaceState({}, '', '/ai-governance-evidence/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(11_999); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem('gp_session_token')).toBe(tokenForUser('user_rate_limited'));
  });

  it('defers a manual session retry until the server cooldown deadline', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: () => null },
        json: async () => ({ error: 'too_many_requests', retryAfterMs: 10_000 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: tokenForUser('user_manual_retry_cooldown') }),
      });
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'user_manual_retry_cooldown' };
    window.history.replaceState({}, '', '/ai-governance-evidence/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('gp-auth-session-retry'));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(9_999); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem('gp_session_token')).toBe(tokenForUser('user_manual_retry_cooldown'));
  });

  it('discards a stale exchange response when the canonical Clerk subject changes', async () => {
    const currentSubjectToken = tokenForUser('user_current_subject');
    let resolveOldExchange!: (response: { ok: boolean; json: () => Promise<{ token: string }> }) => void;
    const oldExchange = new Promise<{ ok: boolean; json: () => Promise<{ token: string }> }>(resolve => {
      resolveOldExchange = resolve;
    });
    const fetchMock = vi.fn()
      .mockReturnValueOnce(oldExchange)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: currentSubjectToken }),
      });
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'user_previous_subject' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');
    const { rerender } = render(<App />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => {
      clerkState.listener?.({ user: { id: 'user_current_subject' } });
      resolveOldExchange({
        ok: true,
        json: async () => ({ token: tokenForUser('user_previous_subject') }),
      });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(localStorage.getItem('gp_session_token')).toBeNull();

    await act(async () => {
      clerkState.user = { id: 'user_current_subject' };
      rerender(<App />);
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(localStorage.getItem('gp_session_token')).toBe(currentSubjectToken);
  });

  it('keeps the verified session ready on the first paint of another protected screen', async () => {
    clerkState.user = { id: 'navigation_subject' };
    const fetchMock = vi.fn(async (url: string) => url.endsWith('/api/auth/clerk-exchange')
      ? { ok: true, status: 200, json: async () => ({ token: tokenForUser('navigation_subject') }) }
      : { ok: false, status: 403, json: async () => ({ error: 'fixture unavailable' }) });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
    vi.resetModules();
    const diagnostics = await import('./lib/sessionHandoffDiagnostics');
    const gate = vi.spyOn(diagnostics, 'observeProtectedGate');
    try {
      const { default: App } = await import('./App');
      render(<App />);
      expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
      // Cross a public reference route so the protected gate genuinely
      // unmounts. Two protected routes may reuse the same React instance.
      act(() => window.history.pushState({}, '', '/ai-governance-evidence/registry'));
      expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
      gate.mockClear();
      act(() => window.history.pushState({}, '', '/ai-governance-evidence/project-governance'));
      expect(await screen.findByRole('heading', { name: /Project & file governance/i })).toBeTruthy();
      const mountedStates = gate.mock.calls.map(call => call[0]).filter(state => state !== 'not-mounted');
      expect(mountedStates.length).toBeGreaterThan(0);
      expect(mountedStates.every(state => state === 'ready')).toBe(true);
      expect(screen.queryByRole('heading', { name: 'Finishing sign-in…' })).toBeNull();
      expect(fetchMock.mock.calls.filter(call => call[0].endsWith('/api/auth/clerk-exchange'))).toHaveLength(1);
    } finally { gate.mockRestore(); }
  });

  it('does not restart the exchange when Clerk returns a new user object for the same subject', async () => {
    const exchangedToken = tokenForUser('same_clerk_subject');
    let resolveExchange!: (response: { ok: boolean; json: () => Promise<{ token: string }> }) => void;
    const exchangeResponse = new Promise<{ ok: boolean; json: () => Promise<{ token: string }> }>(resolve => {
      resolveExchange = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(exchangeResponse);
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'same_clerk_subject' };
    window.history.replaceState({}, '', '/ai-governance-evidence/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');
    const { rerender } = render(<App />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => {
      clerkState.user = { id: 'same_clerk_subject' };
      rerender(<App />);
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveExchange({ ok: true, json: async () => ({ token: exchangedToken }) });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(localStorage.getItem('gp_session_token')).toBe(exchangedToken);
  });

  it('shows the email sign-in fallback rather than a 404 when Clerk is not configured', async () => {
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Clerk sign-in is unavailable' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/not configured/i);
    expect(screen.queryByText(/not found/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with email' }));
    expect(screen.getByRole('button', { name: 'Send verification code' })).toBeTruthy();
  });

  it('routes an already signed-in Clerk user to completion instead of showing sign-in UI', async () => {
    let resolveExchange!: (response: { ok: boolean; json: () => Promise<{ token: string }> }) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { resolveExchange = resolve; })));
    clerkState.user = { id: 'active_clerk_subject' };
    window.history.replaceState({}, '', '/ai-governance-evidence/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    await waitFor(() => expect(window.location.pathname).toBe('/ai-governance-evidence/auth/complete'));
    expect(screen.queryByTestId('clerk-sign-in')).toBeNull();
    expect(screen.getByText(/waiting for a verified api session/i)).toBeTruthy();
    resolveExchange?.({ ok: true, json: async () => ({ token: tokenForUser('active_clerk_subject') }) });
  });

  it('completes only after a verified Clerk exchange and renders protected dashboard UI', async () => {
    const verifiedToken = tokenForUser('verified_dashboard_user');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ token: verifiedToken }),
    }));
    clerkState.user = { id: 'verified_dashboard_user' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard'));
    expect(screen.queryByText(/finishing sign-in/i)).toBeNull();
    expect(localStorage.getItem('gp_session_token')).toBe(verifiedToken);
  });

  it('ends a stalled completion request, bounds retries, and recovers on manual retry', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<(_url: string, _init?: RequestInit) => Promise<{
      ok: boolean; json: () => Promise<{ token: string }>;
    }>>(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'stalled_completion_actor' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(screen.getByRole('heading', { name: 'Could not finish sign-in' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/timed out.*retrying automatically/i);
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(screen.getAllByRole('alert').some(element => /timed out.*retry the session/i.test(element.textContent ?? ''))).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    fetchMock.mockImplementation(() => Promise.resolve({
      ok: true, json: async () => ({ token: tokenForUser('stalled_completion_actor') }),
    }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry session' })[0]);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByTestId('auth-protected-ready')).toBeTruthy();
    expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { Authorization: 'Bearer clerk-sdk-session-credential' },
    });
  });

  it('shows a recoverable error when browser session cleanup is blocked', async () => {
    clerkState.user = { id: 'storage_blocked_actor' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { default: App } = await import('./App');
    try {
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'Could not finish sign-in' })).toBeTruthy();
      expect(screen.getAllByRole('alert').some(element =>
        /browser.*storage|storage.*browser/i.test(element.textContent ?? ''))).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    } finally {
      remove.mockRestore();
    }
    fetchMock.mockResolvedValue({
      ok: true, json: async () => ({ token: tokenForUser('storage_blocked_actor') }),
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry session' })[0]);
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
  });

  it('shows a recoverable error when the verified API session cannot be stored', async () => {
    clerkState.user = { id: 'storage_write_blocked_actor' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'QuotaExceededError');
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ token: tokenForUser('storage_write_blocked_actor') }),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { default: App } = await import('./App');
    try {
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'Could not finish sign-in' })).toBeTruthy();
      expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
      expect(localStorage.getItem('gp_session_token')).toBeNull();
    } finally {
      write.mockRestore();
    }
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry session' })[0]);
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
  });

  it('keeps a rejected Clerk exchange on an explicit error state, never on public home', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'unauthorized' }),
    }));
    clerkState.user = { id: 'rejected_exchange_user' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Could not finish sign-in' })).toBeTruthy();
    expect(screen.getAllByRole('alert').some(alert => /api rejected.*401/i.test(alert.textContent ?? ''))).toBe(true);
    expect(window.location.pathname).toBe('/ai-governance-evidence/auth/complete');
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    expect(screen.queryByText(/otcomply intelligence layer/i)).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Retry session' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('completes offline OTP sign-in through the same route and reaches protected dashboard UI', async () => {
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
    const offlineToken = tokenForOfflineUser();
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith('/api/auth/send-otp')) {
        return Promise.resolve({ ok: true, json: async () => ({ sent: true }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ token: offlineToken, isAdmin: false }) });
    });
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue with email' }));
    fireEvent.change(screen.getByPlaceholderText('engineer@company.example'), { target: { value: 'offline@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));
    await screen.findByText(/a 6-digit code was sent/i);
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & sign in/i }));

    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard'));
    expect(localStorage.getItem('gp_session_token')).toBe(offlineToken);
  });

  it('re-exchanges the active Clerk account after a reload before protected UI is ready', async () => {
    localStorage.setItem('gp_session_token', tokenForUser('previous_page_user'));
    let resolveExchange!: (response: { ok: boolean; json: () => Promise<{ token: string }> }) => void;
    const fetchMock = vi.fn(() => new Promise(resolve => { resolveExchange = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'reload_subject' };
    window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    expect(screen.getByText(/finishing sign-in/i)).toBeTruthy();
    resolveExchange({ ok: true, json: async () => ({ token: tokenForUser('reload_subject') }) });
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
  });

  it('keeps signed-out visitors on the public home page', async () => {
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    window.history.replaceState({}, '', '/ai-governance-evidence/');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'CMMC and FedRAMP evidence, with its provenance intact.' })).toBeTruthy();
    expect(window.location.pathname).toBe('/ai-governance-evidence/');
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
  });

  it('redirects a stored unexpired API session from public home to the verified dashboard', async () => {
    localStorage.setItem('gp_session_token', tokenForOfflineUser());
    window.history.replaceState({}, '', '/ai-governance-evidence/');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe('/ai-governance-evidence/dashboard'));
    expect(screen.queryByText(/otcomply intelligence layer · fam-oic/i)).toBeNull();
  });

  it('withholds protected UI while Clerk loads and waits for the resolved new subject exchange', async () => {
    localStorage.setItem('gp_session_token', tokenForUser('previous_actor'));
    clerkState.isLoaded = false;
    const newActorToken = tokenForUser('resolved_new_actor');
    let resolveExchange!: (response: { ok: boolean; json: () => Promise<{ token: string }> }) => void;
    const fetchMock = vi.fn(() => new Promise(resolve => { resolveExchange = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
    vi.resetModules();
    const { default: App } = await import('./App');
    const { rerender } = render(<App />);

    expect(screen.getByRole('status').textContent).toMatch(/checking your signed-in account/i);
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      clerkState.user = { id: 'resolved_new_actor' };
      clerkState.isLoaded = true;
      rerender(<App />);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    expect(localStorage.getItem('gp_session_token')).toBeNull();

    await act(async () => {
      resolveExchange({ ok: true, json: async () => ({ token: newActorToken }) });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
    expect(localStorage.getItem('gp_session_token')).toBe(newActorToken);
  });

  it('keeps public home visible during Clerk loading even when an old actor JWT is stored', async () => {
    localStorage.setItem('gp_session_token', tokenForUser('previous_home_actor'));
    clerkState.isLoaded = false;
    window.history.replaceState({}, '', '/ai-governance-evidence/');
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'CMMC and FedRAMP evidence, with its provenance intact.' })).toBeTruthy();
    expect(window.location.pathname).toBe('/ai-governance-evidence/');
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
  });

  it('does not accept a stale Clerk JWT when Clerk has loaded as signed out', async () => {
    localStorage.setItem('gp_session_token', tokenForUser('signed_out_previous_actor'));
    clerkState.user = null;
    clerkState.isLoaded = true;
    window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in required' })).toBeTruthy();
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
  });

  it('continues to accept a valid offline OTP API JWT when Clerk is loaded as signed out', async () => {
    localStorage.setItem('gp_session_token', tokenForOfflineUser());
    clerkState.user = null;
    clerkState.isLoaded = true;
    window.history.replaceState({}, '', '/ai-governance-evidence/dashboard');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByTestId('auth-protected-ready')).toBeTruthy();
  });

  it('retains a failed Home exchange so the completion route shows the API error', async () => {
    clerkState.user = { id: 'home_exchange_failure_actor' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'unauthorized' }),
    }));
    window.history.replaceState({}, '', '/ai-governance-evidence/');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Could not finish sign-in' })).toBeTruthy();
    expect(screen.getAllByRole('alert').some(alert => /api rejected.*401/i.test(alert.textContent ?? ''))).toBe(true);
    expect(window.location.pathname).toBe('/ai-governance-evidence/auth/complete');
  });

  it.each([
    ['no token', null],
    ['expired API token', expiredOfflineToken()],
    ['stale Clerk token', tokenForUser('previous_signed_out_actor')],
  ])('shows an explicit no-session state on completion for signed-out Clerk users with %s', async (_label, token) => {
    if (token) localStorage.setItem('gp_session_token', token);
    clerkState.user = null;
    clerkState.isLoaded = true;
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'No active sign-in session' })).toBeTruthy();
    expect(window.location.pathname).toBe('/ai-governance-evidence/auth/complete');
    expect(screen.queryByText(/verifying your sign-in session/i)).toBeNull();
    expect(screen.queryByTestId('auth-protected-ready')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Public home' })).toBeTruthy();
  });

  it('offers sign-in and public-home navigation from the no-session completion state', async () => {
    clerkState.user = null;
    clerkState.isLoaded = true;
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByTestId('clerk-sign-in')).toBeTruthy();
    expect(window.location.pathname).toBe('/ai-governance-evidence/sign-in');
  });

  it('navigates back to public home from the no-session completion state', async () => {
    clerkState.user = null;
    clerkState.isLoaded = true;
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/complete');
    vi.resetModules();
    const { default: App } = await import('./App');
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Public home' }));
    expect(await screen.findByRole('heading', { name: 'CMMC and FedRAMP evidence, with its provenance intact.' })).toBeTruthy();
    expect(window.location.pathname).toBe('/ai-governance-evidence/');
  });
});