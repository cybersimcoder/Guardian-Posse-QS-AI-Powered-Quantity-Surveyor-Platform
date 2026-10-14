/**
 * Login-free access for the installed offline Hub, Hub computer only.
 * Enabled ONLY when VITE_GP_AUTH_MODE=local AND VITE_GP_LOCAL_OPERATOR_ACCESS=loopback
 * AND the browser hostname is loopback. Never trusts a cached profile: the
 * token is stored only after a successful /platform/me readback.
 */
export interface LocalOperatorUser {
  id: string;
  email: string;
  name: string;
  role: "operator";
  identityKind: "installation-local-operator";
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const TIMEOUT_MS = 12_000;
export const LOCAL_OPERATOR_REFRESH_MS = 10 * 60_000;
/** Grants last 30 minutes; never keep reusing a token inside this window. */
const RENEW_BEFORE_EXPIRY_MS = 15 * 60_000;
export const LOCAL_OPERATOR_CHANGED_EVENT = "gp:local-operator-changed";

function tokenExpiryMs(token: string): number | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const exp = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "="))).exp;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch { return null; }
}

type Env = Record<string, string | undefined>;

// Vite statically rewrites the literal `import.meta.env`; keep it literal.
// @ts-ignore -- lib has no vite/client types; the consuming app bundler does.
const buildEnv = (): Env => (import.meta.env ?? {}) as Env;

export function isLocalOperatorAccessEnabled(
  env: Env = buildEnv(),
  hostname: string = typeof window === "undefined" ? "" : window.location.hostname,
): boolean {
  return env.VITE_GP_AUTH_MODE === "local"
    && env.VITE_GP_LOCAL_OPERATOR_ACCESS === "loopback"
    && LOOPBACK.has(hostname);
}

async function timed(url: string, init: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, redirect: "error", signal: controller.signal });
    // Keep the deadline through identity-body consumption, not just headers.
    const data = response.ok ? await response.json() : undefined;
    return { ok: response.ok, status: response.status, json: async () => data };
  }
  finally { clearTimeout(timer); }
}

function checked(value: unknown): LocalOperatorUser {
  const u = value as Partial<LocalOperatorUser> | null;
  if (!u || typeof u.id !== "string" || typeof u.email !== "string" || typeof u.name !== "string"
    || u.role !== "operator" || u.identityKind !== "installation-local-operator") {
    throw new Error("The Hub returned an invalid installation-operator response.");
  }
  return u as LocalOperatorUser;
}

function clearTokens() {
  try {
    localStorage.removeItem("platform_token");
    localStorage.removeItem("gp_token");
    localStorage.removeItem("gp_session_token");
    localStorage.removeItem("platform_user");
  } catch { /* storage unavailable */ }
}

async function readback(apiUrl: string, token: string): Promise<{ ok: boolean; status: number; user?: LocalOperatorUser }> {
  const r = await timed(`${apiUrl}/platform/me`, {
    headers: { Authorization: `Bearer ${token}` }, credentials: "omit", cache: "no-store",
  });
  if (!r.ok) return { ok: false, status: r.status };
  const data = await r.json() as { user?: unknown };
  return { ok: true, status: r.status, user: checked(data.user) };
}

let inflight: Promise<LocalOperatorUser> | null = null;

/**
 * Establish (or re-verify) the installation-operator session. `apiUrl` is the
 * API prefix (e.g. "/api" or "http://localhost:8080/api"). Throws on any failure;
 * there is no unauthenticated fallback.
 */
export function ensureLocalOperatorSession(apiUrl: string, opts: { renew?: boolean } = {}): Promise<LocalOperatorUser> {
  if (!isLocalOperatorAccessEnabled()) {
    return Promise.reject(new Error("Local operator access is not enabled for this build or host."));
  }
  if (inflight) return inflight;
  const base = apiUrl.replace(/\/+$/, "");
  try {
    const endpoint = new URL(base, window.location.origin);
    if (!LOOPBACK.has(endpoint.hostname) || endpoint.hostname !== window.location.hostname ||
      !["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash || !/\/api$/.test(endpoint.pathname)) {
      throw new Error("Installation-operator credentials must stay on this Hub's loopback host.");
    }
  } catch (error) { return Promise.reject(error); }
  inflight = (async () => {
    // A stored token is only a hint; verify it, and replace it when stale.
    let stored: string | null = null;
    try { stored = localStorage.getItem("platform_token"); } catch { /* ignore */ }
    const expiry = stored ? tokenExpiryMs(stored) : null;
    const reusable = !!stored && !opts.renew && expiry !== null && expiry - Date.now() > RENEW_BEFORE_EXPIRY_MS;
    if (stored && reusable) {
      try {
        const v = await readback(base, stored);
        if (v.ok && v.user) {
          try { localStorage.setItem("gp_token", stored); localStorage.setItem("gp_session_token", stored); }
          catch { clearTokens(); throw new Error("Unable to store the installation-operator session in this browser."); }
          return v.user;
        }
      } catch { /* fall through to a fresh grant */ }
    }
    // Stale, near-expiry, unreadable or renewal requested: drop it and obtain a new grant.
    if (stored) clearTokens();
    const r = await timed(`${base}/platform/local-operator`, {
      method: "POST", credentials: "omit", cache: "no-store",
      headers: { "X-GP-Local-Operator": "1" },
    });
    if (!r.ok) throw new Error(`Installation operator access was refused (HTTP ${r.status}).`);
    const grant = await r.json() as { token?: unknown; loginFree?: unknown; scope?: unknown; user?: unknown };
    if (typeof grant.token !== "string" || !grant.token || grant.loginFree !== true
      || grant.scope !== "hub-computer-only") {
      throw new Error("The Hub did not issue a valid installation-operator session.");
    }
    const v = await readback(base, grant.token);
    if (!v.ok || !v.user) throw new Error(`The installation-operator session could not be verified (HTTP ${v.status}).`);
    try {
      localStorage.setItem("gp_session_token", grant.token);
      localStorage.setItem("platform_token", grant.token);
      localStorage.setItem("gp_token", grant.token);
    } catch { clearTokens(); throw new Error("Unable to store the installation-operator session in this browser."); }
    try { window.dispatchEvent(new Event(LOCAL_OPERATOR_CHANGED_EVENT)); window.dispatchEvent(new CustomEvent("gp-auth-changed")); } catch { /* non-browser */ }
    return v.user;
  })().finally(() => { inflight = null; });
  return inflight;
}

/** Re-verify periodically; calls onChange(user|null, error). Returns a stop fn. */
/** Transport-only token after successful installation-operator readback. */
export async function getVerifiedLocalOperatorToken(apiUrl: string): Promise<string> {
  await ensureLocalOperatorSession(apiUrl);
  const token = localStorage.getItem("platform_token");
  if (!token) throw new Error("Installation operator session unavailable.");
  const verified = await readback(apiUrl.replace(/\/+$/, ""), token);
  if (!verified.ok || !verified.user) throw new Error("Installation operator session no longer verified.");
  return token;
}

export function startLocalOperatorRefresh(
  apiUrl: string,
  onChange: (user: LocalOperatorUser | null, error: string | null) => void,
  intervalMs = LOCAL_OPERATOR_REFRESH_MS,
): () => void {
  const tick = () => ensureLocalOperatorSession(apiUrl)
    .then((u) => onChange(u, null))
    .catch((e) => onChange(null, e instanceof Error ? e.message : "Installation operator check failed."));
  const timer = setInterval(tick, intervalMs);
  return () => clearInterval(timer);
}
