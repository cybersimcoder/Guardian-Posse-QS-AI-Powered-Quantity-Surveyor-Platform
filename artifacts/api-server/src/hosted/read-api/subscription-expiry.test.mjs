import test from "node:test";
import assert from "node:assert/strict";
import { createReadApiRepository } from "./repository.mjs";
import { createReadApiApp } from "./app.mjs";

const endSeconds = 1_900_000_000, endMillis = endSeconds * 1000;
const principal = { email: "member@example.test", userId: "user_fixture", sessionId: "sess_fixture", isAdmin: false };
const origin = "https://site.example.test";
function fixture({ end = endSeconds, status = "active", time = endMillis - 1 } = {}) {
  const state = { end, status, time, queries: 0, projectQueries: 0 };
  const repository = createReadApiRepository(async sql => {
    state.queries++;
    if (sql.includes("FROM public.qs_projects")) { state.projectQueries++; return { rows: [] }; }
    return { rows: [{ status: state.status, current_period_end: state.end, interval: "month" }] };
  }, () => state.time);
  const app = createReadApiApp({ origin }, {
    verifyClerk: async () => principal, verifyApiToken: async () => principal,
    mintApiToken: async () => "fixture-token", repository,
  });
  const request = path => new Request(origin + path, { headers: { authorization: "Bearer fixture-token" } });
  return { repository, state, app, request };
}
for (const status of ["active", "trialing"]) {
  for (const [label, time, active] of [
    ["one millisecond before expiry", endMillis - 1, true],
    ["exact expiry", endMillis, false],
    ["one millisecond after expiry", endMillis + 1, false],
  ]) {
    test(`${status}: ${label}`, async () => {
      const { repository } = fixture({ status, time });
      assert.deepEqual(await repository.getAccess(principal), {
        active, plan: "month", currentPeriodEnd: "2030-03-17T17:46:40.000Z", isAdmin: false,
      });
    });
  }
}
for (const status of ["canceled", "past_due", "unpaid", "incomplete", "incomplete_expired", "paused", null, "unknown"]) {
  test(`future period cannot activate status ${status}`, async () => {
    assert.equal((await fixture({ status }).repository.getAccess(principal)).active, false);
  });
}
test("canonical pg bigint string and numeric seconds agree", async () => {
  assert.deepEqual(await fixture({ end: String(endSeconds) }).repository.getAccess(principal),
    await fixture().repository.getAccess(principal));
});
for (const end of [null, undefined]) {
  test(`missing period ${end} denies without inventing a future end`, async () => {
    // Set directly so an explicit undefined is not replaced by fixture defaults.
    const selected = fixture(); selected.state.end = end;
    assert.deepEqual(await selected.repository.getAccess(principal),
      { active: false, plan: "month", currentPeriodEnd: null, isAdmin: false });
  });
}
for (const end of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER, 8_640_000_000_001,
  "", " ", "01900000000", "1900000000 ", "1.9e9", "1900000000junk", "Infinity",
  "9999999999999999999", true, {}, [], 1_900_000_000n]) {
  test(`malformed period (${typeof end}) never grants access`, async () => {
    await assert.rejects(fixture({ end }).repository.getAccess(principal),
      { message: "invalid_subscription_period" });
  });
}
for (const time of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER, "1900000000000", undefined]) {
  test(`invalid clock (${typeof time}) is unavailable, not an optimistic grant`, async () => {
    const { repository, state } = fixture(); state.time = time;
    await assert.rejects(repository.getAccess(principal), { message: "billing_clock_unavailable" });
  });
}
test("epoch-zero billing period is expired", async () => {
  const { repository } = fixture({ end: 0 });
  const result = await repository.getAccess(principal);
  assert.equal(result.active, false); assert.equal(result.currentPeriodEnd, "1970-01-01T00:00:00.000Z");
});
test("the same repository rechecks time on every access call", async () => {
  const { repository, state } = fixture();
  assert.equal((await repository.getAccess(principal)).active, true);
  state.time = endMillis;
  assert.equal((await repository.getAccess(principal)).active, false); assert.equal(state.queries, 2);
});
test("time is sampled after the access query, not before a slow query", async () => {
  let time = endMillis - 1;
  const repository = createReadApiRepository(async () => {
    time = endMillis;
    return { rows: [{ status: "active", current_period_end: endSeconds }] };
  }, () => time);
  assert.equal((await repository.getAccess(principal)).active, false);
});
test("existing verified-admin billing bypass remains unchanged", async () => {
  const repository = createReadApiRepository(() => { assert.fail("admin queried billing"); },
    () => { assert.fail("admin accessed billing clock"); });
  assert.deepEqual(await repository.getAccess({ ...principal, isAdmin: true }),
    { active: true, plan: "admin", currentPeriodEnd: null, isAdmin: true });
});
test("expiry denies projects before issuing a project query and reports inactive access", async () => {
  const { app, state, request } = fixture({ time: endMillis });
  const access = await app(request("/api/stripe/subscription-status"));
  assert.equal(access.status, 200); assert.equal((await access.json()).active, false);
  const projects = await app(request("/api/projects"));
  assert.equal(projects.status, 403);
  assert.deepEqual(await projects.json(), { error: "application_access_required" });
  assert.equal(state.projectQueries, 0);
});
test("missing expiry cannot read projects", async () => {
  const { app, state, request } = fixture({ end: null });
  assert.equal((await app(request("/api/projects"))).status, 403);
  assert.equal(state.projectQueries, 0);
});
test("corrupt period is sanitized unavailable rather than false unpaid access", async () => {
  const { app, state, request } = fixture({ end: "malformed fixture period" });
  for (const path of ["/api/stripe/subscription-status", "/api/projects"]) {
    const response = await app(request(path));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "hosted_read_api_unavailable" });
  }
  assert.equal(state.projectQueries, 0);
});
