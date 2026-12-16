// Which signed-in identity the command center activity log uses.
//
// The Grid signs people in two ways:
//   - Hosted builds use Clerk. The Clerk session is exchanged at
//     POST /api/auth/clerk-exchange for a short API session token, which is
//     kept in memory only (never stored).
//   - Local Hub builds use a local account token saved as `platform_token`.
// The server checks either one; this file only decides which to send. When no
// Clerk provider is mounted (local builds, tests), the local account is used.
import { createContext, useContext, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { LOCAL_OPERATOR_CHANGED_EVENT } from "@workspace/api-client-react";
import { API_BASE } from "@/lib/api";

export type ActivityCredential =
  | { kind: "token"; token: string }
  | { kind: "signed-out" }
  | { kind: "refused" }
  | { kind: "unavailable" };

export interface ActivityIdentity {
  mode: "clerk" | "local";
  /** Changes whenever the signed-in account or session changes. */
  key: string;
  loading: boolean;
  getCredential: (signal: AbortSignal) => Promise<ActivityCredential>;
}

const ActivityIdentityContext = createContext<ActivityIdentity | null>(null);

function readPlatformToken(): string | null {
  try { return localStorage.getItem("platform_token"); } catch { return null; }
}

/** Mount inside ClerkProvider. Exchanges the Clerk session for an API session per request. */
export function ClerkActivityIdentityProvider({ children }: { children: ReactNode }) {
  const { getToken, isLoaded, isSignedIn, userId, sessionId } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const signedIn = !!(isLoaded && isSignedIn && userId);
  const value = useMemo<ActivityIdentity>(() => ({
    mode: "clerk",
    key: signedIn ? `clerk:${userId}|${sessionId ?? ""}` : "clerk:signed-out",
    loading: !isLoaded,
    getCredential: async (signal) => {
      if (!signedIn) return { kind: "signed-out" };
      const clerkToken = await getTokenRef.current();
      if (signal.aborted) return { kind: "unavailable" };
      if (!clerkToken) return { kind: "signed-out" };
      const res = await fetch(`${API_BASE}auth/clerk-exchange`, {
        method: "POST", credentials: "omit", cache: "no-store", signal,
        headers: { Authorization: `Bearer ${clerkToken}`, Accept: "application/json" },
      });
      if (res.status === 401 || res.status === 403) return { kind: "refused" };
      if (!res.ok) return { kind: "unavailable" };
      const body = await res.json() as { token?: unknown };
      return typeof body?.token === "string" && body.token ? { kind: "token", token: body.token } : { kind: "unavailable" };
    },
  }), [signedIn, isLoaded, userId, sessionId]);
  return <ActivityIdentityContext.Provider value={value}>{children}</ActivityIdentityContext.Provider>;
}

// Same-tab account changes do not fire `storage`. The shared local-operator
// code fires these events on switch and renewal; some Grid sign-in pages write
// the token without an event, so a short poll catches those too. Whatever the
// trigger, the identity key is re-read from storage on every render, so a new
// account never sees the previous account's feed.
const LOCAL_AUTH_EVENTS = ["storage", "focus", LOCAL_OPERATOR_CHANGED_EVENT, "gp-auth-changed"] as const;
export const LOCAL_TOKEN_POLL_MS = 1500;

function subscribeLocalToken(onChange: () => void): () => void {
  for (const name of LOCAL_AUTH_EVENTS) window.addEventListener(name, onChange);
  const timer = window.setInterval(onChange, LOCAL_TOKEN_POLL_MS);
  return () => {
    for (const name of LOCAL_AUTH_EVENTS) window.removeEventListener(name, onChange);
    window.clearInterval(timer);
  };
}

function useLocalActivityIdentity(): ActivityIdentity {
  const token = useSyncExternalStore(subscribeLocalToken, readPlatformToken, () => null);
  return useMemo<ActivityIdentity>(() => ({
    mode: "local",
    key: token ? `local:${token}` : "local:signed-out",
    loading: false,
    // Read storage at request time so a request never carries a replaced token.
    getCredential: async () => {
      const current = readPlatformToken();
      return current ? { kind: "token", token: current } : { kind: "signed-out" };
    },
  }), [token]);
}

export function useActivityIdentity(): ActivityIdentity {
  const provided = useContext(ActivityIdentityContext);
  const local = useLocalActivityIdentity();
  return provided ?? local;
}
