/**
 * useGpToken — exchanges the Clerk userId for a SESSION_SECRET JWT
 * via /api/auth/clerk-exchange so protectedRouter routes (leadsAdmin, etc.)
 * work with the existing requireAuth + requireAdmin middleware chain.
 *
 * The token is cached in module scope for the lifetime of the page so we
 * only hit the exchange endpoint once per Clerk user per page load.
 */
import { useUser } from "@clerk/react";
import { useState, useEffect } from "react";

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE as string) ?? "";
}

// Module-level cache keyed by Clerk userId — survives re-renders/remounts
const _cache: Record<string, string> = {};

export function useGpToken(): string | null {
  const { user } = useUser();
  const [token, setToken] = useState<string | null>(
    user?.id ? (_cache[user.id] ?? null) : null,
  );

  useEffect(() => {
    if (!user?.id) return;

    // Already cached
    if (_cache[user.id]) {
      setToken(_cache[user.id]);
      return;
    }

    const apiBase = getApiBase();
    fetch(`${apiBase}/api/auth/clerk-exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clerkUserId: user.id }),
    })
      .then(r => r.json())
      .then((data: { token?: string }) => {
        if (data.token) {
          _cache[user.id] = data.token;
          setToken(data.token);
        }
      })
      .catch(err => console.error("[useGpToken] exchange failed:", err));
  }, [user?.id]);

  return token;
}
