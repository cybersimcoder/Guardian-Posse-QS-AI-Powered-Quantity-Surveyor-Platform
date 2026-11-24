import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { SkillGovernance, SKILLS, decryptLocal, canonical } = require("../dist/skill-governance.js");

async function fixture(run, overrides = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "lsoa-skills-"));
  const key = crypto.randomBytes(32);
  let now = Date.now(), runtimeHash = "a".repeat(64), approval = "retain";
  const options = { root, key: async () => key, runtimeHash: async () => runtimeHash,
    authorize: async () => approval, now: () => now, ...overrides };
  const agent = new SkillGovernance(options);
  try { await run({ root, key, agent, options, advance: ms => now += ms, changeRuntime: () => runtimeHash = "b".repeat(64),
    deny: () => approval = "deny", hashOnly: () => approval = "hash-only" }); }
  finally { await fs.rm(root, { recursive: true, force: true }); }
}
test("exact versioned skill catalog has no arbitrary-shell execution", () => {
  assert.equal(new Set(SKILLS.map(s => s.id)).size, SKILLS.length);
  for (const skill of SKILLS) { assert.equal(skill.version, 1); assert.match(skill.hash, /^[a-f0-9]{64}$/); }
  assert.ok(!SKILLS.some(s => /shell|arbitrary/.test(s.id)));
});
test("selection denies revoked, expired and failed actions without replacing the previous model", () => fixture(async ({ agent, root, options, advance, hashOnly, deny }) => {
  const first = { provider: "ollama", endpoint: "http://127.0.0.1:11434", model: { name: "first:latest", digest: "a".repeat(64) } };
  const next = { ...first, model: { name: "second:latest", digest: "b".repeat(64) } };
  hashOnly();
  const result = await agent.selectLocalModel(first, async () => {
    assert.equal((await agent.status()).events.at(-1).phase, "admitted");
    assert.equal(await agent.selectedLocalModel(), undefined);
  });
  const descriptor = await new SkillGovernance(options).verifyLocalModelSelection(result.actionId);
  assert.deepEqual(descriptor.event.meta.scope, first);
  assert.deepEqual(await new SkillGovernance(options).selectedLocalModel(), first);
  assert.equal(await readGovernorLog(), 2);

  deny();
  await assert.rejects(agent.selectLocalModel(next, () => assert.fail("unapproved action reached the check")), /approval not granted/);
  hashOnly();
  await assert.rejects(agent.selectLocalModel(next, async () => advance(120_000)), /expired/);
  await assert.rejects(agent.selectLocalModel(next, async () => {
    await agent.setSkillEnabled("model.select-local", false);
    await agent.setSkillEnabled("model.select-local", true);
  }), /stopped|revoked|policy changed/);
  await assert.rejects(agent.selectLocalModel(next, async () => { throw new Error("drift"); }), /drift/);
  await assert.rejects(agent.run("model.select-local", next, () => assert.fail("generic executor bypass")), /Unregistered/);
  assert.deepEqual(await new SkillGovernance(options).selectedLocalModel(), first);
  const ledger = await agent.verify();
  assert.equal(ledger.pending.length, 0);
  assert.equal(await readGovernorLog(), ledger.eventCount);

  async function readGovernorLog() {
    return (await fs.readFile(path.join(root, "ledger.jsonl"), "utf8")).trim().split("\n").length;
  }
}));

