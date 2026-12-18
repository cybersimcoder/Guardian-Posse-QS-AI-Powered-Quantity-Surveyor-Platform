import { createContext, useContext, type ReactNode } from "react";
import { clearGpSession, getGpSessionIdentity, useGpAuthState } from "@/lib/gp-auth";

export interface CrmAccountInfo {
  status: "loading" | "signed-in" | "signed-out";
  displayName: string | null;
  email: string | null;
  role: string | null;
  onSignOut: (() => Promise<void> | void) | null;
}

const CrmAccountContext = createContext<CrmAccountInfo | null>(null);

export function CrmAccountProvider({
  value,
  children,
}: {
  value: CrmAccountInfo;
  children: ReactNode;
}) {
  return (
    <CrmAccountContext.Provider value={value}>
      {children}
    </CrmAccountContext.Provider>
  );
}

function readStoredPlatformUser(): { name: string | null; email: string | null; role: string | null } {
  if (typeof window === "undefined") return { name: null, email: null, role: null };
  try {
    const token = localStorage.getItem("platform_token");
    if (!token) return { name: null, email: null, role: null };
    const raw = localStorage.getItem("platform_user");
    if (raw) {
      const parsed = JSON.parse(raw) as { name?: unknown; email?: unknown; role?: unknown };
      return {
        name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : null,
        email: typeof parsed.email === "string" && parsed.email.trim() ? parsed.email.trim() : null,
        role: typeof parsed.role === "string" && parsed.role.trim() ? parsed.role.trim() : null,
      };
    }
    const jwtIdentity = getGpSessionIdentity(token);
    return { name: jwtIdentity.name, email: jwtIdentity.email, role: jwtIdentity.role };
  } catch {
    return { name: null, email: null, role: null };
  }
}

/**
 * Returns the active Guardian CRM signed-in account and logout action.
 * Falls back cleanly to GP/platform session storage when rendered without a
 * Clerk provider (offline Hub, local VM, or unit tests).
 */
export function useCrmAccount(): CrmAccountInfo {
  const provided = useContext(CrmAccountContext);
  const auth = useGpAuthState();

  if (provided) return provided;

  if (auth.status === "loading") {
    return { status: "loading", displayName: null, email: null, role: null, onSignOut: null };
  }

  const tokenIdentity = auth.status === "ready" ? getGpSessionIdentity(auth.token) : null;
  const platformUser = readStoredPlatformUser();
  const hasPlatformUser = Boolean(platformUser.email || platformUser.name);

  if (auth.status === "ready" || hasPlatformUser) {
    return {
      status: "signed-in",
      displayName: tokenIdentity?.name ?? platformUser.name,
      email: tokenIdentity?.email ?? platformUser.email,
      role: tokenIdentity?.role ?? platformUser.role,
      onSignOut: () => {
        clearGpSession();
      },
    };
  }

  return { status: "signed-out", displayName: null, email: null, role: null, onSignOut: null };
}
