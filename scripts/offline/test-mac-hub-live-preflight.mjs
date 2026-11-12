import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectHubPreflight, localJson, parsePort } from "./collect-mac-hub-live-preflight.mjs";

const NOW = Date.parse("2026-10-05T00:00:00Z");
const native = () => ({ targetHardwareMatch: "matches" });
const body = () => ({
  status: "ok", timestamp: new Date(NOW).toISOString(),
  runtime: { platform: "darwin", arch: "arm64", scope: "api-host" },
  services: Object.fromEntries(
    ["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"].map(name => [name, { status: "ok" }]),
  ),
});
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8" },
});
const fetcher = (health = body(), journalStatus = 401) => async url =>
  url.endsWith("/health") ? json(health) : json({ error: "Denied" }, journalStatus);

test("cloud/unknown hardware is blocked without making network calls", async () => {
  for (const match of ["mismatch", "unknown"]) {
    const report = await collectHubPreflight({
      port: 18080,
      inventory: () => ({ targetHardwareMatch: match }),
      fetchImpl: () => { throw new Error("Must not contact cloud-local services"); },
    });
    assert.equal(report.checks.nativeHardware.result, "blocked");
    assert.equal(report.checks.localApi.result, "not_run");
  }
});

test("matching fresh Mac and anonymous denial pass only preflight observations", async () => {
  const calls = [];
  const report = await collectHubPreflight({
    port: 18080, inventory: native, now: () => NOW,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return fetcher()(url);
    },
  });
  assert.equal(report.checks.localApi.result, "pass");
  assert.equal(report.checks.services.nucleus_encoder.result, "pass");
  assert.equal(report.checks.anonymousJournalAccess.result, "pass");
  assert.equal("ready" in report, false);
  assert.ok(report.remainingAcceptance.some(item => item.includes("exact-byte")));
  assert.equal(calls.length, 2);
  assert.ok(calls.every(({ url, init }) =>
    url.startsWith("http://127.0.0.1:18080/") &&
    init.method === "GET" && init.redirect === "manual" && !init.headers.authorization));
});

test("stale, future, malformed and non-Mac health cannot pass service checks", async () => {
  const variants = [
    { ...body(), timestamp: new Date(NOW - 31000).toISOString() },
    { ...body(), timestamp: new Date(NOW + 6000).toISOString() },
    { ...body(), timestamp: "not-a-date" },
    { ...body(), timestamp: null },
    { ...body(), runtime: { platform: "linux", arch: "arm64", scope: "api-host" } },
    { ...body(), runtime: { platform: "darwin", arch: "arm64", scope: "cloud" } },
    null, {}, [],
  ];
  for (const health of variants) {
    const report = await collectHubPreflight({
      port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(health),
    });
    assert.equal(report.checks.localApi.result, "blocked");
    assert.equal(report.checks.services.postgres.result, "blocked");
  }
});

test("individual service failure is not hidden by overall healthy API", async () => {
  const health = body();
  health.services.nucleus_decoder.status = "error";
  const report = await collectHubPreflight({
    port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(health),
  });
  assert.equal(report.checks.localApi.result, "pass");
  assert.equal(report.checks.services.nucleus_decoder.result, "fail");
});

test("observed legacy Mac health preserves service evidence without inventing native binding", async () => {
  const legacy = body();
  delete legacy.runtime;
  legacy.uptime_s = 107835;
  const report = await collectHubPreflight({
    port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(legacy),
  });
  assert.equal(report.checks.localApi.result, "pass");
  assert.equal(report.checks.localApi.responseSchema, "legacy-services");
  assert.equal(report.checks.localApi.freshNativeHost, false);
  assert.equal(report.checks.apiRuntimeBinding.result, "blocked");
  assert.equal(report.checks.services.nucleus_encoder.result, "pass");
  assert.equal(report.checks.services.nucleus_decoder.result, "pass");
});

test("malformed or non-Mac explicit runtime cannot masquerade as legacy", async () => {
  for (const runtime of [null, {}, { platform: "linux", arch: "arm64", scope: "api-host" }]) {
    const report = await collectHubPreflight({
      port: 18080, inventory: native, now: () => NOW,
      fetchImpl: fetcher({ ...body(), uptime_s: 107835, runtime }),
    });
    assert.equal(report.checks.localApi.result, "blocked");
    assert.equal(report.checks.services.nucleus_encoder.result, "blocked");
  }
});

