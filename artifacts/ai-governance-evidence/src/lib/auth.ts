/**
 * Thin helpers for the gp_session_token stored in localStorage.
 * Dispatches a "gp-auth-changed" CustomEvent whenever the token changes
 * so any component that cares (e.g. useIsAdmin) can re-probe without polling.
 */

const KEY = 'gp_session_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(KEY, token);
    window.dispatchEvent(new CustomEvent('gp-auth-changed'));
  } catch {
    // localStorage blocked (e.g. Safari private mode) — silent no-op
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new CustomEvent('gp-auth-changed'));
  } catch {
    // silent
  }
}

/** Decode the stored JWT payload without verifying the signature (client-side only). */
export function decodeTokenPayload(token: string): { email?: string; isAdmin?: boolean; exp?: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload as { email?: string; isAdmin?: boolean; exp?: number };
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
