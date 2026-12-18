import { useSyncExternalStore } from "react";
import { CrmSessionExchangeTimeout, requestCrmSessionExchange, type ClerkSessionCredentialGetter } from "./crm-session-exchange";

/**
 * CRM's API-session token lifecycle. Clerk's browser cookie is exchanged by the
 * API server. A Clerk SDK session credential may authenticate that exchange;
 * client-supplied user ids never establish identity.
 */
export const GP_SESSION_TOKEN_KEY = "gp_session_token";
const LEGACY_TOKEN_KEY = "gp_token";
const MAX_EXCHANGE_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 30_000;
const MAX_BROWSER_TIMEOUT_MS = 2_147_483_647;
export const CRM_IDENTITY_BOOTSTRAP_TIMEOUT_MS = 15_000;

export type GpAuthStatus = "loading" | "ready" | "signed-out" | "error";
export interface GpAuthState {
  status: GpAuthStatus;
  subject: string | null;
  token: string | null;
  error: string | null;
  retryAt: number | null;
}

const listeners = new Set<() => void>();
let clerkMode = false;
let clerkIdentityLoaded = false;
let state: GpAuthState = {
  status: "loading",
  subject: null,
  token: null,
  error: null,
  retryAt: null,
};
let generation = 0;
let activeController: AbortController | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let identityTimer: ReturnType<typeof setTimeout> | null = null;
let platformSnapshot: GpAuthState | null = null;
let cooldownUntil = 0;
let clerkCredentialGetter: ClerkSessionCredentialGetter | null = null;

export function isClerkAuthEnabled(): boolean {
  return clerkMode;
}

/** SDK loading is unknown identity, not a confirmed sign-out or actor switch. */
export function isConfirmedClerkActorChange(
  loaded: boolean, previous: string | null | undefined, current: string | null,
): boolean {
  return loaded && previous !== undefined && previous !== current;
}

function publish(next: GpAuthState) {
  state = next;
  listeners.forEach(listener => listener());
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("gp-auth-changed", { detail: next }));
    if (next.status === "ready") window.dispatchEvent(new Event("gp-auth-ready"));
  }
}

function clearIdentityTimer() {
  if (identityTimer) clearTimeout(identityTimer);
  identityTimer = null;
}

function watchIdentityBootstrap() {
  if (!clerkMode || clerkIdentityLoaded || identityTimer || state.status === "error") return;
  identityTimer = setTimeout(() => {
    identityTimer = null;
    if (!clerkMode || clerkIdentityLoaded) return;
    publish({
      ...state, status: "error", token: null, retryAt: null,
      error: "The sign-in service did not finish loading. Retry verification or reload CRM sign-in.",
    });
  }, CRM_IDENTITY_BOOTSTRAP_TIMEOUT_MS);
}

function clearTimers(includeIdentity = true) {
  if (expiryTimer) clearTimeout(expiryTimer);
  if (retryTimer) clearTimeout(retryTimer);
  expiryTimer = null;
  retryTimer = null;
  if (includeIdentity) clearIdentityTimer();
}

function clearStoredToken() {
  try {
    localStorage.removeItem(GP_SESSION_TOKEN_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // The state remains unauthenticated; callers will surface API failures.
  }
}

function persistToken(token: string) {
  try {
    localStorage.setItem(GP_SESSION_TOKEN_KEY, token);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    throw new Error("Unable to store the authenticated CRM session in this browser.");
  }
}

function decodePayload(token: string): Record<string, unknown> | null {
  try {
    const [header, payload, signature] = token.split(".");
    if (!header || !payload || !signature) return null;
    const encoded = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "="));
    return JSON.parse(decoded) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export interface GpSessionIdentity {
  email: string | null;
  name: string | null;
  role: string | null;
  source: string | null;
}

/** Read display identity claims from an active session JWT (display only; never grants authority). */
export function getGpSessionIdentity(token: string | null): GpSessionIdentity {
  if (!token) return { email: null, name: null, role: null, source: null };
  const payload = decodePayload(token);
  if (!payload) return { email: null, name: null, role: null, source: null };
  const str = (key: string) => {
    const value = payload[key];
    return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
  };
  return {
    email: str("email"),
    name: str("name") ?? str("fullName"),
    role: str("role"),
    source: str("source"),
  };
}

/** Clear the browser's Guardian CRM API session and notify listeners of sign-out. */
export function clearGpSession(): void {
  generation += 1;
  cooldownUntil = 0;
  activeController?.abort();
  activeController = null;
  clearTimers();
  clearStoredToken();
  platformSnapshot = null;
  publish({ status: "signed-out", subject: null, token: null, error: null, retryAt: null });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("gp-auth-signout-request"));
  }
}

export function isGpTokenValidForSubject(token: string, subject: string): boolean {
  const payload = decodePayload(token);
  return payload?.source === "clerk"
    && payload.clerkUserId === subject
    && typeof payload.exp === "number"
    && payload.exp > Math.floor(Date.now() / 1000);
}

