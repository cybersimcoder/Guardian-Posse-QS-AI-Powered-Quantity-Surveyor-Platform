// Request-only, full-interface read slice. No SDK, driver, environment access,
// listener, migration, worker, Governor or customer-workspace import.
export const READ_API_SCOPE = "guardian-qs-hosted-read-v1";
const paths = new Map([
  ["/api/auth/clerk-exchange", "POST"],
  ["/api/stripe/subscription-status", "GET"],
  ["/api/projects", "GET"],
]);
const email = value => typeof value === "string" && value.length <= 320 &&
  /^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(value) && value === value.trim().toLowerCase();
export const validPrincipal = value => !!value && email(value.email) &&
  /^user_[A-Za-z0-9_-]+$/.test(value.userId ?? "") &&
  /^sess_[A-Za-z0-9_-]+$/.test(value.sessionId ?? "") &&
  typeof value.isAdmin === "boolean";

export function readApiResponse(status, body, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: {
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'",
    ...extra,
  } });
}

/** Reject excluded paths, framing and authority before dependencies are loaded.
 * This accepts Fetch Request objects, NOT raw Vercel/Node requests. A separately
 * qualified transport adapter is required before deployment.
 */
export function inspectReadApiRequest(request, origin) {
  if (!(request instanceof Request)) return { status: 400, error: "request_unavailable" };
  const url = new URL(request.url);
  if (url.origin !== origin || request.headers.get("sec-fetch-site") === "cross-site" ||
      (request.headers.has("origin") && request.headers.get("origin") !== origin)) {
    return { status: 403, error: "origin_not_allowed" };
  }
  const method = paths.get(url.pathname);
  if (!method) return { status: 404, error: "route_not_in_hosted_read_profile" };
  if (request.method !== method) return { status: 405, error: "method_not_allowed", allow: method };
  if (request.body !== null || request.headers.has("transfer-encoding") ||
      (request.headers.has("content-length") && request.headers.get("content-length") !== "0")) {
    return { status: 400, error: "unexpected_request_body" };
  }
  const entries = [...url.searchParams];
  if (entries.length && (url.pathname !== "/api/stripe/subscription-status" ||
      entries.length !== 1 || entries[0][0] !== "email")) {
    return { status: 400, error: "unexpected_query" };
  }
  const authorization = request.headers.get("authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(authorization)) {
    return { status: 401, error: "session_required" };
  }
  return { path: url.pathname, token: authorization.slice(7),
    requestedEmail: url.searchParams.get("email") };
}

export function createReadApiApp(configuration, dependencies, now = Date.now) {
  const { verifyClerk, mintApiToken, verifyApiToken, repository } = dependencies;
  // Fixed per-instance request budget, not distributed rate limiting.
  let windowStart = now(), count = 0, active = 0;
  return async request => {
    const selected = inspectReadApiRequest(request, configuration.origin);
    if (selected.error) return readApiResponse(selected.status, { error: selected.error },
      selected.allow ? { Allow: selected.allow } : {});
    if (now() - windowStart >= 60_000) { count = 0; windowStart = now(); }
    if (++count > 120) return readApiResponse(429, { error: "read_api_rate_limited" }, { "Retry-After": "60" });
    if (active >= 8) return readApiResponse(503, { error: "hosted_read_api_busy" }, { "Retry-After": "1" });
    active++;
    try {
      const principal = selected.path === "/api/projects"
        ? await verifyApiToken(selected.token)
        : await verifyClerk(request);
      if (!validPrincipal(principal)) return readApiResponse(401, { error: "verified_session_required" });
      if (selected.path === "/api/auth/clerk-exchange") {
        const token = await mintApiToken(principal);
        if (typeof token !== "string" || !/^[A-Za-z0-9_.-]{1,8192}$/.test(token)) throw Error();
        // Existing full-interface exchange contract, never a provisioning call.
        return readApiResponse(200, { token, email: principal.email, isAdmin: principal.isAdmin });
      }
      if (selected.requestedEmail !== null &&
          selected.requestedEmail.trim().toLowerCase() !== principal.email) {
        return readApiResponse(403, { error: "identity_mismatch" });
      }
      const access = await repository.getAccess(principal);
      if (selected.path === "/api/stripe/subscription-status") return readApiResponse(200, access);
      if (access.active !== true) return readApiResponse(403, { error: "application_access_required" });
      return readApiResponse(200, await repository.listProjects(principal));
    } catch (error) {
      if (error?.status === 429) return readApiResponse(429, { error: "identity_rate_limited" },
        { "Retry-After": "60" });
      // Never include provider errors, SQL text, identity or credentials.
      return readApiResponse(503, { error: "hosted_read_api_unavailable" });
    } finally {
      active--;
    }
  };
}
