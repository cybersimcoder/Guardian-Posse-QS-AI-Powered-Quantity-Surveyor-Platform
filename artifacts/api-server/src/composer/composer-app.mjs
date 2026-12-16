// Dormant Fetch composition. Importing this module does not read environment,
// initialize a provider/database, mount a route or start a listener.
const PREFIX = "/api/white-label-customers";
const SUBJECT = /^user_[A-Za-z0-9_-]{1,200}$/;
const RESERVED = new Set(["me", "ready", "self-service", "api", "default",
  "guardian", "guardian-posse", "launch", "workspace"]);
export const LIMITATIONS = Object.freeze([
  "This isolated profile stores owner-only workspace branding and launch approvals.",
  "A launch approval opens a saved application workspace; it does not deploy another host or install Mac/Pi software.",
  "No product licenses, subscriptions, node assignments, telemetry or native acceptance are granted.",
  "Audit records and configuration checksums are not signatures or compliance certifications.",
]);
export function canonicalOrigin(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.origin === value && !u.port &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(u.hostname) &&
      !/^(localhost|127\.|0\.|169\.254\.)/.test(u.hostname);
  } catch { return false; }
}
export function validateComposerConfiguration(config) {
  if (!config || !canonicalOrigin(config.origin) || !canonicalOrigin(config.issuer) ||
      config.issuer.endsWith(".clerk.accounts.dev")) throw Error("composer_configuration_invalid");
  return Object.freeze({ origin: config.origin, issuer: config.issuer });
}
export function validSlug(value) {
  return typeof value === "string" && value.length <= 63 &&
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value) && !RESERVED.has(value);
}
const BRAND_KEYS = ["name", "tagline", "primaryColor", "secondaryColor", "backgroundColor"];
export function validBrand(body, partial = false) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      (partial && Object.keys(body).length === 0)) return false;
  if (!partial && (typeof body.name !== "string" || !body.name.trim())) return false;
  if ("name" in body && (typeof body.name !== "string" || !body.name.trim() || body.name.length > 160)) return false;
  if ("tagline" in body && (typeof body.tagline !== "string" || body.tagline.length > 240)) return false;
  if (Object.values(body).some(v => typeof v !== "string" || /[\u0000-\u001f\u007f]/.test(v))) return false;
  return ["primaryColor", "secondaryColor", "backgroundColor"].every(key =>
    !(key in body) || /^#[0-9a-f]{6}$/i.test(body[key]));
}
export function composerOperation(path, method) {
  if (path === `${PREFIX}/me` && method === "GET") return { name: "me" };
  if (path === `${PREFIX}/ready` && method === "GET") return { name: "ready" };
  if (path === `${PREFIX}/self-service` && method === "POST") return { name: "create" };
  const match = new RegExp(`^${PREFIX}/([^/]+)/(workspace|launch)$`).exec(path);
  if (!match || !validSlug(match[1])) return null;
  const name = match[2] === "workspace"
    ? method === "GET" ? "get" : method === "PATCH" ? "update" : null
    : method === "POST" ? "launch" : null;
  return name ? { name, slug: match[1] } : null;
}
const json = (status, value) => new Response(JSON.stringify(value), { status, headers: {
  "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
} });
class Refused extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
async function readBody(request, signal) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^(0|[1-9][0-9]{0,8})$/.test(length) || Number(length) > 4096)) {
    throw new Refused(413, "payload_too_large");
  }
  const chunks = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    const cancel = () => { void reader.cancel().catch(() => {}); };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      for (;;) {
        if (signal.aborted) throw Error("aborted");
        const { value, done } = await reader.read();
        if (signal.aborted) throw Error("aborted");
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { cancel(); throw new Refused(413, "payload_too_large"); }
        chunks.push(value);
      }
    } finally {
      signal.removeEventListener("abort", cancel);
      reader.releaseLock();
    }
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch { throw new Refused(400, "invalid_json"); }
}

/** verifySession must verify a live Clerk session cryptographically and fetch
 * verified identity from Clerk. A decoded JWT, cookie or input email is not an
 * identity. Repositories scope every operation to issuer + stable subject.
 */
