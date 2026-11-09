// Dormant, dependency-injected customer profile. No application imports, listeners,
// environment reads, provider clients, SQL connections or timers at module scope.
const PREFIX = "/api/customer";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SUBJECT = /^user_[A-Za-z0-9_-]{1,200}$/;
async function smallBody(request) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally { reader.releaseLock(); }
}
const json = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  },
});

export function validOrigins(values) {
  return Array.isArray(values) && values.length > 0 && values.length <= 8 &&
    new Set(values).size === values.length && values.every(value => {
      try {
        const url = new URL(value);
        return url.protocol === "https:" && url.origin === value &&
          !url.port && !url.username && !url.password &&
          url.hostname.includes(".") && !/^(localhost|127\.|0\.|169\.254\.)/.test(url.hostname);
      } catch { return false; }
    });
}

export function validateCustomerConfiguration(configuration) {
  if (!configuration || !validOrigins(configuration.origins) ||
      !validOrigins([configuration.issuer]) ||
      configuration.issuer.includes(".clerk.accounts.dev") ||
      !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(configuration.productFamily ?? "")) {
    throw new Error("customer_configuration_invalid");
  }
  return Object.freeze({
    issuer: configuration.issuer,
    productFamily: configuration.productFamily,
    origins: Object.freeze([...configuration.origins]),
  });
}

function operation(path, method) {
  if (path === `${PREFIX}/health` && method === "GET") return "health";
  if (path === `${PREFIX}/ready` && method === "GET") return "ready";
  if (path === `${PREFIX}/session` && method === "POST") return "session";
  if (path === `${PREFIX}/access` && method === "GET") return "access";
  if (path === `${PREFIX}/projects` && method === "GET") return "list";
  if (path === `${PREFIX}/projects` && method === "POST") return "create";
  if (path.startsWith(`${PREFIX}/projects/`) && method === "GET" &&
      UUID.test(path.slice(`${PREFIX}/projects/`.length))) return "detail";
  return null;
}

/** verifySession must cryptographically verify a Clerk session, not decode a JWT.
 * It returns issuer, subject, azp, expiresAt (seconds), verifiedEmails only after
 * issuer-side identity verification. Repository methods enforce ownership again
 * in each SQL statement. No email/role/project owner is accepted from a request.
 */
export function createCustomerApp(configuration, { verifySession, repository, now = Date.now }) {
  const config = validateCustomerConfiguration(configuration);
  if (typeof verifySession !== "function" || !repository) throw new Error("customer_dependencies_missing");
  // Fixed, bounded per-instance budget. No IP/header-derived identity, expiry
  // timer or claim of distributed abuse protection.
  let windowStart = 0, requests = 0;
  return async function customer(request) {
    try {
      const url = new URL(request.url);
      const op = operation(url.pathname, request.method);
      if (!op || url.search || /[%\\]/.test(url.pathname)) return json(404, { error: "route_unavailable" });
      if (!config.origins.includes(url.origin) ||
          (request.headers.has("origin") && request.headers.get("origin") !== url.origin) ||
          request.headers.get("sec-fetch-site") === "cross-site") {
        return json(403, { error: "origin_not_allowed" });
      }
      if (op === "health") return json(200, { live: true, profile: "customer-v1" });
      const current = now();
      if (current - windowStart >= 60_000) { windowStart = current; requests = 0; }
      if (++requests > 120) return json(429, { error: "customer_rate_limited" });
      const authorization = request.headers.get("authorization") ?? "";
      if (!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(authorization)) {
        return json(401, { error: "session_required" });
      }
      const identity = await verifySession(request);
      if (!identity || identity.issuer !== config.issuer || !SUBJECT.test(identity.subject ?? "") ||
          identity.azp !== url.origin || !Number.isFinite(identity.expiresAt) ||
          identity.expiresAt <= now() / 1000 || !Array.isArray(identity.verifiedEmails) ||
          identity.verifiedEmails.length === 0 ||
          identity.verifiedEmails.some(email => typeof email !== "string" || email.length > 320)) {
        return json(401, { error: "session_invalid" });
      }
      // This operation never creates a principal or grants an entitlement.
      const principal = await repository.resolvePrincipal(identity, config.productFamily);
      if (!principal) return json(403, { error: "workspace_access_unavailable" });
      if (op === "ready") {
        if (!await repository.ready()) return json(503, { error: "customer_not_ready" });
        return json(200, { ready: true, scope: "database-schema-and-local-configuration",
          providerAvailability: "not-probed", productionAcceptance: "not-established" });
      }
      if (op === "session" || op === "access") {
        // The session is exchanged for this request's stable principal only.
        // No legacy platform JWT, cookie, refresh token or local identity is minted.
        if (op === "session") {
          const body = await smallBody(request);
          if (body === null) return json(413, { error: "payload_too_large" });
          if (body !== "") return json(400, { error: "unexpected_session_payload" });
        }
        return json(200, { access: "granted", authority: "clerk-session",
          capabilities: ["projects:list", "projects:create", "projects:read-own"] });
      }
      if (op === "list") return json(200, { projects: await repository.list(principal) });
      if (op === "detail") {
        const project = await repository.get(principal, url.pathname.split("/").at(-1));
        return project ? json(200, { project }) : json(404, { error: "project_not_found" });
      }
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
        return json(415, { error: "json_required" });
      }
      const raw = await smallBody(request);
      if (raw === null) return json(413, { error: "payload_too_large" });
      let body;
      try { body = JSON.parse(raw); } catch { return json(400, { error: "invalid_json" }); }
      if (!body || Array.isArray(body) || typeof body !== "object" ||
          Object.keys(body).some(key => !["name", "address", "clientName"].includes(key)) ||
          typeof body.name !== "string" || !body.name.trim() || body.name.length > 160 ||
          ["address", "clientName"].some(key => body[key] !== undefined &&
            (typeof body[key] !== "string" || body[key].length > 320)) ||
          Object.values(body).some(value => /[\u0000-\u001f\u007f]/.test(value))) {
        return json(400, { error: "invalid_project" });
      }
      const project = await repository.create(principal, {
        name: body.name.trim(), address: body.address?.trim() || null,
        clientName: body.clientName?.trim() || null,
      });
      return project ? json(201, { project }) : json(403, { error: "workspace_access_unavailable" });
    } catch {
      // Never include tokens, provider errors, SQL text or customer content.
      return json(503, { error: "customer_service_unavailable" });
    }
  };
}
