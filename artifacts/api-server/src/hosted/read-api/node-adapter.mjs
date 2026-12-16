import fetchHandler, { readReadApiConfiguration } from "./runtime.mjs";
import { inspectReadApiRequest, readApiResponse } from "./app.mjs";

const MAX_HEADERS = 128, MAX_HEADER_BYTES = 16 * 1024, MAX_TARGET_BYTES = 8192;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const forwarded = ["authorization", "origin", "sec-fetch-site", "content-length"];
const responseStatuses = new Set([200, 400, 401, 403, 404, 405, 408, 413, 414, 429, 431, 503]);
const failure = (status, error) => ({ status, error });

function requestHeaders(req) {
  if (!Array.isArray(req.rawHeaders) || req.rawHeaders.length % 2 ||
      !req.headers || typeof req.headers !== "object") return failure(400, "invalid_request_headers");
  if (req.rawHeaders.length > MAX_HEADERS * 2) return failure(431, "request_headers_too_large");
  const headers = new Map();
  let bytes = 0;
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const name = req.rawHeaders[i], value = req.rawHeaders[i + 1];
    if (typeof name !== "string" || typeof value !== "string" ||
        !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) ||
        !/^[\t\x20-\x7e]*$/.test(value)) return failure(400, "invalid_request_headers");
    bytes += Buffer.byteLength(name) + Buffer.byteLength(value) + 4;
    if (bytes > MAX_HEADER_BYTES) return failure(431, "request_headers_too_large");
    const key = name.toLowerCase();
    // Node's joined headers alone cannot establish whether authority was repeated.
    if (headers.has(key)) return failure(400, "ambiguous_request_headers");
    headers.set(key, value);
  }
  const parsed = Object.entries(req.headers);
  if (parsed.length !== headers.size || parsed.some(([name, value]) =>
    name !== name.toLowerCase() || typeof value !== "string" || headers.get(name) !== value)) {
    return failure(400, "ambiguous_request_headers");
  }
  return { headers };
}

function convertRequest(req, config, trustVercelProxy, signal) {
  const selected = requestHeaders(req);
  if (selected.error) return selected;
  const headers = selected.headers;
  const canonical = new URL(config.origin);
  if (canonical.protocol !== "https:" || canonical.origin !== config.origin ||
      headers.get("host")?.toLowerCase() !== canonical.host) return failure(403, "origin_not_allowed");
  // No Forwarded/x-forwarded-host value ever chooses the destination or identity.
  // Proxy mode is an explicit deployment-entry opt-in, NOT inferred from headers
  // or VERCEL alone. Actual proxy/header custody still needs hosted qualification.
  if (req.socket?.encrypted !== true &&
      !(trustVercelProxy && headers.get("x-forwarded-proto") === "https")) {
    return failure(403, "https_required");
  }
  if (["transfer-encoding", "content-encoding", "expect", "trailer", "upgrade"].some(name => headers.has(name)) ||
      (headers.has("content-length") && headers.get("content-length") !== "0") ||
      (headers.has("connection") && !["close", "keep-alive"].includes(headers.get("connection").toLowerCase())) ||
      (req.body !== undefined && req.body !== null) ||
      (req.rawBody !== undefined && (!Buffer.isBuffer(req.rawBody) || req.rawBody.length !== 0))) {
    return failure(400, "unexpected_request_body");
  }
  if (typeof req.url !== "string") return failure(400, "invalid_request_target");
  if (Buffer.byteLength(req.url) > MAX_TARGET_BYTES) return failure(414, "request_target_too_large");
  const rawPath = req.url.split("?")[0];
  if (!/^\/(?!\/)[^\x00-\x20\x7f#\\]*$/.test(req.url) || rawPath.includes("%") ||
      /%(?![0-9a-f]{2})/i.test(req.url) || typeof req.method !== "string" ||
      !/^[A-Z]+$/.test(req.method)) {
    return failure(400, "invalid_request_target");
  }
  const url = new URL(req.url, config.origin);
  if (url.origin !== config.origin || url.pathname !== rawPath) return failure(400, "invalid_request_target");
  const copied = new Headers();
  for (const name of forwarded) {
    if (headers.has(name)) {
      if (headers.get(name).trim() !== headers.get(name)) return failure(400, "invalid_request_headers");
      copied.set(name, headers.get(name));
    }
  }
  // Fetch rejects TRACE/TRACK/CONNECT at construction. Resolve their denial
  // through the same route policy, without forwarding or invoking the handler.
  if (!["GET", "POST"].includes(req.method)) {
    const probe = inspectReadApiRequest(new Request(url, { headers: copied }), config.origin);
    return [403, 404].includes(probe.status) ? probe :
      { ...failure(405, "method_not_allowed"), allow: probe.allow ?? "GET" };
  }
  const request = new Request(url, { method: req.method, headers: copied, signal });
  // Headers/framing/route/method/query/auth are denied before body consumption or
  // loading any SDK. Cookies and user/proxy metadata are deliberately not copied.
  const inspected = inspectReadApiRequest(request, config.origin);
  return inspected.error ? inspected : { request };
}

function emptyBody(req, signal, timeoutMs) {
  if (req.aborted || req.destroyed || signal.aborted) return Promise.resolve(failure(400, "request_unavailable"));
  if (req.readableLength > 0) return Promise.resolve(failure(400, "unexpected_request_body"));
  if (req.readableEnded === true) return Promise.resolve(null);
  return new Promise(resolve => {
    let finished = false, timer;
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      req.removeListener("data", data); req.removeListener("end", end);
      req.removeListener("error", error); req.removeListener("aborted", aborted);
      signal.removeEventListener("abort", aborted);
      if (result) req.pause();
      resolve(result);
    }
    const data = chunk => {
      if ((!Buffer.isBuffer(chunk) && typeof chunk !== "string") || chunk.length > 0) {
        finish(failure(400, "unexpected_request_body"));
      }
    };
    const end = () => finish(null);
    const error = () => finish(failure(400, "request_unavailable"));
    const aborted = () => finish(failure(400, "request_unavailable"));
    req.on("data", data); req.once("end", end);
    req.once("error", error); req.once("aborted", aborted);
    signal.addEventListener("abort", aborted, { once: true });
    timer = setTimeout(() => finish(failure(408, "request_body_timeout")), timeoutMs);
    try { req.resume(); if (req.readableEnded === true) end(); }
    catch { error(); }
  });
}