export function createComposerApp(configuration, { verifySession, repository, now = Date.now,
  timeoutMs = 6000 }) {
  const config = validateComposerConfiguration(configuration);
  if (typeof verifySession !== "function" || !repository ||
      !Number.isInteger(timeoutMs) || timeoutMs < 10 || timeoutMs > 6000) {
    throw Error("composer_dependencies_invalid");
  }
  let windowStart = 0, attempts = 0;
  return async request => {
    let timer;
    const abort = new AbortController();
    const disconnected = () => abort.abort();
    try {
      const url = new URL(request.url);
      const op = composerOperation(url.pathname, request.method);
      if (!op || url.search || url.hash || /[%\\]/.test(url.pathname)) {
        return json(404, { error: "route_unavailable" });
      }
      if (url.origin !== config.origin ||
          (request.headers.has("origin") && request.headers.get("origin") !== config.origin) ||
          request.headers.get("sec-fetch-site") === "cross-site") {
        return json(403, { error: "origin_not_allowed" });
      }
      // No cookies are used for authentication; mutating browser requests must
      // additionally identify this canonical Origin.
      if (request.method !== "GET" && request.headers.get("origin") !== config.origin) {
        return json(403, { error: "origin_required" });
      }
      if (request.method === "GET" && request.body) return json(400, { error: "unexpected_body" });
      if (now() - windowStart >= 60_000) { windowStart = now(); attempts = 0; }
      if (++attempts > 120) return json(429, { error: "composer_rate_limited" });
      if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
        request.headers.get("authorization") ?? "") ||
        (request.headers.get("authorization") ?? "").length > 8192) {
        return json(401, { error: "verified_identity_required" });
      }
      request.signal.addEventListener("abort", disconnected, { once: true });
      if (request.signal.aborted) return json(503, { error: "composer_request_aborted", outcome: "unconfirmed" });
      const work = (async () => {
        const identity = await verifySession(request);
        if (!identity || identity.issuer !== config.issuer ||
            !SUBJECT.test(identity.subject ?? "") || identity.azp !== config.origin ||
            !Number.isFinite(identity.expiresAt) || identity.expiresAt <= now() / 1000 ||
            !Array.isArray(identity.verifiedEmails) || identity.verifiedEmails.length === 0 ||
            identity.verifiedEmails.some(v => typeof v !== "string" || v.length > 320 ||
              !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) {
          return json(401, { error: "verified_identity_required" });
        }
        // Discard email entirely after verification; never link/adopt by email.
        const owner = Object.freeze({ issuer: identity.issuer, subject: identity.subject });
        if (abort.signal.aborted) throw Error("aborted");
        if (!await repository.ready()) return json(503, { error: "composer_schema_unavailable" });
        if (abort.signal.aborted) throw Error("aborted");
        if (op.name === "ready") return json(200, {
          ready: true, scope: "configured-identity-and-schema", hostedAcceptance: "not-established",
        });
        if (op.name === "me") return json(200, { memberships: await repository.list(owner), canProvision: false });
        if (op.name === "get") {
          const result = await repository.get(owner, op.slug);
          return result ? json(200, { ...result, limitations: LIMITATIONS })
            : json(404, { error: "workspace_not_found" });
        }
        if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
          return json(415, { error: "json_required" });
        }
        const body = await readBody(request, abort.signal);
        if (abort.signal.aborted) throw Error("aborted");
        if (op.name === "launch") {
          if (!body || Array.isArray(body) || Object.keys(body).length !== 1 || body.confirmLaunch !== true) {
            return json(400, { error: "explicit_launch_confirmation_required" });
          }
        } else {
          const allowed = op.name === "create" ? ["slug", ...BRAND_KEYS] : BRAND_KEYS;
          if (!body || Object.keys(body).some(k => !allowed.includes(k)) ||
              !validBrand(body, op.name === "update") ||
              (op.name === "create" && !validSlug(body.slug))) {
            return json(400, { error: "invalid_workspace_input" });
          }
        }
        const result = await repository[op.name](owner, op.slug ?? body.slug, body);
        if (!result) return json(404, { error: "workspace_not_found" });
        if (result.conflict) return json(409, { error: result.conflict });
        return json(op.name === "create" ? 201 : 200, { ...result, limitations: LIMITATIONS });
      })();
      // Bounds responses, not cancellation of in-flight provider/SQL work.
      // A timed-out write may commit; clients must reconcile before retrying.
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => { abort.abort(); reject(Error("deadline")); }, timeoutMs);
        abort.signal.addEventListener("abort", () => reject(Error("aborted")), { once: true });
      });
      return await Promise.race([work, deadline]);
    } catch (error) {
      if (error instanceof Refused) return json(error.status, { error: error.message });
      return json(503, { error: "composer_service_unavailable", outcome: "unconfirmed" });
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", disconnected);
    }
  };
}
