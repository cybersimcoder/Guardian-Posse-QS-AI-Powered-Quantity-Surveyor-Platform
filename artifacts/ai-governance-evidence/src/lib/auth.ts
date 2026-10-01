/**
 * Thin helpers for the API session token stored in localStorage.
 * Dispatches a "gp-auth-changed" CustomEvent whenever the token changes
 * so any component that cares (e.g. useIsAdmin) can re-probe without polling.
 */

const KEY = 'gp_session_token';
const LEGACY_KEY = 'gp_token';

export function hasClerkProviderConfig(publishableKey?: string | null): boolean {
  return Boolean(publishableKey?.trim());
}

/** Ignore the managed Clerk proxy during Vite previews; production keeps it. */
export function clerkProxyUrlForEnvironment(
  isDevelopment: boolean,
  configuredProxyUrl?: string,
): string | undefined {
  return isDevelopment ? undefined : configuredProxyUrl;
}

export class ClerkExchangeError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'ClerkExchangeError';
  }
}

export function getToken(): string | null {
  try {
    const token = localStorage.getItem(KEY);
    if (token) return token;
    // Upgrade the legacy API-client key in place. This is only a token-key
    // migration; it does not infer or link an identity between auth systems.
    const legacyToken = localStorage.getItem(LEGACY_KEY);
    if (legacyToken) {
      localStorage.setItem(KEY, legacyToken);
      localStorage.removeItem(LEGACY_KEY);
    }
    return legacyToken;
  } catch { return null; }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(KEY, token);
    localStorage.removeItem(LEGACY_KEY);
    window.dispatchEvent(new CustomEvent('gp-auth-changed'));
  } catch {
    // Surface blocked storage to the caller so sign-in can't appear successful
    // when the app cannot retain the resulting session.
    throw new Error('Unable to store the sign-in session in this browser.');
  }
}

export function clearToken(options: { requestClerkSignOut?: boolean } = {}): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(LEGACY_KEY);
    window.dispatchEvent(new CustomEvent('gp-auth-changed'));
    if (options.requestClerkSignOut !== false) {
      window.dispatchEvent(new CustomEvent('gp-auth-signout-request'));
    }
  } catch {
    throw new Error('Unable to clear the sign-in session from this browser.');
  }
}

/** Exchange the browser's verified Clerk session cookie for the API JWT.
 * The server derives the subject and email from its verified Clerk session.
 */
export async function exchangeClerkSession(apiBase: string): Promise<string> {
  const response = await fetch(`${apiBase}/api/auth/clerk-exchange`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  const result = await response.json().catch(() => ({})) as { token?: string; error?: string };
  if (!response.ok) {
    throw new ClerkExchangeError(response.status, result.error ?? `Clerk session exchange failed (HTTP ${response.status}).`);
  }
  if (!result.token) throw new Error('Clerk session exchange returned no API token.');
  return result.token;
}

/** Decode the stored JWT payload without verifying the signature (client-side only). */
export function decodeTokenPayload(token: string): {
  email?: string;
  isAdmin?: boolean;
  exp?: number;
  source?: string;
  clerkUserId?: string;
} | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload as { email?: string; isAdmin?: boolean; exp?: number; source?: string; clerkUserId?: string };
  } catch {
    return null;
  }
}

/**
 * Returns the number of seconds until the token expires.
 * Returns null if the token has no exp claim.
 * Returns a negative number if already expired.
 */
export function tokenSecondsUntilExpiry(token: string): number | null {
  const payload = decodeTokenPayload(token);
  if (!payload?.exp) return null;
  return payload.exp - Math.floor(Date.now() / 1000);
}
