import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const clerkState = vi.hoisted(() => ({
  providerProps: null as Record<string, unknown> | null,
  user: null as { id: string } | null,
  listener: null as ((state: { user: { id: string } | null }) => void) | null,
}));

vi.mock('@clerk/react', async () => {
  const ReactModule = await import('react');
  const WouterModule = await import('wouter');
  return {
    ClerkProvider: ({ children, ...props }: { children: React.ReactNode } & Record<string, unknown>) => {
      clerkState.providerProps = props;
      const [location] = WouterModule.useLocation();
      return ReactModule.createElement(ReactModule.Fragment, null,
        ReactModule.createElement('span', { 'data-testid': 'clerk-router-path' }, location),
        children,
      );
    },
    SignIn: (props: { path: string; routing: string }) =>
      ReactModule.createElement('div', {
        'data-testid': 'clerk-sign-in',
        'data-path': props.path,
        'data-routing': props.routing,
      }, 'Clerk sign-in UI'),
    SignUp: (props: { path: string; routing: string }) =>
      ReactModule.createElement('div', {
        'data-testid': 'clerk-sign-up',
        'data-path': props.path,
        'data-routing': props.routing,
      }, 'Clerk sign-up UI'),
    useClerk: () => ({
      addListener: (callback: (state: { user: { id: string } | null }) => void) => {
        clerkState.listener = callback;
        return () => {
          if (clerkState.listener === callback) clerkState.listener = null;
        };
      },
      signOut: vi.fn(),
    }),
    useUser: () => ({ user: clerkState.user, isLoaded: true }),
  };
});

vi.mock('@clerk/react/internal', () => ({
  publishableKeyFromHost: (_hostname: string, publishableKey: string) => publishableKey,
}));

vi.mock('@clerk/themes', () => ({ shadcn: {} }));

const clerkRoutes = [
  ['/ai-governance-evidence/auth/sign-in', 'clerk-sign-in', '/ai-governance-evidence/auth/sign-in'],
  ['/ai-governance-evidence/auth/sign-in/sso-callback', 'clerk-sign-in', '/ai-governance-evidence/auth/sign-in'],
  ['/ai-governance-evidence/auth/sign-up', 'clerk-sign-up', '/ai-governance-evidence/auth/sign-up'],
  ['/ai-governance-evidence/auth/sign-up/verify-email-address', 'clerk-sign-up', '/ai-governance-evidence/auth/sign-up'],
] as const;

beforeEach(() => {
  vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_route-check');
  vi.stubEnv('VITE_CLERK_PROXY_URL', 'https://managed-proxy.example');
  vi.stubEnv('BASE_URL', '/ai-governance-evidence/');
  clerkState.providerProps = null;
  clerkState.user = null;
  clerkState.listener = null;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetModules();
});

function tokenForUser(userId: string): string {
  const payload = btoa(JSON.stringify({
    source: 'clerk',
    clerkUserId: userId,
    exp: Math.floor(Date.now() / 1000) + 3_600,
  })).replace(/=/g, '');
  return `header.${payload}.signature`;
}

describe('configured Clerk routes', () => {
  it.each(clerkRoutes)('renders the Clerk UI at %s', async (path, testId, expectedComponentPath) => {
    window.history.replaceState({}, '', path);
    vi.resetModules();
    const { default: App } = await import('./App');

    render(<App />);

    expect(clerkState.providerProps).not.toBeNull();
    expect(clerkState.providerProps?.publishableKey).toBe('pk_test_route-check');
    expect(clerkState.providerProps?.signInUrl).toBe('/ai-governance-evidence/auth/sign-in');
    expect(clerkState.providerProps?.signUpUrl).toBe('/ai-governance-evidence/auth/sign-up');
    expect(clerkState.providerProps?.proxyUrl).toBeUndefined();
    expect(screen.getByTestId('clerk-router-path').textContent).toBe(path.slice('/ai-governance-evidence'.length));
    const clerkUi = await screen.findByTestId(testId);
    expect(clerkUi.getAttribute('data-path')).toBe(expectedComponentPath);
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
    expect(screen.getByText(/verify an email address/i)).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Retry session' }));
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
    expect(screen.getByRole('button', { name: 'Retry session' })).toBeTruthy();
  });

  it('discards a stale exchange response when the canonical Clerk subject changes', async () => {
    let resolveOldExchange!: (response: { ok: boolean; json: () => Promise<{ token: string }> }) => void;
    const oldExchange = new Promise<{ ok: boolean; json: () => Promise<{ token: string }> }>(resolve => {
      resolveOldExchange = resolve;
    });
    const fetchMock = vi.fn()
      .mockReturnValueOnce(oldExchange)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: tokenForUser('user_current_subject') }),
      });
    vi.stubGlobal('fetch', fetchMock);
    clerkState.user = { id: 'user_previous_subject' };
    window.history.replaceState({}, '', '/ai-governance-evidence/auth/sign-in');
    vi.resetModules();
    const { default: App } = await import('./App');
    const { rerender } = render(<App />);

    expect(fetchMock).toHaveBeenCalledTimes(1);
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
    expect(localStorage.getItem('gp_session_token')).toBe(tokenForUser('user_current_subject'));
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
});