#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SCHEMA, HUBS, OBSERVATION_IDS, writePrivateReport } from "./mac-hub-combined-checks.mjs";

/** Local report comparison, not a signature verifier or hardware admission path. */
export function combineReports(reports, { now = Date.now(), maxAgeMs = 300000 } = {}) {
  if (!Array.isArray(reports) || reports.length !== 2 ||
      !Number.isFinite(maxAgeMs) || maxAgeMs <= 0 || maxAgeMs > 300000) throw new Error("Two recent Hub reports required.");
  for (const r of reports) {
    if (r?.schema !== SCHEMA || !HUBS.includes(r.hub) ||
        !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(r.expectedSourceCommit ?? "") ||
        r.status !== "NOT_READY" || r.productionReady !== false ||
        r.authority !== "OBSERVATION_ONLY" || r.signature !== "NOT_PROVIDED" ||
        r.pi1Required !== false || !Array.isArray(r.checks) || !r.checks.length ||
        !Array.isArray(r.acceptance) || !r.acceptance.length ||
        r.acceptance.some(g => g.status !== "NOT_TESTED") ||
        r.checks.some(c => typeof c.id !== "string" || !["PASS", "FAIL", "BLOCKED", "NOT_TESTED"].includes(c.status)) ||
        new Set(r.checks.map(c => c.id)).size !== r.checks.length) throw new Error("Unsupported or malformed Hub report.");
  }
  if (new Set(reports.map(r => r.hub)).size !== 2) throw new Error("One report for each Mac role is required.");
  const checks = [
    { id: "sameReviewedSource", status: reports[0].expectedSourceCommit === reports[1].expectedSourceCommit ? "PASS" : "BLOCKED" },
    { id: "samePhase", status: reports[0].phase === reports[1].phase && ["online", "offline"].includes(reports[0].phase) ? "PASS" : "BLOCKED" },
    ...reports.map(r => {
      const age = now - Date.parse(r.capturedAt);
      return { id: `${r.hub}.freshReport`, status: Number.isFinite(age) && age >= 0 && age <= maxAgeMs ? "PASS" : "BLOCKED" };
    }),
  ];
  const hubs = Object.fromEntries(HUBS.map(hub => {
    const r = reports.find(r => r.hub === hub);
    const counts = Object.fromEntries(["PASS", "FAIL", "BLOCKED", "NOT_TESTED"]
      .map(status => [status, r.checks.filter(c => c.status === status).length]));
    const missingCheckIds = OBSERVATION_IDS.filter(id => !r.checks.some(c => c.id === id));
    const result = counts.FAIL ? "FAILED" : !missingCheckIds.length && counts.PASS === r.checks.length ? "PASSED" : "BLOCKED";
    checks.push({ id: `${hub}.completeObservations`, status: missingCheckIds.length ? "BLOCKED" : "PASS" });
    return [hub, { capturedAt: r.capturedAt, expectedSourceCommit: r.expectedSourceCommit,
      counts, missingCheckIds, automatedObservations: result,
      checks: r.checks, acceptance: r.acceptance }];
  }));
  return {
    schema: "gp.mac-hub.two-hub-summary.v1", capturedAt: new Date(now).toISOString(),
    scope: "two-mac-hubs-first-pi1-deferred", pi1Required: false,
    checks, hubs, status: "NOT_READY", productionReady: false,
    authority: "OBSERVATION_ONLY", signature: "NOT_PROVIDED",
    limitations: [
      "Unsigned local report comparison; role labels and timestamps are operator-supplied, not hardware authentication.",
      "Matching source commits do not prove matching built bytes, runtime, signatures or independent Hub identities.",
      "Freshness checks apply only to capture timestamps, not to every nested observation or historical receipt.",
      "Pi 1 is intentionally outside this acceptance gate. No installation, cutover or recovery is authorized.",
    ],
  };
}

function readReport(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size > 1048576) throw new Error("Invalid report file.");
    const bytes = Buffer.alloc(1048577);
    let size = 0;
    while (size < bytes.length) {
      const count = fs.readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size > 1048576) throw new Error("Report too large.");
    return JSON.parse(bytes.subarray(0, size).toString("utf8"));
  } finally { fs.closeSync(fd); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (![2, 4].includes(args.length) || (args.length === 4 && args[2] !== "--output")) throw new Error();
    const report = combineReports(args.slice(0, 2).map(readReport));
    if (args[3]) writePrivateReport(args[3], report);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = 20;
  } catch {
    console.error("Comparison failed. Supply one private JSON report per Mac: MACBOOK_JSON MINI_JSON [--output NEW_PRIVATE_FILE]. Existing files were not overwritten.");
    process.exitCode = 1;
  }
}
