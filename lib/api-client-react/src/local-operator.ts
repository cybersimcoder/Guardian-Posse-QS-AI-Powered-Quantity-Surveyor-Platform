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
  role: "viewer" | "operator" | "admin" | "superAdmin";
  identityKind: "installation-local-operator" | "authenticated-local-owner" | "authenticated-local-account";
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
  const operator = u?.role === "operator" && u.identityKind === "installation-local-operator";
  const owner = (u?.role === "admin" || u?.role === "superAdmin") && u.identityKind === "authenticated-local-owner";
  const account = !!u && ["viewer", "operator", "admin", "superAdmin"].includes(u.role ?? "") &&
    (u.identityKind === undefined || u.identityKind === "authenticated-local-account");
  if (!u || typeof u.id !== "string" || typeof u.email !== "string" || typeof u.name !== "string"
    || (!operator && !owner && !account)) {
    throw new Error("The Hub returned an invalid installation-operator response.");
  }
  return { ...u, identityKind: u.identityKind ?? "authenticated-local-account" } as LocalOperatorUser;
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

let inflight: { base: string; epoch: number; promise: Promise<LocalOperatorUser> } | null = null;
let sessionEpoch = 0;
let accountAttempt = 0;

function checkedApiBase(apiUrl: string): string {
  const base = apiUrl.replace(/\/+$/, "");
  const endpoint = new URL(base, window.location.origin);
  if (!LOOPBACK.has(endpoint.hostname) || endpoint.hostname !== window.location.hostname ||
    !["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password ||
    endpoint.search || endpoint.hash || !/\/api$/.test(endpoint.pathname)) {
    throw new Error("Installation-operator credentials must stay on this Hub's loopback host.");
  }
  return base;
}

function storeVerifiedToken(token: string) {
  const changed = localStorage.getItem("platform_token") !== token ||
    localStorage.getItem("gp_token") !== token || localStorage.getItem("gp_session_token") !== token;
  localStorage.setItem("platform_token", token);
  localStorage.setItem("gp_token", token);
  localStorage.setItem("gp_session_token", token);
  if (changed) {
    window.dispatchEvent(new Event(LOCAL_OPERATOR_CHANGED_EVENT));
    window.dispatchEvent(new CustomEvent("gp-auth-changed"));
  }
}

/** Decoded hint only PREVENTS falling back to a less-privileged guest session. */
function ownerTokenHint(token: string): boolean {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "="))).macOwner === true;
  } catch { return false; }
}

/** An unverified hint can only prevent guest replacement, never grant rights. */
function accountTokenHint(token: string): boolean {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const p = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return p.source === "platform" && p.localOperator !== true && p.macOwner !== true;
  } catch { return false; }
}

export type LocalAccountMfaKind = "enroll" | "challenge" | "inline_totp";

export class LocalAccountMfaRequiredError extends Error {
  readonly kind: LocalAccountMfaKind;
  readonly token: string;
  readonly email: string;
  constructor(kind: LocalAccountMfaKind, token: string, email: string, message?: string) {
    super(
      message ??
        (kind === "enroll"
          ? "Offline authenticator MFA enrollment is required for this local account."
          : "Enter your 6-digit authenticator code to complete local sign-in."),
    );
    this.name = "LocalAccountMfaRequiredError";
    this.kind = kind;
    this.token = token;
    this.email = email;
  }
}

export interface LocalAccountMfaEnrollmentStart {
  manualEntryKey: string;
  otpauthUri: string;
  recoveryCodes: string[];
}

/** Existing local credentials only; no role changes or key import. */
export async function authenticateLocalAccount(
  apiUrl: string, fields: { email: string; password: string; totpCode?: string } | { code: string },
): Promise<LocalOperatorUser> {
  const handoff = "code" in fields;
  if (handoff && !/^[A-Za-z0-9_-]{43}$/.test(fields.code))
    throw new Error("Enter a valid one-use owner handoff, not a private key.");
  const payload: Record<string, string> = handoff
    ? { code: fields.code }
    : {
        email: fields.email,
        password: fields.password,
        ...(fields.totpCode ? { totpCode: fields.totpCode } : {}),
      };
  return localAccountGrant(apiUrl, handoff ? "mac-owner/claim" : "login", payload, handoff);
}

async function adoptVerifiedToken(
  base: string,
  token: string,
  handoff: boolean,
  attempt: number,
  revision: number,
): Promise<LocalOperatorUser> {
  const verified = await readback(base, token);
  if (!verified.ok) throw new Error(`The local account could not be verified (HTTP ${verified.status}). No privileges have been granted.`);
  if (!verified.user ||
      (handoff && verified.user.identityKind !== "authenticated-local-owner") ||
      (!handoff && verified.user.identityKind === "installation-local-operator"))
    throw new Error("The local account could not be verified. No privileges have been granted.");
  if (attempt !== accountAttempt || revision !== sessionEpoch) throw new Error("Another account verification replaced this attempt.");
  ++sessionEpoch; // Invalidate older automatic grants before committing this identity.
  storeVerifiedToken(token);
  return verified.user;
}

