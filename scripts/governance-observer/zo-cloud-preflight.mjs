#!/usr/bin/env node
// One credential-free request only. No authenticated-read mode until admission is qualified.
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENDPOINT, planWorksheet } from "./zo-connection-contract.mjs";

export function preflight(request = https.request, timeoutMs = 10000) {
  return new Promise(resolve => {
    let done = false, req, deadline;
    const finish = (status, httpStatus = null) => {
      if (done) return;
      done = true; clearTimeout(deadline);
      resolve({
        schema: "gp.zo.cloud-preflight.v1", observedAt: new Date().toISOString(),
        target: ENDPOINT, status, httpStatus,
        observationScope: "PROCESS_RUNNING_THIS_CLIENT_ONLY; not authenticated Zo identity",
        expectedErrorMatched: status === "AUTH_GATE_OBSERVED",
        credentialIssued: false, authenticatedReadEnabled: false,
        airGapConnected: false, sourceQualified: false, productionReady: false,
      });
    };
    deadline = setTimeout(() => {
      finish("TRANSPORT_OR_LIMIT_FAILURE"); req?.destroy();
    }, timeoutMs);
    try {
      req = request(ENDPOINT, {
        method: "GET", rejectUnauthorized: true, maxHeaderSize: 8192,
        headers: { Accept: "application/json", "Accept-Encoding": "identity" },
      }, res => {
        if (done) { res.destroy(); return; }
        const chunks = []; let count = 0;
        res.on("data", chunk => {
          if (done) return;
          count += Buffer.byteLength(chunk);
          if (count > 4096) { finish("TRANSPORT_OR_LIMIT_FAILURE", res.statusCode); res.destroy(); req.destroy(); return; }
          chunks.push(Buffer.from(chunk));
        });
        res.on("error", () => finish("TRANSPORT_OR_LIMIT_FAILURE", res.statusCode));
        res.on("aborted", () => finish("TRANSPORT_OR_LIMIT_FAILURE", res.statusCode));
        res.on("end", () => {
          let expected = false;
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            expected = res.statusCode === 401 && body?.error === "observer_delegation_required";
          } catch { /* Never echo remote data or treat it as instructions. */ }
          finish(expected ? "AUTH_GATE_OBSERVED" : "UNEXPECTED_RESPONSE", res.statusCode);
        });
      });
      req.on("error", () => finish("TRANSPORT_OR_LIMIT_FAILURE"));
      req.end();
    } catch { finish("TRANSPORT_OR_LIMIT_FAILURE"); req?.destroy(); }
  });
}
export function readWorksheet(filename) {
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size < 1 || st.size > 16384) throw Error("Invalid worksheet.");
    // Bounded read even if the file grows after stat.
    const bytes = Buffer.alloc(16385);
    let count = 0;
    while (count < bytes.length) {
      const n = fs.readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) break;
      count += n;
    }
    if (count !== st.size || count > 16384) throw Error("Worksheet changed or exceeded limit.");
    return JSON.parse(bytes.subarray(0, count).toString("utf8"));
  } finally { fs.closeSync(fd); }
}
export async function main(args, probe = preflight) {
  if (args.length === 1 && args[0] === "--preflight") return probe();
  if (args.length === 2 && args[0] === "--plan") return planWorksheet(readWorksheet(args[1]));
  if (args.length === 1 && args[0] === "--help")
    return { commands: ["--preflight", "--plan WORKSHEET.json"],
      note: "No tokens, authenticated reads, scheduling, source admission, installation or air-gap networking supported." };
  throw Error("Invalid arguments. Authenticated reads are intentionally not enabled.");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await main(process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
    if (result.status && !["AUTH_GATE_OBSERVED", "PLAN_ONLY_NOT_AUTHORIZED"].includes(result.status)) process.exitCode = 1;
  } catch {
    console.error("Preflight or worksheet failed; no credential issued and no source admission granted.");
    process.exitCode = 1;
  }
}
