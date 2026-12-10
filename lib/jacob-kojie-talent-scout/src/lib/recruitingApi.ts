// Recruiting tool API helper for Talent Scout.
//
// The /recruiting/* endpoints in api-server resolve owner via `ownerOf(req)`:
// it prefers a verified email (from any accepted JWT, including Talent
// Scout's own OTP-issued token) and falls back to the `X-Recruiting-Session`
// UUID header treated as `guest:<uuid>`. We send BOTH headers on every call:
//   - signed-in /app/* users get tenant-scoped data tied to their email
//     (matches what `recruiter-agent.ts` writes when sending mail, creating
//     pipeline rows, etc., so the Pipeline/Inbox pages actually surface
//     server-side updates instead of resolving to a different guest tenant).
//   - anonymous public Jobs visitors still work via the UUID fallback.
// Previously this helper sent only the UUID, so a signed-in user's Pipeline
// page was effectively looking at an empty guest workspace while their real
// data lived under the email-keyed tenant.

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
  // Lazy-import to avoid a circular dep with auth.ts at module load.
  let auth: Record<string, string> = {};
  try {
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("kojie_ts_token") : null;
    if (token) auth = { Authorization: `Bearer ${token}` };
  } catch { /* SSR / private mode — fall through to guest-only */ }
  return {
    "Content-Type": "application/json",
    "X-Recruiting-Session": getRecruitingSessionId(),
    ...auth,
    ...(extra ?? {}),
  };
}
