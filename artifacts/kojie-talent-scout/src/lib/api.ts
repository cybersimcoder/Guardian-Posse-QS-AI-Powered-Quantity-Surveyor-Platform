import { authHeaders, clearSession } from "./auth";

export const API_BASE = import.meta.env.BASE_URL.replace("/talent-scout/", "/api-server/api/");

async function jsonFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 401) {
    clearSession();
  }
  let body: any = null;
  try { body = await res.json(); } catch { /* non-json */ }
  if (!res.ok) {
    const msg = body?.error ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return body;
}

export async function fetchIntegrationsStatus() {
  return jsonFetch("recruiting/integrations/status");
}

export async function sendOtp(email: string): Promise<{ sent: boolean }> {
  return jsonFetch("auth/send-otp", { method: "POST", body: JSON.stringify({ email }) });
}

export async function verifyOtp(email: string, code: string): Promise<{ token?: string; isAdmin?: boolean; active?: boolean }> {
  return jsonFetch("auth/verify-otp", { method: "POST", body: JSON.stringify({ email, code }) });
}
