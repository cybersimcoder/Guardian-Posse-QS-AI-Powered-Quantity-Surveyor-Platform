#!/usr/bin/env node
/**
 * Isolated hosted-POSIX check; never installs services or grants authority.
 * Run from the delivered api-server/dist/pi1-governance directory.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8", timeout: 120_000, maxBuffer: 2 * 1024 * 1024, ...options,
  });
  if (result.error || result.signal || result.status !== 0) throw new Error("CHECK_FAILED");
  return result.stdout;
}
function target() {
  let model = "";
  try { model = fs.readFileSync("/proc/device-tree/model", "utf8").replace(/\0/g, "").trim(); } catch {}
  return {
    platform: process.platform, architecture: process.arch,
    raspberryPiArm64Observed: process.platform === "linux" &&
      process.arch === "arm64" && /^Raspberry Pi\b/.test(model),
    ownerBoundPi1IdentityVerified: false,
  };
}
const report = {
  schema: "gp.pi1.governance-local-check.v1",
  scope: "local-hosted-evaluation-not-device-admission",
  target: target(),
  verigate: { result: "not_run" },
  harness: { result: "not_run" },
  targetRtosReady: false,
  productionReadiness: "NOT_READY",
  timestamp: new Date().toISOString(),
};
let temporary;
try {
  if (process.argv.length !== 3 || process.argv[2] !== "--check") throw new Error("USAGE");
  if (Number(process.versions.node.split(".")[0]) < 20) throw new Error("NODE20_REQUIRED");
  const verifier = path.join(here, "verigate.mjs");
  const receipt = JSON.parse(run(process.execPath, [verifier, "--json", "clean"]));
  if (receipt.verdict !== "verified") throw new Error("VERIGATE_SELF_TEST");
  // A missing signed bundle or independent trust must fail closed.
  const denied = spawnSync(process.execPath, [verifier, "path-c"], {
    encoding: "utf8", timeout: 10_000, maxBuffer: 64 * 1024,
  });
  if (denied.status !== 2 || JSON.parse(denied.stdout).verified !== false) {
    throw new Error("VERIGATE_NEGATIVE_TEST");
  }
  report.verigate = {
    result: "synthetic-self-test-and-missing-trust-rejection-observed",
    runtimeSha256: createHash("sha256").update(fs.readFileSync(verifier)).digest("hex"),
    liveEvidenceVerified: false,
  };
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pi1-harness-"));
  fs.cpSync(path.join(here, "native"), path.join(temporary, "native"), { recursive: true });
  const harness = path.join(temporary, "native/gp-rtos-harness");
  const env = { ...process.env };
  // On macOS, finding clang alone does not establish usable system headers.
  if (process.platform === "darwin") {
    env.SDKROOT = run("/usr/bin/xcrun", ["--sdk", "macosx", "--show-sdk-path"]).trim();
  }
  run("make", ["-C", harness, "all", "service", "wrap-check"], { env });
  const binary = path.join(harness, "build/gp_rtos_demo");
  // Throwaway key for this self-test only; never stored, printed or trusted.
  const observed = JSON.parse(run(binary, [], {
    timeout: 30_000,
    env: { ...env, GP_CRTA_HMAC_KEY_HEX: randomBytes(32).toString("hex") },
  }));
  if (observed.summary?.payloads !== 5 || observed.summary?.pass !== 5 ||
      observed.summary?.fail !== 0 || observed.summary?.result !== "PASS" ||
      !Array.isArray(observed.receipts) || observed.receipts.length !== 5 ||
      !observed.receipts.every(r => r.roundtripValid === true)) throw new Error("HARNESS_RECEIPT");
  report.harness = {
    result: "five-hosted-posix-roundtrips-observed",
    binarySha256: createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),
    receipt: observed,
  };
  const payload = Buffer.from("Pi1 hosted GP_RTOS service check — no live authority.");
  const serviceResult = JSON.parse(run(path.join(harness, "build/gp_rtos_service"),
    ["--roundtrip"], { input: payload, timeout: 30_000 }));
  const expectedHash = createHash("sha256").update(payload).digest("hex");
  if (serviceResult.roundtripValid !== true || serviceResult.inputSha256 !== expectedHash ||
      serviceResult.decodedSha256 !== expectedHash || serviceResult.inputBytes !== payload.length ||
      serviceResult.targetRtosReady !== false) throw new Error("HARNESS_SERVICE_RECEIPT");
  report.harness.serviceResult = serviceResult;
} catch {
  report.error = "LOCAL_CHECK_FAILED_OR_INCOMPLETE";
  process.exitCode = 2;
} finally {
  if (temporary) fs.rmSync(temporary, { recursive: true, force: true });
}
console.log(JSON.stringify(report, null, 2));
