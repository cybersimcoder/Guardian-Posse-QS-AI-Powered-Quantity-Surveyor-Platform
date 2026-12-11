import { hubAuth } from "./hub-auth-mode";

// Once the hosted provider is mounted, cached transport is usable only after
// that exact verified identity/session publishes it. Never reuse another user's
// persisted bearer during an account switch or API exchange failure.
let selectedHostedIdentity: string | null | undefined;
let publishedHostedIdentity: string | null = null;
let publishedHostedToken: string | null = null;
export function selectHostedApiIdentity(identity: string | null): void {
  if (selectedHostedIdentity !== identity && (!identity || publishedHostedIdentity !== identity)) {
    publishedHostedIdentity = null; publishedHostedToken = null;
    // Also protect older callers that still read transport directly.
    try { localStorage.removeItem("gp_token"); } catch { /* managed getter remains fail-closed */ }
  }
  selectedHostedIdentity = identity;
}
export function publishHostedApiToken(identity: string, token: string): boolean {
  if (selectedHostedIdentity !== identity) return false;
  localStorage.setItem("gp_token", token);
  publishedHostedIdentity = identity;
  publishedHostedToken = token;
  return true;
}
export function clearHostedApiToken(): void {
  publishedHostedIdentity = null;
  publishedHostedToken = null;
  localStorage.removeItem("gp_token");
}

export function getApiBase(): string {
  // Local/offline Hub builds serve the API directly at /api (e.g. behind nginx/8080),
  // never under Replit's multi-artifact /api-server prefix.
  if (hubAuth.local) return "";
  return (import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "").replace(
    "/guardian-qs",
    "/api-server"
  );
}

export function getStoredToken(): string | null {
  try {
    // Local platform sessions are separate from hosted Clerk sessions.
    if (hubAuth.error) return null;
    if (hubAuth.local) return localStorage.getItem("platform_token");
    if (selectedHostedIdentity !== undefined &&
        (!selectedHostedIdentity || selectedHostedIdentity !== publishedHostedIdentity)) return null;
    if (selectedHostedIdentity !== undefined && localStorage.getItem("gp_token") !== publishedHostedToken) return null;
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

export function logNav(page: string, action = "page_view"): boolean {
  const token = getStoredToken();
  if (!token) return false; // Authenticated navigation is emitted by NavLogger after session readiness.
  const base = getApiBase();
  fetch(`${base}/api/audit/nav`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    credentials: "omit",
    body: JSON.stringify({ page, action }),
  }).catch(() => {});
  return true;
}
