import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  assessHarnessReceipt, assessHubObservation, copySelectedSource, inspectMac, parseArguments,
  safeCommandDiagnostics,
} from "./check-gp-rtos-mac-native.mjs";

const tag = "a".repeat(64);
const receipt = {
  scheduler: "FreeRTOS-11.1.0-GCC-POSIX",
  summary: { payloads: 5, pass: 5, fail: 0, result: "PASS" },
  receipts: Array.from({ length: 5 }, () => ({ roundtripValid: true })),
  epochSeal: { tag },
  sovereigntyDeclaration: { tag },
};
test("requires all five roundtrips and both chain receipts", () => {
  assert.equal(assessHarnessReceipt(receipt), "five_roundtrips_observed");
  assert.equal(assessHarnessReceipt({ ...receipt, summary: { ...receipt.summary, pass: 4 } }), "failed_or_incomplete");
  assert.equal(assessHarnessReceipt({ ...receipt, sovereigntyDeclaration: {} }), "failed_or_incomplete");
});
test("literal native API, fresh observation required, not just HTTP 200", () => {
  const now = Date.now();
  const body = { status: "ok", timestamp: new Date(now).toISOString(),
    runtime: { platform: "darwin", arch: "arm64", scope: "api-host" } };
  assert.equal(assessHubObservation({ status: 200, kind: "json", body }, now).result, "observed_native_api");
  assert.equal(assessHubObservation({ status: 200, kind: "json", body: {
    ...body, runtime: { ...body.runtime, platform: "linux" },
  } }, now).result, "unverified");
  assert.equal(assessHubObservation({ status: 200, kind: "json", body: {
    ...body, timestamp: new Date(now - 60000).toISOString(),
  } }, now).result, "unverified");
});
test("fresh legacy service health is an observation, not verified upstream identity", () => {
  const body = { status: "ok", timestamp: new Date().toISOString(), uptime_s: 15,
    services: Object.fromEntries(["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"]
      .map((name) => [name, { status: "ok" }])) };
  const observed = assessHubObservation({ status: 200, kind: "json", body });
  assert.equal(observed.result, "fresh_legacy_api_response");
  assert.equal(observed.observedStatus, "ok");
  assert.equal(observed.upstreamIdentityVerified, false);
  assert.equal(assessHubObservation({ status: 200, kind: "json", body: {
    ...body, runtime: { platform: "linux" },
  } }).result, "unverified");
});
test("compiler error extraction omits paths and caps output", () => {
  const lines = Array.from({ length: 20 },
    (_, i) => `/Users/operator/private/smoke.c:${i}:4: fatal error: missing_header_${i}`);
  const diagnostic = safeCommandDiagnostics({ status: 2, stderr: lines.join("\n"), stdout: "" });
  assert.equal(diagnostic.length, 3);
  assert.equal(diagnostic[0], "fatal error: missing_header_0");
  assert.ok(diagnostic.every((line) => !line.includes("/Users/")));
});
test("rejects non-Mac target before network or execution", async () => {
  const report = await inspectMac({
    mode: "smoke", fetchImpl: () => { throw new Error("Should not fetch"); },
    collectInventory: () => ({
      targetHardwareMatch: "mismatch",
      hardware: { platform: "linux", processArchitecture: "x64", boardModel: null,
        osVersion: "n/a", memoryMiB: 4096 },
    }),
  });
  assert.equal(report.target, "not_observed");
  assert.equal(report.hub.result, "not_run");
  assert.equal(report.harness.result, "not_run");
  assert.equal(report.productionReadiness, "NOT_READY");
  assert.equal(parseArguments(["--smoke", "--hub-port", "8080"]).port, 8080);
  assert.throws(() => parseArguments(["--smoke", "--hub-port", "https://example.com"]));
});
test("CLI refuses to treat the cloud Linux container as the Mac", () => {
  if (process.platform === "darwin") return;
  const result = spawnSync(process.execPath,
    ["scripts/offline/check-gp-rtos-mac-native.mjs", "--smoke"], { encoding: "utf8" });
  assert.equal(result.status, 2);
  const report = JSON.parse(result.stdout);
  assert.equal(report.productionReadiness, "NOT_READY");
  assert.equal(report.installation, "not_performed");
});
test("isolated source set builds and exercises five receipts on the available POSIX host", () => {
  if (process.platform !== "linux") return; // macOS is tested on the actual target.
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-rtos-source-smoke-test-"));
  try {
    const h = copySelectedSource(temp);
    const built = spawnSync("make", ["-C", h, "all"], {
      encoding: "utf8", timeout: 120000, maxBuffer: 1024 * 1024,
    });
    assert.equal(built.status, 0, built.stderr?.slice(-1000));
    const ran = spawnSync(path.join(h, "build/gp_rtos_demo"), [], {
      encoding: "utf8", timeout: 30000, maxBuffer: 1024 * 1024,
    });
    assert.equal(ran.status, 0, ran.stderr?.slice(-1000));
    assert.equal(assessHarnessReceipt(JSON.parse(ran.stdout)), "five_roundtrips_observed");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
