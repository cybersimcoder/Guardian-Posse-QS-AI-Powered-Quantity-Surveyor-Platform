import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createReadApiApp, READ_API_SCOPE } from "./app.mjs";
import { createReadApiRepository } from "./repository.mjs";
import { createReadApiHandler, readReadApiConfiguration, loadReadApiDependencies } from "./runtime.mjs";

const origin = "https://site.example.test", issuer = "https://auth.example.test";
const principal = { email: "member@example.test", userId: "user_fixture", sessionId: "sess_fixture", isAdmin: false };
const now = () => 1_800_000_000_000;
const config = { origin, issuer };
function environment() {
  // Fabricated markers used ONLY with injected dependencies, never real keys.
  return {
    VERCEL: "1", VERCEL_ENV: "production",
    GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT: "1",
    GP_QS_MULTI_APP_PRODUCTION_ORIGIN: origin,
    GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER: issuer,
    GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY:
      `pk_live_${Buffer.from("auth.example.test$").toString("base64")}`,
    GP_QS_READ_API_ENABLED: "1",
    GP_QS_READ_API_DATABASE_URL: "postgresql://fixture.invalid/db",
    GP_QS_READ_API_CLERK_SECRET_KEY: "sk_live_fixture_not_a_real_credential",
    GP_QS_READ_API_SESSION_SECRET: "fixture-only-not-a-credential".repeat(2),
  };
}
function request(path = "/api/projects", { method = "GET", headers = {}, body } = {}) {
  return new Request(`${origin}${path}`, { method, body,
    headers: { authorization: "Bearer fixture-token", ...headers } });
}
function fixtures() {
  const calls = { clerk: 0, api: 0, mint: 0, access: [], list: [] };
  const dependencies = {
    verifyClerk: async () => { calls.clerk++; return { ...principal }; },
    verifyApiToken: async () => { calls.api++; return { ...principal }; },
    mintApiToken: async () => { calls.mint++; return "fixture-api-token"; },
    repository: {
      getAccess: async identity => { calls.access.push(identity); return { active: true, isAdmin: false }; },
      listProjects: async identity => { calls.list.push(identity); return [{ id: 1, name: "Fixture project" }]; },
    },
  };
  return { dependencies, calls };
}