async function serializeResponse(response) {
  if (!(response instanceof Response) || !responseStatuses.has(response.status) ||
      !/^application\/json(?:; charset=utf-8)?$/i.test(response.headers.get("content-type") ?? "") ||
      !response.body || response.bodyUsed) throw Error("invalid_read_response");
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (let count = 0; ; count++) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array) || count >= 1024 ||
          (size += value.byteLength) > MAX_RESPONSE_BYTES) throw Error("read_response_too_large");
      chunks.push(Buffer.from(value));
    }
  } catch {
    // Do not await an arbitrary producer's cancellation promise.
    void reader.cancel().catch(() => {});
    throw Error("invalid_read_response");
  } finally { reader.releaseLock(); }
  const body = Buffer.concat(chunks, size);
  JSON.parse(body.toString("utf8"));
  const headers = {};
  const allow = response.headers.get("allow"), retry = response.headers.get("retry-after");
  if (allow !== null) {
    if (!["GET", "POST"].includes(allow)) throw Error("invalid_read_response");
    headers.Allow = allow;
  }
  if (retry !== null) {
    if (!/^(?:[1-9]|[1-5][0-9]|60)$/.test(retry)) throw Error("invalid_read_response");
    headers["Retry-After"] = retry;
  }
  return { status: response.status, body, headers };
}

function writeResponse(res, { status, body, headers = {} }) {
  if (res.destroyed || res.writableEnded || res.headersSent) return;
  res.statusCode = status;
  for (const [name, value] of Object.entries({
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "CDN-Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'",
    ...headers, "Content-Length": String(body.byteLength),
  })) res.setHeader(name, value);
  res.end(body);
}

/** Dormant Node req/res adapter, NOT a bound Vercel function or qualified host.
 * No listener, environment read or SDK import at module evaluation. Proxy trust
 * defaults off; only a separately approved, qualified entry may enable it.
 */
export function createReadApiNodeAdapter({
  handler = fetchHandler, configuration = () => readReadApiConfiguration(process.env),
  trustVercelProxy = false, bodyTimeoutMs = 1000,
} = {}) {
  if (typeof handler !== "function" || typeof configuration !== "function" ||
      typeof trustVercelProxy !== "boolean" || !Number.isInteger(bodyTimeoutMs) ||
      bodyTimeoutMs < 1 || bodyTimeoutMs > 1000) throw Error("invalid_read_adapter_options");
  let active = 0;
  return async (req, res) => {
    const fixed = async (status, error, headers) => writeResponse(res,
      await serializeResponse(readApiResponse(status, { error }, headers)));
    let controller, aborted, closed, counted = false;
    try {
      if (req.aborted || req.destroyed || res.destroyed || res.writableEnded || res.headersSent) return;
      const config = configuration();
      if (!config) return await fixed(503, "hosted_read_api_disabled_or_unconfigured");
      controller = new AbortController();
      const converted = convertRequest(req, config, trustVercelProxy, controller.signal);
      if (converted.error) return await fixed(converted.status, converted.error,
        converted.allow ? { Allow: converted.allow } : {});
      if (active >= 8) return await fixed(503, "hosted_read_transport_busy", { "Retry-After": "1" });
      active++; counted = true;
      aborted = () => controller.abort();
      closed = () => { if (!res.writableEnded) controller.abort(); };
      req.once("aborted", aborted); res.once("close", closed);
      const body = await emptyBody(req, controller.signal, bodyTimeoutMs);
      if (body) return await fixed(body.status, body.error);
      if (controller.signal.aborted) return;
      const serialized = await serializeResponse(await handler(converted.request));
      if (!controller.signal.aborted) writeResponse(res, serialized);
    } catch {
      // No provider/SQL exception, token, request header or environment is logged.
      try { await fixed(503, "hosted_read_transport_unavailable"); }
      catch { if (typeof res.destroy === "function") res.destroy(); }
    } finally {
      if (counted) active--;
      if (aborted) req.removeListener("aborted", aborted);
      if (closed) res.removeListener("close", closed);
    }
  };
}

// Still outside automatic function discovery and absent from all active routes.
export default createReadApiNodeAdapter();
