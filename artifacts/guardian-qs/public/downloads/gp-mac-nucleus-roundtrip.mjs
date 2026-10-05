#!/usr/bin/env node
// Controlled diagnostic, not an installer. No credential/config reads or service
// changes. Two fixed loopback POSTs containing disposable, labelled test data.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const MAX_BODY = 65536;

export function parseArguments(args) {
  if (args.length === 1 && args[0] === "--help") return { help: true };
  if (args[0] !== "--run-controlled-test" ||
      ![1, 3].includes(args.length) ||
      (args.length === 3 && args[1] !== "--port")) {
    throw new Error("Use --run-controlled-test [--port 8080]. This adds disposable test receipts.");
  }
  const text = args[2] ?? "8080";
  if (!/^[0-9]{1,5}$/.test(text) || Number(text) < 1 || Number(text) > 65535) {
    throw new Error("Port must be an integer from 1 to 65535.");
  }
  return { port: Number(text) };
}

async function post(port, route, payload, fetchImpl) {
  if (!["/api/nucleus/compress-transfer", "/api/nucleus/decode"].includes(route)) {
    throw new Error("Unsupported diagnostic route.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let reader;
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}${route}`, {
      method: "POST", redirect: "manual", signal: controller.signal,
      headers: {
        "content-type": "application/json", accept: "application/json",
        "accept-encoding": "identity", "cache-control": "no-cache",
      },
      body: JSON.stringify(payload),
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return { status: response.status, kind: "redirect-refused" };
    }
    if (response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      await response.body?.cancel();
      return { status: response.status, kind: "not-json" };
    }
    reader = response.body?.getReader();
    if (!reader) return { status: response.status, kind: "empty-body" };
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BODY) {
        await reader.cancel();
        return { status: response.status, kind: "oversized-response" };
      }
      chunks.push(Buffer.from(chunk.value));
    }
    try {
      return {
        status: response.status, kind: "json",
        entityBodyBytes: bytes,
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

export async function runNc2Check(options = {}) {
  const port = options.port ?? 8080;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port.");
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const report = {
    schema: "gp.mac-hub.nc2-loopback-check.v1",
    capturedAt: new Date().toISOString(),
    scope: "mac-loopback-hub-nc2-api-only",
    evidenceAuthority: "unsigned-local-test-observation",
    hardware: { platform, processArchitecture: arch },
    result: "blocked",
    limits: [
      "Does not qualify the standalone field-server encode/decode interfaces.",
      "Does not prove the nginx upstream's host or delivered source identity.",
      "Does not establish owner-bound receipt acceptance or signature trust.",
      "JSON entity-body sizes are not TCP/TLS wire-byte measurements.",
    ],
  };
  if (platform !== "darwin" || arch !== "arm64") {
    report.reason = "Run on the actual ARM64 Mac, not a Linux/cloud host or Rosetta Node.";
    return report;
  }
  const tag = `gp-hub-qualification-${(options.randomId ?? randomUUID)()}`;
  const data = `${tag}\n` +
    "Guardian Posse Nucleus NC2 disposable restoration test.\n".repeat(32) +
    "UTF-8: café, Ελληνικά, 日本語, 🛡️.\n" +
    "\0Odd-length-tail!";
  const input = Buffer.from(data, "utf8");
  report.input = { bytes: input.length, sha256: digest(input), label: tag };
  const fetchImpl = options.fetchImpl ?? fetch;
  const encoded = await post(port, "/api/nucleus/compress-transfer", { data, label: tag }, fetchImpl);
  report.encode = { httpStatus: encoded.status, responseKind: encoded.kind };
  if (encoded.status !== 200 || encoded.kind !== "json") {
    report.reason = [401, 403].includes(encoded.status)
      ? "Existing API requires authentication; no credentials read or protection bypassed."
      : "Encode request was rejected or unavailable. No reset, fallback or activation attempted.";
    return report;
  }
  const result = encoded.body;
  if (result?.ok !== true || result.algorithm !== "nc2-lz77-v2" ||
      result.originalBytes !== input.length || typeof result.compressed !== "string" ||
      !result.compressed || !/^[A-Za-z0-9+/]*={0,2}$/.test(result.compressed)) {
    report.reason = "Unsupported encode contract/profile. No evaluation-codec fallback attempted.";
    return report;
  }
  const compressed = Buffer.from(result.compressed, "base64");
  if (!compressed.length || compressed.toString("base64") !== result.compressed ||
      result.compressedBytes !== compressed.length) {
    report.result = "fail";
    report.reason = "Compressed encoding or declared byte count is inconsistent.";
    return report;
  }
  report.encode = {
    ...report.encode, algorithm: result.algorithm,
    compressedPayloadBytes: compressed.length,
    compressedPayloadSha256: digest(compressed),
    responseJsonEntityBodyBytes: encoded.entityBodyBytes,
    inputToCompressedPayloadRatio: input.length / compressed.length,
  };
  const decoded = await post(port, "/api/nucleus/decode", {
    compressed: result.compressed, mode: "nc2", label: tag,
  }, fetchImpl);
  report.decode = { httpStatus: decoded.status, responseKind: decoded.kind };
  if (decoded.status !== 200 || decoded.kind !== "json" ||
      decoded.body?.ok !== true || typeof decoded.body.data !== "string") {
    report.reason = "Existing decode path did not return restored text. No server activation or session reset attempted.";
    return report;
  }
  const output = Buffer.from(decoded.body.data, "utf8");
  const exact = input.equals(output);
  report.output = { bytes: output.length, sha256: digest(output) };
  report.exactByteRestoration = exact;
  report.result = exact ? "pass" : "fail";
  report.reason = exact
    ? "One disposable UTF-8 payload was restored byte-for-byte through the tested Hub API routes."
    : "Restored output differs from the original bytes.";
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArguments(process.argv.slice(2));
    if (args.help) {
      console.log("Run on the Mac: node gp-mac-nucleus-roundtrip.mjs --run-controlled-test [--port 8080]");
      console.log("Two loopback POSTs; may add labelled test receipts. No credential reads, resets, installs or restarts.");
    } else {
      const report = await runNc2Check(args);
      report.verifierSourceSha256 = digest(fs.readFileSync(fileURLToPath(import.meta.url)));
      console.log(JSON.stringify(report, null, 2));
      process.exitCode = report.result === "pass" ? 0 : 2;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
