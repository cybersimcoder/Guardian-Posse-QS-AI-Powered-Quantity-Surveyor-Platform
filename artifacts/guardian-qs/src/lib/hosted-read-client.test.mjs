import test from "node:test";
import assert from "node:assert/strict";
import { getHostedSubscriptionStatus } from "./hosted-read-client.ts";

test("full-interface access sends an explicitly obtained Clerk bearer to its own API", async () => {
  let seen;
  const result = await getHostedSubscriptionStatus({
    apiBase: "", email: "member@example.test", getToken: async () => "fixture-session",
    fetcher: async (...args) => {
      seen = args;
      return Response.json({ active: true, isAdmin: false });
    },
  });
  assert.equal(result.active, true);
  assert.equal(seen[0], "/api/stripe/subscription-status?email=member%40example.test");
  assert.deepEqual(seen[1], { credentials: "include", headers: { Authorization: "Bearer fixture-session" } });
});
for (const apiBase of ["https://foreign.example", "//foreign.example", "/api?redirect=1", "/%2fexternal", "/api#other"]) {
  test("external or ambiguous API base refuses before acquiring a token", async () => {
    let called = false;
    await assert.rejects(getHostedSubscriptionStatus({
      apiBase, email: "member@example.test",
      getToken: async () => { called = true; return null; },
    }));
    assert.equal(called, false);
  });
}
test("missing session never contacts the API", async () => {
  let called = false;
  await assert.rejects(getHostedSubscriptionStatus({
    apiBase: "", email: "member@example.test", getToken: async () => null,
    fetcher: async () => { called = true; throw Error(); },
  }));
  assert.equal(called, false);
});
for (const status of [401, 403, 429, 503]) {
  test(`access failure ${status} is not represented as an inactive subscription`, async () => {
    await assert.rejects(getHostedSubscriptionStatus({
      apiBase: "", email: "member@example.test", getToken: async () => "fixture-session",
      fetcher: async () => Response.json({ private: "must-not-be-rendered" }, { status }),
    }), { message: "Application access could not be verified." });
  });
}
for (const body of [null, {}, { active: "true" }, { active: 1 },
  { active: false, trialActive: "true" }, { active: true, isAdmin: "true" }]) {
  test("malformed access status is not accepted as permission", async () => {
    await assert.rejects(getHostedSubscriptionStatus({
      apiBase: "", email: "member@example.test", getToken: async () => "fixture-session",
      fetcher: async () => Response.json(body),
    }));
  });
}
