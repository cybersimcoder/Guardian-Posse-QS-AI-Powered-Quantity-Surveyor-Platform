import test from "node:test";
import assert from "node:assert/strict";
import { createComposerApp, LIMITATIONS } from "./composer-app.mjs";

const config = { origin: "https://composer.example.test", issuer: "https://auth.example.test" };
const time = 1_800_000_000_000;
const identity = () => ({ issuer: config.issuer, subject: "user_fixtureA", azp: config.origin,
  expiresAt: time / 1000 + 60, verifiedEmails: ["fixture@example.test"] });
const ws = { slug: "fixture", name: "Fixture", tagline: "", primaryColor: "#123456",
  secondaryColor: "#123456", backgroundColor: "#123456", status: "onboarding",
  role: "superuser", licensedModules: [] };
function fixture(options = {}) {
  const calls = [];
  const repository = {
    ready: async () => { calls.push(["ready"]); return true; },
    list: async owner => { calls.push(["list", owner]); return []; },
    get: async (owner, slug) => { calls.push(["get", owner, slug]); return { workspace: ws, governance: [] }; },
    create: async (owner, slug, body) => {
      calls.push(["create", owner, slug, body]); return { workspace: { ...ws, slug, name: body.name } };
    },
    update: async (owner, slug, body) => {
      calls.push(["update", owner, slug, body]); return { workspace: ws };
    },
    launch: async (owner, slug) => {
      calls.push(["launch", owner, slug]); return { workspace: { ...ws, status: "active" },
        receipt: { id: "fixture", action: "workspace_launch_approved", createdAt: "2026-11-10T00:00:00Z" },
        launchUrl: "/sovereign-wl-composer/workspace.html?workspace=fixture" };
    },
    ...options.repository,
  };
  return { calls, app: createComposerApp(config, {
    verifySession: async request => {
      calls.push(["verify", request.headers.get("authorization")]);
      if (options.providerError) throw Error("private-provider-diagnostic");
      return "identity" in options ? options.identity : identity();
    },
    repository, now: () => time, ...options.dependencies,
  }) };
}
function request(path = "/me", init = {}) {
  return new Request(`${config.origin}/api/white-label-customers${path}`, {
    ...init, headers: { Authorization: "Bearer fixture.session.token",
      Origin: config.origin, "Content-Type": "application/json", ...init.headers },
  });
}
const send = (app, path, method, body) => app(request(path, { method, body: JSON.stringify(body) }));

