/**
 * Hub token utilities — GP-#2102 GHNDASH-CR session layer
 *
 * The Hub pages (Mac Hub Readiness, Fleet Sovereign Ops, Mission Ops Center,
 * Hub Provision Panel) need a platform JWT ("gp_token") signed with
 * SESSION_SECRET, not the Clerk JWT.  The `authContext` exchanges Clerk → gp_token
 * once at sign-in, but the exchange can be slow or temporarily fail.
 *
 * This module provides:
 *   hubFetch()          — drop-in fetch that attaches the token and retries on 401/403
 *   getHubToken()       — reads gp_token from localStorage
 *   exchangeHubToken()  — calls /api/auth/clerk-exchange and persists the new token
 *   hubConnected()      — quick synchronous check (for UI badges)
 */

import { getApiBase } from "./api";

export function getHubToken(): string | null {
  try { return localStorage.getItem("gp_token"); } catch { return null; }
}

export function hubConnected(): boolean {
  return !!getHubToken();
}

/**
 * Exchange a Clerk userId for a platform JWT.
 * Stores the result in localStorage as "gp_token".
 * Returns true on success.
 */
export async function exchangeHubToken(clerkUserId: string): Promise<boolean> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/clerk-exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clerkUserId }),
    });
    if (!res.ok) return false;
    const data: { token?: string } = await res.json();
    if (data.token) {
      localStorage.setItem("gp_token", data.token);
      return true;
    }
    return false;
  } catch { return false; }
}

/**
 * Drop-in replacement for fetch on Hub-Local API calls.
 *
 * - Attaches `Authorization: Bearer <gp_token>` if a token is present.
 * - On 401 or 403: re-exchanges the Clerk userId for a fresh platform token
 *   and retries the request exactly once.
 *
 * Usage:
 *   const r = await hubFetch(`${API}api/mac-hub-readiness/stage`, opts, userId);
 */
export async function hubFetch(
  url: string,
  options: RequestInit,
  clerkUserId?: string | null,
): Promise<Response> {
  function withToken(token: string | null): RequestInit {
    const base = (options.headers ?? {}) as Record<string, string>;
    return {
      ...options,
      credentials: "include",
      headers: token ? { ...base, Authorization: `Bearer ${token}` } : base,
    };
  }

  const first = await fetch(url, withToken(getHubToken()));

  // On auth failure, try to get a fresh token and retry once
  if ((first.status === 401 || first.status === 403) && clerkUserId) {
    const ok = await exchangeHubToken(clerkUserId);
    if (ok) {
      return fetch(url, withToken(getHubToken()));
    }
  }

  return first;
}