function tokenExpiryMs(token: string): number | null {
  const exp = decodePayload(token)?.exp;
  return typeof exp === "number" ? exp * 1000 : null;
}

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
}

function retryDelay(response: Response, body: { retryAfterMs?: unknown }, attempt: number): number {
  const header = response.headers.get("Retry-After")?.trim();
  let indicated: number | null = null;
  if (header) {
    const parsed = /^\d+(?:\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
    if (Number.isFinite(parsed) && parsed >= 0) indicated = parsed;
  }
  if (typeof body.retryAfterMs === "number" && Number.isFinite(body.retryAfterMs) && body.retryAfterMs >= 0) {
    indicated = Math.max(indicated ?? 0, body.retryAfterMs);
  }
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(1000, indicated ?? 1000 * 2 ** (attempt - 1)));
}

function markReady(token: string, subject: string) {
  if (!isGpTokenValidForSubject(token, subject)) {
    throw new Error("The API session token is expired or belongs to a different Clerk account.");
  }
  persistToken(token);
  clearTimers();
  cooldownUntil = 0;
  publish({ status: "ready", subject, token, error: null, retryAt: null });
  const expiry = tokenExpiryMs(token);
  if (expiry != null) {
    // A 30-day API session exceeds the browser's ~24.8-day timer limit.
    // Long waits are checkpoints, not early exchanges of still-fresh tokens.
    const sessionGeneration = generation;
    const schedule = () => {
      const remaining = Math.max(0, expiry - Date.now() - 30_000);
      expiryTimer = setTimeout(() => {
        expiryTimer = null;
        if (generation !== sessionGeneration || !clerkMode || !clerkIdentityLoaded ||
          state.status !== "ready" || state.subject !== subject || state.token !== token) return;
        if (expiry - Date.now() - 30_000 > 0) schedule();
        else void exchangeClerkSession(subject, true);
      }, Math.min(remaining, MAX_BROWSER_TIMEOUT_MS));
    };
    schedule();
  }
}

async function exchangeClerkSession(subject: string, forced = false): Promise<void> {
  if (!clerkMode || !clerkIdentityLoaded || state.subject !== subject || state.status === "signed-out") return;
  if (state.status === "ready" && getGpSessionToken() && !forced) return;
  if (activeController && !forced) return;
  if (forced) {
    activeController?.abort();
    activeController = null;
    if (retryTimer) clearTimeout(retryTimer);
  }

  const requestGeneration = generation;
  let attempt = 0;
  const runAttempt = async (): Promise<void> => {
    if (requestGeneration !== generation || state.subject !== subject) return;
    attempt += 1;
    const controller = new AbortController();
    activeController = controller;
    try {
      const { response, body } = await requestCrmSessionExchange(
        `${getApiBase()}/api/auth/clerk-exchange`, controller, clerkCredentialGetter,
      );
      if (requestGeneration !== generation || state.subject !== subject) return;
      if (!response.ok) throw Object.assign(new Error(typeof body.error === "string" ? body.error : `CRM session exchange failed (HTTP ${response.status}).`), {
        response, body,
      });
      if (typeof body.token !== "string") throw new Error("CRM session exchange returned no API session token.");
      markReady(body.token, subject);
    } catch (error) {
      if ((controller.signal.aborted && !(error instanceof CrmSessionExchangeTimeout))
        || requestGeneration !== generation || state.subject !== subject) return;
      activeController = null;
      const response = (error as { response?: Response }).response;
      const body = (error as { body?: { retryAfterMs?: unknown } }).body ?? {};
      const delay = response ? retryDelay(response, body, attempt) : Math.min(MAX_RETRY_DELAY_MS, 1000 * 2 ** (attempt - 1));
      cooldownUntil = Date.now() + delay;
      if (attempt < MAX_EXCHANGE_ATTEMPTS) {
        const retryAt = cooldownUntil;
        publish({ ...state, status: "loading", token: null, error: error instanceof Error ? error.message : "CRM session exchange failed.", retryAt });
        retryTimer = setTimeout(() => { void runAttempt(); }, delay);
      } else {
        publish({
          ...state,
          status: "error",
          token: null,
          error: error instanceof Error ? error.message : "CRM session exchange failed.",
          retryAt: cooldownUntil,
        });
      }
    } finally {
      if (activeController === controller) activeController = null;
    }
  };
  await runAttempt();
}

/** Set up the auth mode synchronously, before any CRM consumer reads storage. */
export function setClerkAuthMode(enabled: boolean) {
  generation += 1;
  clearTimers();
  activeController?.abort();
  activeController = null;
  clerkCredentialGetter = null;
  clerkMode = enabled;
  clerkIdentityLoaded = false;
  cooldownUntil = 0;
  if (!enabled) {
    const token = getPlatformToken();
    publish({
      status: token ? "ready" : "signed-out",
      subject: null,
      token,
      error: null,
      retryAt: null,
    });
  } else {
    publish({ status: "loading", subject: null, token: null, error: null, retryAt: null });
    watchIdentityBootstrap();
  }
}

