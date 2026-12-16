import test from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import { PassThrough } from "node:stream";
import defaultHandler, { createCustomerVercelHandler, readCustomerVercelConfiguration } from "./customer-vercel.mjs";

const origin = "https://customer.example", issuer = "https://auth.customer.example";
const key = `pk_live_${Buffer.from("auth.customer.example$").toString("base64")}`;
export function environment() {
  return {
    VERCEL: "1", VERCEL_ENV: "production", GP_CUSTOMER_VERCEL_TRANSPORT: "vercel-node-raw-v1",
    GP_QS_PRODUCTION_HOSTED_ACCOUNT: "1", GP_QS_PRODUCTION_ORIGIN: origin,
    GP_QS_PRODUCTION_CLERK_ISSUER: issuer, GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY: key,
    GP_CUSTOMER_API_ENABLED: "1", GP_CUSTOMER_CLERK_ISSUER: issuer,
    GP_CUSTOMER_ORIGINS: JSON.stringify([origin]), GP_CUSTOMER_PRODUCT_FAMILY: "synthetic-qs",
    GP_CUSTOMER_CLERK_PUBLISHABLE_KEY: key, GP_CUSTOMER_CLERK_SECRET_KEY: "sk_live_synthetic_not_used",
    GP_CUSTOMER_DATABASE_URL: "postgresql://synthetic:synthetic@db.example.invalid/customer",
  };
}
function response() {
  return { headers: {}, statusCode: 0, writableEnded: false, ends: 0,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(bytes) { this.body = JSON.parse(Buffer.from(bytes).toString()); this.writableEnded = true; this.ends++; } };
}
function input({ url = "/api/customer/projects", method = "GET", bearer = true,
  rawExtra = [], parsed, streamClass = IncomingMessage, normalized = {}, forwardedRaw = true } = {}) {
  // No socket is connected and no service/listener is created.
  const req = streamClass === IncomingMessage ? new IncomingMessage(new Socket()) : new PassThrough();
  req.method = method; req.url = url;
  req.headers = { host: "customer.example", "x-forwarded-host": "customer.example",
    "x-forwarded-proto": "https", ...normalized };
  req.rawHeaders = ["Host", "customer.example",
    ...(forwardedRaw ? ["X-Forwarded-Host", "customer.example", "X-Forwarded-Proto", "https"] : []),
    ...(bearer ? ["Authorization", "Bearer synthetic.session.token"] : []), ...rawExtra];
  if (parsed !== undefined) req.body = parsed;
  return req;
}
async function invoke(handler, options = {}, body) {
  const req = input(options), res = response();
  const pending = handler(req, res);
  queueMicrotask(() => {
    if (req instanceof IncomingMessage) {
      // The real HTTP parser sets complete before ending the body. Without it
      // a hand-constructed IncomingMessage reports an aborted request on close.
      req.complete = true;
      if (body !== undefined) req.push(Buffer.from(body));
      req.push(null);
    }
    else req.end(body);
  });
  try { await pending; return res; }
  finally { req.destroy(); req.socket?.destroy(); }
}
function fixture() {
  let current = environment(), loads = 0, verified = 0, sql = 0;
  const handler = createCustomerVercelHandler({
    environment: () => current,
    load: async () => {
      loads++;
      return {
        verifySession: async () => { verified++; return {
          issuer, subject: "user_synthetic", azp: origin, expiresAt: Date.now() / 1000 + 60,
          verifiedEmails: ["owner@example.invalid"],
        }; },
        repository: {
          resolvePrincipal: async () => { sql++; return { id: "synthetic-principal" }; },
          list: async () => { sql++; return []; },
        },
      };
    },
  });
  return { handler, counts: () => ({ loads, verified, sql }), set: next => { current = next; } };
}
test("default-off adapter never inspects request or loads dependencies", async () => {
  let loads = 0;
  const handler = createCustomerVercelHandler({ environment: () => ({}), load: () => { loads++; } });
  const res = response();
  await handler(new Proxy({}, { get() { throw Error("must not inspect"); } }), res);
  assert.equal(res.statusCode, 503); assert.equal(loads, 0);
});
test("source entry exposes a default handler without invoking it or loading providers", () => {
  assert.equal(typeof defaultHandler, "function");
});
for (const [name, value] of [
  ["VERCEL", undefined], ["VERCEL_ENV", "preview"], ["GP_CUSTOMER_VERCEL_TRANSPORT", undefined],
  ["GP_CUSTOMER_API_ENABLED", "0"], ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", "0"],
  ["GP_QS_PRODUCTION_ORIGIN", "https://other.example"],
  ["GP_QS_PRODUCTION_CLERK_ISSUER", "https://other.example"],
  ["GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY", "pk_test_synthetic"],
  ["GP_CUSTOMER_ORIGINS", '["https://customer.example","https://other.example"]'],
  ["GP_CUSTOMER_CLERK_SECRET_KEY", "sk_test_synthetic"], ["GP_AUTH_MODE", "local"],
  ["GP_QS_PREVIEW_HOSTED_ACCOUNT", "1"], ["VITE_GP_AUTH_MODE", "local"],
]) {
  test(`misconfigured ${name} fails before request/dependency access`, async () => {
    let loads = 0;
    const env = { ...environment(), [name]: value };
    assert.equal(readCustomerVercelConfiguration(env), null);
    const handler = createCustomerVercelHandler({ environment: () => env, load: () => { loads++; } });
    const res = response();
    await handler(new Proxy({}, { get() { throw Error("not reached"); } }), res);
    assert.equal(res.statusCode, 503); assert.equal(loads, 0);
  });
}
test("cold/warm mocked composition loads once and retains session/SQL boundaries", async () => {
  const f = fixture();
  assert.equal((await invoke(f.handler, { bearer: false })).statusCode, 401);
  assert.deepEqual(f.counts(), { loads: 1, verified: 0, sql: 0 });
  for (let i = 0; i < 2; i++) {
    const result = await invoke(f.handler);
    assert.equal(result.statusCode, 200); assert.deepEqual(result.body, { projects: [] });
    assert.equal(result.headers["cache-control"], "no-store");
  }
  assert.deepEqual(f.counts(), { loads: 1, verified: 2, sql: 4 });
});
for (const options of [
  { url: "/api/customer/projects?role=admin" }, { url: "/api/governor" },
  { url: "/api/customer/projects", method: "DELETE" }, { rawExtra: ["Origin", "https://other.example"] },
  { normalized: { "x-forwarded-proto": "http" } }, { normalized: { "x-forwarded-host": "other.example" } },
  { parsed: {} }, { streamClass: PassThrough }, { rawExtra: ["Host", "customer.example"] },
  { forwardedRaw: false },
]) {
  test(`unqualified/unsafe request ${Object.keys(options).join(",")} cannot load providers`, async () => {
    const f = fixture(), result = await invoke(f.handler, options);
    assert.ok([400, 403, 404, 503].includes(result.statusCode));
    assert.deepEqual(f.counts(), { loads: 0, verified: 0, sql: 0 });
  });
}
test("configured input rotation fails closed before the existing instance is called", async () => {
  const f = fixture();
  assert.equal((await invoke(f.handler)).statusCode, 200);
  f.set({ ...environment(), GP_CUSTOMER_CLERK_SECRET_KEY: "sk_live_synthetic_rotated" });
  assert.equal((await invoke(f.handler)).statusCode, 503);
  assert.deepEqual(f.counts(), { loads: 1, verified: 1, sql: 2 });
});
test("provider failure is sanitized and does not claim no effect", async () => {
  const handler = createCustomerVercelHandler({ environment,
    load: async () => { throw Error("synthetic-private-error"); } });
  const result = await invoke(handler);
  assert.equal(result.statusCode, 503);
  assert.doesNotMatch(JSON.stringify(result), /synthetic-private-error/);
});
