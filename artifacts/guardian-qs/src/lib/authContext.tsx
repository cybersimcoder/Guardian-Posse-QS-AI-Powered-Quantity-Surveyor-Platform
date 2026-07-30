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
}

export const AuthContext = createContext<AuthContextValue>({
  userEmail: "",
  signOut: () => {},
  openBillingPortal: undefined,
});

async function exchangeClerkToken(clerkUserId: string, apiBase: string): Promise<void> {
  try {
    const res = await fetch(`${apiBase}/api/auth/clerk-exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clerkUserId }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.token) {
      localStorage.setItem("gp_token", data.token);
    }
  } catch {
    // non-fatal — API calls will fail gracefully with 401
  }
}

// ── Online inner component — only ever rendered when ClerkProvider is present ─
function OnlineAuthProvider({ children }: { children: React.ReactNode }) {
  const { signOut: clerkSignOut } = useClerk();
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const exchangedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !user?.id) return;
    if (exchangedRef.current === user.id) return;
    exchangedRef.current = user.id;
    const apiBase = getApiBase();
    exchangeClerkToken(user.id, apiBase);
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
    <AuthContext.Provider value={{ userEmail: email, signOut, openBillingPortal }}>
      {children}
    </AuthContext.Provider>
  );
}

// ── Public export — safe to render with or without ClerkProvider ──────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isOfflineMode) {
    // No ClerkProvider ancestor on the Pi — provide safe stub values.
    return (
      <AuthContext.Provider value={{ userEmail: "", signOut: () => {}, openBillingPortal: undefined }}>
        {children}
      </AuthContext.Provider>
    );
  }
  return <OnlineAuthProvider>{children}</OnlineAuthProvider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
