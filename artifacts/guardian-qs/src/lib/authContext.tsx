import { createContext, useContext, useEffect, useRef } from "react";
import { useClerk, useUser } from "@clerk/react";
import { getApiBase } from "./api";

// Offline Pi: no VITE_CLERK_PUBLISHABLE_KEY → skip all Clerk hooks entirely.
// The API server bypasses auth via ENCLAVE_OFFLINE=1 in that mode.
const isOfflineMode = !import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

interface AuthContextValue {
  userEmail: string;
  signOut: () => void;
  openBillingPortal?: () => void;
  /** true once Clerk has finished its initial load (always true in offline mode) */
  isLoaded: boolean;
  /** true when a user is actively signed in (always false in offline mode) */
  isSignedIn: boolean;
}

// Exported so page components can guard bare Clerk hook calls without importing
// from @clerk/react directly — which would crash on the Pi (no ClerkProvider).
export { isOfflineMode };

export const AuthContext = createContext<AuthContextValue>({
  userEmail: "",
  signOut: () => {},
  openBillingPortal: undefined,
  isLoaded: true,
  isSignedIn: false,
});

async function exchangeClerkToken(clerkUserId: string, apiBase: string): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase}/api/auth/clerk-exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clerkUserId }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data.token) {
      localStorage.setItem("gp_token", data.token);
      return true;
    }
    return false;
  } catch {
    // non-fatal — API calls will fail gracefully with 401; will retry next render
    return false;
  }
}

// ── Online inner component — only ever rendered when ClerkProvider is present ─
function OnlineAuthProvider({ children }: { children: React.ReactNode }) {
  const { signOut: clerkSignOut } = useClerk();
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const isSignedIn = isLoaded && !!user;
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const exchangedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !user?.id) return;
    if (exchangedRef.current === user.id) return;
    // Don't mark the exchange as done until it actually succeeds.
    // This allows the effect to retry on the next render if the API was temporarily down.
    const userId = user.id;
    const apiBase = getApiBase();
    exchangeClerkToken(userId, apiBase).then((ok) => {
      if (ok) exchangedRef.current = userId;
    });
  }, [isLoaded, user?.id]);

  function signOut() {
    localStorage.removeItem("gp_token");
    exchangedRef.current = null;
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
    <AuthContext.Provider value={{ userEmail: email, signOut, openBillingPortal, isLoaded, isSignedIn }}>
      {children}
    </AuthContext.Provider>
  );
}

// ── Public export — safe to render with or without ClerkProvider ──────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isOfflineMode) {
    // No ClerkProvider ancestor on the Pi — provide safe stub values.
    return (
      <AuthContext.Provider value={{ userEmail: "", signOut: () => {}, openBillingPortal: undefined, isLoaded: true, isSignedIn: false }}>
        {children}
      </AuthContext.Provider>
    );
  }
  return <OnlineAuthProvider>{children}</OnlineAuthProvider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
