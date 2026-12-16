import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { EventEmitter } from "node:events";
import { createComposerVercelHandler, readComposerVercelConfiguration } from "./composer-vercel.mjs";

import { syntheticEnvironment } from "./composer-test-fixture.mjs";
const response = () => Object.assign(new EventEmitter(), { headers: {}, writableEnded: false,
  setHeader(k, v) { this.headers[k] = v; }, end(bytes) { this.body = String(bytes); this.writableEnded = true; } });
test("platform gate checks explicit frontend/backend agreement", () => {
  assert.deepEqual(readComposerVercelConfiguration(syntheticEnvironment()), {
    origin: "https://composer.example", issuer: "https://auth.composer.example",
  });
});
for (const [name, value] of [
  ["VERCEL", undefined], ["VERCEL_ENV", "preview"], ["GP_COMPOSER_API_ENABLED", undefined],
  ["GP_QS_COMPOSER_PRODUCTION_SIGNIN", undefined], ["GP_QS_COMPOSER_VERCEL_TRANSPORT", undefined],
  ["GP_QS_COMPOSER_VERCEL_TRANSPORT", "https-header-only"],
  ["GP_QS_MULTI_APP_PRODUCTION_ORIGIN", "https://other.example"],
  ["GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER", "https://other.example"],
  ["GP_COMPOSER_CLERK_SECRET_KEY", "sk_test_synthetic"], ["GP_COMPOSER_UNKNOWN", "1"],
  ["GP_AUTH_MODE", "local"], ["VITE_CLERK_PUBLISHABLE_KEY", "synthetic-conflict"],
]) test(`configuration refuses ${name}`, () => {
  assert.equal(readComposerVercelConfiguration({ ...syntheticEnvironment(), [name]: value }), null);
});
test("disabled and malformed environment never inspect request or load runtime", async () => {
  for (const environment of [() => ({}), () => { throw Error("private configuration"); }]) {
    let calls = 0;
    const handler = createComposerVercelHandler({ environment, load: () => { calls++; } });
    const res = response();
    await handler(new Proxy({}, { get() { throw Error("must not inspect"); } }), res);
    assert.equal(res.statusCode, 503); assert.equal(calls, 0);
  }
});
test("forged plain request objects cannot qualify as Vercel raw Node requests", async () => {
  let calls = 0;
  const req = Object.assign(new EventEmitter(), {
    url: "/api/white-label-customers/me", method: "GET",
    headers: { host: "composer.example", "x-forwarded-proto": "https", "x-forwarded-host": "composer.example" },
    rawHeaders: ["Host", "composer.example", "X-Forwarded-Proto", "https", "X-Forwarded-Host", "composer.example"],
  });
  const res = response();
  await createComposerVercelHandler({ environment: syntheticEnvironment, load: () => { calls++; } })(req, res);
  assert.equal(res.statusCode, 503); assert.equal(calls, 0);
});
test("real HTTP cold/warm requests load once; rotations and broken transport fail closed", async () => {
  const env = syntheticEnvironment();
  let loads = 0, verifies = 0;
  const handler = createComposerVercelHandler({ environment: () => env, load: async () => {
    loads++;
    return { verifySession: async () => {
      verifies++;
      return { issuer: "https://auth.composer.example", azp: "https://composer.example",
        subject: "user_synthetic", expiresAt: Date.now() / 1000 + 60, verifiedEmails: ["test@example.invalid"] };
    }, repository: { ready: async () => true, list: async () => [] } };
  } });
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const get = (extra = {}) => new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port: server.address().port,
      path: "/api/white-label-customers/me",
      headers: { host: "composer.example", "x-forwarded-proto": "https",
        "x-forwarded-host": "composer.example", authorization: "Bearer synthetic.session.token", ...extra },
    }, res => {
      const chunks = []; res.on("data", x => chunks.push(x));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks)) }));
    }); req.on("error", reject); req.end();
  });
  try {
    assert.equal((await get({ "x-forwarded-proto": "http" })).status, 400); assert.equal(loads, 0);
    for (let i = 0; i < 2; i++) {
      const r = await get(); assert.equal(r.status, 200);
      assert.deepEqual(r.body, { memberships: [], canProvision: false });
    }
    assert.equal(loads, 1); assert.equal(verifies, 2);
    env.GP_COMPOSER_CLERK_SECRET_KEY = "sk_live_synthetic_rotation";
    assert.equal((await get()).status, 503); assert.equal(verifies, 2);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
