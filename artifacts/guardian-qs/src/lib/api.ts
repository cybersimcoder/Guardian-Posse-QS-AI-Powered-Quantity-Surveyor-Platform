const SESSION_KEY = "kojie_user_email";
const TOKEN_KEY = "kojie_session_token";

export function getStoredEmail(): string {
  return localStorage.getItem(SESSION_KEY) ?? "";
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function storeSession(email: string, token: string): void {
  localStorage.setItem(SESSION_KEY, email);
  if (token) localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

export function getApiBase(): string {
  return (import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "").replace(
    "/guardian-qs",
    "/api-server"
  );
}

export function apiHeaders(extra?: Record<string, string>): Record<string, string> {
  const email = getStoredEmail();
  const token = getStoredToken();
  const base: Record<string, string> = { "Content-Type": "application/json" };
  if (email) base["X-User-Email"] = email;
  if (token) base["Authorization"] = `Bearer ${token}`;
  return { ...base, ...(extra ?? {}) };
}

export function logNav(page: string, action = "page_view"): void {
  const email = getStoredEmail();
  if (!email) return;
  const base = getApiBase();
  fetch(`${base}/api/audit/nav`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ page, action }),
  }).catch(() => {});
}
