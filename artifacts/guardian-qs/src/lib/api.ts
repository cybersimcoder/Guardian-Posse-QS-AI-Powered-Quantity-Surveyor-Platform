export function getApiBase(): string {
  return (import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "").replace(
    "/guardian-qs",
    "/api-server"
  );
}

export function getStoredToken(): string | null {
  try {
    // Local platform sessions are separate from hosted Clerk sessions.
    if (!import.meta.env.VITE_CLERK_PUBLISHABLE_KEY) {
      const platformToken = localStorage.getItem("platform_token");
      if (platformToken) return platformToken;
    }
    return localStorage.getItem("gp_token");
  } catch {
    return null;
  }
}

export function apiHeaders(extra?: Record<string, string>): Record<string, string> {
  const base: Record<string, string> = { "Content-Type": "application/json" };
  const token = getStoredToken();
  if (token) base["Authorization"] = `Bearer ${token}`;
  return { ...base, ...(extra ?? {}) };
}

export function logNav(page: string, action = "page_view"): void {
  const base = getApiBase();
  fetch(`${base}/api/audit/nav`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ page, action }),
  }).catch(() => {});
}
