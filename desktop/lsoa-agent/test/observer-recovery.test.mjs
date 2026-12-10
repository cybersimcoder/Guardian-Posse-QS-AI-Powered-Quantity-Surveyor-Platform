import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createObserverRecovery } = require("../dist/observer-recovery.js");
const { observerBoundToHub, observerBinding } = require("../dist/observer-binding.js");

const api = "http://127.0.0.1:8080/api", hubId = "original-hub", old = "A".repeat(43);
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "native-observer-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let config = { hubEnabled: true, hubUrl: api, spiderClawObservationReadToken: old };
  const sent = [];
  let response;
  const deps = { file: join(dir, "recovery.json"), readConfig: async () => ({ ...config }),
    commit: async (expected, token, binding) => {
      assert.deepEqual(config, expected);
      config = { ...config, spiderClawObservationReadToken: token, spiderClawObservationReadBinding: binding };
    },
    fetcher: async (url, options) => {
      sent.push({ url, options });
      return response ? response(url, options) : new Response(JSON.stringify({
        kind: "recovered", hubId, credentialType: "observation-reader", expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }));
    },
  };
  return { deps, sent, get config() { return config; }, set config(v) { config = v; },
    respond: (fn) => { response = fn; }, create: () => createObserverRecovery(deps) };
}

test("legacy recovery stages privately without network traffic, returns no secrets and survives restart", async t => {
  const f = await fixture(t);
  const review = await f.create().prepare({ api, hubId });
  assert.equal(f.sent.length, 0);
  assert.equal(JSON.stringify(review).includes(old), false);
  assert.match(review.command, /^node artifacts\/api-server\/dist\/approveObserverRecovery.mjs /);
  const journal = JSON.parse(await readFile(f.deps.file, "utf8"));
  assert.equal(journal.oldToken, old);
  assert.equal(JSON.stringify(review).includes(journal.newToken), false);
  assert.deepEqual(await f.create().status(), review);
  assert.equal((await f.create().finish()).kind, "connected");
  assert.equal(f.config.spiderClawObservationReadToken, journal.newToken);
  assert.equal(observerBoundToHub(api, journal.newToken, f.config.spiderClawObservationReadBinding), true);
  assert.equal(JSON.stringify(f.sent).includes(old), false);
  assert.equal(JSON.stringify(f.sent).includes(journal.newToken), false);
  assert.equal(JSON.parse(await readFile(f.deps.file, "utf8")).oldToken, old);
});

test("denial, redirects, interrupted issuance and config commit failures retain the same pending candidate", async t => {
  const f = await fixture(t);
  const review = await f.create().prepare({ api, hubId });
  f.respond(async (_url, options) => { assert.equal(options.redirect, "error"); throw Error("lost response"); });
  await assert.rejects(f.create().finish(), /lost response/);
  assert.deepEqual(await f.create().prepare({ api, hubId }), review);
  f.respond(async () => new Response("{}", { status: 403 }));
  assert.equal((await f.create().finish()).kind, "approval-required");
  assert.equal(f.config.spiderClawObservationReadToken, old);
  f.respond(undefined);
  const commit = f.deps.commit;
  f.deps.commit = async () => { throw Error("disk failure"); };
  await assert.rejects(f.create().finish(), /disk failure/);
  assert.equal(JSON.parse(await readFile(f.deps.file, "utf8")).phase, "pending");
  f.deps.commit = commit;
  assert.equal((await f.create().finish()).kind, "connected");
});

test("settings changes and another desktop account cannot adopt the journal or send any old key", async t => {
  const f = await fixture(t);
  await f.create().prepare({ api, hubId });
  f.config = { ...f.config, hubUrl: "http://127.0.0.1:8081/api" };
  await assert.rejects(f.create().finish(), /Settings changed/);
  assert.equal(f.sent.length, 0);
  f.config = { ...f.config, hubUrl: api, spiderClawObservationReadToken: "C".repeat(43) };
  await assert.rejects(f.create().finish(), /Settings changed/);
  const another = await fixture(t);
  await assert.rejects(another.create().finish(), /Prepare recovery/);
  if (process.platform !== "win32") {
    await chmod(f.deps.file, 0o644);
    await assert.rejects(f.create().status(), /Private account/);
  }
});