async function localAccountGrant(apiUrl: string, action: string,
  fields: Record<string, string>, handoff = false): Promise<LocalOperatorUser> {
  if (!isLocalOperatorAccessEnabled()) throw new Error("Recovery is restricted to the local Hub computer.");
  const base = checkedApiBase(apiUrl);
  const attempt = ++accountAttempt;
  const revision = sessionEpoch;
  const response = await timed(`${base}/platform/${action}`, {
    method: "POST", credentials: "omit", cache: "no-store",
    headers: { "Content-Type": "application/json", ...(handoff ? { "X-GP-Local-Operator": "1" } : {}) },
    body: JSON.stringify(fields),
  });
  if (!response.ok) {
    if (response.status === 401 && action === "login") {
      try {
        const errBody = await response.json() as { error?: string; mfaRequired?: boolean; message?: string };
        if (errBody?.error === "mfa_required" || errBody?.mfaRequired === true) {
          throw new LocalAccountMfaRequiredError("inline_totp", "", fields.email ?? "", errBody.message);
        }
      } catch (inner) {
        if (inner instanceof LocalAccountMfaRequiredError) throw inner;
      }
    }
    throw new Error(action === "setup" && response.status === 409
      ? "Local account setup is already complete. Sign in to the existing account."
      : `Local account operation was refused (HTTP ${response.status}). No verified session was adopted. Check this Hub’s local account status before retrying.`);
  }
  const data = await response.json();
  if (data?.mfaEnrollmentRequired === true && typeof data.mfaEnrollToken === "string" && data.mfaEnrollToken) {
    throw new LocalAccountMfaRequiredError("enroll", data.mfaEnrollToken, data.user?.email ?? fields.email ?? "");
  }
  if (data?.mfaRequired === true && typeof data.mfaChallengeToken === "string" && data.mfaChallengeToken) {
    throw new LocalAccountMfaRequiredError("challenge", data.mfaChallengeToken, data.user?.email ?? fields.email ?? "");
  }
  if (typeof data?.token !== "string" || !data.token) throw new Error("No verified local session was issued.");
  return adoptVerifiedToken(base, data.token, handoff, attempt, revision);
}

export async function startLocalAccountMfaEnrollment(
  apiUrl: string,
  mfaEnrollToken: string,
): Promise<LocalAccountMfaEnrollmentStart> {
  if (!isLocalOperatorAccessEnabled()) throw new Error("Recovery is restricted to the local Hub computer.");
  const base = checkedApiBase(apiUrl);
  const response = await timed(`${base}/platform/mfa/enroll/start`, {
    method: "POST", credentials: "omit", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mfaEnrollToken }),
  });
  if (!response.ok) throw new Error(`MFA enrollment could not start (HTTP ${response.status}).`);
  const data = await response.json();
  if (typeof data?.manualEntryKey !== "string" || !data.manualEntryKey) {
    throw new Error("The Hub returned an invalid MFA enrollment response.");
  }
  return {
    manualEntryKey: data.manualEntryKey,
    otpauthUri: typeof data.otpauthUri === "string" ? data.otpauthUri : "",
    recoveryCodes: Array.isArray(data.recoveryCodes) ? data.recoveryCodes.filter((c: unknown): c is string => typeof c === "string") : [],
  };
}

export async function confirmLocalAccountMfaEnrollment(
  apiUrl: string,
  mfaEnrollToken: string,
  code: string,
): Promise<LocalOperatorUser> {
  if (!isLocalOperatorAccessEnabled()) throw new Error("Recovery is restricted to the local Hub computer.");
  const base = checkedApiBase(apiUrl);
  const attempt = ++accountAttempt;
  const revision = sessionEpoch;
  const response = await timed(`${base}/platform/mfa/enroll/confirm`, {
    method: "POST", credentials: "omit", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mfaEnrollToken, code }),
  });
  if (!response.ok) {
    throw new Error(`Invalid authenticator code (HTTP ${response.status}). Enter the current 6-digit code from your authenticator app.`);
  }
  const data = await response.json();
  if (typeof data?.token !== "string" || !data.token) throw new Error("No verified local session was issued.");
  return adoptVerifiedToken(base, data.token, false, attempt, revision);
}

