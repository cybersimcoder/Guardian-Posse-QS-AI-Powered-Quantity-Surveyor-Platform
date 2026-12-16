import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth as useClerkAuth, useClerk, useUser } from "@clerk/react";
import { getApiBase, clearHostedApiToken, publishHostedApiToken, selectHostedApiIdentity } from "./api";
import { useLocalHubSession, type LocalHubSession } from "./localHubSession";
import { hubAuth } from "./hub-auth-mode";
import { ApiSessionError, exchangeApiSession, type ApiSessionFailure } from "./apiSessionExchange";

// Offline Hub: use independently verified local platform accounts, not Clerk.
const isOfflineMode = hubAuth.local;

interface AuthContextValue {
  authSource?: "clerk" | "platform";
  localHub?: LocalHubSession;
  userEmail: string;
  /** Verified SDK session reference for cache partitioning, never a bearer token. */
  apiSessionIdentity?: string;
  userId?: string;
  signOut: () => void;
  openBillingPortal?: () => void;
  /** Clerk-owned profile UI only; never grants local or application permissions. */
  openAccountSettings?: () => void;
  /** true after the selected session authority finishes its initial check */
  isLoaded: boolean;
  /** true only after the selected authentication authority verifies the user */
  isSignedIn: boolean;
  /** state of the verified session used by protected requests */
  apiSessionStatus: "loading" | "ready" | "error";
  /** Return the verified local token, or exchange the verified Clerk session. */
  getApiToken?: () => Promise<string | null>;
  apiSessionError?: ApiSessionFailure | null;
  reconnectApiSession?: () => Promise<void>;
  requestSignIn?: () => void;
  invalidateApiSession?: (reason?: ApiSessionFailure) => void;
  /** Changes with the verified browser session; contains no token or secret. */
  apiSessionEpoch?: number;
}

// Exported so page components can guard bare Clerk hook calls without importing
// from @clerk/react directly — which would crash on the Pi (no ClerkProvider).
export { isOfflineMode };

export const AuthContext = createContext<AuthContextValue>({
  userEmail: "",
  userId: undefined,
  signOut: () => {},
  openBillingPortal: undefined,
  isLoaded: true,
  isSignedIn: false,
  apiSessionStatus: "ready",
  getApiToken: async () => null,
});

