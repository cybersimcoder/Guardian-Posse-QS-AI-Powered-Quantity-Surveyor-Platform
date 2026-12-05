// Which signed-in identity the command center activity log uses.
//
// The Grid signs people in two ways:
//   - Hosted builds use Clerk. The Clerk session is exchanged at
//     POST /api/auth/clerk-exchange for a short API session token, which is
//     kept in memory only (never stored).
//   - Local Hub builds use a local account token saved as `platform_token`.
// The server checks either one; this file only decides which to send. When no
// Clerk provider is mounted (local builds, tests), the local account is used.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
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

function useLocalActivityIdentity(): ActivityIdentity {
  const [token, setToken] = useState<string | null>(readPlatformToken);
  useEffect(() => {
    const sync = () => setToken(readPlatformToken());
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("focus", sync); };
  }, []);
  return useMemo<ActivityIdentity>(() => ({
    mode: "local",
    key: token ? `local:${token}` : "local:signed-out",
    loading: false,
    getCredential: async () => (token ? { kind: "token", token } : { kind: "signed-out" }),
  }), [token]);
}

export function useActivityIdentity(): ActivityIdentity {
  const provided = useContext(ActivityIdentityContext);
  const local = useLocalActivityIdentity();
  return provided ?? local;
}