test("restart exposes an admitted but uncommitted selection without executing or resuming it", () => fixture(async ({ agent, options, hashOnly }) => {
  hashOnly();
  const model = { provider: "ollama", endpoint: "http://localhost:11434", model: { name: "local:latest", digest: "c".repeat(64) } };
  let checkReached;
  const reached = new Promise(resolve => { checkReached = resolve; });
  let stop;
  const blocked = new Promise((_, reject) => { stop = reject; });
  const original = agent.selectLocalModel(model, async () => { checkReached(); return blocked; });
  await reached;
  const restarted = new SkillGovernance(options);
  assert.equal(await restarted.selectedLocalModel(), undefined);
  assert.deepEqual((await restarted.verify()).pending.map(p => [p.state, p.automaticRetry]), [["interrupted-or-uncommitted", false]]);
  stop(new Error("fixture interruption"));
  await assert.rejects(original, /fixture interruption/);
}));
test("admission is durable before effect; only encrypted approved inputs/results are retained", () => fixture(async ({ agent, root }) => {
  const result = await agent.run("local.chat", { instruction: "private source example" }, async () => {
    const rows = (await fs.readFile(path.join(root, "ledger.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
    assert.equal(rows.at(-1).phase, "admitted");
    return { response: "private answer example" };
  });
  for (const name of await fs.readdir(root)) {
    const text = await fs.readFile(path.join(root, name), "utf8");
    assert.ok(!text.includes("private source example") && !text.includes("private answer example"));
  }
  assert.equal((await agent.verify()).eventCount, 2);
  assert.equal((await agent.verifyReplay(result.event.actionId)).verified, true);
}));
test("denied, unregistered, paused and revoked actions never execute", () => fixture(async ({ agent, deny }) => {
  let effects = 0; const effect = async () => ++effects;
  await assert.rejects(agent.run("arbitrary.shell", {}, effect), /Unregistered/);
  deny(); await assert.rejects(agent.run("local.chat", {}, effect), /denied/);
  await agent.setPaused(true); await assert.rejects(agent.run("host.processes", {}, effect, { observe: true }), /paused/);
  await agent.setPaused(false); await agent.setSkillEnabled("host.processes", false);
  await assert.rejects(agent.run("host.processes", {}, effect, { observe: true }), /revoked/);
  assert.equal(effects, 0);
}));
test("automation dry runs need approval and record completed metadata without retaining a payload", () => fixture(async ({ agent, root, deny }) => {
  let checks = 0;
  const plan = { service: "Slack", workflow: "Zapier", action: "Send channel message", mode: "dry-run" };
  const validate = async () => ({ validated: ++checks === 1, externalRequestSent: false, workflowCreated: false });
  await assert.rejects(agent.run("automation.dry-run", plan, validate, { observe: true }), /read-only/);
  const { event } = await agent.run("automation.dry-run", plan, validate, { forbidRetention: true });
  assert.equal(event.phase, "completed");
  assert.equal(event.retained, false);
  assert.match(event.chainHash, /^[a-f0-9]{64}$/);
  assert.equal((await agent.verify()).eventCount, 2);
  assert.ok(!(await fs.readdir(root)).some(name => name.endsWith(".vault.json")));
  deny();
  await assert.rejects(agent.run("automation.dry-run", plan, validate, { forbidRetention: true }), /denied/);
  assert.equal(checks, 1);
}));
test("corrupted ledger blocks further effects, including after process restart", () => fixture(async ({ agent, root, options }) => {
  await agent.run("host.listeners", {}, async () => ({ status: "unknown" }), { observe: true });
  const file = path.join(root, "ledger.jsonl");
  await fs.writeFile(file, (await fs.readFile(file, "utf8")).replace("admitted", "completed"));
  let effects = 0;
  await assert.rejects(new SkillGovernance(options).run("host.listeners", {}, async () => ++effects, { observe: true }), /integrity/);
  assert.equal(effects, 0);
}));
test("tail truncation is rejected by the separately authenticated head", () => fixture(async ({ agent, root }) => {
  await agent.run("host.listeners", {}, async () => null, { observe: true });
  const file = path.join(root, "ledger.jsonl"), lines = (await fs.readFile(file, "utf8")).trim().split("\n");
  await fs.writeFile(file, lines[0] + "\n");
  await assert.rejects(agent.verify(), /rollback/);
}));
test("encrypted custody rejects tampering, expiry and deletion; hashes remain", () => fixture(async ({ agent, root, advance }) => {
  const one = await agent.run("local.chat", { instruction: "one" }, async () => ({ response: "two" }));
  const file = path.join(root, `${one.event.actionId}.vault.json`), original = await fs.readFile(file, "utf8");
  const e = JSON.parse(original); e.tag = Buffer.alloc(16).toString("base64"); await fs.writeFile(file, JSON.stringify(e));
  await assert.rejects(agent.verifyReplay(one.event.actionId));
  await fs.writeFile(file, original);
  await agent.deleteReplay(one.event.actionId); await assert.rejects(agent.verifyReplay(one.event.actionId), /deleted/);
  const two = await agent.run("local.chat", { instruction: "three" }, async () => ({ response: "four" }));
  advance(24 * 60 * 60 * 1000 + 1); await assert.rejects(agent.verifyReplay(two.event.actionId), /expired/);
  assert.equal((await agent.verify()).valid, true);
}));
test("failures preserve a terminal receipt without plaintext error leakage", () => fixture(async ({ agent, root }) => {
  await assert.rejects(agent.run("local.chat", {}, async () => { throw new Error("private-token-in-error"); }));
  const rows = (await agent.status()).events;
  assert.equal(rows.at(-1).phase, "failed");
  assert.ok(!JSON.stringify(rows).includes("private-token-in-error"));
  assert.equal((await agent.verify()).pending.length, 0);
}));
test("stop waits for effect settlement and reports possible effects, never implicit rollback", () => fixture(async ({ agent }) => {
  let release; const settled = new Promise(r => release = r);
  const pending = agent.run("local.chat", {}, async () => { await settled; return { response: "done" }; });
  while (!(await agent.status()).active.length) await new Promise(r => setTimeout(r, 2));
  await agent.setPaused(true); release();
  await assert.rejects(pending, /Stopped|revoked/);
  const end = (await agent.status()).events.filter(e => ["failed", "interrupted", "completed"].includes(e.phase));
  assert.equal(end.length, 1);
  assert.equal(end[0].phase, "interrupted");
}));
test("hash-only and secret-bearing operations do not retain source bytes", () => fixture(async ({ agent, root, hashOnly }) => {
  const secret = await agent.run("agent.enrollment", { ticket: "private-ticket" }, async () => ({ credentialStored: true }), { forbidRetention: true });
  assert.equal(secret.event.retained, false);
  hashOnly(); const chat = await agent.run("local.chat", { instruction: "not retained" }, async () => ({ response: "answer" }));
  assert.equal(chat.event.retained, false);
  assert.ok(!(await fs.readdir(root)).some(n => n.endsWith(".vault.json")));
}));
test("runtime drift blocks execution rather than qualifying a changed artifact", () => fixture(async ({ agent, changeRuntime }) => {
  await agent.run("host.processes", {}, async () => ({}), { observe: true });
  changeRuntime(); await assert.rejects(agent.run("host.processes", {}, async () => ({}), { observe: true }), /runtime changed/);
}));
test("encrypted training draft has held-out data, exact corpus hash and no automatic training approval", () => fixture(async ({ agent, key }) => {
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await agent.run("local.chat", { instruction: `question ${i}` }, async () => ({ response: `answer ${i}` }))).event.actionId);
  const draft = await agent.trainingDraft(ids);
  const value = decryptLocal(draft.envelope, key, "lsoa-training-draft-v1");
  assert.equal(value.trained, false); assert.equal(value.ownerApprovedForTraining, false);
  assert.equal(value.train.trim().split("\n").length, 4); assert.equal(value.valid.trim().split("\n").length, 1);
  const bound = await agent.validateTrainingDraft(draft.envelope); assert.equal(bound.corpusSha256, draft.corpusSha256);
  await agent.deleteReplay(ids[0]); await assert.rejects(agent.validateTrainingDraft(draft.envelope), /deleted/);
}));
test("purpose-separated ciphertext cannot be substituted as a different action's replay", () => fixture(async ({ agent, root }) => {
  const a = await agent.run("local.chat", { instruction: "a" }, async () => ({ response: "b" }));
  const b = await agent.run("local.chat", { instruction: "c" }, async () => ({ response: "d" }));
  await fs.copyFile(path.join(root, `${a.event.actionId}.vault.json`), path.join(root, `${b.event.actionId}.vault.json`));
  await assert.rejects(agent.verifyReplay(b.event.actionId), /custody envelope/);
  assert.notEqual(canonical({ b: 2, a: 1 }), canonical({ b: 3, a: 1 }));
}));
test("deletion during execution cannot recreate the retained input/result file", () => fixture(async ({ agent, root }) => {
  let release; const wait = new Promise(r => release = r);
  const running = agent.run("local.chat", { instruction: "delete during execution" }, async () => { await wait; return { response: "not persisted" }; });
  let admitted;
  while (!admitted) {
    admitted = (await agent.status()).events.find(e => e.phase === "admitted");
    if (!admitted) await new Promise(r => setTimeout(r, 2));
  }
  await agent.deleteReplay(admitted.actionId);
  release(); const result = await running;
  assert.equal(result.event.retained, false);
  assert.ok(!(await fs.readdir(root)).some(n => n.startsWith(admitted.actionId)));
  await assert.rejects(agent.verifyReplay(admitted.actionId), /deleted/);
}));
test("recorded chat can supply exact replay input but never an automatic host-effect replay", () => fixture(async ({ agent, changeRuntime }) => {
  const chat = await agent.run("local.chat", { instruction: "exact prompt", model: "approved-model", approvedModel: null }, async () => ({ response: "answer" }));
  assert.equal((await agent.replayChatRequest(chat.event.actionId)).instruction, "exact prompt");
  const host = await agent.run("host.processes", {}, async () => ({}), { observe: true });
  await assert.rejects(agent.replayChatRequest(host.event.actionId));
  changeRuntime(); await assert.rejects(agent.replayChatRequest(chat.event.actionId), /artifact changed/);
}));
test("configured metadata transport cannot authorize a model or host write", () => fixture(async ({ agent }) => {
  let effects = 0;
  await assert.rejects(agent.run("model.training", {}, async () => ++effects, { configuredMetadata: true }), /other skills/);
  assert.equal(effects, 0);
}));
test("new plaintext-free receipt fields are bound to the protected inference action", () => fixture(async ({ agent }) => {
  const result = await agent.run("local.chat", { instruction: "source prompt" }, async () => ({ response: "source answer" }));
  const sha = v => crypto.createHash("sha256").update(v).digest("hex");
  assert.equal(await agent.verifyActionBinding(result.event.actionId, result.event.chainHash, sha("source prompt"), sha("source answer")), true);
  assert.equal(await agent.verifyActionBinding(result.event.actionId, result.event.chainHash, sha("forged prompt"), sha("source answer")), false);
}));