export async function verifyLocalAccountMfaChallenge(
  apiUrl: string,
  mfaChallengeToken: string,
  input: { code?: string; recoveryCode?: string },
): Promise<LocalOperatorUser> {
  if (!isLocalOperatorAccessEnabled()) throw new Error("Recovery is restricted to the local Hub computer.");
  const base = checkedApiBase(apiUrl);
  const attempt = ++accountAttempt;
  const revision = sessionEpoch;
  const response = await timed(`${base}/platform/mfa/verify`, {
    method: "POST", credentials: "omit", cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mfaChallengeToken, ...input }),
  });
  if (!response.ok) {
    throw new Error(response.status === 429
      ? "Too many failed MFA attempts. Try again later or ask a superAdmin to reset MFA."
      : `MFA verification failed (HTTP ${response.status}). Check your code and try again.`);
  }
  const data = await response.json();
  if (typeof data?.token !== "string" || !data.token) throw new Error("No verified local session was issued.");
  return adoptVerifiedToken(base, data.token, false, attempt, revision);
}

export async function localAccountSetupStatus(apiUrl: string): Promise<boolean> {
  const base = checkedApiBase(apiUrl);
  const response = await timed(`${base}/platform/setup-status`, {
    credentials: "omit", cache: "no-store",
  });
  if (!response.ok) throw new Error("The local account setup state is unavailable.");
  const data = await response.json();
  if (typeof data.setupComplete !== "boolean") throw new Error("The local account setup state is invalid.");
  return data.setupComplete;
}

export async function establishLocalAccount(apiUrl: string, action: "setup" | "accept-invite",
  fields: Record<string, string>): Promise<LocalOperatorUser> {
  if (action !== "setup" && action !== "accept-invite") throw new Error("Unsupported account operation.");
  return localAccountGrant(apiUrl, action, fields);
}

export async function changeLocalAccountPassword(apiUrl: string,
  fields: { currentPassword: string; newPassword: string }): Promise<void> {
  if (!isLocalOperatorAccessEnabled()) throw new Error("Use the local Hub computer.");
  const base = checkedApiBase(apiUrl);
  const token = localStorage.getItem("platform_token");
  if (!token) throw new Error("Sign in to your human account first.");
  const verified = await readback(base, token);
  if (!verified.ok || !verified.user || verified.user.identityKind === "installation-local-operator")
    throw new Error("Sign in to your human account first. The installation operator has no account password.");
  const response = await timed(`${base}/platform/change-password`, {
    method: "POST", credentials: "omit", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(fields),
  });
  if (!response.ok) throw new Error(response.status === 401
    ? "The current password was not accepted. No password was changed."
    : `Password change was refused (HTTP ${response.status}).`);
  if ((await response.json()).ok !== true) throw new Error("The Hub did not confirm the password change.");
}

/**
 * Establish (or re-verify) the installation-operator session. `apiUrl` is the
 * API prefix (e.g. "/api" or "http://localhost:8080/api"). Throws on any failure;
 * there is no unauthenticated fallback.
 */
