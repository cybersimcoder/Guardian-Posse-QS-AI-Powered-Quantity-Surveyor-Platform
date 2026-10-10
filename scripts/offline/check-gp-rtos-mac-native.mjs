#!/usr/bin/env node
/**
 * Read-only / isolated, on-target GP_RTOS native macOS feasibility check.
 * No service, Hub state, networking configuration or runtime installation is changed.
 * A successful check is NOT production acceptance or Isabelle kernel verification.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { collectInventory } from "./collect-native-appliance-inventory.mjs";
import { localJson, parsePort } from "./collect-mac-hub-live-preflight.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const harnessSource = path.join(root, "native/gp-rtos-harness");
const kernelSource = path.join(root, "native/vendor/freertos-kernel");

export function assessHubObservation(observation, now = Date.now()) {
  const body = observation?.body;
  const age = Date.parse(body?.timestamp);
  const fresh = observation?.status === 200 && observation.kind === "json" &&
    ["ok", "degraded"].includes(body?.status) &&
    Number.isFinite(age) && now - age >= -5000 && now - age <= 30000;
  const nativeApi = fresh &&
    body?.runtime?.platform === "darwin" &&
    body?.runtime?.arch === "arm64" &&
    body?.runtime?.scope === "api-host";
  const legacyApi = fresh && body !== null && typeof body === "object" &&
    !Array.isArray(body) && !Object.hasOwn(body, "runtime") &&
    Number.isFinite(body.uptime_s) && body.uptime_s >= 0 &&
    ["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"]
      .every((name) => typeof body.services?.[name]?.status === "string");
  return {
    result: nativeApi ? "observed_native_api" :
      legacyApi ? "fresh_legacy_api_response" : "unverified",
    // The presence of an API listener is not proof of owner identity, enrollment,
    // a governed connection or all Hub services being healthy.
    observedStatus: nativeApi || legacyApi ? body.status : null,
    upstreamIdentityVerified: false,
  };
}

export function assessHarnessReceipt(receipt) {
  const s = receipt?.summary;
  const ok = /^FreeRTOS-[0-9.]+-GCC-POSIX$/.test(receipt?.scheduler ?? "") &&
    s?.payloads === 5 && s?.pass === 5 && s?.fail === 0 && s?.result === "PASS" &&
    Array.isArray(receipt.receipts) && receipt.receipts.length === 5 &&
    receipt.receipts.every((r) => r?.roundtripValid === true) &&
    typeof receipt.epochSeal?.tag === "string" &&
    /^[0-9a-f]{64}$/.test(receipt.epochSeal.tag) &&
    typeof receipt.sovereigntyDeclaration?.tag === "string" &&
    /^[0-9a-f]{64}$/.test(receipt.sovereigntyDeclaration.tag);
  return ok ? "five_roundtrips_observed" : "failed_or_incomplete";
}

export function safeCommandDiagnostics(result) {
  // Do not copy full compiler output, leading file locations, or the environment.
  // Fragments can still contain paths embedded in error messages: review before sharing.
  const text = `${result.stderr ?? ""}\n${result.stdout ?? ""}`;
  return text.split(/\r?\n/).flatMap((line) => {
    const marker = /fatal error:|error:|undefined symbols for architecture|ld:/i.exec(line);
    return marker ? [line.slice(marker.index).replace(/[\x00-\x1f\x7f]/g, "").slice(0, 180)] : [];
  }).slice(0, 3);
}

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8", timeout: 120000, maxBuffer: 2 * 1024 * 1024, ...opts,
  });
  if (result.error || result.status !== 0) {
    const error = new Error(`Target command did not complete successfully: ${path.basename(command)}`);
    error.reason = result.error?.code === "ETIMEDOUT" ? "timeout" :
      result.error ? "spawn_error" : "nonzero_exit";
    error.exitCode = result.status;
    error.diagnostics = safeCommandDiagnostics(result);
    throw error;
  }
  return result.stdout.trim();
}

export function copySelectedSource(destination) {
  const h = path.join(destination, "native/gp-rtos-harness");
  const k = path.join(destination, "native/vendor/freertos-kernel");
  fs.mkdirSync(h, { recursive: true });
  fs.mkdirSync(k, { recursive: true });
  for (const name of ["Makefile", "FreeRTOSConfig.h", "include", "src", "demo"]) {
    fs.cpSync(path.join(harnessSource, name), path.join(h, name), { recursive: true });
  }
  for (const name of ["tasks.c", "queue.c", "list.c", "LICENSE.md", "include",
    "portable/ThirdParty/GCC/Posix"]) {
    const target = path.join(k, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(path.join(kernelSource, name), target, { recursive: true });
  }
  return h;
}

export function parseArguments(argv) {
  let mode = "inspect", port = 8080;
  if (argv[0] === "--smoke" || argv[0] === "--inspect") mode = argv.shift().slice(2);
  if (argv.length) {
    if (argv.length !== 2 || argv[0] !== "--hub-port") throw new Error("Expected --hub-port 1..65535");
    port = parsePort(argv[1]);
  }
  return { mode, port };
}

export async function inspectMac(options = {}) {
  const inventory = (options.collectInventory ?? collectInventory)("mac-hub");
  const target = inventory.targetHardwareMatch === "matches" &&
    inventory.hardware.platform === "darwin" && inventory.hardware.processArchitecture === "arm64";
  const report = {
    schema: "gp.rtos.mac-native.smoke.v1",
    scope: "isolated-source-smoke-not-production-readiness",
    target: target ? "apple_silicon_mac_observed" : "not_observed",
    inventory: {
      platform: inventory.hardware.platform,
      architecture: inventory.hardware.processArchitecture,
      model: inventory.hardware.boardModel,
      osVersion: inventory.hardware.osVersion,
      memoryMiB: inventory.hardware.memoryMiB,
    },
    hub: { result: "not_run" },
    harness: { result: "not_run" },
    sourceTrust: "not_established_by_this_check",
    formalProof: "not_run_by_this_check",
    installation: "not_performed",
    productionReadiness: "NOT_READY",
  };
  if (!target) return report; // Never substitute the cloud machine for the physical Mac.
  const response = await localJson(
    `http://127.0.0.1:${options.port ?? 8080}/api/hub/health`,
    options.fetchImpl ?? fetch,
  );
  report.hub = assessHubObservation(response, options.now?.() ?? Date.now());
  if (options.mode !== "smoke") return report;

  let temp, stage = "prepare_source";
  try {
    temp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-rtos-mac-smoke-"));
    const h = copySelectedSource(temp);
    stage = "find_sdk";
    const sdk = run("/usr/bin/xcrun", ["--sdk", "macosx", "--show-sdk-path"]);
    if (!path.isAbsolute(sdk) || !fs.existsSync(path.join(sdk, "usr/include/string.h"))) {
      const error = new Error("macOS SDK system headers unavailable");
      error.reason = "sdk_headers_missing";
      throw error;
    }
    stage = "find_compiler";
    run("/usr/bin/xcrun", ["--sdk", "macosx", "--find", "clang"]);
    // Build and execute only inside the temporary copy, without sudo or launchd.
    // A found clang binary alone may lack the macOS system-header search path.
    // Use xcrun's SDK selection and pass the chosen SDK explicitly to make.
    stage = "compile";
    run("/usr/bin/make", ["-C", h, "CC=/usr/bin/xcrun --sdk macosx clang", "all"],
      { env: { ...process.env, SDKROOT: sdk } });
    const binary = path.join(h, "build/gp_rtos_demo");
    const binaryHash = createHash("sha256").update(fs.readFileSync(binary)).digest("hex");
    stage = "execute";
    const output = run(binary, [], { cwd: h });
    stage = "parse_receipt";
    const receipt = JSON.parse(output);
    report.harness = {
      result: assessHarnessReceipt(receipt),
      localBinarySha256: binaryHash,
    };
  } catch (error) {
    report.harness = {
      result: "build_or_run_failed",
      failedAt: stage,
      reason: error.reason ?? (["ENOENT", "EACCES", "ENOSPC"].includes(error.code) ? error.code : "error"),
      exitCode: error.exitCode ?? null,
      diagnostics: error.diagnostics ?? [],
    };
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArguments(process.argv.slice(2));
    const report = await inspectMac(args);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.target === "apple_silicon_mac_observed" &&
      report.hub.result === "observed_native_api" &&
      (args.mode !== "smoke" || report.harness.result === "five_roundtrips_observed") ? 0 : 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
