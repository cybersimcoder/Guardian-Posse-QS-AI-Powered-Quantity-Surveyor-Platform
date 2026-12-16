import { test } from "node:test";
import assert from "node:assert/strict";
import { createCustomerApp } from "./customer-app.mjs";
import { createCustomerHandler, readCustomerConfiguration, createClerkSessionVerifier } from "./customer-runtime.mjs";
import { createCustomerRepository } from "./customer-repository.mjs";
import { readFileSync } from "node:fs";

const origin = "https://customer.example";
const issuer = "https://auth.customer.example";
const configuration = { origins: [origin], issuer, productFamily: "synthetic-qs" };
const time = 2_000_000_000_000;
const id = "11111111-1111-4111-8111-111111111111";
const identity = () => ({ issuer, subject: "user_synthetic_A", azp: origin,
  expiresAt: time / 1000 + 600, verifiedEmails: ["owner@example.invalid"] });
function fixture(changes = {}) {
  const calls = [];
  const row = { id, name: "Synthetic project", address: null, clientName: null, createdAt: "2033-05-18T03:33:20.000Z" };
  const repository = {
    resolvePrincipal: async (who, family) => { calls.push(["principal", who.subject, family]); return { id: who.subject }; },
    ready: async () => true,
    list: async who => { calls.push(["list", who.id]); return [row]; },
    get: async (who, key) => { calls.push(["get", who.id, key]); return key === id ? row : null; },
    create: async (who, input) => { calls.push(["create", who.id, input]); return { ...row, ...input }; },
    ...changes.repository,
  };
  const app = createCustomerApp(configuration, { now: () => time, repository,
    verifySession: async () => { calls.push(["verify"]); return changes.identity === undefined ? identity() : changes.identity; },
    ...changes.dependencies });
  return { app, calls };
}
function request(path = "/projects", options = {}) {
  return new Request(`${origin}/api/customer${path}`, {
    ...options, headers: { Authorization: "Bearer synthetic.session.token", ...options.headers },
  });
}
test("positive control: verified identity can exchange, list, create and reopen its project", async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request("/session", { method: "POST" }))).status, 200);
  assert.equal((await app(request())).status, 200);
  const created = await app(request("/projects", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: '{"name":" New project "}' }));
  assert.equal(created.status, 201);
  assert.equal((await created.json()).project.name, "New project");
  assert.equal((await app(request(`/projects/${id}`))).status, 200);
  assert.ok(calls.some(call => call[0] === "create" && call[1] === "user_synthetic_A"));
});
for (const [label, changed] of [
  ["signed out", null], ["expired", { ...identity(), expiresAt: time / 1000 }],
  ["wrong issuer", { ...identity(), issuer: "https://other.example" }],
  ["wrong party", { ...identity(), azp: "https://other.example" }],
  ["unverified email", { ...identity(), verifiedEmails: [] }],
  ["local identity", { ...identity(), subject: "local_admin" }],
]) test(`${label} is denied before repository access`, async () => {
  const { app, calls } = fixture({ identity: changed });
  assert.equal((await app(request())).status, 401);
  assert.deepEqual(calls, [["verify"]]);
});
for (const path of ["/projects?email=other@example.invalid", "/projects?role=admin",
  "/projects/../billing", "/projects/%2fsecret", "/governor", "/projects/1"]) {
  test(`unapproved route/query ${path} never reaches identity or SQL`, async () => {
    const { app, calls } = fixture();
    assert.equal((await app(request(path))).status, 404);
    assert.equal(calls.length, 0);
  });
}
test("origin failure precedes identity and SQL", async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request("/projects", { headers: { Origin: "https://other.example" } }))).status, 403);
  assert.equal(calls.length, 0);
});
test("missing bearer never verifies or queries", async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request("/projects", { headers: { Authorization: "" } }))).status, 401);
  assert.equal(calls.length, 0);
});
test("unprovisioned and revoked access cannot reach project methods", async () => {
  const { app, calls } = fixture({ repository: { resolvePrincipal: async () => null } });
  assert.equal((await app(request())).status, 403);
  assert.deepEqual(calls, [["verify"]]);
});
for (const body of ['{"name":"x","owner":"user_other"}', '{"name":"x","role":"admin"}',
  '{"name":""}', '{"name":"x","status":"paid"}', '[]', 'null', '{',
  JSON.stringify({ name: "x".repeat(161) }), '{"name":"x\\u0000"}']) {
  test(`invalid project body ${body.slice(0, 40)} never writes`, async () => {
    const { app, calls } = fixture();
    assert.equal((await app(request("/projects", { method: "POST",
      headers: { "Content-Type": "application/json" }, body }))).status, 400);
    assert.ok(!calls.some(call => call[0] === "create"));
  });
}
test("oversized streamed input is bounded", async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request("/projects", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: "x".repeat(4097) }))).status, 413);
  assert.ok(!calls.some(call => call[0] === "create"));
});
test("exchange cannot accept a forged ownership/role payload or issue a legacy token", async () => {
  const { app } = fixture();
  assert.equal((await app(request("/session", { method: "POST", body: '{"role":"admin"}' }))).status, 400);
  const response = await app(request("/session", { method: "POST" }));
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal("token" in await response.json(), false);
});
test("foreign project is indistinguishable from missing", async () => {
  const { app } = fixture({ repository: { get: async () => null } });
  const response = await app(request(`/projects/${id}`));
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "project_not_found" });
});
for (const boundary of ["provider", "database"]) {
  test(`${boundary} failure has generic 503 without exception disclosure`, async () => {
    const privateFailure = async () => { throw Error("synthetic-private-diagnostic"); };
    const { app } = fixture(boundary === "provider" ? { dependencies: { verifySession: privateFailure } }
      : { repository: { list: privateFailure } });
    const response = await app(request());
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /synthetic-private/);
  });
}
test("readiness failure cannot be reported as healthy", async () => {
  const { app } = fixture({ repository: { ready: async () => false } });
  assert.equal((await app(request("/ready"))).status, 503);
  assert.equal((await app(request("/health"))).status, 200);
});
test("rate budget stops repeated verification attempts without a timer", async () => {
  const { app } = fixture();
  for (let i = 0; i < 120; i++) assert.equal((await app(request("/access"))).status, 200);
  assert.equal((await app(request("/access"))).status, 429);
});
const env = () => ({
  GP_CUSTOMER_API_ENABLED: "1", VERCEL_ENV: "production",
  GP_CUSTOMER_CLERK_ISSUER: issuer, GP_CUSTOMER_ORIGINS: JSON.stringify([origin]),
  GP_CUSTOMER_PRODUCT_FAMILY: "synthetic-qs",
  GP_CUSTOMER_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from("auth.customer.example$").toString("base64")}`,
  GP_CUSTOMER_CLERK_SECRET_KEY: "sk_live_synthetic_never_sent",
  GP_CUSTOMER_DATABASE_URL: "postgresql://synthetic:synthetic@db.example.invalid/customer",
});
test("disabled entrypoint never loads providers or repository", async () => {
  let loads = 0;
  const handler = createCustomerHandler({ environment: () => ({}), load: () => { loads++; } });
  assert.equal(loads, 0);
  assert.equal((await handler(request())).status, 503);
  assert.equal(loads, 0);
});
for (const [name, value] of [["VERCEL_ENV", "preview"], ["GP_AUTH_MODE", "local"],
  ["GP_CUSTOMER_CLERK_ISSUER", "https://synthetic.clerk.accounts.dev"],
  ["GP_CUSTOMER_CLERK_PUBLISHABLE_KEY", "pk_test_synthetic"],
  ["GP_CUSTOMER_PRODUCT_FAMILY", ""], ["GP_CUSTOMER_ORIGINS", "not-json"],
  ["GP_CUSTOMER_DATABASE_URL", "postgresql://synthetic@db.example.invalid/customer?sslmode=no-verify"],
  ["GP_CUSTOMER_CLERK_SECRET_KEY", "sk_test_synthetic"]]) {
  test(`runtime configuration rejects ${name} without module loading`, async () => {
    let loads = 0;
    const handler = createCustomerHandler({ environment: () => ({ ...env(), [name]: value }),
      load: () => { loads++; } });
    assert.equal((await handler(request())).status, 503);
    assert.equal(loads, 0);
  });
}
test("valid synthetic runtime loads only on first request and configuration rotation fails closed", async () => {
  let loads = 0, current = env();
  assert.ok(readCustomerConfiguration(current));
  const handler = createCustomerHandler({ environment: () => current, load: async () => {
    loads++; return { verifySession: async () => identity(), repository: {
      resolvePrincipal: async () => ({ id }), list: async () => [],
    } };
  } });
  assert.equal(loads, 0);
  assert.equal((await handler(request())).status, 200);
  assert.equal((await handler(request())).status, 200);
  assert.equal(loads, 1);
  current = { ...current, GP_CUSTOMER_CLERK_SECRET_KEY: "sk_live_synthetic_rotated" };
  assert.equal((await handler(request())).status, 503);
  assert.equal(loads, 1);
});
test("repository rechecks subject, verified binding and product entitlement on every operation", async () => {
  const calls = [];
  const repository = createCustomerRepository(async (sql, params) => {
    calls.push({ sql, params });
    return { rows: sql.includes("SELECT b.id FROM") ? [{ id }] : [] };
  });
  const principal = await repository.resolvePrincipal(identity(), "synthetic-qs");
  await repository.list(principal); await repository.get(principal, id);
  assert.equal(await repository.create(principal, { name: "x'; DROP TABLE example; --", address: null, clientName: null }), null);
  assert.equal(calls.length, 4);
  for (const call of calls) {
    assert.match(call.sql, /b\.subject = \$3/);
    assert.match(call.sql, /b\.access_email = ANY\(\$4::text\[\]\)/);
    assert.match(call.sql, /product\.metadata ->> 'product_family' = \$5/);
    assert.match(call.sql, /s\.current_period_end > extract/);
    assert.equal(call.params[2], identity().subject);
    assert.equal(call.params[4], "synthetic-qs");
    assert.doesNotMatch(call.sql, /DROP TABLE/);
  }
  assert.equal(calls[3].params[6], "x'; DROP TABLE example; --");
  assert.match(calls[3].sql, /INSERT INTO gp_customer\.projects/);
  assert.doesNotMatch(calls.map(call => call.sql).join(""), /INSERT INTO gp_customer\.principals|qs_projects/);
});
test("changed verified email does not adopt records by a new email", async () => {
  const calls = [];
  const repository = createCustomerRepository(async (_sql, params) => {
    calls.push(params); return { rows: [] };
  });
  assert.equal(await repository.resolvePrincipal({ ...identity(),
    verifiedEmails: ["NEW@example.invalid"] }, "synthetic-qs"), null);
  assert.deepEqual(calls[0][3], ["new@example.invalid"]);
  assert.equal(calls[0][2], identity().subject);
});
test("runtime import boundary excludes the legacy app, Governor and full database graph", () => {
  const runtime = readFileSync(new URL("./customer-runtime.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(runtime, /from\s+["'](?:express|pg|@clerk|@workspace)|import\(["'].*(?:app\.|governor|@workspace)/);
  assert.match(runtime, /import\("@clerk\/express"\)/);
  assert.match(runtime, /import\("pg"\)/);
});

for (const scenario of ["verified", "unsigned", "wrong-issuer", "wrong-user", "banned", "locked", "unverified"]) {
  test(`mocked SDK verifier: ${scenario} preserves issuer and provider authority`, async () => {
    let lookups = 0;
    const session = identity();
    const verify = createClerkSessionVerifier({
      authenticateRequest: async (_request, options) => {
        assert.deepEqual(options, { authorizedParties: [origin], acceptsToken: "session_token" });
        return { isSignedIn: scenario !== "unsigned", toAuth: () => ({
          userId: session.subject, sessionId: "sess_synthetic",
          sessionClaims: { iss: scenario === "wrong-issuer" ? "https://wrong.example" : issuer,
            azp: origin, exp: session.expiresAt },
        }) };
      },
      users: { getUser: async subject => {
        lookups++; assert.equal(subject, session.subject);
        return { id: scenario === "wrong-user" ? "user_other" : subject,
          banned: scenario === "banned", locked: scenario === "locked",
          emailAddresses: [
            { emailAddress: "unverified@example.invalid", verification: { status: "unverified" } },
            ...(scenario === "unverified" ? [] : [{
              emailAddress: "owner@example.invalid", verification: { status: "verified" },
            }]),
          ] };
      } },
    }, configuration);
    const result = await verify(request());
    if (["unsigned", "wrong-issuer", "wrong-user", "banned", "locked"].includes(scenario)) {
      assert.equal(result, null);
    } else assert.deepEqual(result.verifiedEmails, scenario === "unverified" ? [] : ["owner@example.invalid"]);
    assert.equal(lookups, ["unsigned", "wrong-issuer"].includes(scenario) ? 0 : 1);
  });
}