export function ensureLocalOperatorSession(apiUrl: string, opts: { renew?: boolean } = {}): Promise<LocalOperatorUser> {
  if (!isLocalOperatorAccessEnabled()) {
    return Promise.reject(new Error("Local operator access is not enabled for this build or host."));
  }
  let base: string;
  try {
    base = checkedApiBase(apiUrl);
  } catch (error) { return Promise.reject(error); }
  const revision = sessionEpoch;
  if (inflight?.base === base && inflight.epoch === revision) return inflight.promise;
  let expectedToken: string | null = null;
  try { expectedToken = localStorage.getItem("platform_token"); } catch { /* handled by storage checks below */ }
  const current = () => {
    if (revision !== sessionEpoch || localStorage.getItem("platform_token") !== expectedToken)
      throw new Error("Local account changed; recheck the current session.");
  };
  const promise = (async () => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const code = fragment.get("gp_mac_owner");
    if (code !== null) {
      fragment.delete("gp_mac_owner");
      const remaining = fragment.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${remaining ? "#" + remaining : ""}`);
      if (!/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error("Invalid native owner handoff. Reopen the native launcher.");
      const r = await timed(`${base}/platform/mac-owner/claim`, {
        method: "POST", credentials: "omit", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-GP-Local-Operator": "1" },
        body: JSON.stringify({ code }),
      });
      const g = await r.json() as { token?: string };
      if (!r.ok || typeof g?.token !== "string") throw new Error("Native owner unlock was refused. Reopen the enrolled Mac owner launcher.");
      const v = await readback(base, g.token);
      if (!v.ok || v.user?.identityKind !== "authenticated-local-owner") throw new Error("Native owner identity could not be verified.");
      current(); storeVerifiedToken(g.token);
      return v.user;
    }
    // A stored token is only a hint; verify it, and replace it when stale.
    let stored: string | null = null;
    try { stored = localStorage.getItem("platform_token"); } catch { /* ignore */ }
    if (stored && accountTokenHint(stored)) {
      const verified = await readback(base, stored);
      if (!verified.ok || verified.user?.identityKind !== "authenticated-local-account")
        throw new Error("Your existing local account needs verification. Sign in locally; operator access will not replace your account.");
      current(); storeVerifiedToken(stored);
      return verified.user;
    }
    if (stored && ownerTokenHint(stored)) {
      const v = await readback(base, stored);
      if (!v.ok || v.user?.identityKind !== "authenticated-local-owner")
        throw new Error("Owner access expired or was revoked. Reopen the native owner launcher; guest access will not replace your account.");
      const expiry = tokenExpiryMs(stored);
      if (opts.renew || expiry === null || expiry - Date.now() <= RENEW_BEFORE_EXPIRY_MS) {
        const r = await timed(`${base}/platform/mac-owner/renew`, { method: "POST", credentials: "omit",
          cache: "no-store", headers: { Authorization: `Bearer ${stored}` } });
        const g = await r.json() as { token?: string };
        if (!r.ok || typeof g?.token !== "string") throw new Error("Native owner renewal refused; reopen the native launcher.");
        const renewed = await readback(base, g.token);
        if (!renewed.ok || renewed.user?.identityKind !== "authenticated-local-owner")
          throw new Error("Renewed owner identity could not be verified.");
        current(); storeVerifiedToken(g.token);
        return renewed.user;
      }
      current(); storeVerifiedToken(stored);
      return v.user;
    }
    const expiry = stored ? tokenExpiryMs(stored) : null;
    const reusable = !!stored && !opts.renew && expiry !== null && expiry - Date.now() > RENEW_BEFORE_EXPIRY_MS;
    if (stored && reusable) {
      try {
        const v = await readback(base, stored);
        if (v.ok && v.user) {
          current();
          try { localStorage.setItem("gp_token", stored); localStorage.setItem("gp_session_token", stored); }
          catch { clearTokens(); throw new Error("Unable to store the installation-operator session in this browser."); }
          return v.user;
        }
      } catch { /* fall through to a fresh grant */ }
    }
    // Stale, near-expiry, unreadable or renewal requested: drop it and obtain a new grant.
    current();
    if (stored) { clearTokens(); expectedToken = null; }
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
    current();
    try {
      localStorage.setItem("gp_session_token", grant.token);
      localStorage.setItem("platform_token", grant.token);
      localStorage.setItem("gp_token", grant.token);
    } catch { clearTokens(); throw new Error("Unable to store the installation-operator session in this browser."); }
    try { window.dispatchEvent(new Event(LOCAL_OPERATOR_CHANGED_EVENT)); window.dispatchEvent(new CustomEvent("gp-auth-changed")); } catch { /* non-browser */ }
    return v.user;
  })().finally(() => { if (inflight?.promise === promise) inflight = null; });
  inflight = { base, epoch: revision, promise };
  return promise;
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

/** Carry owner access between enrolled local application origins, never cloud sites. */
export function installMacOwnerAppTransfers(apiUrl: string): () => void {
  if (!isLocalOperatorAccessEnabled()) return () => {};
  const base = checkedApiBase(apiUrl);
  const click = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const a = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.hasAttribute("download")) return;
    const to = new URL(a.href, window.location.href);
    if (!LOOPBACK.has(to.hostname) || to.hostname !== window.location.hostname ||
        !["http:", "https:"].includes(to.protocol) || to.username || to.password ||
        to.origin === window.location.origin || to.hash) return;
    const token = localStorage.getItem("platform_token");
    if (!token || !ownerTokenHint(token)) return;
    event.preventDefault();
    void (async () => {
      const v = await readback(base, token);
      if (!v.ok || v.user?.identityKind !== "authenticated-local-owner") throw new Error("Owner session is unavailable; reopen the native launcher.");
      const r = await timed(`${base}/platform/mac-owner/transfer`, {
        method: "POST", credentials: "omit", cache: "no-store",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ targetOrigin: to.origin }),
      });
      const g = await r.json() as { code?: string };
      if (!r.ok || typeof g?.code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(g.code))
        throw new Error("This application origin is not enrolled for owner access.");
      to.hash = new URLSearchParams({ gp_mac_owner: g.code }).toString();
      window.location.assign(to.href);
    })().catch(e => window.dispatchEvent(new CustomEvent("gp-native-owner-access-error", {
      detail: e instanceof Error ? e.message : "Local owner application transfer failed.",
    })));
  };
  document.addEventListener("click", click, true);
  return () => document.removeEventListener("click", click, true);
}