test("default-off composition requires matching full-interface production configuration", () => {
  assert.deepEqual(readReadApiConfiguration(environment()), config);
});
for (const major of [20, 24, 26]) {
  test(`Node ${major} is not selected as the scoped runtime`, () => {
    assert.equal(readReadApiConfiguration(environment(), major), null);
  });
}
for (const [name, value] of [
  ["GP_QS_READ_API_ENABLED", undefined], ["GP_QS_READ_API_ENABLED", "0"],
  ["GP_QS_READ_API_ENABLED", "true"], ["GP_QS_READ_API_ENABLED", " 1"],
  ["VERCEL", undefined], ["VERCEL_ENV", "preview"], ["VERCEL_ENV", "development"],
  ["GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT", undefined],
  ["GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY", undefined],
  ["GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER", "https://different.example.test"],
  ["GP_QS_MULTI_APP_PRODUCTION_ORIGIN", origin + "/path"],
  ["GP_QS_READ_API_CLERK_SECRET_KEY", undefined],
  ["GP_QS_READ_API_CLERK_SECRET_KEY", "sk_test_fixture"],
  ["GP_QS_READ_API_DATABASE_URL", undefined],
  ["GP_QS_READ_API_DATABASE_URL", "postgresql://fixture.invalid/db?sslmode=disable"],
  ["GP_QS_READ_API_DATABASE_URL", "https://fixture.invalid/db"],
  ["GP_QS_READ_API_SESSION_SECRET", undefined], ["GP_QS_READ_API_SESSION_SECRET", "short"],
  ["GP_CUSTOMER_API_ENABLED", "0"], ["GP_HOSTED_GOVERNOR_ENABLED", "0"],
  ["GP_AUTH_MODE", "local"], ["GP_LOCAL_OPERATOR_ACCESS", "loopback"],
  ["SPIDERCLAW_LOCAL_COMMANDS", "1"], ["EPHEMERAL_DATABASE_TESTS", "1"],
  ["GOVERNANCE_TEST_SIGNING_KEY", "fixture"], ["GP_QS_READ_API_UNKNOWN", "1"],
]) {
  test(`invalid configuration ${name} refuses without loading dependencies`, async () => {
    const env = { ...environment(), [name]: value };
    if (value === undefined) delete env[name];
    let loaded = false;
    const response = await createReadApiHandler({ environment: () => env,
      load: async () => { loaded = true; throw Error(); } })(request());
    assert.equal(response.status, 503);
    assert.equal(loaded, false);
    assert.deepEqual(await response.json(), { error: "hosted_read_api_disabled_or_unconfigured" });
  });
}
for (const [path, options, status] of [
  ["/api/projects/1", {}, 404], ["/api/projects/", {}, 404],
  ["/api/auth/signup", { method: "POST" }, 404],
  ["/api/auth/clerk-exchange", {}, 405], ["/api/projects", { method: "POST" }, 405],
  ["/api/stripe/checkout", { method: "POST" }, 404],
  ["/api/stripe/customer-portal", { method: "POST" }, 404],
  ["/api/guardian-governor/policies", {}, 404],
  ["/api/customer/projects", {}, 404], ["/api-server/api/projects", {}, 404],
  ["/api/projects?ownerEmail=other", {}, 400],
  ["/api/stripe/subscription-status?email=a&email=b", {}, 400],
  ["/api/stripe/subscription-status?isAdmin=true", {}, 400],
  ["/api/auth/clerk-exchange", { method: "POST", body: "{}" }, 400],
  ["/api/projects", { headers: { authorization: "" } }, 401],
  ["/api/projects", { headers: { authorization: "Basic fixture" } }, 401],
  ["/api/projects", { headers: { authorization: "", cookie: "__session=fixture" } }, 401],
  ["/api/projects", { headers: { origin: "https://foreign.example.test" } }, 403],
  ["/api/projects", { headers: { "sec-fetch-site": "cross-site" } }, 403],
  ["/api/projects", { headers: { "content-length": "1" } }, 400],
]) {
  test(`preflight rejects ${options.method ?? "GET"} ${path} before dependency loading`, async () => {
    let loaded = false;
    const response = await createReadApiHandler({ environment, load: async () => {
      loaded = true; throw Error();
    } })(request(path, options));
    assert.equal(response.status, status); assert.equal(loaded, false);
  });
}
test("wrong request authority rejects before loading dependencies", async () => {
  let loaded = false;
  const response = await createReadApiHandler({ environment, load: async () => {
    loaded = true; throw Error();
  } })(new Request("https://foreign.example.test/api/projects"));
  assert.equal(response.status, 403); assert.equal(loaded, false);
});
test("full-interface mocked exchange, identity-bound access and owned project list", async () => {
  const { dependencies, calls } = fixtures();
  const app = createReadApiApp(config, dependencies, now);
  let response = await app(request("/api/auth/clerk-exchange", { method: "POST" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { token: "fixture-api-token", email: principal.email, isAdmin: false });
  assert.equal(calls.access.length, 0);
  response = await app(request("/api/stripe/subscription-status?email=member%40example.test"));
  assert.equal(response.status, 200); assert.equal(calls.list.length, 0);
  response = await app(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), [{ id: 1, name: "Fixture project" }]);
  assert.equal(calls.api, 1); assert.equal(calls.clerk, 2);
  assert.deepEqual(calls.list, [principal]);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
test("another email cannot select access, even with a valid session", async () => {
  const { dependencies, calls } = fixtures();
  const response = await createReadApiApp(config, dependencies)(
    request("/api/stripe/subscription-status?email=other%40example.test"));
  assert.equal(response.status, 403); assert.equal(calls.access.length, 0);
});
for (const identity of [null, { ...principal, isAdmin: "true" }, { ...principal, email: "unverified:member@example.test" },
  { ...principal, userId: "invalid" }, { ...principal, sessionId: undefined }]) {
  test("unverified or malformed identity never reaches the store", async () => {
    const { dependencies, calls } = fixtures();
    dependencies.verifyApiToken = async () => identity;
    const response = await createReadApiApp(config, dependencies)(request());
    assert.equal(response.status, 401);
    assert.equal(calls.access.length, 0); assert.equal(calls.list.length, 0);
  });
}
test("inactive verified member cannot list projects", async () => {
  const { dependencies, calls } = fixtures();
  dependencies.repository.getAccess = async () => ({ active: false });
  assert.equal((await createReadApiApp(config, dependencies)(request())).status, 403);
  assert.equal(calls.list.length, 0);
});
for (const stage of ["verifyClerk", "verifyApiToken", "mintApiToken", "getAccess", "listProjects"]) {
  test(`failure at ${stage} is sanitized and never upgraded to permission`, async () => {
    const { dependencies } = fixtures();
    const target = stage in dependencies ? dependencies : dependencies.repository;
    target[stage] = async () => { throw Error("fixture private failure"); };
    const path = ["verifyClerk", "mintApiToken"].includes(stage) ? "/api/auth/clerk-exchange" : "/api/projects";
    const response = await createReadApiApp(config, dependencies)(request(path,
      { method: path.endsWith("clerk-exchange") ? "POST" : "GET" }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "hosted_read_api_unavailable" });
  });
}
test("provider throttling has fixed Retry-After and no leaked provider response", async () => {
  const { dependencies } = fixtures();
  dependencies.verifyClerk = async () => { throw { status: 429, private: "fixture" }; };
  const response = await createReadApiApp(config, dependencies)(
    request("/api/auth/clerk-exchange", { method: "POST" }));
  assert.equal(response.status, 429); assert.equal(response.headers.get("retry-after"), "60");
});
test("request budget is bounded per instance and resets without a timer", async () => {
  const { dependencies } = fixtures(); let time = now();
  const app = createReadApiApp(config, dependencies, () => time);
  for (let i = 0; i < 120; i++) assert.equal((await app(request())).status, 200);
  assert.equal((await app(request())).status, 429);
  time += 60_000; assert.equal((await app(request())).status, 200);
});
test("in-flight work is bounded without starting a service or timer", async () => {
  const { dependencies } = fixtures();
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  dependencies.verifyApiToken = async () => { await waiting; return principal; };
  const app = createReadApiApp(config, dependencies);
  const pending = Array.from({ length: 8 }, () => app(request()));
  const busy = await app(request());
  assert.equal(busy.status, 503);
  assert.equal(busy.headers.get("retry-after"), "1");
  release();
  assert.ok((await Promise.all(pending)).every(response => response.status === 200));
  assert.equal((await app(request())).status, 200);
});
test("concurrent requests load once; disabled or changed authority never reuses the app", async () => {
  const env = environment(), { dependencies } = fixtures(); let loads = 0;
  const app = createReadApiHandler({ environment: () => env,
    load: async () => { loads++; return dependencies; } });
  const responses = await Promise.all([app(request()), app(request())]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  assert.equal(loads, 1);
  env.GP_QS_READ_API_SESSION_SECRET += "changed";
  assert.equal((await app(request())).status, 503); assert.equal(loads, 1);
  env.GP_QS_READ_API_ENABLED = "0";
  assert.equal((await app(request())).status, 503);
});
test("failed initialization is not retried", async () => {
  let loads = 0;
  const app = createReadApiHandler({ environment, load: async () => { loads++; throw Error(); } });
  assert.equal((await app(request())).status, 503);
  assert.equal((await app(request())).status, 503);
  assert.equal(loads, 1);
});

test("repository binds only verified identity and uses parameterized SELECT, not provisioning", async () => {
  const queries = [];
  const repository = createReadApiRepository(async (sql, parameters) => {
    queries.push({ sql, parameters }); return { rows: [] };
  });
  assert.equal((await repository.getAccess(principal)).active, false);
  assert.deepEqual(await repository.listProjects(principal), []);
  assert.deepEqual(queries.map(call => call.parameters), [[principal.email], [principal.email, false]]);
  assert.ok(queries.every(call => !/\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b/i.test(call.sql)));
  assert.match(queries[1].sql, /p\.owner_email = \$1/);
  assert.match(queries[1].sql, /\$2::boolean IS TRUE/);
  assert.match(queries[1].sql, /LIMIT 501/);
});
for (const status of ["active", "trialing", "canceled", "past_due"]) {
  test(`future billing period still requires eligible subscription status ${status}`, async () => {
    const repository = createReadApiRepository(async () => ({
      rows: [{ status, current_period_end: 1_900_000_000, interval: "month" }],
    }), now);
    const access = await repository.getAccess(principal);
    assert.equal(access.active, ["active", "trialing"].includes(status));
    assert.equal(access.isAdmin, false);
  });
}
test("verified existing admin policy bypasses billing but not project-query scoping parameters", async () => {
  let queryCount = 0;
  const repository = createReadApiRepository(async (_sql, parameters) => {
    queryCount++; assert.deepEqual(parameters, [principal.email, true]); return { rows: [] };
  });
  const admin = { ...principal, isAdmin: true };
  assert.deepEqual(await repository.getAccess(admin),
    { active: true, plan: "admin", currentPeriodEnd: null, isAdmin: true });
  assert.equal(queryCount, 0);
  await repository.listProjects(admin); assert.equal(queryCount, 1);
});
const project = { id: 1, name: "Fixture project", ownerEmail: principal.email,
  createdAt: "2030-01-01T00:00:00.000Z", status: "active",
  photoCount: "2", overallCompletion: 0, boqCompletion: "12.5" };
test("project mapper matches legacy list contract and omits ownership internals", async () => {
  const list = await createReadApiRepository(async () => ({ rows: [project] })).listProjects(principal);
  assert.deepEqual(list, [{ id: 1, name: "Fixture project", address: null, clientName: null,
    status: "active", photoCount: 2, overallCompletion: 13,
    createdAt: project.createdAt, lastUpdateDate: project.createdAt }]);
});
for (const row of [{ ...project, ownerEmail: "other@example.test" },
  { ...project, id: -1 }, { ...project, createdAt: "not-a-date" }, { ...project, photoCount: "-1" }]) {
  test("foreign-owned or malformed project rows fail closed", async () => {
    await assert.rejects(createReadApiRepository(async () => ({ rows: [row] })).listProjects(principal));
  });
}
test("oversized complete-list result refuses instead of silently omitting projects", async () => {
  await assert.rejects(createReadApiRepository(async () => ({
    rows: Array.from({ length: 501 }, () => project),
  })).listProjects(principal));
});

function sdkFixtures() {
  const calls = { sql: 0, sessions: 0, users: 0, verify: [], sign: [] };
  const mutable = { session: { id: principal.sessionId, userId: principal.userId,
    status: "active", expireAt: now() + 60_000 },
  user: { id: principal.userId, banned: false, locked: false },
  resolved: { email: principal.email, isAdmin: false },
  auth: { userId: principal.userId, sessionId: principal.sessionId,
    sessionClaims: { iss: issuer, azp: origin, exp: now() / 1000 + 60 } },
  claims: { email: principal.email, isAdmin: false, source: "clerk",
    clerkUserId: principal.userId, clerkSessionId: principal.sessionId,
    scope: READ_API_SCOPE, iat: now() / 1000, exp: now() / 1000 + 60 } };
  const clerk = {
    authenticateRequest: async (_request, options) => {
      assert.deepEqual(options, { authorizedParties: [origin], acceptsToken: "session_token" });
      return { isSignedIn: true, toAuth: () => mutable.auth };
    },
    sessions: { getSession: async id => { calls.sessions++; assert.equal(id, principal.sessionId); return mutable.session; } },
    users: { getUser: async id => { calls.users++; assert.equal(id, principal.userId); return mutable.user; } },
  };
  const modules = async () => ({
    createClerkClient: () => clerk,
    Pool: class {
      constructor(options) {
        assert.equal(options.max, 2); assert.deepEqual(options.ssl, { rejectUnauthorized: true });
        assert.equal(options.statement_timeout, 3000); assert.equal(options.allowExitOnIdle, true);
      }
      on() {}
      async query() { calls.sql++; return { rows: [] }; }
    },
    jwt: {
      sign: (claims, _secret, options) => { calls.sign.push({ claims, options }); return "fixture-api-token"; },
      verify: (_token, _secret, options) => { calls.verify.push(options); return mutable.claims; },
    },
    resolveEmail: () => mutable.resolved,
  });
  return { calls, mutable, modules, clerk };
}
test("injected SDK boundaries bind canonical Clerk session, issuer and API-token audience", async () => {
  const { calls, modules } = sdkFixtures();
  const dependencies = await loadReadApiDependencies(config, environment(), modules, now);
  assert.equal(calls.sql, 0);
  assert.deepEqual(await dependencies.verifyClerk(request()), principal);
  assert.equal(await dependencies.mintApiToken(principal), "fixture-api-token");
  assert.equal(calls.sign[0].claims.scope, READ_API_SCOPE);
  assert.deepEqual(await dependencies.verifyApiToken("fixture-api-token"), principal);
  assert.deepEqual(calls.verify[0], { algorithms: ["HS256"], issuer: origin,
    audience: `${origin}/api`, maxAge: "30d", clockTolerance: 0 });
  assert.equal(calls.sql, 0);
});
test("runtime forwards its clock to repository expiry checks", async () => {
  const { modules } = sdkFixtures();
  let time = 1_900_000_000_000 - 1;
  const dependencies = await loadReadApiDependencies(config, environment(), async () => {
    const fake = await modules();
    fake.Pool = class {
      on() {}
      async query() {
        return { rows: [{ status: "active", current_period_end: "1900000000", interval: "month" }] };
      }
    };
    return fake;
  }, () => time);
  assert.equal((await dependencies.repository.getAccess(principal)).active, true);
  time++;
  assert.equal((await dependencies.repository.getAccess(principal)).active, false);
});
for (const resource of ["sessions", "users"]) {
  test(`missing Clerk ${resource} is a denied identity, not a grant or SQL call`, async () => {
    const { calls, modules, clerk } = sdkFixtures();
    if (resource === "sessions") clerk.sessions.getSession = async () => { throw { status: 404 }; };
    else clerk.users.getUser = async () => { throw { status: 404 }; };
    const dependencies = await loadReadApiDependencies(config, environment(), modules, now);
    assert.equal(await dependencies.verifyClerk(request()), null);
    assert.equal(await dependencies.verifyApiToken("fixture-api-token"), null);
    assert.equal(calls.sql, 0);
  });
}
test("bad API-token signatures deny without checking a provider or database", async () => {
  const { calls, modules } = sdkFixtures();
  const dependencies = await loadReadApiDependencies(config, environment(), async () => {
    const fake = await modules();
    fake.jwt.verify = () => { throw Error("fixture invalid signature"); };
    return fake;
  }, now);
  assert.equal(await dependencies.verifyApiToken("fixture-invalid-token"), null);
  assert.equal(calls.sessions, 0); assert.equal(calls.users, 0); assert.equal(calls.sql, 0);
});
for (const change of ["issuer", "azp", "expiry", "revoked", "session-user", "expired-session", "banned", "locked", "unverified-email"]) {
  test(`mocked Clerk boundary refuses ${change} before any SQL`, async () => {
    const { calls, mutable, modules } = sdkFixtures();
    if (change === "issuer") mutable.auth.sessionClaims.iss = "https://other.example.test";
    if (change === "azp") mutable.auth.sessionClaims.azp = "https://other.example.test";
    if (change === "expiry") mutable.auth.sessionClaims.exp = now() / 1000;
    if (change === "revoked") mutable.session.status = "revoked";
    if (change === "session-user") mutable.session.userId = "user_other";
    if (change === "expired-session") mutable.session.expireAt = now();
    if (change === "banned") mutable.user.banned = true;
    if (change === "locked") mutable.user.locked = true;
    if (change === "unverified-email") mutable.resolved.email = null;
    const dependencies = await loadReadApiDependencies(config, environment(), modules, now);
    assert.equal(await dependencies.verifyClerk(request()), null); assert.equal(calls.sql, 0);
  });
}
for (const change of ["scope", "expiry", "future-iat", "legacy-source", "forged-role", "changed-email", "revoked"]) {
  test(`mocked API-token boundary refuses ${change}`, async () => {
    const { calls, mutable, modules } = sdkFixtures();
    if (change === "scope") mutable.claims.scope = "other";
    if (change === "expiry") mutable.claims.exp = now() / 1000;
    if (change === "future-iat") mutable.claims.iat = now() / 1000 + 1;
    if (change === "legacy-source") delete mutable.claims.clerkUserId;
    if (change === "forged-role") mutable.claims.isAdmin = true;
    if (change === "changed-email") mutable.resolved.email = "new@example.test";
    if (change === "revoked") mutable.session.status = "revoked";
    const dependencies = await loadReadApiDependencies(config, environment(), modules, now);
    assert.equal(await dependencies.verifyApiToken("fixture-api-token"), null);
    assert.equal(calls.sql, 0);
  });
}
test("slice excludes legacy startup, privileged profiles and billing SDK imports", () => {
  for (const file of ["app.mjs", "repository.mjs", "runtime.mjs"]) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /import\(["'](?:.*\/(?:security|auth|index|governor-app|customer-app)\.js|stripe|@workspace\/db)["']\)/);
    assert.doesNotMatch(source, /\b(?:setInterval|setTimeout|\.listen|\.connect)\s*\(/);
  }
});