/** Keep loading non-authoritative: a prior browser JWT is never trusted for a new Clerk actor. */
export function setClerkIdentityLoaded(
  isLoaded: boolean,
  subject: string | null,
  getCredential: ClerkSessionCredentialGetter | null = null,
) {
  clerkIdentityLoaded = isLoaded;
  if (isLoaded) clearIdentityTimer();
  clerkCredentialGetter = isLoaded && subject ? getCredential : null;
  if (!clerkMode || !isLoaded) {
    if (clerkMode) {
      activeController?.abort();
      activeController = null;
      clearTimers(false);
      if (subject && state.subject && subject !== state.subject) {
        generation += 1;
        cooldownUntil = 0;
        clearStoredToken();
        publish({ status: "loading", subject, token: null, error: null, retryAt: null });
      } else if (state.status !== "loading" && state.status !== "error") {
        publish({ ...state, status: "loading", token: null, error: null });
      }
      watchIdentityBootstrap();
    }
    return;
  }
  if (!subject) {
    generation += 1;
    cooldownUntil = 0;
    activeController?.abort();
    activeController = null;
    clearTimers();
    clearStoredToken();
    publish({ status: "signed-out", subject: null, token: null, error: null, retryAt: null });
    return;
  }

  if (state.subject !== subject) {
    generation += 1;
    cooldownUntil = 0;
    activeController?.abort();
    activeController = null;
    clearTimers();
    clearStoredToken();
    publish({ status: "loading", subject, token: null, error: null, retryAt: null });
  }

  try {
    const existing = localStorage.getItem(GP_SESSION_TOKEN_KEY) ?? localStorage.getItem(LEGACY_TOKEN_KEY);
    if (existing && isGpTokenValidForSubject(existing, subject)) {
      markReady(existing, subject);
      return;
    }
    clearStoredToken();
  } catch {
    // Exchange proceeds; persistToken will report blocked storage explicitly.
  }
  void exchangeClerkSession(subject);
}

export function retryClerkSession() {
  if (clerkMode && !clerkIdentityLoaded) {
    clearIdentityTimer();
    publish({ ...state, status: "loading", token: null, error: null, retryAt: null });
    watchIdentityBootstrap();
    return;
  }
  if (clerkMode && state.subject) {
    if (Date.now() < cooldownUntil) {
      publish({ ...state, retryAt: cooldownUntil });
      return;
    }
    cooldownUntil = 0;
    publish({ status: "loading", subject: state.subject, token: null, error: null, retryAt: null });
    void exchangeClerkSession(state.subject, true);
  } else if (!clerkMode) {
    const token = getPlatformToken();
    publish({ status: token ? "ready" : "signed-out", subject: null, token, error: null, retryAt: null });
  }
}

function getPlatformToken(): string | null {
  try {
    const canonical = localStorage.getItem(GP_SESSION_TOKEN_KEY);
    if (canonical) {
      const expiry = tokenExpiryMs(canonical);
      if (expiry != null && expiry <= Date.now()) {
        clearStoredToken();
        return null;
      }
      return canonical;
    }
    const legacy = localStorage.getItem(LEGACY_TOKEN_KEY);
    if (legacy) {
      const expiry = tokenExpiryMs(legacy);
      if (expiry != null && expiry <= Date.now()) {
        clearStoredToken();
        return null;
      }
      localStorage.setItem(GP_SESSION_TOKEN_KEY, legacy);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
      return legacy;
    }
  } catch {
    return null;
  }
  return null;
}

/** Canonical session getter with guarded migration from the historical key. */
export function getGpSessionToken(): string | null {
  if (clerkMode) {
    if (state.status !== "ready" || !state.subject || !state.token
      || !isGpTokenValidForSubject(state.token, state.subject)) return null;
    try {
      return localStorage.getItem(GP_SESSION_TOKEN_KEY) === state.token ? state.token : null;
    } catch {
      return null;
    }
  }
  return getPlatformToken();
}

export function getGpAuthState(): GpAuthState {
  if (clerkMode) return state;
  const token = getPlatformToken();
  if (!platformSnapshot || platformSnapshot.token !== token) {
    platformSnapshot = { status: token ? "ready" : "signed-out", subject: null, token, error: null, retryAt: null };
  }
  return platformSnapshot;
}

export function subscribeGpAuth(listener: () => void): () => void {
  listeners.add(listener);
  const notifyExternalUpdate = () => listener();
  if (typeof window !== "undefined") {
    window.addEventListener("storage", notifyExternalUpdate);
    window.addEventListener("gp-auth-changed", notifyExternalUpdate);
    window.addEventListener("gp-auth-ready", notifyExternalUpdate);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", notifyExternalUpdate);
      window.removeEventListener("gp-auth-changed", notifyExternalUpdate);
      window.removeEventListener("gp-auth-ready", notifyExternalUpdate);
    }
  };
}

export function useGpAuthState(): GpAuthState {
  return useSyncExternalStore(subscribeGpAuth, getGpAuthState, () => ({
    status: "loading", subject: null, token: null, error: null, retryAt: null,
  }));
}