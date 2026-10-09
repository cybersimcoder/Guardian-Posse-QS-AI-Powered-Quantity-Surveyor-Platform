import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { localCrmApiBase, RecruitingClient, runRecruitingTask, recruitingPrompt } = require("../dist/recruiting.js");
const id = "ebfaee43-969c-4aa3-99d8-3b8a081f352b";
const queued = { id, kind: "resume", label: "Candidate", status: "queued", input: { resumeText: "Sample résumé", jobText: "" } };
const claimed = { ...queued, status: "running", lease: "one-use-lease" };
test("CRM bridge refuses cloud, LAN, credentials, ambiguous paths and redirect targets", () => {
  for (const url of ["https://example.com/api", "http://192.168.1.4/api", "http://localhost/api",
    "http://user:pass@127.0.0.1/api", "http://127.0.0.1/api?x=1", "http://127.0.0.1/api/other"])
    assert.throws(() => localCrmApiBase(url));
  assert.equal(localCrmApiBase("http://127.0.0.1:3001/api/"), "http://127.0.0.1:3001/api");
});
test("native client bootstraps only an installation-local session without saving credentials", async () => {
  const calls = [];
  const client = new RecruitingClient("http://127.0.0.1:3001/api", async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(url.endsWith("/local-operator")
      ? { token: "test", loginFree: true, scope: "hub-computer-only", user: { identityKind: "installation-local-operator" } }
      : [queued]), { status: 200 });
  });
  await client.connect(); assert.deepEqual(await client.list(), [queued]);
  assert.equal(calls[0].init.headers["X-GP-Local-Operator"], "1");
  assert.equal(calls[1].init.headers.Authorization, "Bearer test");
  assert.ok(calls.every(call => call.init.redirect === "error"));
});
test("no claim, inference or save occurs when consent is denied", async () => {
  let effects = 0;
  await assert.rejects(runRecruitingTask({ list: async () => [queued], claim: async () => { effects++; } },
    id, async () => { effects++; }, async () => { throw new Error("Denied"); }), /Denied/);
  assert.equal(effects, 0);
});
for (const kind of ["resume", "match", "outreach"]) {
  test(`approved ${kind} task uses exact local inputs and confirms the CRM save`, async () => {
    const task = { ...queued, kind };
    const saved = { ...task, status: "needs_review", result: { sample: true } };
    const writes = [];
    const client = { list: async () => [task], claim: async () => ({ ...claimed, kind }),
      finish: async (_id, payload) => { writes.push(payload); return saved; } };
    const result = await runRecruitingTask(client, id, async prompt => {
      assert.ok(prompt.includes(task.input.resumeText)); assert.ok(prompt.includes("UNSENT DRAFT"));
      return { response: '{"sample":true}', model: "local-test-model" };
    }, async (approved, effect) => {
      assert.deepEqual(approved, task); return effect(new AbortController().signal);
    });
    assert.equal(result.status, "needs_review");
    assert.deepEqual(writes, [{ lease: claimed.lease, result: { sample: true }, model: "local-test-model" }]);
    assert.ok(recruitingPrompt(task).includes(`Recruiting task: ${kind}`));
  });
}
test("malformed model output records failure, never successful fallback data", async () => {
  const writes = [];
  const client = { list: async () => [queued], claim: async () => claimed,
    finish: async (_id, payload) => { writes.push(payload); return {}; } };
  await assert.rejects(runRecruitingTask(client, id, async () => ({ response: "not JSON", model: "local" }),
    async (_task, effect) => effect(new AbortController().signal)));
  assert.equal(writes.length, 1); assert.ok(writes[0].error); assert.equal(writes[0].result, undefined);
});
test("a failed CRM write is not called a successful task", async () => {
  await assert.rejects(runRecruitingTask({ list: async () => [queued], claim: async () => claimed,
    finish: async () => { throw new Error("Unavailable"); } },
  id, async () => ({ response: "{}", model: "local" }), async (_task, effect) => effect(new AbortController().signal)), /Unavailable/);
});
