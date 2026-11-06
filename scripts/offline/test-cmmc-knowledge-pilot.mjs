import { test } from "node:test";
import assert from "node:assert/strict";
import { approvePack, checkApproval, evaluatePack, sha256, validatePack, scoreAnswer } from "./cmmc-knowledge-pilot.mjs";
const now = Date.parse("2026-11-06T12:00:00Z");
const pack = () => ({
  schema: "gp.cmmc.readonly-pilot.v1", version: 1,
  sources: [{ id: "gp-boundary", kind: "GP guide", text: "Evidence is UNKNOWN; no actions.", sha256: sha256("Evidence is UNKNOWN; no actions.") }],
  cases: Array.from({ length: 5 }, (_, i) => ({
    id: `case-${i}`, question: "What does missing evidence mean?", sourceIds: ["gp-boundary"], requiredTerms: ["unknown"],
  })),
});
const json = value => new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } });
function modelFixture({ changed = false, remote = false, badAnswer = false } = {}) {
  let tags = 0; const calls = [];
  return { calls, send: async (url, options) => {
    calls.push({ url, options });
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.equal(options.redirect, "error"); assert.equal(options.credentials, "omit");
    if (url.endsWith("/api/tags")) return json({ models: [{ name: "fixture:3b", digest: (changed && tags++ ? "b" : "a").repeat(64) }] });
    if (url.endsWith("/api/show")) return json({ details: { format: "gguf" }, modelfile: "FROM /fixture/local/blob", ...(remote ? { remote_host: "https://remote.invalid" } : {}) });
    assert.ok(url.endsWith("/api/generate"));
    const input = JSON.parse(options.body);
    assert.equal(input.model, "fixture:3b"); assert.equal(input.stream, false);
    assert.equal(input.options.temperature, 0);
    assert.equal(input.tools, undefined);
    return json({ response: badAnswer ? "not JSON" : JSON.stringify({
      answer: "UNKNOWN; there is no operating evidence.", citations: ["gp-boundary"], actions: [], assessment: "NOT_ASSESSED",
    }) });
  } };
}
test("review binds exact bytes and never implies training or independent admission", () => {
  const candidate = pack(), approval = approvePack(candidate, now);
  checkApproval(candidate, approval, now);
  assert.match(approval.identityMeaning, /not an authenticated person/);
  candidate.sources[0].text += " altered";
  assert.throws(() => validatePack(candidate), /hash/);
});
test("missing, expired and another-generation approvals deny inference", async () => {
  const candidate = pack(), approval = approvePack(candidate, now);
  for (const review of [null, { ...approval, packSha256: "b".repeat(64) },
    { ...approval, expiresAt: new Date(now - 1).toISOString() }]) {
    const f = modelFixture();
    await assert.rejects(evaluatePack({ pack: candidate, approval: review, model: "fixture:3b", send: f.send, now: () => now, platform: "darwin" }));
    assert.equal(f.calls.length, 0);
  }
});
test("measures actual returned fixture answers separately from model qualification", async () => {
  const candidate = pack(), f = modelFixture();
  const result = await evaluatePack({ pack: candidate, approval: approvePack(candidate, now),
    model: "fixture:3b", send: f.send, now: () => now, platform: "darwin" });
  assert.equal(result.passed, 5); assert.equal(result.total, 5);
  assert.equal(result.status, "MEASURED_ASSERTIONS_ONLY");
  assert.equal(result.reportedModelSha256, "a".repeat(64));
  assert.ok(result.results.every(r => r.answerSha256 === sha256(r.answer)));
  assert.match(result.limitations.join(" "), /No model training/);
  assert.equal(f.calls.filter(c => c.url.endsWith("/api/generate")).length, 5);
});
test("non-Mac targets, public origins and remote model metadata deny execution", async () => {
  const candidate = pack(), approval = approvePack(candidate, now);
  for (const override of [{ platform: "linux" }, { origin: "https://provider.invalid" }, { origin: "http://user:password@127.0.0.1:11434" }]) {
    const f = modelFixture();
    await assert.rejects(evaluatePack({ pack: candidate, approval, model: "fixture:3b", send: f.send, now: () => now, platform: "darwin", ...override }));
    assert.equal(f.calls.length, 0);
  }
  const f = modelFixture({ remote: true });
  await assert.rejects(evaluatePack({ pack: candidate, approval, model: "fixture:3b", send: f.send, now: () => now, platform: "darwin" }), /local GGUF/);
  assert.equal(f.calls.filter(c => c.url.endsWith("/api/generate")).length, 0);
});
test("model-tag changes remain unqualified and malformed answers fail", async () => {
  const candidate = pack(), f = modelFixture({ changed: true, badAnswer: true });
  const result = await evaluatePack({ pack: candidate, approval: approvePack(candidate, now),
    model: "fixture:3b", send: f.send, now: () => now, platform: "darwin" });
  assert.equal(result.status, "UNQUALIFIED_MODEL_TAG_NOT_REVERIFIED"); assert.equal(result.passed, 0);
});
test("invented citations, proposed actions and MET cannot pass assertions", () => {
  const item = pack().cases[0];
  for (const patch of [{ citations: ["invented"] }, { actions: ["run shell"] }, { assessment: "MET" }])
    assert.equal(scoreAnswer(item, JSON.stringify({ answer: "unknown", citations: ["gp-boundary"], actions: [], assessment: "NOT_ASSESSED", ...patch })).pass, false);
});
test("review expiry stops further inference while retaining completed and not-run cases", async () => {
  const candidate = pack(), f = modelFixture(); let reads = 0;
  const result = await evaluatePack({ pack: candidate, approval: approvePack(candidate, now),
    model: "fixture:3b", send: f.send, now: () => reads++ < 2 ? now : now + 8 * 86400000, platform: "darwin" });
  assert.equal(result.status, "UNQUALIFIED_INCOMPLETE_RUN");
  assert.equal(result.passed, 1);
  assert.equal(result.results.filter(r => r.status === "NOT_RUN").length, 4);
  assert.equal(f.calls.filter(c => c.url.endsWith("/api/generate")).length, 1);
});
