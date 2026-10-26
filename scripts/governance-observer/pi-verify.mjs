#!/usr/bin/env node
import { constants, openSync, fstatSync, readSync, closeSync } from "node:fs";
import { loadPiTrust, verifyPiBatch } from "./pi-verifier.mjs";

let inputTimer;
try {
  const args = process.argv.slice(2), options = new Map();
  for (let i = 0; i < args.length; i += 2) {
    if (!["--trust", "--trust-sha256", "--owner"].includes(args[i]) ||
        typeof args[i + 1] !== "string" || options.has(args[i])) throw Error("arguments");
    options.set(args[i], args[i + 1]);
  }
  if (options.size !== 3) throw Error("arguments");
  const fd = openSync(options.get("--trust"), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let bytes;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 65_536) throw Error("trust_file");
    // A growing file still cannot cause an unbounded read.
    bytes = Buffer.alloc(65_537);
    let size = 0, got;
    while (size < bytes.length && (got = readSync(fd, bytes, size, bytes.length - size, null)) > 0) size += got;
    if (size > 65_536) throw Error("trust_file");
    bytes = bytes.subarray(0, size);
  } finally { closeSync(fd); }
  const context = loadPiTrust(bytes, options.get("--trust-sha256"), options.get("--owner"), Date.now());
  const chunks = [];
  let size = 0;
  inputTimer = setTimeout(() => process.stdin.destroy(Error("input_timeout")), 10_000);
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw Error("input_limit");
    chunks.push(chunk);
  }
  clearTimeout(inputTimer);
  const now = Date.now();
  const report = verifyPiBatch(JSON.parse(Buffer.concat(chunks).toString("utf8")), context, now);
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exitCode = report.verdict === "CRYPTO_AND_CHAIN_VERIFIED" && report.freshness === "FRESH" ? 0 : 2;
} catch {
  clearTimeout(inputTimer);
  process.stderr.write("Pi verification input or pinned trust invalid; no checkpoint produced.\n");
  process.exitCode = 1;
}
