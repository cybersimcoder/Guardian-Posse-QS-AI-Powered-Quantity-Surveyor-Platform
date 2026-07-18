import { createContext, useContext } from "react";
import { useClerk, useUser } from "@clerk/react";
import { getApiBase } from "./api";

interface AuthContextValue {
  userEmail: string;
  signOut: () => void;
  openBillingPortal?: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  userEmail: "",
  signOut: () => {},
  openBillingPortal: undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { signOut: clerkSignOut } = useClerk();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const basePath = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

  function signOut() {
    clerkSignOut({ redirectUrl: basePath || "/" });
  }

  async function openBillingPortal() {
    if (!email) return;
    try {
      const API_BASE = getApiBase();
      const res = await fetch(`${API_BASE}/api/stripe/billing-portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        credentials: "include",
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

export function useAuth() {
  return useContext(AuthContext);
}