// ── Online inner component — only ever rendered when ClerkProvider is present ─
function OnlineAuthProvider({ children }: { children: React.ReactNode }) {
  const { signOut: clerkSignOut, openSignIn, openUserProfile } = useClerk();
  const { getToken: getClerkToken, sessionId, userId: sessionUserId, isLoaded: sessionLoaded } = useClerkAuth();
  const providerToken = useRef(getClerkToken); providerToken.current = getClerkToken;
  const { user, isLoaded: userLoaded } = useUser();
  const isLoaded = !!userLoaded && !!sessionLoaded;
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const isSignedIn = isLoaded && !!user && user.id === sessionUserId && !!sessionId;
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [apiSessionStatus, setApiSessionStatus] = useState<"loading" | "ready" | "error">("loading");
  const [apiSessionError, setApiSessionError] = useState<ApiSessionFailure | null>(null);
  // A late response from an old account/session must never restore its API token.
  const blockedIdentity = useRef<string | null>(null);
  const rawIdentity = isSignedIn ? `${user!.id}:${sessionId}` : null;
  const identity = rawIdentity === blockedIdentity.current ? null : rawIdentity;
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  selectHostedApiIdentity(identity);
  const flight = useRef<{ identity: string; promise: Promise<string | null> } | null>(null);
  const cached = useRef<{ identity: string; token: string; until: number } | null>(null);
  const sessionEpoch = useRef({ identity, epoch: 0 });
  if (sessionEpoch.current.identity !== identity) {
    sessionEpoch.current = { identity, epoch: sessionEpoch.current.epoch + 1 };
    cached.current = null;
  }

  function signOut() {
    blockedIdentity.current = rawIdentity;
    currentIdentity.current = null;
    selectHostedApiIdentity(null);
    flight.current = null;
    cached.current = null;
    clearHostedApiToken();
    setApiSessionStatus("error");
    clerkSignOut({ redirectUrl: basePath || "/" });
  }

  async function openBillingPortal() {
    if (!email) return;
    try {
      const API_BASE = getApiBase();
      const token = localStorage.getItem("gp_token");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${API_BASE}/api/stripe/billing-portal`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.url) window.open(data.url, "_blank", "noopener");
    } catch {
      /* ignore */
    }
  }

  const getApiToken = useCallback(async (): Promise<string | null> => {
    const requestedIdentity = identity;
    if (!requestedIdentity || currentIdentity.current !== requestedIdentity) return null;
    if (cached.current?.identity === requestedIdentity && cached.current.until > Date.now())
      return cached.current.token;
    if (flight.current?.identity === requestedIdentity) return flight.current.promise;
    setApiSessionStatus("loading");
    setApiSessionError(null);
    const promise: Promise<string | null> = (async () => {
    try {
      const token = await exchangeApiSession({
        identity: requestedIdentity, getIdentity: () => currentIdentity.current,
        expectedUserId: sessionUserId!, expectedSessionId: sessionId!,
        getToken: () => providerToken.current(), url: `${getApiBase()}/api/auth/clerk-exchange`,
      });
      if (currentIdentity.current !== requestedIdentity) return null;
      if (!publishHostedApiToken(requestedIdentity, token)) return null;
      // Coalesce routine polling instead of repeatedly looking up the Clerk user.
      // This cache is not authority: each API operation still verifies its bearer.
      cached.current = { identity: requestedIdentity, token, until: Date.now() + 45000 };
      setApiSessionStatus("ready");
      setApiSessionError(null);
      return token;
    } catch (error) {
      if (currentIdentity.current !== requestedIdentity) return null;
      clearHostedApiToken();
      cached.current = null;
      setApiSessionStatus("error");
      setApiSessionError(error instanceof ApiSessionError ? error.code : "api_unavailable");
      return null;
    }
    })();
    flight.current = { identity: requestedIdentity, promise };
    const clearFlight = () => { if (flight.current?.promise === promise) flight.current = null; };
    void promise.then(clearFlight, clearFlight);
    return promise;
  }, [identity, sessionUserId, sessionId]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      clearHostedApiToken();
      cached.current = null;
      setApiSessionStatus("error");
      return;
    }
    let active = true;
    setApiSessionStatus("loading");
    getApiToken().then(token => {
      if (active) setApiSessionStatus(token ? "ready" : "error");
    });
    return () => { active = false; };
  }, [getApiToken, isLoaded, identity, isSignedIn]);

  return (
      <AuthContext.Provider value={{ authSource: "clerk", apiSessionIdentity: identity ?? undefined, userEmail: email, userId: user?.id, signOut, openBillingPortal, openAccountSettings: isSignedIn ? () => { openUserProfile(); } : undefined, isLoaded, isSignedIn, apiSessionStatus, apiSessionError, getApiToken,
        reconnectApiSession: async () => { cached.current = null; await getApiToken(); },
        requestSignIn: () => { void openSignIn(); },
        invalidateApiSession: (reason = "session_expired") => {
          cached.current = null; clearHostedApiToken();
          setApiSessionStatus("error"); setApiSessionError(reason);
        },
        apiSessionEpoch: sessionEpoch.current.epoch,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

function LocalAuthProvider({ children }: { children: React.ReactNode }) {
  const localHub = useLocalHubSession();
  return <AuthContext.Provider value={{
    authSource: "platform", localHub,
    userEmail: localHub.user?.email ?? "", userId: localHub.user?.id,
    signOut: localHub.signOut, isLoaded: localHub.loaded, isSignedIn: !!localHub.user,
    apiSessionStatus: !localHub.loaded ? "loading" : localHub.user ? "ready" : "error",
    getApiToken: async () => localHub.user ? localStorage.getItem("platform_token") : null,
    reconnectApiSession: localHub.refresh,
  }}>{children}</AuthContext.Provider>;
}

// ── Public export — safe to render with or without ClerkProvider ──────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isOfflineMode) {
    return <LocalAuthProvider>{children}</LocalAuthProvider>;
  }
  return <OnlineAuthProvider>{children}</OnlineAuthProvider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
