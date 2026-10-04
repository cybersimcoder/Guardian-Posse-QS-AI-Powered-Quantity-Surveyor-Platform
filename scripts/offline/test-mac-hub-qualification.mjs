import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { collectQualification } from "./collect-mac-hub-qualification.mjs";

const pin = "a".repeat(40);
const now = Date.parse("2026-10-04T15:00:00Z");
const baseline = () => ({ gates: [{ name: "exactCleanSource", status: "VERIFIED" }], productionReady: false });
const health = (mode = "opportunistic", platform = "darwin") => ({
  status: "ok",
  timestamp: new Date(now).toISOString(),
  runtime: { platform, arch: "arm64", scope: "api-host" },
  deployment: { profile: "all-in-one", scope: "configuration-not-acceptance", piRequired: false, intelligenceMode: mode },
  services: Object.fromEntries(["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"].map(k => [k, { status: "ok" }])),
});
const response = body => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const options = { root: "/fixture", receipt: "/fixture/receipt.json", expectedCommit: pin,
  platform: "darwin", arch: "arm64", now, clock: () => now, baseline, security: () => ({ baselinePassed: true }) };

test("source mismatch prevents native and HTTP/inference checks", async () => {
  let calls = 0;
  const r = await collectQualification({ ...options, baseline: () => ({ gates: [] }),
    security: () => { calls++; }, send: () => { calls++; }, exerciseModel: "fixture:small" });
  assert.equal(calls, 0); assert.equal(r.local.status, "NOT_RUN");
});
test("cloud cannot be tested or accepted as a physical Mac", async () => {
  let calls = 0;
  const r = await collectQualification({ ...options, platform: "linux", send: () => { calls++; } });
  assert.equal(calls, 0); assert.equal(r.productionReady, false);
});
test("healthy local observations and matching declared pins never promote release readiness", async () => {
  const r = await collectQualification({ ...options, githubCommit: pin, send: async () => response(health()) });
  assert.equal(r.local.services, "REACHABLE"); assert.equal(r.sourceParity.comparison, "DECLARED_PINS_MATCH");
  assert.equal(r.sourceParity.publishedSourceParity, "UNVERIFIED");
  assert.equal(r.status, "NOT_READY"); assert.equal(r.signature, "NOT_PROVIDED");
});
test("offline phase is a configuration observation, never proof of WAN isolation", async () => {
  const r = await collectQualification({ ...options, phase: "offline", send: async () => response(health("offline")) });
  assert.equal(r.local.intelligenceMode, "CONFIGURATION_OBSERVED");
  assert.ok(r.unverified.some(x => x.includes("WAN disconnection")));
});
test("inference requires explicit opt-in and retains a hash, not the response or model inventory", async () => {
  const calls = [];
  const send = async (url, init) => {
    calls.push({ url: String(url), init });
    return response(calls.length === 1 ? health() : { done: true, model: "fixture:small", response: "GP_LOCAL_INFERENCE_OK" });
  };
  const r = await collectQualification({ ...options, exerciseModel: "fixture:small", send });
  assert.equal(calls.length, 2); assert.equal(calls[1].url, "http://127.0.0.1:11434/api/generate");
  assert.equal(calls[1].init.redirect, "error");
  assert.equal(r.inference.status, "OBSERVED"); assert.match(r.inference.responseSha256, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(r).includes("GP_LOCAL_INFERENCE_OK"));
});
test("redirects, remote URLs and credentials cannot escape loopback scope", async () => {
  for (const healthUrl of ["https://gpcybersecurity.com/api/hub/health", "http://user:password@localhost:8080/api/hub/health"]) {
    await assert.rejects(collectQualification({ ...options, healthUrl }), /loopback/);
  }
  const r = await collectQualification({ ...options, send: async () => new Response(null, { status: 302 }) });
  assert.equal(r.local.status, "UNVERIFIED");
});
test("cloud API responses cannot satisfy native service or profile observations", async () => {
  const r = await collectQualification({ ...options, send: async () => response(health("opportunistic", "linux")) });
  assert.equal(r.local.services, "UNVERIFIED"); assert.equal(r.local.profile, "UNVERIFIED");
});
test("oversized responses and mismatched inference output stay unverified", async () => {
  const huge = await collectQualification({ ...options, send: async () => response({ data: "x".repeat(131073) }) });
  assert.equal(huge.local.status, "UNVERIFIED");
  let count = 0;
  const wrong = await collectQualification({ ...options, exerciseModel: "fixture:small",
    send: async () => response(++count === 1 ? health() : { done: true, model: "other", response: "GP_LOCAL_INFERENCE_OK" }) });
  assert.equal(wrong.inference.status, "UNVERIFIED");
});
test("arbitrary local routes and stale or future health snapshots cannot qualify", async () => {
  await assert.rejects(collectQualification({ ...options, healthUrl: "http://localhost:8080/api/admin/other" }), /fixed/);
  for (const offset of [-31000, 6000]) {
    const r = await collectQualification({ ...options,
      send: async () => response({ ...health(), timestamp: new Date(now + offset).toISOString() }) });
    assert.equal(r.local.freshness, "UNVERIFIED"); assert.equal(r.local.services, "UNVERIFIED");
  }
});
test("a stalled local request stays bounded and unverified", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pending = collectQualification({ ...options, send: () => new Promise(() => {}) });
  t.mock.timers.tick(15000);
  const r = await pending;
  assert.equal(r.local.status, "UNVERIFIED");
});
test("wrong intelligence mode prevents the optional inference exercise", async () => {
  let calls = 0;
  const r = await collectQualification({ ...options, phase: "offline", exerciseModel: "fixture:small",
    send: async () => { calls++; return response(health("opportunistic")); } });
  assert.equal(calls, 1); assert.equal(r.inference.status, "NOT_RUN");
});
test("CLI emits private observation-only reports and never overwrites one", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mac-qualification-"));
  const output = path.join(tmp, "report.json");
  const file = path.join(import.meta.dirname, "collect-mac-hub-qualification.mjs");
  const run = () => spawnSync(process.execPath, [file, "--root", tmp, "--expected-source-commit", pin,
    "--receipt", path.join(tmp, "absent-receipt"), "--output", output], { encoding: "utf8" });
  try {
    assert.equal(run().status, 20);
    const bytes = fs.readFileSync(output, "utf8");
    assert.equal(JSON.parse(bytes).productionReady, false);
    assert.equal(fs.statSync(output).mode & 0o777, 0o600);
    assert.equal(run().status, 1);
    assert.equal(fs.readFileSync(output, "utf8"), bytes);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});