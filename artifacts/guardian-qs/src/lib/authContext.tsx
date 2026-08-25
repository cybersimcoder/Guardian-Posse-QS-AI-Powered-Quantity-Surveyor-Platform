import { createContext, useContext, useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/react";
import { getApiBase } from "./api";

// Offline Pi: no VITE_CLERK_PUBLISHABLE_KEY → skip all Clerk hooks entirely.
// The API server bypasses auth via ENCLAVE_OFFLINE=1 in that mode.
const isOfflineMode = !import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

interface AuthContextValue {
  userEmail: string;
  userId?: string;
  signOut: () => void;
  openBillingPortal?: () => void;
  /** true once Clerk has finished its initial load (always true in offline mode) */
  isLoaded: boolean;
  /** true when a user is actively signed in (always false in offline mode) */
  isSignedIn: boolean;
  /** state of the verified Clerk browser session used by protected requests */
  apiSessionStatus: "loading" | "ready" | "error";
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
});

// ── Online inner component — only ever rendered when ClerkProvider is present ─
function OnlineAuthProvider({ children }: { children: React.ReactNode }) {
  const { signOut: clerkSignOut } = useClerk();
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const isSignedIn = isLoaded && !!user;
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [apiSessionStatus, setApiSessionStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!isLoaded) return;
    // Browser API access is verified by Clerk's signed session cookie on the
    // API server. Never mint a bearer token from a client-provided user ID.
    setApiSessionStatus(user?.id ? "ready" : "error");
  }, [isLoaded, user?.id]);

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

  return (
      <AuthContext.Provider value={{ userEmail: email, userId: user?.id, signOut, openBillingPortal, isLoaded, isSignedIn, apiSessionStatus }}>
      {children}
    </AuthContext.Provider>
  );
}

// ── Public export — safe to render with or without ClerkProvider ──────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isOfflineMode) {
    // No ClerkProvider ancestor on the Pi — provide safe stub values.
    return (
      <AuthContext.Provider value={{ userEmail: "", userId: undefined, signOut: () => {}, openBillingPortal: undefined, isLoaded: true, isSignedIn: false, apiSessionStatus: "ready" }}>
        {children}
      </AuthContext.Provider>
    );
  }
  return <OnlineAuthProvider>{children}</OnlineAuthProvider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
