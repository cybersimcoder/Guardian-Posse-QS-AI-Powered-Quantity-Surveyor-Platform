import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { createServer, request as httpRequest } from "node:http";
import { createComposerNodeIngress } from "./composer-ingress.mjs";
import { createComposerApp } from "./composer-app.mjs";

const origin = "https://composer.example", prefix = "/api/white-label-customers";
const reply = (status = 200) => Response.json({ ok: true }, { status });
function response() {
  return Object.assign(new EventEmitter(), {
    destroyed: false, writableEnded: false, headers: {}, ends: 0,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(bytes) { this.ends++; this.body = Buffer.from(bytes).toString(); this.writableEnded = true; },
  });
}
async function invoke(options = {}, input = {}) {
  const req = new PassThrough(), res = response();
  req.method = input.method ?? "GET"; req.url = input.url ?? `${prefix}/me`;
  req.headers = { host: input.host ?? "composer.example" };
  req.rawHeaders = ["Host", "composer.example", "Authorization", "Bearer synthetic.session.token",
    ...(req.method === "GET" ? [] : ["Origin", origin, "Content-Type", "application/json"]),
    ...(input.raw ?? [])];
  if (input.parsed) req.body = {};
  if (input.decoded) req.setEncoding("utf8");
  const run = createComposerNodeIngress({ enabled: true, origin,
    verifyTransport: () => true, handler: async () => reply(), ...options })(req, res);
  if (!input.stall) queueMicrotask(() => req.end(input.body));
  if (input.disconnect) setImmediate(() => res.emit("close"));
  try { await run; return { req, res, value: JSON.parse(res.body) }; }
  finally { req.destroy(); }
}
test("default off does not inspect any request", async () => {
  const res = response();
  await createComposerNodeIngress()(new Proxy({}, { get() { throw Error("unexpected"); } }), res);
  assert.equal(res.statusCode, 503); assert.equal(res.ends, 1);
});
for (const [method, path] of [
  ["GET", "/me"], ["GET", "/ready"], ["POST", "/self-service"],
  ["GET", "/synthetic/workspace"], ["PATCH", "/synthetic/workspace"], ["POST", "/synthetic/launch"],
]) {
  test(`allowlisted ${method} ${path} preserves raw URL and bounded body`, async () => {
    const body = method === "GET" ? undefined : '{"name":"Synthetic café"}';
    const result = await invoke({ handler: async web => {
      assert.equal(web.url, origin + prefix + path); assert.equal(web.method, method);
      if (body) assert.equal(await web.text(), body);
      assert.equal(web.headers.get("cookie"), null);
      assert.equal(web.headers.get("x-forwarded-host"), null);
      return reply(201);
    } }, { method, url: prefix + path, body, raw: ["Cookie", "synthetic=ignored",
      ...(body ? ["Content-Length", String(Buffer.byteLength(body))] : [])] });
    assert.equal(result.res.statusCode, 201); assert.equal(result.res.ends, 1);
    assert.equal(result.res.headers["cache-control"], "private, no-store");
    assert.equal(result.res.shouldKeepAlive, false);
  });
}
for (const path of ["/api/customer/projects", "/api/admin", "/api/composer",
  prefix + "/./me", prefix + "/x/../me", prefix + "/%6de", prefix + "/me?x=1",
  prefix + "/me#", prefix + "//me", prefix + "/me/", prefix + "/me/workspace",
  "//composer.example" + prefix + "/me", "https://composer.example" + prefix + "/me",
  prefix + "/a%2fb/workspace", prefix + "/a\\b/workspace", prefix + "/A/workspace"]) {
  test(`raw path refused before transport: ${path}`, async () => {
    let calls = 0;
    const result = await invoke({ verifyTransport() { calls++; } }, { url: path });
    assert.equal(result.res.statusCode, 404); assert.equal(calls, 0);
  });
}
for (const method of ["HEAD", "OPTIONS", "DELETE", "PUT", "get", "constructor"]) {
  test(`unsupported method ${method}`, async () =>
    assert.equal((await invoke({}, { method })).res.statusCode, 404));
}
for (const input of [
  { raw: ["Host", "composer.example"] }, { raw: ["authorization", "Bearer duplicate"] },
  { host: "foreign.example" }, { raw: ["Content-Length", "00"] },
  { raw: ["Content-Length", "0", "Transfer-Encoding", "chunked"] },
  { raw: ["Transfer-Encoding", "gzip"] }, { raw: ["Content-Encoding", "gzip"] },
  { raw: ["Trailer", "x-audit"] }, { raw: ["Expect", "100-continue"] },
  { raw: ["Forwarded", "proto=https"] }, { raw: ["X-Forwarded-Host", "foreign.example"] },
  { raw: ["X-Forwarded-Proto", "http"] }, { raw: ["X-Bad", "a\r\nb"] },
  { raw: ["X-Big", "x".repeat(8193)] }, { parsed: true }, { decoded: true },
  { body: "GET body" }, { raw: ["Content-Length", "1"] },
  { method: "POST", url: prefix + "/self-service", body: Buffer.from([255]) },
]) {
  test(`invalid stream/headers fail before application (${Object.keys(input).join(",")})`, async () => {
    let calls = 0;
    const result = await invoke({ handler: async () => { calls++; return reply(); } }, input);
    assert.equal(result.res.statusCode, 400); assert.equal(calls, 0);
  });
}
test("origin failures and unqualified transport never dispatch", async () => {
  let calls = 0;
  const handler = async () => { calls++; return reply(); };
  assert.equal((await invoke({ handler }, { raw: ["Origin", "https://foreign.example"] })).res.statusCode, 403);
  assert.equal((await invoke({ handler }, { raw: ["Sec-Fetch-Site", "cross-site"] })).res.statusCode, 403);
  assert.equal((await invoke({ handler, verifyTransport: () => false })).res.statusCode, 503);
  assert.equal(calls, 0);
});
test("byte limit handles declared, chunked and exactly-at-limit payloads", async () => {
  for (const input of [{ raw: ["Content-Length", "4097"] }, { body: Buffer.alloc(4097) }]) {
    let calls = 0;
    const result = await invoke({ handler: async () => { calls++; return reply(); } },
      { method: "POST", url: prefix + "/self-service", ...input });
    assert.equal(result.res.statusCode, 413); assert.equal(calls, 0);
  }
  assert.equal((await invoke({ handler: async web => {
    assert.equal((await web.arrayBuffer()).byteLength, 4096); return reply();
  } }, { method: "PATCH", url: prefix + "/synthetic/workspace", body: Buffer.alloc(4096, "a") }))
    .res.statusCode, 200);
});
test("deadlines cover stalled input, transport and response; abort does not promise rollback", async () => {
  let complete, effects = 0;
  const result = await invoke({ timeoutMs: 10, handler: () => new Promise(resolve => {
    complete = () => { effects++; resolve(reply()); };
  }) });
  assert.equal(result.res.statusCode, 503); assert.equal(result.value.outcome, "unconfirmed");
  complete(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(effects, 1); assert.equal(result.res.ends, 1);
  let dispatch = 0, qualified;
  assert.equal((await invoke({ timeoutMs: 10,
    verifyTransport: () => new Promise(resolve => { qualified = resolve; }),
    handler: async () => { dispatch++; return reply(); } })).res.statusCode, 503);
  qualified(true); await new Promise(resolve => setImmediate(resolve)); assert.equal(dispatch, 0);
  assert.equal((await invoke({ timeoutMs: 10 }, { stall: true })).res.statusCode, 503);
  assert.equal((await invoke({ timeoutMs: 10, handler: async () => new Response(
    new ReadableStream({ start() {} }), { headers: { "content-type": "application/json" } })
  })).res.statusCode, 503);
  const aborted = await invoke({ handler: () => new Promise(() => {}), timeoutMs: 1000 }, { disconnect: true });
  assert.equal(aborted.value.error, "composer_request_aborted");
});
test("response guard sanitizes exceptions, cookies, redirects, bad JSON and excessive output", async () => {
  for (const output of [
    Response.json({}, { status: 302 }),
    Response.json({}, { headers: { "set-cookie": "synthetic=not-allowed" } }),
    new Response("not-json"), new Response("{", { headers: { "content-type": "application/json" } }),
    new Response("x".repeat(524289), { headers: { "content-type": "application/json" } }),
  ]) {
    const result = await invoke({ handler: async () => output });
    assert.equal(result.res.statusCode, 503); assert.equal(result.value.outcome, "unconfirmed");
  }
  const result = await invoke({ handler: async () => { throw Error("private-synthetic-detail"); } });
  assert.equal(result.res.statusCode, 503); assert.ok(!result.res.body.includes("private-synthetic"));
  assert.equal((await invoke({ handler: async () => reply(409) })).res.statusCode, 409);
});
test("real Node HTTP stream composes with owner-only application and mocked identity/SQL", async () => {
  const app = createComposerApp({ origin, issuer: "https://auth.composer.example" }, {
    verifySession: async () => ({ issuer: "https://auth.composer.example", azp: origin,
      subject: "user_synthetic", expiresAt: Date.now() / 1000 + 60, verifiedEmails: ["test@example.invalid"] }),
    repository: { ready: async () => true, list: async () => [] },
  });
  const server = createServer(createComposerNodeIngress({
    enabled: true, origin, verifyTransport: () => true, handler: app,
  }));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const get = authorization => new Promise((resolve, reject) => {
      const req = httpRequest({ host: "127.0.0.1", port: server.address().port, path: prefix + "/me",
        headers: { host: "composer.example", ...(authorization ? { authorization } : {}) } }, res => {
        const chunks = []; res.on("data", x => chunks.push(x));
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks)) }));
      }); req.on("error", reject); req.end();
    });
    assert.equal((await get()).status, 401);
    const result = await get("Bearer synthetic.session.token");
    assert.equal(result.status, 200); assert.deepEqual(result.body, { memberships: [], canProvision: false });
  } finally { await new Promise(resolve => server.close(resolve)); }
});