test("cannot invent a legacy binding, use a new destination or replace a pending recovery", async t => {
  const f = await fixture(t);
  f.config = { ...f.config, spiderClawObservationReadBinding: observerBinding("http://127.0.0.1:8081/api", old) };
  await assert.rejects(f.create().prepare({ api, hubId }), /original bound Hub/);
  f.config = { hubEnabled: true, hubUrl: api, spiderClawObservationReadToken: old };
  for (const address of ["https://new.example/api", "http://localhost:8080/api", api + "?x=1"]) {
    await assert.rejects(f.create().prepare({ api: address, hubId }));
  }
  const recovery = f.create();
  await recovery.prepare({ api, hubId });
  await assert.rejects(recovery.prepare({ api, hubId: "other-hub" }), /another reader or Hub/);
  assert.equal(f.sent.length, 0);
});

test("restart after local commit and expiry recovers custody without claiming renewed access", async t => {
  const f = await fixture(t);
  await f.create().prepare({ api, hubId });
  const j = JSON.parse(await readFile(f.deps.file, "utf8"));
  // Crash after atomic config commit, before journal acknowledgement.
  f.config = { ...f.config, spiderClawObservationReadToken: j.newToken, spiderClawObservationReadBinding: observerBinding(api, j.newToken) };
  f.respond(async () => new Response(JSON.stringify({
    kind: "recovered", hubId, credentialType: "observation-reader", expiresAt: new Date(Date.now() - 1).toISOString(),
  })));
  assert.equal((await f.create().finish()).kind, "renewal-required");
  assert.equal((await f.create().status()).kind, "renewal-required");
  const next = await f.create().prepare({ api, hubId });
  assert.notEqual(next.request.requestId, j.request.requestId);
  const archive = JSON.parse(await readFile(`${f.deps.file}.${j.request.requestId}.retained`, "utf8"));
  assert.equal(archive.oldToken, old);
  assert.equal(archive.newToken, j.newToken);
});

test("malformed acknowledgement or changed config cannot partially install a candidate", async t => {
  const f = await fixture(t);
  await f.create().prepare({ api, hubId });
  f.respond(async () => new Response(JSON.stringify({ kind: "recovered", hubId: "wrong" })));
  await assert.rejects(f.create().finish(), /Invalid recovery/);
  f.respond(async () => {
    f.config = { ...f.config, hubEnabled: false };
    return new Response(JSON.stringify({ kind: "recovered", hubId, credentialType: "observation-reader",
      expiresAt: new Date(Date.now() + 3600000).toISOString() }));
  });
  await assert.rejects(f.create().finish());
  assert.equal(f.config.spiderClawObservationReadToken, old);
});

const initialRecord = { api, hubId, issuanceId: "d".repeat(32), oldHash: "e".repeat(64) };
for (const [name, settings] of [
  ["absent fields", {}],
  ["blank token", { spiderClawObservationReadToken: "" }],
  ["blank binding", { spiderClawObservationReadBinding: "" }],
  ["blank token and binding", { spiderClawObservationReadToken: "", spiderClawObservationReadBinding: "" }],
]) {
test(`empty account with ${name} retains no old credential across reload, denial, response loss and recovery`, async t => {
  const f = await fixture(t);
  f.config = { hubEnabled: true, hubUrl: api, ...settings };
  await assert.rejects(f.create().prepare({ api, hubId }), /operator issuance record/);
  const review = await f.create().prepare({ api, hubId, initialIssuance: JSON.stringify(initialRecord) });
  assert.equal(f.sent.length, 0);
  const j = JSON.parse(await readFile(f.deps.file, "utf8"));
  assert.equal("oldToken" in j, false);
  assert.equal(j.request.issuanceId, initialRecord.issuanceId);
  assert.equal(JSON.stringify(review).includes(j.newToken), false);
  assert.deepEqual(await f.create().prepare({ api, hubId }), review);
  assert.deepEqual(await f.create().status(), review);
  f.respond(async () => { throw Error("first recovery response lost"); });
  await assert.rejects(f.create().finish(), /response lost/);
  assert.equal(f.config.spiderClawObservationReadToken, settings.spiderClawObservationReadToken);
  assert.equal(JSON.parse(await readFile(f.deps.file, "utf8")).newToken, j.newToken);
  f.respond(async () => new Response("{}", { status: 403 }));
  assert.equal((await f.create().finish()).kind, "approval-required");
  f.respond(undefined);
  assert.equal((await f.create().finish()).kind, "connected");
  assert.equal(f.config.spiderClawObservationReadToken, j.newToken);
  assert.equal(observerBoundToHub(api, j.newToken, f.config.spiderClawObservationReadBinding), true);
  assert.deepEqual(JSON.parse(f.sent[0].options.body), review.request);
  assert.equal(JSON.stringify(f.sent).includes(j.newToken), false);
  const completed = JSON.parse(await readFile(f.deps.file, "utf8"));
  assert.equal("oldToken" in completed, false);
  const renewal = await f.create().prepare({ api, hubId });
  assert.equal(renewal.request.issuanceId, undefined);
  const retained = JSON.parse(await readFile(`${f.deps.file}.${j.request.requestId}.retained`, "utf8"));
  assert.equal(retained.request.issuanceId, initialRecord.issuanceId);
  assert.equal("oldToken" in retained, false);
});
}

