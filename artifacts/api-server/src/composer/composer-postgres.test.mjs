import test from "node:test";
import assert from "node:assert/strict";
import { createComposerRepository } from "./composer-repository.mjs";
import { createComposerApp } from "./composer-app.mjs";

// Only the companion harness may select this disposable Unix socket. Never use
// DATABASE_URL/PG* or a host database, and never create/migrate a production DB.
const selected = process.env.COMPOSER_DISPOSABLE_TESTS === "1";
test("isolated Composer PostgreSQL acceptance (disposable, no live identity)", {
  skip: !selected,
}, async t => {
  const socket = process.env.COMPOSER_TEST_SOCKET;
  assert.match(socket ?? "", /^\/tmp\/gp-composer-postgres\.[A-Za-z0-9]+\/socket$/);
  const { default: pg } = await import("pg");
  const options = { host: socket, database: "composer_test", port: 5432, max: 10,
    connectionTimeoutMillis: 3000, statement_timeout: 3000, ssl: false };
  const admin = new pg.Pool({ ...options, user: process.env.COMPOSER_TEST_ADMIN });
  const pool = new pg.Pool({ ...options, user: "composer_runtime" });
  t.after(async () => { await pool.end(); await admin.end(); });
  const repository = createComposerRepository(pool);
  const owner = { issuer: "https://auth.example.test", subject: "user_fixtureA" };
  const other = { ...owner, subject: "user_fixtureB" };
  const brand = { name: "Fixture", tagline: "Synthetic only",
    primaryColor: "#123456", secondaryColor: "#abcdef", backgroundColor: "#ffffff" };

  await t.test("schema readiness, persistence, owner directory and foreign/missing equivalence", async () => {
    assert.equal(await repository.ready(), true);
    const created = await repository.create(owner, "fixture", brand);
    assert.equal(created.workspace.status, "onboarding");
    assert.deepEqual(created.workspace.licensedModules, []);
    assert.deepEqual((await repository.list(owner)).map(w => w.slug), ["fixture"]);
    assert.deepEqual(await repository.list(other), []);
    const detail = await repository.get(owner, "fixture");
    assert.equal(detail.workspace.name, "Fixture");
    assert.equal(detail.governance[0].action, "workspace_self_created");
    assert.equal(detail.launchApprovalMatchesCurrentConfiguration, false);
    assert.equal(await repository.get(other, "fixture"), null);
    assert.equal(await repository.get(other, "absent"), null);
    assert.equal(await repository.get({ ...owner, issuer: "https://other.example.test" }, "fixture"), null);
    assert.equal(await repository.update(other, "fixture", { name: "stolen" }), null);
    assert.equal(await repository.launch(other, "fixture"), null);
  });
  await t.test("explicit launch approval and branding reset match the UI contract", async () => {
    const launched = await repository.launch(owner, "fixture");
    assert.equal(launched.workspace.status, "active");
    assert.match(launched.launchUrl, /workspace=fixture$/);
    assert.equal((await repository.get(owner, "fixture")).launchApprovalMatchesCurrentConfiguration, true);
    await repository.update(owner, "fixture", { name: "Changed" });
    let reopened = await repository.get(owner, "fixture");
    assert.equal(reopened.workspace.name, "Changed");
    assert.equal(reopened.workspace.tagline, brand.tagline);
    assert.equal(reopened.workspace.status, "onboarding");
    assert.equal(reopened.launchApprovalMatchesCurrentConfiguration, false);
    await repository.launch(owner, "fixture");
    reopened = await repository.get(owner, "fixture");
    assert.equal(reopened.launchApprovalMatchesCurrentConfiguration, true);
    assert.deepEqual(reopened.governance.map(r => r.action), [
      "workspace_launch_approved", "workspace_brand_updated", "workspace_launch_approved", "workspace_self_created",
    ]);
  });
  await t.test("same verified email never adopts another subject's or issuer's workspace", async () => {
    const appFor = identity => createComposerApp({ origin: "https://composer.example.test",
      issuer: identity.issuer }, { repository, verifySession: async () => ({
        ...identity, azp: "https://composer.example.test", expiresAt: Date.now() / 1000 + 60,
        verifiedEmails: ["same-fixture@example.test"],
      }) });
    for (const identity of [other, { ...owner, issuer: "https://other.example.test" }]) {
      const app = appFor(identity);
      const r = await app(new Request("https://composer.example.test/api/white-label-customers/me", {
        headers: { authorization: "Bearer fixture.session.token" },
      }));
      assert.equal(r.status, 200);
      assert.deepEqual((await r.json()).memberships, []);
    }
  });
  await t.test("slug conflict rolls back without another owner or audit row", async () => {
    assert.deepEqual(await repository.create(other, "fixture", brand),
      { conflict: "customer_slug_already_registered" });
    assert.deepEqual(await repository.list(other), []);
    assert.equal((await admin.query(
      "SELECT count(*) AS n FROM gp_composer.audit WHERE actor_subject=$1", [other.subject],
    )).rows[0].n, "0");
  });
  await t.test("concurrent creates enforce five-workspace cap transactionally", async () => {
    const concurrent = { ...owner, subject: "user_concurrent" };
    const results = await Promise.all(Array.from({ length: 7 }, (_, n) =>
      repository.create(concurrent, `parallel-${n}`, brand)));
    assert.equal(results.filter(r => r.workspace).length, 5);
    assert.equal(results.filter(r => r.conflict === "workspace_limit_reached").length, 2);
    assert.equal((await repository.list(concurrent)).length, 5);
    assert.equal((await admin.query(
      "SELECT count(*) AS n FROM gp_composer.audit WHERE actor_subject=$1", [concurrent.subject],
    )).rows[0].n, "5");
  });
  await t.test("audit failure rolls creation and branding back; client is released cleanly", async () => {
    await admin.query("REVOKE INSERT ON gp_composer.audit FROM composer_runtime");
    try {
      await assert.rejects(repository.create(other, "rolled-back", brand), { code: "42501" });
      await assert.rejects(repository.update(owner, "fixture", { name: "Must not persist" }), { code: "42501" });
      assert.equal(await repository.get(other, "rolled-back"), null);
      assert.equal((await repository.get(owner, "fixture")).workspace.name, "Changed");
      assert.equal((await pool.query("SELECT 1 AS ok")).rows[0].ok, 1);
    } finally { await admin.query("GRANT INSERT ON gp_composer.audit TO composer_runtime"); }
  });
  await t.test("runtime role cannot reassign owners, delete data, rewrite audit or create tables", async () => {
    for (const sql of [
      "UPDATE gp_composer.workspaces SET owner_subject='user_stolen' WHERE slug='fixture'",
      "DELETE FROM gp_composer.workspaces WHERE slug='fixture'",
      "UPDATE gp_composer.audit SET details='{}'::jsonb",
      "CREATE TABLE gp_composer.unapproved (id integer)",
    ]) await assert.rejects(pool.query(sql), { code: "42501" });
  });
  await t.test("parameterized ownership cannot turn a subject into SQL", async () => {
    assert.deepEqual(await repository.list({ ...owner, subject: "x' OR TRUE --" }), []);
    assert.equal(await repository.ready(), true);
  });
});
