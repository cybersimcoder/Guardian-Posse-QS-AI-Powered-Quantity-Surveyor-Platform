import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { readSpiderClawObservation } = require("../dist/spiderclaw-observation.js");
const base = "http://127.0.0.1:18080/api", token = "a".repeat(43);
const observation = () => ({
  checkedAt: new Date().toISOString(), status: "observed",
  signals: { dns: "passed", connection: "passed", tls: "not-applicable", health: "passed" },
});
const response = obs => Response.json({ source: "spiderclaw", signedReceipt: false, observation: obs });

test("only a configured IP-loopback reader requests the fixed feed and returns allowlisted fields", async () => {
  let calls = 0;
  const request = async (url, init) => {
    calls++;
    assert.equal(String(url), "http://127.0.0.1:18080/api/spiderclaw/overwatch/latest-hub-check");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, `Bearer ${token}`);
    return response({ ...observation(), private: "must not leave reader", signals: { ...observation().signals, private: "discard" } });
  };
  const result = await readSpiderClawObservation(base, token, request);
  assert.equal(result.kind, "observation");
  assert.deepEqual(Object.keys(result.signals).sort(), ["connection", "dns", "health", "tls"]);
  assert.doesNotMatch(JSON.stringify(result), /private|must not|discard/);
  assert.equal(calls, 1);
  for (const url of ["https://external.invalid/api", "http://localhost:18080/api", base + "?override=1",
    "http://127.0.0.1:18080/other", "http://user@127.0.0.1:18080/api"]) {
    assert.equal((await readSpiderClawObservation(url, token, request)).kind, "not-configured");
  }
  assert.equal((await readSpiderClawObservation(base, undefined, request)).kind, "not-configured");
  assert.equal(calls, 1);
});

test("missing, denied, malformed, old, future and incompatible feeds never become observations", async () => {
  for (const [expected, make] of [
    ["access-denied", () => new Response("", { status: 403 })],
    ["unavailable", () => new Response("", { status: 404 })],
    ["unavailable", () => new Response("not json")],
    ["unavailable", () => new Response("x".repeat(4097), { headers: { "content-type": "application/json" } })],
    ["unavailable", () => Response.json({ source: "other", signedReceipt: false, observation: observation() })],
    ["unavailable", () => response({ ...observation(), status: "failed" })],
    ["unavailable", () => response({ ...observation(), checkedAt: new Date(Date.now() + 10000).toISOString() })],
    ["no-recent-check", () => response({ ...observation(), checkedAt: new Date(Date.now() - 61000).toISOString() })],
    ["no-recent-check", () => response(null)],
  ]) {
    assert.equal((await readSpiderClawObservation(base, token, async () => make())).kind, expected);
  }
  const result = await readSpiderClawObservation(base, token, async () => { throw Error("private failure"); });
  assert.deepEqual(result, { kind: "unavailable" });
});
