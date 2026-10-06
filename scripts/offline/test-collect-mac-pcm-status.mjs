import { test } from "node:test";
import assert from "node:assert/strict";
import { collect, summarize } from "./collect-mac-pcm-status.mjs";

test("only fixed loopback GETs; no credentials, redirects, retries or writes", async () => {
  const seen = [];
  const report = await collect(async (url, options) => {
    seen.push(url);
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.deepEqual(options.headers, { Accept: "application/json" });
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(JSON.stringify({ ok: true, secret: "synthetic-not-to-print" }),
      { headers: { "content-type": "application/json" } });
  });
  assert.equal(new Set(seen).size, 7);
  assert.equal(report.readiness, "NOT_CONFIRMED");
  assert.equal(report.results.length, 7);
  assert.ok(!JSON.stringify(report).includes("synthetic-not-to-print"));
});

test("only known primitive values and public digests survive sanitization", () => {
  const digest = "a".repeat(64);
  const report = summarize({
    status: "synthetic-secret", valid: true,
    trust: { trustedPublicKeyConfigured: true, trustedSignerFingerprint: digest, privateKey: "not-to-print" },
    activeCodebook: { artifactDigest: digest, state: "active_evaluation" },
    codebooks: [{ artifactDigest: digest, state: "approved_evaluation", signature: "not-to-print" }],
    nucleus: { state: "available", totalNodes: 2, nodes: [{ email: "not-to-print" }] },
    services: { pcm: { status: "ok", token: "not-to-print" } },
  });
  assert.equal(report.status, null);
  assert.equal(report.signerFingerprint, digest);
  assert.equal(report.activeArtifactState, "active_evaluation");
  assert.equal(report.nucleusRecordedNodes, 2);
  assert.equal(report.journalValid, true);
  assert.ok(!JSON.stringify(report).includes("not-to-print"));
  assert.equal(summarize(null).candidateCount, null);
});

test("denied, missing, HTML, malformed, oversize and failed responses are explicit", async () => {
  for (const factory of [
    () => new Response("private-error", { status: 401 }),
    () => new Response("private-error", { status: 403 }),
    () => new Response("private-error", { status: 404 }),
    () => new Response("<html>login</html>", { headers: { "content-type": "text/html" } }),
    () => new Response("{", { headers: { "content-type": "application/json" } }),
    () => new Response(JSON.stringify({ private: "x".repeat(65536) }),
      { headers: { "content-type": "application/json" } }),
    () => { throw Error("private-error"); },
  ]) {
    const report = await collect(async () => factory());
    assert.ok(report.results.every(result => result.result !== "SANITIZED_STATUS_ONLY"));
    assert.ok(!JSON.stringify(report).includes("private-error"));
    assert.equal(report.readiness, "NOT_CONFIRMED");
  }
});
