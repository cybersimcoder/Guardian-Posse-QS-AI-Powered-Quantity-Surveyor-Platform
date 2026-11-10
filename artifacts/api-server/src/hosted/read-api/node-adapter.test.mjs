import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { createReadApiNodeAdapter } from "./node-adapter.mjs";
import { createReadApiApp, readApiResponse } from "./app.mjs";

// Parsed Node request/response doubles only: no HTTP server, SDK, SQL or sockets.
const origin = "https://site.example.test";
const config = { origin, issuer: "https://auth.example.test" };
function request({ path = "/api/projects", method = "GET", headers = {}, ended = true } = {}) {
  const req = new EventEmitter();
  req.url = path; req.method = method;
  req.headers = { host: "site.example.test", authorization: "Bearer fixture-token", ...headers };
  req.rawHeaders = Object.entries(req.headers).flat();
  req.socket = { encrypted: true };
  req.aborted = false; req.destroyed = false;
  req.readableEnded = ended; req.readableLength = 0;
  req.resumeCalls = 0; req.pauseCalls = 0;
  req.resume = () => { req.resumeCalls++; return req; };
  req.pause = () => { req.pauseCalls++; return req; };
  return req;
}
function response() {
  const res = new EventEmitter();
  res.headers = new Map(); res.headersSent = false; res.destroyed = false; res.writableEnded = false;
  res.setHeader = (name, value) => { res.headers.set(name.toLowerCase(), value); };
  res.end = body => { res.body = Buffer.from(body); res.writableEnded = true; res.headersSent = true; };
  res.destroy = () => { res.destroyed = true; };
  return res;
}
function fixture(options = {}) {
  const calls = [];
  const adapter = createReadApiNodeAdapter({
    configuration: () => config,
    handler: async req => { calls.push(req); return readApiResponse(200, [{ id: 1 }]); },
    ...options,
  });
  return { adapter, calls };
}
async function run(req = request(), options = {}) {
  const { adapter, calls } = fixture(options), res = response();
  await adapter(req, res);
  return { req, res, calls, json: res.body && JSON.parse(res.body.toString()) };
}
function cleaned(req, res) {
  for (const event of ["data", "end", "error", "aborted"]) assert.equal(req.listenerCount(event), 0);
  assert.equal(res.listenerCount("close"), 0);
}
test("default-off adapter does not call the Fetch handler or consume the stream", async () => {
  const { req, res, calls, json } = await run(request({ ended: false }), { configuration: () => null });
  assert.equal(res.statusCode, 503);
  assert.deepEqual(json, { error: "hosted_read_api_disabled_or_unconfigured" });
  assert.equal(calls.length, 0); assert.equal(req.resumeCalls, 0); cleaned(req, res);
});
test("fresh adapter module evaluation does not read scoped environment", async () => {
  const saved = process.env;
  process.env = new Proxy(saved, { get(target, name) {
    if (typeof name === "string" && /^(?:GP_|CLERK_|VITE_|DATABASE_URL$|SESSION_SECRET$)/.test(name)) {
      assert.fail("adapter evaluated application configuration at import");
    }
    return Reflect.get(target, name);
  } });
  try {
    const loaded = await import(new URL("./node-adapter.mjs?mocked-import-check", import.meta.url));
    assert.equal(typeof loaded.default, "function");
  } finally { process.env = saved; }
});
test("canonical target/query and bearer survive; cookies/proxy identity never reach Fetch", async () => {
  const target = "/api/stripe/subscription-status?email=member%40example.test";
  const { res, calls, req } = await run(request({ path: target, headers: {
    cookie: "ignored-fixture", "x-user-email": "untrusted@example.test",
    "x-forwarded-host": "untrusted.example.test", forwarded: "host=untrusted.example.test",
  } }));
  assert.equal(res.statusCode, 200); assert.equal(calls.length, 1);
  assert.equal(calls[0].url, origin + target);
  assert.equal(calls[0].headers.get("authorization"), "Bearer fixture-token");
  for (const name of ["cookie", "x-user-email", "x-forwarded-host", "forwarded"]) {
    assert.equal(calls[0].headers.has(name), false);
  }
  assert.equal(calls[0].body, null); cleaned(req, res);
});
for (const [label, mutate, status] of [
  ["foreign host", r => { r.headers.host = "other.example.test"; r.rawHeaders[1] = r.headers.host; }, 403],
  ["missing host", r => { delete r.headers.host; r.rawHeaders.splice(0, 2); }, 403],
  ["default-port alias", r => { r.headers.host += ":443"; r.rawHeaders[1] = r.headers.host; }, 403],
  ["absolute URL", r => { r.url = origin + "/api/projects"; }, 400],
  ["network-path URL", r => { r.url = "//other.example.test/api/projects"; }, 400],
  ["dot normalization", r => { r.url = "/api/other/../projects"; }, 400],
  ["encoded separator", r => { r.url = "/api%2fprojects"; }, 400],
  ["encoded dot", r => { r.url = "/api/%2e/projects"; }, 400],
  ["backslash", r => { r.url = "/api\\projects"; }, 400],
  ["fragment", r => { r.url += "#ignored"; }, 400],
  ["malformed query encoding", r => { r.url = "/api/stripe/subscription-status?email=%ZZ"; }, 400],
  ["whitespace", r => { r.url += " "; }, 400],
  ["oversized target", r => { r.url += "?" + "a".repeat(8192); }, 414],
  ["missing target", r => { delete r.url; }, 400],
  ["lowercase method", r => { r.method = "get"; }, 400],
  ["duplicate authority", r => { r.rawHeaders.push("HOST", "site.example.test"); }, 400],
  ["duplicate authorization", r => { r.rawHeaders.push("Authorization", "Bearer other-fixture"); }, 400],
  ["raw/parsed disagreement", r => { r.headers.authorization = "Bearer other-fixture"; }, 400],
  ["parsed array", r => { r.headers.authorization = ["Bearer fixture-token"]; }, 400],
  ["missing raw headers", r => { delete r.rawHeaders; }, 400],
  ["odd raw headers", r => { r.rawHeaders.push("orphan"); }, 400],
  ["invalid header name", r => { r.rawHeaders.push("invalid name", "value"); }, 400],
  ["newline header", r => { r.rawHeaders.push("x-extra", "value\r\ninjection"); }, 400],
  ["oversized headers", r => { r.rawHeaders.push("x-extra", "a".repeat(16384)); }, 431],
  ["too many headers", r => { for (let i = 0; i < 128; i++) r.rawHeaders.push(`x-${i}`, "v"); }, 431],
  ["already parsed body", r => { r.body = {}; }, 400],
  ["buffered raw body", r => { r.rawBody = Buffer.from("x"); }, 400],
  ["buffered stream body", r => { r.readableLength = 1; }, 400],
]) {
  test(`denies ${label} before dispatch`, async () => {
    const req = request(); mutate(req);
    const { res, calls } = await run(req);
    assert.equal(res.statusCode, status); assert.equal(calls.length, 0); cleaned(req, res);
  });
}
for (const [name, value, status] of [
  ["transfer-encoding", "chunked", 400], ["transfer-encoding", "", 400],
  ["content-length", "1", 400], ["content-length", "00", 400],
  ["content-encoding", "gzip", 400], ["expect", "100-continue", 400],
  ["trailer", "authorization", 400], ["upgrade", "websocket", 400],
  ["connection", "authorization", 400], ["origin", "https://other.example.test", 403],
  ["sec-fetch-site", "cross-site", 403], ["authorization", "Bearer fixture-token ", 400],
  ["authorization", "", 401], ["authorization", "Basic fixture", 401],
]) {
  test(`denies unsafe ${name} without dispatch`, async () => {
    const { res, calls } = await run(request({ headers: { [name]: value } }));
    assert.equal(res.statusCode, status); assert.equal(calls.length, 0);
  });
}
for (const method of ["HEAD", "OPTIONS", "PUT", "DELETE", "TRACE", "TRACK", "CONNECT"]) {
  test(`unsupported ${method} gets a fixed Allow without handler execution`, async () => {
    const { res, calls } = await run(request({ method }));
    assert.equal(res.statusCode, 405); assert.equal(res.headers.get("allow"), "GET");
    assert.equal(calls.length, 0);
    const exchange = await run(request({ path: "/api/auth/clerk-exchange", method }));
    assert.equal(exchange.res.statusCode, 405); assert.equal(exchange.res.headers.get("allow"), "POST");
  });
}
for (const path of ["/api/projects/", "/api/projects/1", "/api/health", "/api/governor", "/api/stripe/webhook"]) {
  test(`excluded ${path} is not opened by the adapter`, async () => {
    const { res, calls } = await run(request({ path }));
    assert.equal(res.statusCode, 404); assert.equal(calls.length, 0);
  });
}
test("query allowlist still rejects extra/duplicate fields and project queries", async () => {
  for (const path of ["/api/projects?page=1", "/api/stripe/subscription-status?other=1",
    "/api/stripe/subscription-status?email=one&email=two"]) {
    const { res, calls } = await run(request({ path }));
    assert.equal(res.statusCode, 400); assert.equal(calls.length, 0);
  }
});
test("foreign Origin cannot use a disallowed verb to bypass the origin denial", async () => {
  const { res, calls } = await run(request({ method: "TRACE", headers: { origin: "https://other.example.test" } }));
  assert.equal(res.statusCode, 403); assert.equal(calls.length, 0);
});
test("cookies without an Authorization header never select identity", async () => {
  const req = request({ headers: { cookie: "ignored-fixture" } });
  delete req.headers.authorization; req.rawHeaders = Object.entries(req.headers).flat();
  const { res, calls } = await run(req);
  assert.equal(res.statusCode, 401); assert.equal(calls.length, 0);
});
test("forwarded HTTPS alone never enables proxy trust", async () => {
  const req = request({ headers: { "x-forwarded-proto": "https" } }); req.socket.encrypted = false;
  const { res, calls } = await run(req);
  assert.equal(res.statusCode, 403); assert.equal(calls.length, 0);
});
test("explicit proxy mode requires one exact HTTPS assertion and canonical Host", async () => {
  for (const proto of [undefined, "http", "HTTPS", "https,http", " https"]) {
    const req = request({ headers: proto ? { "x-forwarded-proto": proto } : {} });
    req.socket.encrypted = false;
    const { res, calls } = await run(req, { trustVercelProxy: true });
    assert.equal(res.statusCode, 403); assert.equal(calls.length, 0);
  }
  const req = request({ headers: { "x-forwarded-proto": "https" } }); req.socket.encrypted = false;
  const { res, calls } = await run(req, { trustVercelProxy: true });
  assert.equal(res.statusCode, 200); assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.has("x-forwarded-proto"), false);
});
test("bodyless zero-length POST preserves the exchange contract", async () => {
  const { res, calls } = await run(request({
    path: "/api/auth/clerk-exchange", method: "POST", headers: { "content-length": "0" },
  }));
  assert.equal(res.statusCode, 200); assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].headers.get("content-length"), "0"); assert.equal(calls[0].body, null);
});
for (const mode of ["end", "data", "error", "aborted", "timeout"]) {
  test(`unfinished parsed stream handles ${mode} without retaining listeners`, async () => {
    const req = request({ ended: false });
    req.resume = () => { queueMicrotask(() => {
      if (mode === "end") { req.readableEnded = true; req.emit("end"); }
      if (mode === "data") req.emit("data", Buffer.from("unexpected"));
      if (mode === "error") req.emit("error", Error("fixture detail must not escape"));
      if (mode === "aborted") { req.aborted = true; req.emit("aborted"); }
    }); };
    const { res, calls, json } = await run(req, { bodyTimeoutMs: 10 });
    assert.equal(res.statusCode, mode === "end" ? 200 : mode === "timeout" ? 408 : 400);
    assert.equal(calls.length, mode === "end" ? 1 : 0);
    assert.doesNotMatch(JSON.stringify(json), /fixture detail/); cleaned(req, res);
  });
}
test("eight in-flight operations bound the adapter and release on completion", async () => {
  let release, called = 0;
  const pending = new Promise(resolve => { release = resolve; });
  const { adapter } = fixture({ handler: async () => {
    called++; await pending; return readApiResponse(200, []);
  } });
  const responses = Array.from({ length: 8 }, response);
  const runs = responses.map(res => adapter(request(), res));
  await new Promise(resolve => queueMicrotask(resolve));
  const excess = response(); await adapter(request(), excess);
  assert.equal(excess.statusCode, 503); assert.equal(called, 8);
  release(); await Promise.all(runs);
  assert.ok(responses.every(res => res.statusCode === 200));
  const warm = response(); await adapter(request(), warm); assert.equal(warm.statusCode, 200);
});
test("client close signals cancellation and prevents output, without promising provider cancellation", async () => {
  let release, signal;
  const gate = new Promise(resolve => { release = resolve; });
  const { adapter } = fixture({ handler: async req => {
    signal = req.signal; await gate; return readApiResponse(200, []);
  } });
  const req = request(), res = response(), run = adapter(req, res);
  await new Promise(resolve => queueMicrotask(resolve));
  res.destroyed = true; res.emit("close");
  assert.equal(signal.aborted, true);
  release(); await run; assert.equal(res.body, undefined); cleaned(req, res);
});
test("client close while checking the body releases listeners without dispatch", async () => {
  const req = request({ ended: false }), res = response();
  const { adapter, calls } = fixture();
  const pending = adapter(req, res);
  res.destroyed = true; res.emit("close");
  await pending;
  assert.equal(calls.length, 0); assert.equal(res.body, undefined); cleaned(req, res);
});
test("already closed responses and aborted requests do not dispatch or acquire capacity", async () => {
  const { adapter, calls } = fixture();
  for (const which of ["request", "response", "sent", "ended"]) {
    const req = request(), res = response();
    if (which === "request") req.aborted = true;
    if (which === "response") res.destroyed = true;
    if (which === "sent") res.headersSent = true;
    if (which === "ended") res.writableEnded = true;
    await adapter(req, res); assert.equal(res.body, undefined); cleaned(req, res);
  }
  assert.equal(calls.length, 0);
});
test("response forwarding is JSON-only, no-store, size-correct and header-allowlisted", async () => {
  const { res } = await run(request(), { handler: async () => readApiResponse(429,
    { error: "identity_rate_limited" }, { "Retry-After": "60", "Set-Cookie": "ignored=fixture",
      Location: "https://other.example.test", "Access-Control-Allow-Origin": "*" }) });
  assert.equal(res.statusCode, 429); assert.equal(res.headers.get("retry-after"), "60");
  assert.equal(Number(res.headers.get("content-length")), res.body.byteLength);
  for (const name of ["cache-control", "cdn-cache-control", "vercel-cdn-cache-control"]) {
    assert.equal(res.headers.get(name), "no-store");
  }
  for (const name of ["set-cookie", "location", "access-control-allow-origin"]) assert.equal(res.headers.has(name), false);
});
for (const [label, handler] of [
  ["throw", async () => { throw Error("private fixture detail"); }],
  ["not a Response", async () => ({ status: 200, detail: "private fixture detail" })],
  ["redirect", async () => Response.redirect("https://other.example.test")],
  ["HTML", async () => new Response("private fixture detail")],
  ["invalid JSON", async () => new Response("private fixture detail", { headers: { "content-type": "application/json" } })],
  ["invalid retry", async () => readApiResponse(429, {}, { "Retry-After": "120" })],
  ["invalid Allow", async () => readApiResponse(405, {}, { Allow: "GET, POST, DELETE" })],
  ["oversized output", async () => readApiResponse(200, "x".repeat(4 * 1024 * 1024))],
]) {
  test(`invalid handler ${label} becomes sanitized unavailable`, async () => {
    const { res, json, req } = await run(request(), { handler });
    assert.equal(res.statusCode, 503);
    assert.deepEqual(json, { error: "hosted_read_transport_unavailable" }); cleaned(req, res);
  });
}
test("mocked composition exercises exchange, access and owned project contracts", async () => {
  const calls = { clerk: 0, api: 0, access: 0, projects: 0 };
  const principal = { userId: "user_fixture", sessionId: "sess_fixture", email: "member@example.test", isAdmin: false };
  const handler = createReadApiApp(config, {
    verifyClerk: async () => { calls.clerk++; return principal; },
    mintApiToken: async () => "fixture-api-token",
    verifyApiToken: async () => { calls.api++; return principal; },
    repository: {
      getAccess: async () => { calls.access++; return { active: true, isAdmin: false }; },
      listProjects: async () => { calls.projects++; return [{ id: 1, name: "Owned fixture" }]; },
    },
  });
  const { adapter } = fixture({ handler });
  const exchange = response();
  await adapter(request({ path: "/api/auth/clerk-exchange", method: "POST" }), exchange);
  assert.equal(JSON.parse(exchange.body).token, "fixture-api-token");
  const access = response();
  await adapter(request({ path: "/api/stripe/subscription-status?email=member%40example.test" }), access);
  assert.equal(JSON.parse(access.body).active, true);
  const projects = response(); await adapter(request(), projects);
  assert.deepEqual(JSON.parse(projects.body), [{ id: 1, name: "Owned fixture" }]);
  assert.deepEqual(calls, { clerk: 2, api: 1, access: 2, projects: 1 });
});
test("invalid composition options are rejected without reading configuration", () => {
  for (const options of [{ handler: null }, { configuration: null }, { trustVercelProxy: "true" },
    { bodyTimeoutMs: 0 }, { bodyTimeoutMs: 1001 }, { bodyTimeoutMs: 1.5 }]) {
    assert.throws(() => createReadApiNodeAdapter(options), { message: "invalid_read_adapter_options" });
  }
});
test("configuration exceptions return only a fixed unavailable message", async () => {
  const { res, calls, json } = await run(request(), { configuration() {
    throw Error("private fixture configuration");
  } });
  assert.equal(res.statusCode, 503); assert.equal(calls.length, 0);
  assert.deepEqual(json, { error: "hosted_read_transport_unavailable" });
});
test("stream output failure is sanitized without forwarding partial JSON", async () => {
  const { res, json } = await run(request(), { handler: async () => new Response(
    new ReadableStream({ pull(controller) { controller.error(Error("private fixture stream")); } }),
    { headers: { "content-type": "application/json" } }) });
  assert.equal(res.statusCode, 503);
  assert.deepEqual(json, { error: "hosted_read_transport_unavailable" });
});
test("excessive response fragmentation cancels the producer without partial output", async () => {
  let cancelled = false;
  const { res } = await run(request(), { handler: async () => new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < 1025; i++) controller.enqueue(new Uint8Array([32]));
        controller.enqueue(new Uint8Array([91, 93]));
      },
      cancel() { cancelled = true; },
    }), { headers: { "content-type": "application/json" } }) });
  assert.equal(res.statusCode, 503); assert.equal(cancelled, true);
  assert.deepEqual(JSON.parse(res.body), { error: "hosted_read_transport_unavailable" });
});
test("response socket failure is contained and capacity remains usable", async () => {
  const { adapter } = fixture();
  const req = request(), res = response();
  res.end = () => { throw Error("private fixture write"); };
  await adapter(req, res); assert.equal(res.destroyed, true); cleaned(req, res);
  const warm = response(); await adapter(request(), warm); assert.equal(warm.statusCode, 200);
});
test("adapter stays outside automatic discovery and imports only dormant composition", () => {
  const source = fs.readFileSync(new URL("./node-adapter.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\b(?:listen|connect)\s*\(/);
  assert.doesNotMatch(source, /import\(["'](?:@clerk|pg|jsonwebtoken|stripe|@workspace\/db)/);
  const vercel = fs.readFileSync(new URL("../../../../../vercel.json", import.meta.url), "utf8");
  assert.doesNotMatch(vercel, /node-adapter|hosted\/read-api/);
});
