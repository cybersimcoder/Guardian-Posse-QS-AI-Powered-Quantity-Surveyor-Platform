import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth as useClerkAuth, useClerk, useUser } from "@clerk/react";
import { getApiBase } from "./api";
import { useLocalHubSession, type LocalHubSession } from "./localHubSession";
import { hubAuth } from "./hub-auth-mode";

// Offline Hub: use independently verified local platform accounts, not Clerk.
const isOfflineMode = hubAuth.local;

interface AuthContextValue {
  authSource?: "clerk" | "platform";
  localHub?: LocalHubSession;
  userEmail: string;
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
  const { signOut: clerkSignOut, openUserProfile } = useClerk();
  const { getToken: getClerkToken } = useClerkAuth();
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const isSignedIn = isLoaded && !!user;
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [apiSessionStatus, setApiSessionStatus] = useState<"loading" | "ready" | "error">("loading");

  function signOut() {
    localStorage.removeItem("gp_token");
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
    try {
      const clerkToken = await getClerkToken();
      if (!clerkToken) return null;
      const response = await fetch(`${getApiBase()}/api/auth/clerk-exchange`, {
        method: "POST",
        headers: { Authorization: `Bearer ${clerkToken}` },
      });
      if (!response.ok) return null;
      const data = await response.json() as { token?: string };
      const token = data.token ?? null;
      if (token) localStorage.setItem("gp_token", token);
      return token;
    } catch {
      return null;
    }
  }, [getClerkToken]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!user?.id) {
      localStorage.removeItem("gp_token");
      setApiSessionStatus("error");
      return;
    }
    let active = true;
    setApiSessionStatus("loading");
    getApiToken().then(token => {
      if (active) setApiSessionStatus(token ? "ready" : "error");
    });
    return () => { active = false; };
  }, [getApiToken, isLoaded, user?.id]);

  return (
      <AuthContext.Provider value={{ authSource: "clerk", userEmail: email, userId: user?.id, signOut, openBillingPortal,
        openAccountSettings: isSignedIn ? () => { openUserProfile(); } : undefined,
        isLoaded, isSignedIn, apiSessionStatus, getApiToken }}>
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
