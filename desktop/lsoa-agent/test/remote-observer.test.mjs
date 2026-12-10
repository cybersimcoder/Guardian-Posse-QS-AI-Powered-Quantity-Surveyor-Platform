import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const require = createRequire(import.meta.url);
const { remoteObserverApi, pairRemoteObserver, revokeRemoteObserver } = require("../dist/remote-observer.js");
const { readRemoteSpiderClawObservation, readSpiderClawObservation } = require("../dist/spiderclaw-observation.js");
const base = "https://approved-hub.invalid/api", credential = "C".repeat(43);
const expiresAt = seconds => new Date(Date.now() + seconds * 1000).toISOString();
const hash = value => createHash("sha256").update(value).digest("hex");

test("remote pairing proves possession using an existing session and rejects destination swaps", async () => {
  const calls = [];
  const request = async (url, init) => {
    calls.push([url, init]);
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Origin, "https://approved-hub.invalid");
    assert.equal(init.headers.Authorization, undefined);
    if (url.endsWith("/challenge")) return Response.json({
      challenge: "A".repeat(43), api: base, hubId: "hub-fixture", expiresAt: expiresAt(119),
    }, { status: 201 });
    const body = JSON.parse(init.body);
    assert.equal(hash(body.proof), JSON.parse(calls[0][1].body).proofSha256);
    return Response.json({ credential, credentialType: "remote-observation-reader-v1", api: base, hubId: "hub-fixture", expiresAt: expiresAt(3599) }, { status: 201 });
  };
  assert.deepEqual(await pairRemoteObserver(base, request, async () => true), { kind: "paired", credential, hubId: "hub-fixture" });
  assert.equal(calls.length, 2);
  assert.equal(JSON.stringify(calls[0]).includes(credential), false);
  assert.equal((await pairRemoteObserver(base, async () => Response.json({
    challenge: "A".repeat(43), api: "https://other.invalid/api", hubId: "hub-fixture", expiresAt: expiresAt(119),
  }, { status: 201 }), async () => true)).kind, "unavailable");
});

test("remote pairing stops after sign-in denial, settings change, bad expiry or incompatible data", async () => {
  assert.equal((await pairRemoteObserver(base, async () => new Response("", { status: 403 }), async () => true)).kind, "sign-in-needed");
  let calls = 0;
  const challenge = () => Response.json({ challenge: "A".repeat(43), api: base, hubId: "hub-fixture", expiresAt: expiresAt(119) }, { status: 201 });
  assert.equal((await pairRemoteObserver(base, async () => { calls++; return challenge(); }, async () => false)).kind, "settings-changed");
  assert.equal(calls, 1);
  for (const exp of [expiresAt(-1), expiresAt(300), "invalid"]) {
    assert.equal((await pairRemoteObserver(base, async () => Response.json({
      challenge: "A".repeat(43), api: base, hubId: "hub-fixture", expiresAt: exp,
    }, { status: 201 }), async () => true)).kind, "unavailable");
  }
});

test("remote reader independently checks exact destination and Hub, without weakening automatic local reads", async () => {
  const observation = {
    checkedAt: new Date().toISOString(), status: "observed",
    signals: { dns: "not-checked", connection: "not-checked", tls: "not-checked", health: "passed" },
  };
  const payload = {
    source: "spiderclaw", signedReceipt: false, deviceScope: "approved-remote-hub-only",
    api: base, hubId: "hub-fixture", maxAgeMs: 60000, observation,
  };
  let calls = 0;
  const request = async (url, init) => {
    calls++;
    assert.equal(String(url), `${base}/spiderclaw/overwatch/remote-observer/reader`);
    assert.equal(init.headers.Authorization, `Bearer ${credential}`);
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    return Response.json(payload);
  };
  assert.equal((await readRemoteSpiderClawObservation(base, credential, "hub-fixture", request)).kind, "observation");
  assert.equal((await readSpiderClawObservation(base, credential, request)).kind, "not-configured");
  assert.equal((await readRemoteSpiderClawObservation(base, credential, undefined, request)).kind, "not-configured");
  assert.equal(calls, 1);
  for (const change of [{ api: "https://other.invalid/api" }, { hubId: "other" }, { deviceScope: "same-device-hub-only" }]) {
    assert.equal((await readRemoteSpiderClawObservation(base, credential, "hub-fixture", async () => Response.json({ ...payload, ...change }))).kind, "unavailable");
  }
});

test("remote paths never accept plaintext, URL credentials, loopback, queries, fragments or alternate paths", () => {
  for (const value of ["http://remote.invalid/api", "https://user:pass@remote.invalid/api", "https://remote.invalid/api?x=1",
    "https://remote.invalid/api#x", "https://remote.invalid/api?", "https://remote.invalid/api#",
    "https://localhost/api", "https://127.0.0.1/api", "https://remote.invalid/prefix/api"]) {
    assert.throws(() => remoteObserverApi(value));
  }
});

test("revocation is destination-bound and never forgets an unreachable reader", async () => {
  assert.equal(await revokeRemoteObserver(base, credential, async (_url, init) => {
    assert.equal(init.method, "DELETE"); assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error"); return new Response(null, { status: 204 });
  }), true);
  assert.equal(await revokeRemoteObserver(base, credential, async () => new Response("", { status: 503 })), false);
  await assert.rejects(revokeRemoteObserver(base, credential, async () => { throw Error("certificate rejected"); }));
});
