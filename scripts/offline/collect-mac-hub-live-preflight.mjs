#!/usr/bin/env node
/**
 * Stage-one native Mac observations only. GET requests to literal loopback.
 * Never reads authentication secrets, installs software, or controls services.
 */
import path from "node:path";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { collectInventory } from "./collect-native-appliance-inventory.mjs";

const MAX_RESPONSE_BYTES = 32768;
const SERVICE_NAMES = ["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"];

export function parsePort(value) {
  const text = String(value);
  if (!/^[0-9]{1,5}$/.test(text)) throw new Error("Hub port must be an integer from 1 to 65535.");
  const port = Number(text);
  if (port < 1 || port > 65535) throw new Error("Hub port must be an integer from 1 to 65535.");
  return port;
}

export async function localJson(url, fetchImpl = fetch) {
  const target = new URL(url);
  if (target.protocol !== "http:" || target.hostname !== "127.0.0.1" ||
      target.username || target.password || target.search || target.hash ||
      !["/api/hub/health", "/api/spiderclaw/governance/journal/verify"].includes(target.pathname)) {
    throw new Error("Only the two fixed literal-loopback observation routes are allowed.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let reader;
  try {
    const response = await fetchImpl(target.href, {
      method: "GET", redirect: "manual", signal: controller.signal,
      headers: { accept: "application/json", "cache-control": "no-cache" },
    });
    const mime = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return { status: response.status, kind: "redirect-refused" };
    }
    if (mime !== "application/json") {
      await response.body?.cancel();
      return { status: response.status, kind: "not-json" };
    }
    reader = response.body?.getReader();
    if (!reader) return { status: response.status, kind: "empty-body" };
    const chunks = [];
    let size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        return { status: response.status, kind: "response-too-large" };
      }
      chunks.push(Buffer.from(chunk.value));
    }
    try {
      return {
        status: response.status, kind: "json",
        body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
      };
    } catch {
      return { status: response.status, kind: "invalid-json" };
    }
  } catch {
    return { status: null, kind: "unreachable-or-timed-out" };
  } finally {
    clearTimeout(timer);
    reader?.releaseLock();
  }
}

export async function collectHubPreflight(options = {}) {
  const port = parsePort(options.port);
  const inventory = (options.inventory ?? collectInventory)("mac-hub");
  const checks = {
    nativeHardware: {
      result: inventory.targetHardwareMatch === "matches" ? "pass" : "blocked",
      meaning: "Mac ARM64 hardware description only; not enrolled identity.",
    },
    localApi: { result: "not_run" },
    apiRuntimeBinding: { result: "not_run" },
    services: Object.fromEntries(SERVICE_NAMES.map(name => [name, { result: "not_run" }])),
    anonymousJournalAccess: { result: "not_run" },
  };
  const report = {
    schema: "gp.mac-hub.live-preflight.v1",
    scope: "native-mac-read-only-preflight",
    inventory, checks,
    remainingAcceptance: [
      "Exact delivered source/release identity and independent signature trust.",
      "Authenticated owner-bound UI and API agreement.",
      "Nucleus encode/decode with exact-byte restoration and retained hashes.",
      "SpiderClaw approved and denied bounded actions with terminal receipts.",
      "Local journal integrity and retained evidence across authorized recovery trials.",
      "Authorized restart, cold-boot and offline-operation observations.",
    ],
  };
  // Do not contact the cloud host's local services as a substitute for the Mac.
  if (checks.nativeHardware.result !== "pass") return report;
  const base = `http://127.0.0.1:${port}`;
  const [health, denial] = await Promise.all([
    localJson(`${base}/api/hub/health`, options.fetchImpl),
    localJson(`${base}/api/spiderclaw/governance/journal/verify`, options.fetchImpl),
  ]);
  const body = health.body;
  const now = (options.now ?? Date.now)();
  const age = typeof body?.timestamp === "string" ? now - Date.parse(body.timestamp) : NaN;
  const freshReportedHealth = health.status === 200 && health.kind === "json" &&
    ["ok", "degraded"].includes(body?.status) &&
    Number.isFinite(age) && age >= -5000 && age <= 30000;
  const isFreshNativeApi = health.status === 200 && health.kind === "json" &&
    ["ok", "degraded"].includes(body?.status) &&
    Number.isFinite(age) && age >= -5000 && age <= 30000 &&
    body?.runtime?.platform === "darwin" && body?.runtime?.arch === "arm64" &&
    body?.runtime?.scope === "api-host";
  // The observed working Mac exposes a legacy schema through nginx. Retain
  // its fresh service observations without inventing native upstream identity.
  // Explicit malformed/non-Mac metadata may never fall back to legacy.
  const isLegacySchema = body !== null && typeof body === "object" && !Array.isArray(body) &&
    !Object.hasOwn(body, "runtime") &&
    Number.isFinite(body.uptime_s) && body.uptime_s >= 0 &&
    SERVICE_NAMES.every(name => typeof body.services?.[name]?.status === "string");
  const isObservedApi = freshReportedHealth && (isFreshNativeApi || isLegacySchema);
  checks.localApi = {
    result: isObservedApi ? "pass" : "blocked",
    httpStatus: health.status,
    responseKind: health.kind,
    freshNativeHost: Boolean(isFreshNativeApi),
    responseSchema: isFreshNativeApi ? "native-host" : isLegacySchema ? "legacy-services" : "unsupported",
    meaning: "Fresh loopback API health observation; upstream identity is assessed separately.",
  };
  checks.apiRuntimeBinding = {
    result: isFreshNativeApi ? "pass" : "blocked",
    meaning: "API declares a fresh Darwin ARM64 host. A legacy nginx response alone cannot bind its upstream to this Mac.",
  };
  for (const name of SERVICE_NAMES) {
    const observed = body?.services?.[name]?.status;
    checks.services[name] = {
      result: !isObservedApi ? "blocked" : observed === "ok" ? "pass" :
        observed === "error" ? "fail" : "blocked",
      observedStatus: isObservedApi && ["ok", "error", "unconfigured", "not_observed"].includes(observed)
        ? observed : null,
      meaning: "API-reported service probe only; not a functional roundtrip.",
    };
  }
  checks.anonymousJournalAccess = {
    result: denial.kind !== "json" ? "blocked" :
      [401, 403].includes(denial.status) ? "pass" :
      denial.status === 200 ? "fail" : "blocked",
    httpStatus: denial.status,
    responseKind: denial.kind,
    meaning: "Anonymous GET denial only; does not establish route availability or approval enforcement.",
  };
  return report;
}

if (process.argv[1] && realpathSync(path.resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2 || args[0] !== "--port") {
      throw new Error("Usage: node collect-mac-hub-live-preflight.mjs --port ACTUAL_LOCAL_HTTP_PORT");
    }
    const report = await collectHubPreflight({ port: args[1] });
    console.log(JSON.stringify(report, null, 2));
    const results = [
      report.checks.nativeHardware.result, report.checks.localApi.result,
      report.checks.apiRuntimeBinding.result,
      report.checks.anonymousJournalAccess.result,
      ...Object.values(report.checks.services).map(check => check.result),
    ];
    process.exitCode = results.every(result => result === "pass") ? 0 : 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
