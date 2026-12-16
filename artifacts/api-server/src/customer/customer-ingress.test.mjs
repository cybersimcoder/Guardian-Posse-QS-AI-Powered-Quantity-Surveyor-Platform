import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { createCustomerNodeIngress } from "./customer-ingress.mjs";
import { createCustomerApp } from "./customer-app.mjs";
const origin = "https://customer.example";
const reply = value => Response.json(value);
function request({ method = "GET", url = "/api/customer/projects", raw = [], body, parsed,
  authorization = true, host = "customer.example", normalizedHost = host, decoded = false } = {}) {
  const req = new PassThrough();
  req.method = method; req.url = url; req.headers = { host: normalizedHost };
  req.rawHeaders = ["Host", host,
    ...(authorization ? ["Authorization", "Bearer synthetic.session.token"] : []), ...raw];
  if (parsed !== undefined) req.body = parsed;
  if (decoded) req.setEncoding("utf8");
  return { req, body };
}
function response() {
  return { destroyed: false, writableEnded: false, statusCode: 0, headers: {}, ends: 0,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(bytes) { this.ends++; this.body = Buffer.from(bytes).toString(); this.writableEnded = true; } };
}
async function invoke(options = {}, input = {}) {
  const item = request(input), res = response();
  const handler = createCustomerNodeIngress({ enabled: true, origin,
    verifyTransport: async () => true, handler: async () => reply({ ok: true }), ...options });
  const pending = handler(item.req, res);
  queueMicrotask(() => item.req.end(item.body));
  try { await pending; return { res, value: JSON.parse(res.body), req: item.req }; }
  finally { item.req.destroy(); }
}
test("disabled ingress never reads request, configuration or dependencies", async () => {
  const req = new Proxy({}, { get() { throw new Error("must not access"); } }), res = response();
  await createCustomerNodeIngress()(req, res);
  assert.equal(res.statusCode, 503); assert.equal(res.ends, 1);
});
test("positive raw stream bridges canonical URL and bytes, not cookies or forwarded authority", async () => {
  let calls = 0;
  const text = '{"name":"Synthetic café"}';
  const result = await invoke({ handler: async web => {
    calls++; assert.equal(web.url, `${origin}/api/customer/projects`);
    assert.equal(await web.text(), text);
    assert.equal(web.headers.get("authorization"), "Bearer synthetic.session.token");
    assert.equal(web.headers.get("cookie"), null);
    assert.equal(web.headers.get("x-forwarded-host"), null);
    return reply({ project: { name: "Synthetic café" } });
  } }, { method: "POST", body: text, raw: ["Content-Type", "application/json",
    "Content-Length", String(Buffer.byteLength(text)), "Cookie", "synthetic=not-forwarded",
    "X-Forwarded-Host", "customer.example", "X-Forwarded-Proto", "https"] });
  assert.equal(calls, 1); assert.equal(result.res.statusCode, 200); assert.equal(result.res.ends, 1);
  assert.equal(result.res.headers["cache-control"], "no-store");
  assert.equal(result.res.shouldKeepAlive, false);
});
test("unqualified transport cannot reach the application", async () => {
  let calls = 0;
  const r = await invoke({ verifyTransport: async () => false, handler: async () => { calls++; } });
  assert.equal(r.res.statusCode, 503); assert.equal(calls, 0);
});
for (const input of [
  { raw: ["Host", "customer.example"] },
  { raw: ["Content-Length", "0", "Transfer-Encoding", "chunked"] },
  { raw: ["Content-Length", "-1"] },
  { raw: ["Content-Length", "00"] },
  { raw: ["Transfer-Encoding", "gzip"] },
  { raw: ["X-Forwarded-Host", "other.example"] },
  { raw: ["X-Forwarded-Proto", "http"] },
  { raw: ["Forwarded", "host=customer.example;proto=https"] },
  { raw: ["Content-Length", "2"], method: "POST", body: "x" },
  { raw: ["X-Bad", "\r\nInjected: synthetic"] },
  { parsed: { name: "synthetic" }, method: "POST" },
  { body: "unsupported GET payload" },
  { host: "other.example" },
  { normalizedHost: ["customer.example"] },
  { decoded: true, method: "POST", body: "previously decoded" },
]) {
  test(`ambiguous/raw request negative ${JSON.stringify(Object.keys(input))} denies before handler`, async () => {
    let calls = 0;
    const r = await invoke({ handler: async () => { calls++; } }, input);
    assert.equal(r.res.statusCode, 400); assert.equal(calls, 0);
  });
}
for (const raw of [["Origin", "https://other.example"], ["Sec-Fetch-Site", "cross-site"]]) {
  test(`cross-origin ${raw[0]} cannot reach handler`, async () => {
    let calls = 0;
    const r = await invoke({ handler: async () => { calls++; } }, { raw });
    assert.equal(r.res.statusCode, 403); assert.equal(calls, 0);
  });
}
for (const url of ["/api/governor", "/api/customer/projects?role=admin",
  "/api/customer/../projects", "/api/customer/projects/%2f", "//other.example/api/customer/projects",
  "/api/customer/projects/0000", "/api/customer/projects#fragment"]) {
  test(`unapproved raw path ${url} is denied before transport/provider work`, async () => {
    let transport = 0;
    const r = await invoke({ verifyTransport: async () => { transport++; return true; } }, { url });
    assert.equal(r.res.statusCode, 404); assert.equal(transport, 0);
  });
}
test("declared and streamed oversized bodies stop before application execution", async () => {
  for (const input of [{ raw: ["Content-Length", "4097"] },
    { raw: ["Transfer-Encoding", "chunked"], body: Buffer.alloc(4097) }]) {
    let calls = 0;
    const r = await invoke({ handler: async () => { calls++; } }, { method: "POST", ...input });
    assert.equal(r.res.statusCode, 413); assert.equal(calls, 0);
  }
});
test("invalid raw UTF-8 is rejected rather than silently replaced", async () => {
  let calls = 0;
  const r = await invoke({ handler: async () => { calls++; } }, {
    method: "POST", body: Buffer.from([0xff]), raw: ["Content-Type", "application/json"],
  });
  assert.equal(r.res.statusCode, 400); assert.equal(calls, 0);
});
test("raw body exactly at the byte limit is forwarded unchanged", async () => {
  const bytes = Buffer.alloc(4096, "a");
  const r = await invoke({ handler: async web => {
    assert.deepEqual(Buffer.from(await web.arrayBuffer()), bytes);
    return reply({ boundaryControl: true });
  } }, { method: "POST", body: bytes, raw: ["Transfer-Encoding", "chunked"] });
  assert.equal(r.res.statusCode, 200);
});
test("actual composition retains signed-out, access and JSON rejection with mocked identity/SQL", async () => {
  let verified = 0, resolved = 0, created = 0;
  const repository = { resolvePrincipal: async () => { resolved++; return null; } };
  const application = createCustomerApp({ origins: [origin], issuer: "https://auth.customer.example",
    productFamily: "synthetic-qs" }, {
    repository, verifySession: async () => {
      verified++; return { issuer: "https://auth.customer.example", subject: "user_synthetic_A",
        azp: origin, expiresAt: Date.now() / 1000 + 60, verifiedEmails: ["a@example.invalid"] };
    },
  });
  assert.equal((await invoke({ handler: application }, { authorization: false })).res.statusCode, 401);
  assert.equal(verified, 0); assert.equal(resolved, 0);
  assert.equal((await invoke({ handler: application })).res.statusCode, 403);
  assert.equal(resolved, 1);
  repository.resolvePrincipal = async () => ({ id: "synthetic-principal" });
  repository.create = async () => { created++; return {}; };
  assert.equal((await invoke({ handler: application }, { method: "POST", body: "{",
    raw: ["Content-Type", "application/json"] })).res.statusCode, 400);
  assert.equal(created, 0);
});
test("handler exceptions are sanitized and do not establish no-effect", async () => {
  const r = await invoke({ handler: async () => { throw new Error("synthetic-private-provider-detail"); } });
  assert.deepEqual(r.value, { error: "customer_service_unavailable", outcome: "unconfirmed" });
  assert.ok(!r.res.body.includes("private-provider"));
});
test("deadline produces one uncertain response; late handler effect is not claimed cancelled", async () => {
  let complete, effects = 0;
  const r = await invoke({ timeoutMs: 10, handler: () => new Promise(resolve => {
    complete = () => { effects++; resolve(reply({ saved: true })); };
  }) });
  assert.equal(r.res.statusCode, 503);
  assert.deepEqual(r.value, { error: "customer_request_timed_out", outcome: "unconfirmed" });
  complete();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(effects, 1); assert.equal(r.res.ends, 1);
  assert.ok(!r.res.body.includes("saved"));
});
test("transport deadline prevents delayed qualification from dispatching the handler", async () => {
  let complete, calls = 0;
  const r = await invoke({ timeoutMs: 10,
    verifyTransport: () => new Promise(resolve => { complete = resolve; }),
    handler: async () => { calls++; return reply({ ok: true }); } });
  complete(true); await new Promise(resolve => setImmediate(resolve));
  assert.equal(r.res.statusCode, 503); assert.equal(calls, 0);
});
test("unsupported response cookie, redirect, content type and oversized bytes fail closed", async () => {
  for (const output of [
    new Response("{}", { headers: { "content-type": "application/json", "set-cookie": "synthetic=forbidden" } }),
    new Response("{}", { status: 302, headers: { "content-type": "application/json", location: "https://other.example" } }),
    new Response("synthetic-not-json"),
    new Response("x".repeat(524289), { headers: { "content-type": "application/json" } }),
  ]) {
    const r = await invoke({ handler: async () => output });
    assert.equal(r.res.statusCode, 503); assert.equal(r.value.outcome, "unconfirmed");
  }
});
test("enabled ingress requires explicit authority contract and bounded deadline", () => {
  assert.throws(() => createCustomerNodeIngress({ enabled: true }));
  assert.throws(() => createCustomerNodeIngress({ enabled: true, origin,
    handler() {}, verifyTransport() {}, timeoutMs: 6001 }));
});
