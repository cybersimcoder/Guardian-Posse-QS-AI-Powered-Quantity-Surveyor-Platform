import { validOrigins } from "./customer-app.mjs";

const UUID = "[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
const DETAIL = new RegExp(`^/api/customer/projects/${UUID}$`);
const BODY_LIMIT = 4096, RESPONSE_LIMIT = 524288;
class Refused extends Error {
  constructor(status, code, uncertain = false) {
    super(code); this.status = status; this.code = code; this.uncertain = uncertain;
  }
}
function operation(url, method) {
  if (typeof url !== "string" || /[?%\\#]/.test(url)) return false;
  if (method === "GET") return ["/api/customer/health", "/api/customer/ready",
    "/api/customer/access", "/api/customer/projects"].includes(url) || DETAIL.test(url);
  return method === "POST" && ["/api/customer/session", "/api/customer/projects"].includes(url);
}
function headers(request, origin) {
  if (!Array.isArray(request.rawHeaders) || request.rawHeaders.length > 128 ||
      request.rawHeaders.length % 2) throw new Refused(400, "request_headers_invalid");
  const values = new Map();
  for (let i = 0; i < request.rawHeaders.length; i += 2) {
    const key = request.rawHeaders[i], value = request.rawHeaders[i + 1];
    if (typeof key !== "string" || typeof value !== "string" || value.length > 8192 ||
        !/^[a-z0-9-]+$/i.test(key) || /[\r\n\0]/.test(value)) throw new Refused(400, "request_headers_invalid");
    const name = key.toLowerCase();
    if (values.has(name)) throw new Refused(400, "request_headers_ambiguous");
    values.set(name, value);
  }
  const host = new URL(origin).host;
  if (values.get("host")?.toLowerCase() !== host || typeof request.headers?.host !== "string" ||
      request.headers.host.toLowerCase() !== host) throw new Refused(400, "request_authority_invalid");
  if ((values.has("origin") && values.get("origin") !== origin) ||
      values.get("sec-fetch-site") === "cross-site") throw new Refused(403, "origin_not_allowed");
  if (values.has("forwarded") ||
      (values.has("x-forwarded-host") && values.get("x-forwarded-host")?.toLowerCase() !== host) ||
      (values.has("x-forwarded-proto") && values.get("x-forwarded-proto") !== "https")) {
    throw new Refused(400, "request_forwarding_ambiguous");
  }
  const length = values.get("content-length"), transfer = values.get("transfer-encoding");
  if ((length !== undefined && !/^(0|[1-9][0-9]{0,8})$/.test(length)) ||
      (transfer !== undefined && transfer !== "chunked") || (length !== undefined && transfer !== undefined)) {
    throw new Refused(400, "request_framing_invalid");
  }
  if (length !== undefined && Number(length) > BODY_LIMIT) throw new Refused(413, "payload_too_large");
  const forwarded = new Headers();
  for (const key of ["authorization", "content-type", "origin", "sec-fetch-site"]) {
    if (values.has(key)) forwarded.set(key, values.get(key));
  }
  return { forwarded, length: length === undefined ? null : Number(length) };
}
function rawBody(request, signal, declared) {
  if (request.body !== undefined || request.readableEnded || request.readableEncoding ||
      typeof request.on !== "function") {
    throw new Refused(400, "raw_request_stream_required");
  }
  return new Promise((resolve, reject) => {
    let size = 0, done = false;
    const chunks = [];
    function finish(error) {
      if (done) return;
      done = true;
      request.removeListener("data", data);
      request.removeListener("end", end);
      request.removeListener("error", streamError);
      signal.removeEventListener("abort", aborted);
      if (error) { request.pause?.(); reject(error); } else resolve(Buffer.concat(chunks));
    }
    function data(chunk) {
      if (!(Buffer.isBuffer(chunk) || chunk instanceof Uint8Array)) {
        finish(new Refused(400, "request_body_invalid")); return;
      }
      size += chunk.byteLength;
      if (size > BODY_LIMIT) finish(new Refused(413, "payload_too_large"));
      else chunks.push(Buffer.from(chunk));
    }
    function end() {
      if (declared !== null && size !== declared) finish(new Refused(400, "request_length_mismatch"));
      else if (request.method === "GET" && size !== 0) finish(new Refused(400, "get_body_not_supported"));
      else finish();
    }
    function streamError() { finish(new Refused(400, "request_stream_failed")); }
    function aborted() { finish(signal.reason ?? new Refused(503, "customer_request_aborted", true)); }
    if (signal.aborted) { aborted(); return; }
    signal.addEventListener("abort", aborted, { once: true });
    request.on("data", data);
    request.once("end", end);
    request.once("error", streamError);
  });
}
async function responseBody(response, signal) {
  if (!(response instanceof Response) || ![200, 201, 400, 401, 403, 404, 413, 415, 429, 503].includes(response.status) ||
      !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "") ||
      response.headers.has("set-cookie")) throw new Refused(503, "customer_response_unavailable", true);
  if (!response.body) throw new Refused(503, "customer_response_unavailable", true);
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    for (;;) {
      if (signal.aborted) throw signal.reason;
      const { done, value } = await reader.read();
      if (signal.aborted) throw signal.reason;
      if (done) break;
      size += value.byteLength;
      if (size > RESPONSE_LIMIT) {
        void reader.cancel().catch(() => {});
        throw new Refused(503, "customer_response_unavailable", true);
      }
      chunks.push(Buffer.from(value));
    }
    const bytes = Buffer.concat(chunks);
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return bytes;
  } finally {
    signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}
function send(response, status, bytes) {
  if (response.destroyed || response.writableEnded) return;
  response.statusCode = status;
  response.shouldKeepAlive = false;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  response.end(bytes);
}
/** Dormant Node stream bridge, NOT a Vercel function.
 * verifyTransport must come from separately qualified platform custody, never a
 * forwarded-header boolean. customer-vercel.mjs supplies a default-off platform
 * candidate; its real hosted custody still requires separate qualification.
 */
export function createCustomerNodeIngress({
  enabled = false, origin, handler, verifyTransport, timeoutMs = 6000,
} = {}) {
  if (enabled !== true) return async (_request, response) => send(response, 503,
    Buffer.from('{"error":"customer_ingress_disabled"}'));
  if (!validOrigins([origin]) || typeof handler !== "function" || typeof verifyTransport !== "function" ||
      !Number.isInteger(timeoutMs) || timeoutMs < 10 || timeoutMs > 6000) {
    throw new Error("customer_ingress_configuration_invalid");
  }
  return async function ingress(request, response) {
    const abort = new AbortController();
    const clientAbort = () => abort.abort(new Refused(503, "customer_request_aborted", true));
    request.once("aborted", clientAbort);
    // Keep a benign error listener through stream close, including late errors
    // after a timed-out/oversized request has been paused.
    request.on("error", clientAbort);
    const closed = () => {
      request.removeListener("error", clientAbort);
      request.removeListener("aborted", clientAbort);
    };
    request.once("close", closed);
    if (request.aborted) clientAbort();
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = new Refused(503, "customer_request_timed_out", true);
        abort.abort(error); reject(error);
      }, timeoutMs);
    });
    const work = (async () => {
      if (!operation(request.url, request.method)) throw new Refused(404, "route_unavailable");
      const input = headers(request, origin);
      if (await verifyTransport(request) !== true) throw new Refused(503, "customer_transport_unqualified");
      if (abort.signal.aborted) throw abort.signal.reason;
      const body = await rawBody(request, abort.signal, input.length);
      if (abort.signal.aborted) throw abort.signal.reason;
      try { new TextDecoder("utf-8", { fatal: true }).decode(body); }
      catch { throw new Refused(400, "request_encoding_invalid"); }
      const web = new Request(`${origin}${request.url}`, {
        method: request.method, headers: input.forwarded, signal: abort.signal,
        ...(request.method === "POST" ? { body } : {}),
      });
      const result = await handler(web);
      if (abort.signal.aborted) throw abort.signal.reason;
      return { status: result.status, body: await responseBody(result, abort.signal) };
    })();
    try {
      const result = await Promise.race([work, deadline]);
      if (!response.destroyed && !response.writableEnded) send(response, result.status, result.body);
    } catch (error) {
      const known = error instanceof Refused;
      const value = { error: known ? error.code : "customer_service_unavailable",
        ...((!known || error.uncertain) ? { outcome: "unconfirmed" } : {}) };
      send(response, known ? error.status : 503, Buffer.from(JSON.stringify(value)));
    } finally {
      clearTimeout(timer);
      request.removeListener("aborted", clientAbort);
    }
  };
}
