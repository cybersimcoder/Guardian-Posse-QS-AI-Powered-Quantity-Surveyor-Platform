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
  await chmod(f.deps.file, 0o644);
  await assert.rejects(f.create().status(), /Private account/);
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
