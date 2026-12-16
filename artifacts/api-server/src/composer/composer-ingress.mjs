import { canonicalOrigin, composerOperation } from "./composer-app.mjs";

const BODY_LIMIT = 4096, RESPONSE_LIMIT = 524288;
class Refused extends Error {
  constructor(status, code, uncertain = false) {
    super(code); this.status = status; this.uncertain = uncertain;
  }
}
function inputHeaders(req, origin) {
  if (!Array.isArray(req.rawHeaders) || req.rawHeaders.length > 128 ||
      req.rawHeaders.length % 2) throw new Refused(400, "request_headers_invalid");
  const values = new Map();
  let bytes = 0;
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const key = req.rawHeaders[i], value = req.rawHeaders[i + 1];
    if (typeof key !== "string" || typeof value !== "string" ||
        !/^[a-z0-9-]+$/i.test(key) || /[\u0000-\u001f\u007f]/.test(value) ||
        value.length > 8192) throw new Refused(400, "request_headers_invalid");
    bytes += Buffer.byteLength(key) + Buffer.byteLength(value) + 4;
    if (bytes > 16384 || values.has(key.toLowerCase())) {
      throw new Refused(400, "request_headers_ambiguous");
    }
    values.set(key.toLowerCase(), value);
  }
  const host = new URL(origin).host;
  if (values.get("host") !== host || req.headers?.host !== host) {
    throw new Refused(400, "request_authority_invalid");
  }
  if (values.has("forwarded") ||
      (values.has("x-forwarded-host") && values.get("x-forwarded-host") !== host) ||
      (values.has("x-forwarded-proto") && values.get("x-forwarded-proto") !== "https")) {
    throw new Refused(400, "request_forwarding_ambiguous");
  }
  if ((values.has("origin") && values.get("origin") !== origin) ||
      values.get("sec-fetch-site") === "cross-site") throw new Refused(403, "origin_not_allowed");
  if (req.method !== "GET" && values.get("origin") !== origin) {
    throw new Refused(403, "origin_required");
  }
  const length = values.get("content-length"), transfer = values.get("transfer-encoding");
  if ((length !== undefined && !/^(0|[1-9][0-9]{0,8})$/.test(length)) ||
      (transfer !== undefined && transfer !== "chunked") ||
      (length !== undefined && transfer !== undefined) ||
      values.has("expect") || values.has("upgrade") || values.has("trailer") ||
      (values.has("content-encoding") && values.get("content-encoding") !== "identity")) {
    throw new Refused(400, "request_framing_invalid");
  }
  if (Number(length) > BODY_LIMIT) throw new Refused(413, "payload_too_large");
  const headers = new Headers();
  // Explicit bearer only. No cookies, forwarding headers or ambient identity.
  for (const name of ["authorization", "content-type", "origin", "sec-fetch-site"]) {
    if (values.has(name)) headers.set(name, values.get(name));
  }
  return { headers, declared: length === undefined ? null : Number(length) };
}
function rawBody(req, signal, declared) {
  if (req.body !== undefined || req.readableEnded || req.readableEncoding ||
      typeof req.on !== "function") throw new Refused(400, "raw_request_stream_required");
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, done = false;
    function finish(error) {
      if (done) return;
      done = true;
      req.removeListener("data", data);
      req.removeListener("end", end);
      signal.removeEventListener("abort", aborted);
      if (error) { req.pause?.(); reject(error); } else resolve(Buffer.concat(chunks));
    }
    function data(chunk) {
      if (!(chunk instanceof Uint8Array)) return finish(new Refused(400, "request_body_invalid"));
      size += chunk.byteLength;
      if (size > BODY_LIMIT) finish(new Refused(413, "payload_too_large"));
      else chunks.push(Buffer.from(chunk));
    }
    function end() {
      if (declared !== null && size !== declared) finish(new Refused(400, "request_length_mismatch"));
      else if (req.method === "GET" && size) finish(new Refused(400, "unexpected_body"));
      else finish();
    }
    function aborted() { finish(signal.reason); }
    if (signal.aborted) return aborted();
    signal.addEventListener("abort", aborted, { once: true });
    req.on("data", data);
    req.once("end", end);
  });
}
async function outputBody(result, signal) {
  if (!(result instanceof Response) ||
      ![200, 201, 400, 401, 403, 404, 409, 413, 415, 429, 503].includes(result.status) ||
      !/^application\/json(?:;|$)/i.test(result.headers.get("content-type") ?? "") ||
      result.headers.has("set-cookie") || !result.body) {
    throw new Refused(503, "composer_response_unavailable", true);
  }
  const reader = result.body.getReader(), chunks = [];
  let size = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    for (;;) {
      if (signal.aborted) throw signal.reason;
      const { done, value } = await reader.read();
      if (signal.aborted) throw signal.reason;
      if (done) break;
      size += value.byteLength;
      if (size > RESPONSE_LIMIT) { cancel(); throw new Refused(503, "composer_response_unavailable", true); }
      chunks.push(Buffer.from(value));
    }
    const bytes = Buffer.concat(chunks);
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return bytes;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
function send(res, status, bytes) {
  if (res.destroyed || res.writableEnded) return;
  res.statusCode = status;
  res.shouldKeepAlive = false;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  res.end(bytes);
}
/** Dormant raw Node bridge. verifyTransport is a separately qualified custody
 * decision, never TLS proof inferred solely from a forwarded header. */
export function createComposerNodeIngress({
  enabled = false, origin, handler, verifyTransport, timeoutMs = 6000,
} = {}) {
  if (enabled !== true) return async (_req, res) => send(res, 503,
    Buffer.from('{"error":"composer_ingress_disabled"}'));
  if (!canonicalOrigin(origin) || typeof handler !== "function" ||
      typeof verifyTransport !== "function" || !Number.isInteger(timeoutMs) ||
      timeoutMs < 10 || timeoutMs > 6000) throw Error("composer_ingress_configuration_invalid");
  return async (req, res) => {
    const abort = new AbortController();
    const disconnected = () => abort.abort(new Refused(503, "composer_request_aborted", true));
    req.once("aborted", disconnected);
    req.on("error", disconnected);
    const closed = () => {
      req.removeListener("error", disconnected);
      req.removeListener("aborted", disconnected);
    };
    req.once("close", closed);
    res.once?.("close", disconnected);
    if (req.aborted || res.destroyed) disconnected();
    let timer;
    const deadline = new Promise((_, reject) => {
      const rejectAbort = () => reject(abort.signal.reason);
      abort.signal.addEventListener("abort", rejectAbort, { once: true });
      if (abort.signal.aborted) rejectAbort();
      timer = setTimeout(() => abort.abort(
        new Refused(503, "composer_request_timed_out", true)), timeoutMs);
    });
    const work = (async () => {
      // Check the unnormalized Node request-target before constructing a URL.
      if (typeof req.url !== "string" || req.url.length > 256 || /[?%\\#\u0000-\u0020\u007f]/.test(req.url) ||
          !composerOperation(req.url, req.method)) throw new Refused(404, "route_unavailable");
      const input = inputHeaders(req, origin);
      if (await verifyTransport(req) !== true) throw new Refused(503, "composer_transport_unqualified");
      if (abort.signal.aborted) throw abort.signal.reason;
      const body = await rawBody(req, abort.signal, input.declared);
      if (abort.signal.aborted) throw abort.signal.reason;
      try { new TextDecoder("utf-8", { fatal: true }).decode(body); }
      catch { throw new Refused(400, "request_encoding_invalid"); }
      const web = new Request(`${origin}${req.url}`, { method: req.method,
        headers: input.headers, signal: abort.signal,
        ...(req.method === "GET" ? {} : { body }) });
      const result = await handler(web);
      if (abort.signal.aborted) throw abort.signal.reason;
      return { status: result.status, bytes: await outputBody(result, abort.signal) };
    })();
    try {
      const result = await Promise.race([work, deadline]);
      send(res, result.status, result.bytes);
    } catch (error) {
      const known = error instanceof Refused;
      send(res, known ? error.status : 503, Buffer.from(JSON.stringify({
        error: known ? error.message : "composer_service_unavailable",
        ...((!known || error.uncertain) ? { outcome: "unconfirmed" } : {}),
      })));
    } finally {
      clearTimeout(timer);
      req.removeListener("aborted", disconnected);
      res.removeListener?.("close", disconnected);
    }
  };
}
