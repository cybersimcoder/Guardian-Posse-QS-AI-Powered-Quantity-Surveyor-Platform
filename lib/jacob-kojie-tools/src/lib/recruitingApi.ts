// Recruiting tool API helper for kojie-tools.
//
// The /recruiting/* endpoints live in api-server and were originally scoped to
// signed-in guardian-qs users via JWT. They're now mounted publicly so the
// tool is free to use from kojie-tools — but per-user data (contacts,
// pipeline, notes) still needs to be private to each browser. To do that,
// every kojie-tools client mints a stable random UUID once and sends it on
// every request as `X-Recruiting-Session`. The backend treats that as
// `guest:<uuid>` and uses it everywhere it would otherwise use the user's
// email. UUID is generated with `crypto.randomUUID()` and stored in
// localStorage. Clearing site data resets the workspace — that's intentional.

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
export const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

const SESSION_KEY = "kj_recruiting_session";

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch { /* fall through */ }
  // Fallback for very old browsers — 32 hex chars from Math.random.
  let id = "";
  for (let i = 0; i < 32; i++) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}

export function getRecruitingSessionId(): string {
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    if (stored && /^[A-Za-z0-9_-]{8,64}$/.test(stored)) return stored;
    const fresh = makeId();
    localStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    // localStorage unavailable (private mode w/ quota) — use a non-persistent
    // id for this page load so the tool still functions.
    return makeId();
  }
}

export function recruitingHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-Recruiting-Session": getRecruitingSessionId(),
    ...(extra ?? {}),
  };
}
