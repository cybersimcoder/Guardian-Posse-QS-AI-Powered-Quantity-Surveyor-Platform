import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";

const { readSpiderClawObservation } = createRequire(import.meta.url)("../dist/spiderclaw-observation.js");
const base = "http://127.0.0.1:8080/api";
const token = randomBytes(32).toString("base64url");
const payload = {
  source: "spiderclaw", signedReceipt: false,
  observation: {
    checkedAt: new Date().toISOString(), status: "unknown",
    signals: { dns: "passed", connection: "passed", tls: "passed", health: "unknown" },
    secretField: "never forward me",
  },
};

test("reader has a fixed loopback GET, projects known fields, and refuses other targets", async () => {
  let calls = 0;
  const request = async (url, options) => {
    calls++;
    assert.equal(url.toString(), `${base}/spiderclaw/overwatch/latest-hub-check`);
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.ok(options.headers.Authorization === `Bearer ${token}`);
    return Response.json(payload);
  };
  for (const url of ["https://example.test/api", "http://localhost/api", `${base}?next=foo`]) {
    assert.deepEqual(await readSpiderClawObservation(url, token, request), { kind: "not-configured" });
  }
  assert.deepEqual(await readSpiderClawObservation(base, undefined, request), { kind: "not-configured" });
  const result = await readSpiderClawObservation(base, token, request);
  assert.equal(calls, 1);
  assert.deepEqual(result, {
    kind: "observation", checkedAt: payload.observation.checkedAt, status: "unknown", signals: payload.observation.signals,
  });
});

test("denied, expired, inconsistent, and oversized responses never imply a current observation", async () => {
  const read = (response) => readSpiderClawObservation(base, token, async () => response);
  assert.deepEqual(await read(new Response(null, { status: 401 })), { kind: "access-denied" });
  assert.deepEqual(await read(Response.json({ ...payload, observation: null })), { kind: "no-recent-check" });
  assert.deepEqual(await read(Response.json({
    ...payload, observation: { ...payload.observation, checkedAt: "2020-01-01T00:00:00.000Z" },
  })), { kind: "no-recent-check" });
  assert.deepEqual(await read(Response.json({
    ...payload, observation: { ...payload.observation, status: "observed" },
  })), { kind: "unavailable" });
  assert.deepEqual(await read(Response.json({ ...payload, extra: "x".repeat(5000) })), { kind: "unavailable" });
});
