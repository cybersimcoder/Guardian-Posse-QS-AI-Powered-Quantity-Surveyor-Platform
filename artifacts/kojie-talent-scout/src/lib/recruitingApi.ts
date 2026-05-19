// Recruiting tool API helper for Talent Scout.
//
// The /recruiting/* endpoints in api-server accept either a verified email
// (signed-in guardian-qs JWT) OR an X-Recruiting-Session UUID treated as
// `guest:<uuid>`. Talent Scout doesn't share guardian-qs's JWT secret, so we
// use the guest-UUID path uniformly: anonymous public Jobs visitors and
// authenticated /app/* users both bind their data to a localStorage UUID.
//
// Consequence: a signed-in user's recruiting data does NOT follow them across
// browsers (same as kojie-tools today). Sign-in here gates access to
// expensive Apollo/Hunter calls — it is not a multi-device data sync. If we
// later want cross-device persistence we should add talent-scout JWT
// verification to api-server's recruiting auth resolver.

// See artifacts/kojie-talent-scout/src/lib/api.ts for the full explanation of
// why this base differs between dev and prod. TL;DR: in dev the workspace
// proxy strips `/api-server/*`; in prod the api-server is the root service
// and `/api-server/*` falls through to a SPA static handler returning HTML.
const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
export const API_BASE = (import.meta as any).env?.PROD
  ? ""
  : BASE.replace("/talent-scout", "/api-server");

const SESSION_KEY = "ts_recruiting_session";

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch { /* fall through */ }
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
