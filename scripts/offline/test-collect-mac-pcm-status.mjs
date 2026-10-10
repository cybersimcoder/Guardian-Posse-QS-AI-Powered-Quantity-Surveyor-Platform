import { test } from "node:test";
import assert from "node:assert/strict";
import { collect, summarize, classifyServerError } from "./collect-mac-pcm-status.mjs";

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

test("500s disclose only fixed failure classes, never raw errors, paths or keys", async () => {
  const cases = [
    [{ error: "Missing Clerk Secret Key. Go to the provider dashboard." }, "CLERK_SECRET_KEY_CONFIGURATION_FAILURE"],
    [{ error: "Missing Clerk Secret Key or API Key. Go to the provider dashboard." }, "CLERK_SECRET_KEY_CONFIGURATION_FAILURE"],
    [{ error: "Unrelated failure quoting Missing Clerk Secret Key." }, "UNCLASSIFIED_SERVER_ERROR"],
    [{ error: "@clerk/express: Missing publishableKey." }, "CLERK_PUBLIC_KEY_CONFIGURATION_FAILURE"],
    [{ error: "Clerk: secretKey is required. synthetic-private-value" }, "CLERK_SECRET_KEY_CONFIGURATION_FAILURE"],
    [{ error: "Missing publishableKey." }, "PUBLIC_KEY_CONFIGURATION_FAILURE_PROVIDER_UNCONFIRMED"],
    [{ error: "getAuth called without clerkMiddleware" }, "CLERK_REQUEST_MIDDLEWARE_FAILURE"],
    [{ error: 'relation "synthetic_private_table" does not exist' }, "DATABASE_RELATION_MISSING"],
    [{ code: "42703" }, "DATABASE_COLUMN_MISSING"],
    [{ error: "ENOENT: synthetic-private-path" }, "LOCAL_FILE_MISSING"],
    [{ code: "EACCES" }, "LOCAL_PERMISSION_FAILURE"],
    [{ error: "unrelated publishable component missing", privateKey: "synthetic-private-value" }, "UNCLASSIFIED_SERVER_ERROR"],
    [{ error: "Clerk documentation mentioned during unrelated database failure" }, "UNCLASSIFIED_SERVER_ERROR"],
  ];
  for (const [body, expected] of cases) {
    assert.equal(classifyServerError(body), expected);
    const report = await collect(async () => new Response(JSON.stringify(body),
      { status: 500, headers: { "content-type": "application/json" } }));
    assert.ok(report.results.every(result => result.failureClass === expected));
    assert.ok(!JSON.stringify(report).includes("synthetic-private"));
    assert.equal(report.readiness, "NOT_CONFIRMED");
  }
});