test("current UI contract: directory, create, reopen, brand and explicit launch", async () => {
  const { app, calls } = fixture();
  assert.deepEqual(await (await app(request())).json(), { memberships: [], canProvision: false });
  const created = await send(app, "/self-service", "POST", { slug: "fixture", name: "Fixture" });
  assert.equal(created.status, 201);
  assert.deepEqual((await created.json()).workspace.licensedModules, []);
  const opened = await app(request("/fixture/workspace"));
  assert.deepEqual((await opened.json()).limitations, LIMITATIONS);
  assert.equal((await send(app, "/fixture/workspace", "PATCH", { name: "New" })).status, 200);
  const launched = await send(app, "/fixture/launch", "POST", { confirmLaunch: true });
  assert.equal(launched.status, 200);
  assert.match((await launched.json()).launchUrl, /workspace=fixture$/);
  for (const c of calls.filter(c => ["list", "get", "create", "update", "launch"].includes(c[0]))) {
    assert.deepEqual(c[1], { issuer: config.issuer, subject: "user_fixtureA" });
  }
});
for (const [label, change] of [
  ["signed out", null], ["expired", { ...identity(), expiresAt: time / 1000 }],
  ["wrong issuer", { ...identity(), issuer: "https://other.example.test" }],
  ["wrong origin claim", { ...identity(), azp: "https://other.example.test" }],
  ["missing origin claim", { ...identity(), azp: undefined }],
  ["local subject", { ...identity(), subject: "local_admin" }],
  ["unverified", { ...identity(), verifiedEmails: [] }],
  ["malformed verification", { ...identity(), verifiedEmails: [""] }],
]) test(`${label}: no repository operations`, async () => {
  const { app, calls } = fixture({ identity: change });
  assert.equal((await app(request())).status, 401);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "verify");
});
for (const authorization of ["", "Basic fixture", "Bearer bad", "Bearer a.b.c, Bearer d.e.f"]) {
  test("missing/ambiguous bearer cannot fall back to a cookie", async () => {
    const { app, calls } = fixture();
    assert.equal((await app(request("/me", { headers: {
      Authorization: authorization, Cookie: "__session=fixture",
    } }))).status, 401);
    assert.deepEqual(calls, []);
  });
}
for (const [path, method] of [
  ["", "POST"], ["/fixture/users", "POST"], ["/fixture/api-keys", "GET"],
  ["/fixture/spiderclaw-settings", "POST"], ["/fixture/workspace", "DELETE"],
  ["/fixture/workspace", "constructor"], ["/fixture/workspace", "toString"],
  ["/fixture/launch", "GET"], ["/self-service", "GET"],
  ["/me?email=other@example.test", "GET"], ["/fixture%2fother/workspace", "GET"],
]) test(`no legacy surface: ${method} ${path}`, async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request(path, { method }))).status, 404);
  assert.deepEqual(calls, []);
});
test("origin failure precedes identity and SQL; mutation requires Origin", async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request("/me", { headers: { Origin: "https://evil.test" } }))).status, 403);
  assert.equal((await app(new Request(`${config.origin}/api/white-label-customers/self-service`, {
    method: "POST", headers: { authorization: "Bearer a.b.c" },
  }))).status, 403);
  assert.deepEqual(calls, []);
});
for (const body of [
  null, [], {}, { slug: "fixture", name: "X", owner: "user_other" },
  { slug: "fixture", name: "X", role: "admin" }, { slug: "fixture", name: "X", licensedModules: ["nuclear"] },
  { slug: "me", name: "X" }, { slug: "fixture", name: "" }, { slug: "fixture", name: "x".repeat(161) },
  { slug: "fixture", name: "X", primaryColor: "red" }, { slug: "fixture", name: "X\u0000" },
]) test(`invalid/authority-bearing create input: ${JSON.stringify(body).slice(0, 75)}`, async () => {
  const { app, calls } = fixture();
  assert.equal((await send(app, "/self-service", "POST", body)).status, 400);
  assert.ok(!calls.some(c => c[0] === "create"));
});
test("invalid JSON, content type, streamed size and declared size are bounded", async () => {
  const { app, calls } = fixture();
  assert.equal((await app(request("/self-service", { method: "POST", body: "{" }))).status, 400);
  assert.equal((await app(request("/self-service", {
    method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}",
  }))).status, 415);
  assert.equal((await app(request("/self-service", { method: "POST", body: "x".repeat(4097) }))).status, 413);
  assert.equal((await app(request("/self-service", {
    method: "POST", headers: { "Content-Length": "4097" }, body: "{}",
  }))).status, 413);
  assert.ok(!calls.some(c => c[0] === "create"));
});
for (const body of [{}, { confirmLaunch: false }, { confirmLaunch: true, role: "superuser" }]) {
  test("launch requires only an explicit boolean confirmation", async () => {
    const { app, calls } = fixture();
    assert.equal((await send(app, "/fixture/launch", "POST", body)).status, 400);
    assert.ok(!calls.some(c => c[0] === "launch"));
  });
}
for (const body of [{}, { slug: "other" }, { owner_subject: "user_other" }]) {
  test("branding cannot move or reassign a workspace", async () => {
    const { app, calls } = fixture();
    assert.equal((await send(app, "/fixture/workspace", "PATCH", body)).status, 400);
    assert.ok(!calls.some(c => c[0] === "update"));
  });
}
test("foreign and absent workspaces are indistinguishable for reads and mutations", async () => {
  const { app } = fixture({ repository: { get: async () => null,
    update: async () => null, launch: async () => null } });
  for (const response of [await app(request("/other/workspace")),
    await send(app, "/other/workspace", "PATCH", { name: "Changed" }),
    await send(app, "/other/launch", "POST", { confirmLaunch: true })]) {
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "workspace_not_found" });
  }
});
test("five-workspace limit and slug collision remain ordinary conflicts", async () => {
  for (const conflict of ["workspace_limit_reached", "customer_slug_already_registered"]) {
    const { app } = fixture({ repository: { create: async () => ({ conflict }) } });
    const r = await send(app, "/self-service", "POST", { slug: "fixture", name: "X" });
    assert.equal(r.status, 409);
    assert.deepEqual(await r.json(), { error: conflict });
  }
});
test("provider/DB failure is temporary unavailability, without private diagnostics", async () => {
  for (const options of [{ providerError: true }, { repository: {
    list: async () => { throw Error("private-sql-diagnostic"); },
  } }]) {
    const { app } = fixture(options);
    const r = await app(request());
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.equal(r.headers.get("set-cookie"), null);
    assert.doesNotMatch(await r.text(), /private-|token|sql|provider/i);
  }
});
test("missing schema prevents workspace operations without startup DDL", async () => {
  const { app, calls } = fixture({ repository: { ready: async () => false } });
  assert.equal((await app(request())).status, 503);
  assert.ok(!calls.some(c => c[0] === "list"));
});
test("request deadline reports uncertain outcome without retrying the operation", async () => {
  let writes = 0;
  const { app } = fixture({ dependencies: { timeoutMs: 10 }, repository: {
    create: async () => { writes++; await new Promise(r => setTimeout(r, 30)); return { workspace: ws }; },
  } });
  const r = await send(app, "/self-service", "POST", { slug: "fixture", name: "X" });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).outcome, "unconfirmed");
  await new Promise(r => setTimeout(r, 35));
  assert.equal(writes, 1);
});
test("abort before dispatch never reaches identity or SQL", async () => {
  const { app, calls } = fixture();
  const controller = new AbortController(); controller.abort();
  assert.equal((await app(request("/me", { signal: controller.signal }))).status, 503);
  assert.deepEqual(calls, []);
});
test("per-instance attempt budget is bounded (not distributed abuse protection)", async () => {
  const { app } = fixture();
  for (let n = 0; n < 120; n++) assert.equal((await app(request())).status, 200);
  assert.equal((await app(request())).status, 429);
});
