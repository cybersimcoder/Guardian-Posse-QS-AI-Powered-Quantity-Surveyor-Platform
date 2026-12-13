/**
 * Thin helpers for the API session token stored in localStorage.
 * Dispatches a "gp-auth-changed" CustomEvent whenever the token changes
 * so any component that cares (e.g. useIsAdmin) can re-probe without polling.
 */

import { observeHandoff } from './sessionHandoffDiagnostics';

const KEY = 'gp_session_token';
const LEGACY_KEY = 'gp_token';
const HUB_PORTAL_KEY = 'platform_token';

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
  constructor(readonly status: number, message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = 'ClerkExchangeError';
  }
}

export class SessionStorageError extends Error {
  constructor() {
    super('Browser storage is unavailable. Allow site storage for this site, then retry the session.');
    this.name = 'SessionStorageError';
  }
}

/** Safe, actionable diagnostics; never display credentials or provider payloads. */
export function clerkExchangeFailureMessage(error: unknown): string {
  if (error instanceof SessionStorageError) return error.message;
  if (error instanceof ClerkExchangeError) {
    if (error.message === 'verified_email_required')
      return 'Verify an email address on your Clerk account, then retry the API session.';
    if (error.message === 'clerk_token_unavailable')
      return 'Clerk could not supply an active session credential. Sign out and sign in again.';
    if (error.message === 'clerk_exchange_invalid_response')
      return `The API session service returned an unexpected response (HTTP ${error.status}). This is not a password rejection. Wait briefly, then retry the session.`;
    if (error.message === 'clerk_subject_mismatch')
      return 'The returned session did not match your signed-in account. Sign out and sign in again.';
    if (error.message === 'backend_temporarily_unavailable' || error.status === 500)
      return 'The session service is temporarily unavailable; this is not a password rejection. Wait a few seconds, then retry the API session.';
    if (error.status === 401)
      return 'The API rejected the Clerk session (HTTP 401). Retry for a fresh credential, or sign out and sign in again.';
    if (error.status === 408)
      return 'The sign-in request timed out. Check the connection, then retry the session.';
    if (error.status === 429)
      return 'The identity service is rate-limited. Wait a minute, then retry the session.';
    if (error.status >= 500)
      return 'The identity service is temporarily unavailable. Wait briefly, then retry the session.';
    return `The session request was denied (HTTP ${error.status}). Sign out and sign in again.`;
  }
  return 'Could not establish a verified API session. Check the connection and browser storage access, then retry.';
}

/** Honor both forms of Retry-After and the API's explicit cooldown. */
export function authRetryDelayMs(
  response: Pick<Response, 'status' | 'headers'>,
  body: { retryAfterMs?: unknown } = {},
): number | null {
  const delays: number[] = [];
  const header = response.headers?.get('Retry-After')?.trim();
  if (header) {
    const delay = /^\d+(?:\.\d+)?$/.test(header)
      ? Number(header) * 1000
      : Date.parse(header) - Date.now();
    if (Number.isFinite(delay) && delay >= 0) delays.push(delay);
  }
  if (typeof body.retryAfterMs === 'number' &&
      Number.isFinite(body.retryAfterMs) && body.retryAfterMs >= 0) {
    delays.push(body.retryAfterMs);
  }
  if (delays.length) return Math.max(1000, ...delays);
  return response.status === 429 ? 60_000 : null;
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
      return legacyToken;
    }
    return localStorage.getItem(HUB_PORTAL_KEY);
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
    throw new SessionStorageError();
  }
}

export function clearToken(options: { requestClerkSignOut?: boolean } = {}): void {
  try {
    const existing = localStorage.getItem(KEY) ?? localStorage.getItem(HUB_PORTAL_KEY);
    const isPlatformSession = existing ? decodeTokenPayload(existing)?.source === 'platform' : false;
    localStorage.removeItem(KEY);
    localStorage.removeItem(LEGACY_KEY);
    if (isPlatformSession) {
      localStorage.removeItem(HUB_PORTAL_KEY);
      localStorage.removeItem('platform_user');
    }
    observeHandoff('session-cleared');
    window.dispatchEvent(new CustomEvent('gp-auth-changed'));
    if (options.requestClerkSignOut !== false && !isPlatformSession) {
      window.dispatchEvent(new CustomEvent('gp-auth-signout-request'));
    }
  } catch {
    throw new SessionStorageError();
  }
}

export const CLERK_EXCHANGE_TIMEOUT_MS = 15_000;

/** Clerk verifies the browser credential server-side; no client identity fields
 * are trusted. Bound SDK token acquisition, network I/O, and body parsing alike.
 */
export async function exchangeClerkSession(
  apiBase: string,
  signal?: AbortSignal,
  getClerkToken?: () => Promise<string | null>,
): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const deadline = new Promise<never>((_, reject) => {
    onAbort = () => {
      controller.abort();
      reject(new DOMException('Session request cancelled.', 'AbortError'));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      controller.abort();
      reject(new ClerkExchangeError(408, 'clerk_exchange_timeout'));
    }, CLERK_EXCHANGE_TIMEOUT_MS);
  });
  try {
    const request = (async () => {
      if (controller.signal.aborted) throw new DOMException('Session request cancelled.', 'AbortError');
      const credential = getClerkToken ? await getClerkToken() : null;
      if (controller.signal.aborted) throw new DOMException('Session request cancelled.', 'AbortError');
      if (getClerkToken && !credential) throw new ClerkExchangeError(503, 'clerk_token_unavailable');
      observeHandoff('requesting-api-session');
      const response = await fetch(`${apiBase}/api/auth/clerk-exchange`, {
        method: 'POST',
        credentials: 'same-origin',
        signal: controller.signal,
        ...(credential ? { headers: { Authorization: `Bearer ${credential}` } } : {}),
      });
      observeHandoff('api-response', response.status);
      const result = await response.json().catch(() => {
        throw new ClerkExchangeError(response.status >= 400 ? response.status : 502, 'clerk_exchange_invalid_response');
      }) as { token?: string; error?: string; retryAfterMs?: unknown };
      if (!response.ok) {
        throw new ClerkExchangeError(
          response.status,
          result.error ?? `Clerk session exchange failed (HTTP ${response.status}).`,
          authRetryDelayMs(response, result) ?? undefined,
        );
      }
      if (typeof result?.token !== 'string' || !result.token)
        throw new ClerkExchangeError(502, 'clerk_exchange_invalid_response');
      return result.token;
    })();
    return await Promise.race([deadline, request]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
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