test("stale legacy health is not promoted to current service evidence", async () => {
  const legacy = body();
  delete legacy.runtime;
  legacy.uptime_s = 107835;
  legacy.timestamp = new Date(NOW - 31000).toISOString();
  const report = await collectHubPreflight({
    port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(legacy),
  });
  assert.equal(report.checks.localApi.result, "blocked");
  assert.equal(report.checks.services.postgres.result, "blocked");
});

test("anonymous journal success fails the denial check; 404 does not pass it", async () => {
  for (const [status, expected] of [[200, "fail"], [404, "blocked"], [500, "blocked"], [403, "pass"]]) {
    const report = await collectHubPreflight({
      port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(body(), status),
    });
    assert.equal(report.checks.anonymousJournalAccess.result, expected);
  }
});

test("SPA HTML and redirects are refused without following another host", async () => {
  const html = await localJson("http://127.0.0.1:8080/api/hub/health", async () =>
    new Response("<html>sign in</html>", { headers: { "content-type": "text/html" } }));
  assert.equal(html.kind, "not-json");
  const redirect = await localJson("http://127.0.0.1:8080/api/hub/health", async (_url, init) => {
    assert.equal(init.redirect, "manual");
    return new Response(null, { status: 302, headers: { location: "https://example.com" } });
  });
  assert.equal(redirect.kind, "redirect-refused");
});

test("invalid or oversized JSON and fetch failures are explicit", async () => {
  const url = "http://127.0.0.1:8080/api/hub/health";
  assert.equal((await localJson(url, async () => json({ data: "x".repeat(40000) }))).kind, "response-too-large");
  assert.equal((await localJson(url, async () => new Response("{", {
    headers: { "content-type": "application/json" },
  }))).kind, "invalid-json");
  assert.equal((await localJson(url, async () => { throw new Error("connect failed"); })).kind, "unreachable-or-timed-out");
});

test("remote hosts, secrets, queries and unrelated routes are rejected before fetch", async () => {
  const forbidden = [
    "https://127.0.0.1/api/hub/health",
    "http://192.168.68.61/api/hub/health",
    "http://localhost:8080/api/hub/health",
    "http://secret@127.0.0.1/api/hub/health",
    "http://127.0.0.1/api/hub/health?token=secret",
    "http://127.0.0.1/api/hub/health#fragment",
    "http://127.0.0.1/api/spiderclaw/command",
  ];
  for (const url of forbidden) await assert.rejects(
    localJson(url, () => { throw new Error("Must not fetch"); }), /fixed literal-loopback/);
});

test("ports cannot inject URLs or shell arguments", () => {
  assert.equal(parsePort("5173"), 5173);
  for (const value of [undefined, null, "0", "65536", "-1", "1.5", "8080/path", "8080;rm", " 8080", ""]) {
    assert.throws(() => parsePort(value));
  }
});

test("missing port stops before hardware collection or any request", async () => {
  let calls = 0;
  await assert.rejects(collectHubPreflight({
    inventory: () => { calls++; return native(); },
    fetchImpl: () => { calls++; throw new Error("Must not fetch"); },
  }), /Hub port/);
  assert.equal(calls, 0);
});

test("unobserved or malformed services stay blocked without hiding healthy peers", async () => {
  for (const status of [undefined, null, "not_observed", "unconfigured", "unknown", {}, 1]) {
    const health = body();
    health.services.ollama = { status };
    const report = await collectHubPreflight({
      port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(health),
    });
    assert.equal(report.checks.services.ollama.result, "blocked");
    assert.equal(report.checks.services.postgres.result, "pass");
    assert.equal(report.checks.services.ollama.observedStatus,
      ["not_observed", "unconfigured"].includes(status) ? status : null);
  }
  const health = body();
  delete health.services.ollama;
  const report = await collectHubPreflight({
    port: 18080, inventory: native, now: () => NOW, fetchImpl: fetcher(health),
  });
  assert.equal(report.checks.services.ollama.result, "blocked");
  assert.equal(report.checks.services.nucleus_encoder.result, "pass");
});

test("direct and symlinked CLI entrypoints cannot silently succeed without a port", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-preflight-link-"));
  try {
    const source = new URL("./collect-mac-hub-live-preflight.mjs", import.meta.url);
    const link = path.join(root, "preflight.mjs");
    fs.symlinkSync(source, link);
    for (const entry of [fileURLToPath(source), link]) {
      const result = spawnSync(process.execPath, [entry], { encoding: "utf8", timeout: 10000 });
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /--port ACTUAL_LOCAL_HTTP_PORT/);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
