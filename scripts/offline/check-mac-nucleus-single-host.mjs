import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FIXTURE = '{"fixture":"synthetic-text-only","sample":0,"status":"lab-only","bytes":1024}\n'.repeat(64);
const ENDPOINT = "http://127.0.0.1:18080/api/nucleus/compress-transfer";
const LIMIT = 16384;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

/** Independent bounded NC2 token decoder. No service calls, receipts or file writes. */
export function restoreNc2(base64, limit) {
  if (typeof base64 !== "string" || !base64.length || base64.length > LIMIT ||
      base64.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > LIMIT) throw Error("invalid-payload");
  const source = Buffer.from(base64, "base64");
  if (source.toString("base64") !== base64) throw Error("invalid-payload");
  const output = Buffer.alloc(limit);
  let length = 0;
  const append = byte => {
    if (length >= limit) throw Error("output-limit");
    output[length++] = byte;
  };
  for (let i = 0; i < source.length;) {
    if (source[i] !== 0xfe) {
      append(source[i++]);
      continue;
    }
    if (i + 2 >= source.length) throw Error("invalid-payload");
    const offset = (source[i + 1] << 8) | source[i + 2];
    if (offset === 0) {
      append(0xfe); i += 3; continue;
    }
    if (i + 3 >= source.length || offset > length || offset > 32768 ||
        source[i + 3] < 3) throw Error("invalid-payload");
    const count = source[i + 3];
    for (let j = 0; j < count; j++) append(output[length - offset]);
    i += 4;
  }
  const result = output.subarray(0, length);
  if (!Buffer.from(result.toString("utf8"), "utf8").equals(result)) throw Error("invalid-payload");
  return result;
}

async function boundedJson(response) {
  if (response.status !== 200 ||
      response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    await response.body?.cancel().catch(() => {});
    throw Error("http-or-content-type-refused");
  }
  const reader = response.body?.getReader();
  if (!reader) throw Error("invalid-response");
  const parts = [];
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > LIMIT) throw Error("response-limit");
      parts.push(Buffer.from(part.value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return { body: JSON.parse(Buffer.concat(parts).toString("utf8")), bytes };
}

export async function singleHostCheck(fetchImpl = fetch) {
  const report = {
    scope: "single-Mac synthetic NC2 text restoration",
    capturedAt: new Date().toISOString(),
    fixture: "synthetic-text-only; not router or Leica measurements",
    decoder: "independent in-memory diagnostic; field decoder 7341 NOT_TESTED",
    networkSavings: "NOT_MEASURED",
    runtimeByteIdentity: "NOT_VERIFIED",
    receiverOwnership: "NOT_VERIFIED",
    receiptVerification: "NOT_PERFORMED",
    spiderClawCompliance: "NOT_TESTED",
    codebookActivation: "NOT_REQUESTED",
    readiness: "NOT_READY",
  };
  try {
    const original = Buffer.from(FIXTURE, "utf8");
    const requestBody = JSON.stringify({ data: FIXTURE, label: "mac-single-host-synthetic-nc2-check" });
    const started = performance.now();
    const response = await fetchImpl(ENDPOINT, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: requestBody,
    });
    report.httpStatus = response.status;
    const { body, bytes } = await boundedJson(response);
    if (body?.ok !== true || body.algorithm !== "nc2-lz77-v2" ||
        body.originalBytes !== original.length ||
        !Number.isSafeInteger(body.compressedBytes) || body.compressedBytes < 1)
      throw Error("unexpected-codec-contract");
    const decodedAt = performance.now();
    const restored = restoreNc2(body.compressed, original.length);
    const compressed = Buffer.from(body.compressed, "base64");
    if (compressed.length !== body.compressedBytes) throw Error("size-mismatch");
    if (!restored.equals(original)) throw Error("restoration-mismatch");
    report.status = "LOCAL_SYNTHETIC_TEXT_ROUNDTRIP_PASS";
    report.byteExact = true;
    report.originalBytes = original.length;
    report.codecBytes = compressed.length;
    report.base64Characters = body.compressed.length;
    report.requestJsonBytes = Buffer.byteLength(requestBody);
    report.responseJsonBytes = bytes;
    report.codecSavingsPercent = Number((100 * (1 - compressed.length / original.length)).toFixed(2));
    report.loopbackApiAndResponseMs = Number((decodedAt - started).toFixed(2));
    report.diagnosticDecodeMs = Number((performance.now() - decodedAt).toFixed(2));
    report.inputSha256 = digest(original);
    report.restoredSha256 = digest(restored);
  } catch (error) {
    const safe = new Set(["invalid-payload", "output-limit", "http-or-content-type-refused",
      "invalid-response", "response-limit", "unexpected-codec-contract", "size-mismatch", "restoration-mismatch"]);
    report.status = "BLOCKED_OR_FAILED";
    report.reason = safe.has(error?.message) ? error.message : "communication-or-response-failure";
    report.instruction = "Stop. Do not retry, bypass authentication, reset sessions, activate a codebook or change services.";
  }
  return report;
}

export async function checkOnMac(args) {
  if (process.platform !== "darwin" || process.arch !== "arm64" || process.getuid?.() === 0)
    throw Error("normal-user-ARM64-Mac-required");
  if (args.length !== 1 || args[0] !== "--approved-local-fixture") throw Error("explicit-fixture-approval-required");
  const result = spawnSync("/usr/sbin/lsof", [
    "-a", "-p", "2701", "-nP", "-iTCP:18080", "-sTCP:LISTEN", "-Fpc",
  ], { env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: os.homedir(), LANG: "C" },
    encoding: "utf8", timeout: 5000, maxBuffer: LIMIT, stdio: ["ignore", "pipe", "pipe"] });
  if (result.error || result.status !== 0 || result.signal ||
      !/^p2701$/m.test(result.stdout) || !/^c(node|nodejs)$/im.test(result.stdout))
    throw Error("expected-API-listener-unavailable");
  return singleHostCheck();
}

if (process.argv[1] === "-" ||
    (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))) {
  try {
    const report = await checkOnMac(process.argv.slice(2));
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "LOCAL_SYNTHETIC_TEXT_ROUNDTRIP_PASS") process.exitCode = 2;
  } catch (error) {
    const safe = new Set(["normal-user-ARM64-Mac-required", "explicit-fixture-approval-required",
      "expected-API-listener-unavailable"]);
    console.log(JSON.stringify({ status: "BLOCKED", readiness: "NOT_READY",
      reason: safe.has(error?.message) ? error.message : "preflight-unavailable",
      instruction: "Stop; no automatic retry or service changes." }, null, 2));
    process.exitCode = 2;
  }
}
