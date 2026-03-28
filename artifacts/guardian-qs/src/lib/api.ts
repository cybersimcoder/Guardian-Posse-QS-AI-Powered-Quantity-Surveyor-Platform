const SESSION_KEY = "kojie_user_email";

export function getStoredEmail(): string {
  return localStorage.getItem(SESSION_KEY) ?? "";
}

export function getApiBase(): string {
  return (import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "").replace(
    "/guardian-qs",
    "/api-server"
  );
}

export function apiHeaders(extra?: Record<string, string>): Record<string, string> {
  const email = getStoredEmail();
  const base: Record<string, string> = { "Content-Type": "application/json" };
  if (email) base["X-User-Email"] = email;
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