test("initial recovery still rejects a journal containing any unexpected old credential", async t => {
  const f = await fixture(t);
  f.config = { hubEnabled: true, hubUrl: api, spiderClawObservationReadToken: "", spiderClawObservationReadBinding: "" };
  const input = { api, hubId, initialIssuance: JSON.stringify(initialRecord) };
  const review = await f.create().prepare(input);
  const journal = JSON.parse(await readFile(f.deps.file, "utf8"));
  for (const oldToken of ["", old]) {
    await writeFile(f.deps.file, JSON.stringify({ ...journal, oldToken }));
    await assert.rejects(f.create().status(), /Invalid retained journal/);
    await assert.rejects(f.create().prepare(input), /Invalid retained journal/);
    await assert.rejects(f.create().finish(), /Invalid retained journal/);
  }
  assert.equal(f.sent.length, 0);
  await writeFile(f.deps.file, JSON.stringify(journal));
  assert.deepEqual(await f.create().status(), review);
});

test("another empty account needs its own candidate and cannot overwrite an unrelated local reader", async t => {
  const one = await fixture(t), two = await fixture(t);
  const input = { api, hubId, initialIssuance: JSON.stringify(initialRecord) };
  one.config = two.config = { hubEnabled: true, hubUrl: api };
  const first = await one.create().prepare(input);
  await assert.rejects(two.create().finish(), /Prepare recovery/);
  const second = await two.create().prepare(input);
  assert.notEqual(first.request.newHash, second.request.newHash);
  assert.notEqual(first.request.requestId, second.request.requestId);
  two.config = { ...two.config, spiderClawObservationReadToken: old };
  await assert.rejects(two.create().finish(), /Settings changed/);
  await assert.rejects(two.create().prepare(input), /empty reader account/);
  assert.equal(two.sent.length, 0);
});

test("initial recovery fails closed on fabricated origin, changed evidence and failed durable staging", async t => {
  const f = await fixture(t);
  f.config = { hubEnabled: true, hubUrl: api };
  for (const changed of [{ api: "http://127.0.0.1:9999/api" }, { hubId: "other-hub" },
    { issuanceId: "" }, { oldHash: "not-a-hash" }, { credential: old }]) {
    await assert.rejects(f.create().prepare({ api, hubId, initialIssuance: JSON.stringify({ ...initialRecord, ...changed }) }));
  }
  const broken = createObserverRecovery({ ...f.deps, file: join(f.deps.file, "missing-parent.json") });
  await assert.rejects(broken.prepare({ api, hubId, initialIssuance: JSON.stringify(initialRecord) }));
  assert.equal(f.sent.length, 0);
  const review = await f.create().prepare({ api, hubId, initialIssuance: JSON.stringify(initialRecord) });
  await assert.rejects(f.create().prepare({ api, hubId, initialIssuance: JSON.stringify({ ...initialRecord, issuanceId: "f".repeat(32) }) }), /another reader/);
  assert.deepEqual(await f.create().status(), review);
});
