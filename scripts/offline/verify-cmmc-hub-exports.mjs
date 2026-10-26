#!/usr/bin/env node
/** Exact-byte, offline export check. Never installs, starts services or grants readiness. */
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const canonical = value => value === null || typeof value !== "object" ? JSON.stringify(value) :
  Array.isArray(value) ? `[${value.map(canonical).join(",")}]` :
    `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
const fail = message => { throw new Error(message); };
function pinnedFile(filename, expected) {
  if (typeof filename !== "string" || !/^[a-f0-9]{64}$/.test(expected ?? ""))
    fail("An explicit file and independent lowercase SHA-256 pin are required.");
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const before = fs.fstatSync(fd);
    if (!before.isFile() || before.size < 1 || before.size > 8 * 1024 * 1024)
      fail("Inputs must be nonempty regular files of at most 8 MiB.");
    const bytes = Buffer.alloc(before.size + 1);
    let n = 0;
    while (n < bytes.length) {
      const read = fs.readSync(fd, bytes, n, bytes.length - n, null);
      if (!read) break;
      n += read;
    }
    const after = fs.fstatSync(fd);
    if (n !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs ||
        before.ctimeMs !== after.ctimeMs) fail("Input changed while being checked.");
    const content = bytes.subarray(0, n);
    if (sha256(content) !== expected) fail("Exact-byte SHA-256 mismatch.");
    return content;
  } finally { fs.closeSync(fd); }
}

export function verifyExports(args) {
  if (!["before-restart", "after-restart"].includes(args.phase))
    fail("Phase must be before-restart or after-restart; it is an operator label, not a restart witness.");
  if (args.phase === "after-restart" && (!args.baseline || !args.baselineSha256))
    fail("After-restart comparison requires the earlier report and its independently retained SHA-256.");
  if (args.phase === "before-restart" && (args.baseline || args.baselineSha256))
    fail("A before-restart check must not consume a baseline.");
  const ssp = pinnedFile(args.ssp, args.sspSha256).toString("utf8");
  const poam = pinnedFile(args.poam, args.poamSha256).toString("utf8");
  const indexBytes = pinnedFile(args.index, args.indexSha256);
  const index = JSON.parse(indexBytes.toString("utf8"));
  if (index.schema !== "gp.cmmc.evidence-index.v1" ||
      canonical(index) !== indexBytes.toString("utf8") ||
      !/^[a-f0-9]{64}$/.test(index.packetSha256 ?? "") ||
      !Array.isArray(index.artifacts) || !index.artifacts.length ||
      !index.artifacts.every(a => typeof a.artifactId === "string" &&
        /^[a-f0-9]{64}$/.test(a.sha256 ?? "") && Number.isSafeInteger(a.bytes) && a.bytes > 0))
    fail("Not an exact retained CMMC collaboration evidence index.");
  if (new Set(index.artifacts.map(a => a.artifactId)).size !== index.artifacts.length)
    fail("Duplicate indexed evidence.");
  for (const html of [ssp, poam]) {
    if (!html.startsWith("<!doctype html>") || !html.includes("DRAFT — HUMAN REVIEW REQUIRED") ||
        !html.includes(args.indexSha256) || !html.includes("CMMC Level 2"))
      fail("Documents do not identify the same draft CMMC index.");
  }
  if (!ssp.includes("110-practice implementation record") ||
      (ssp.match(/<p>Status: NOT_ASSESSED<\/p>/g) ?? []).length !== 110 ||
      !poam.includes("<h2>Plan of Action and Milestones</h2>"))
    fail("Expected the structured 110-practice SSP and its companion POA&M.");
  let baseline = null;
  if (args.baseline || args.baselineSha256) {
    baseline = JSON.parse(pinnedFile(args.baseline, args.baselineSha256).toString("utf8"));
    if (baseline.schema !== "gp.cmmc.hub-export-check.v1" ||
        baseline.phase !== "before-restart" || baseline.status !== "EXPORTED_BYTES_MATCH_PINS" ||
        baseline.digests?.ssp !== args.sspSha256 || baseline.digests?.poam !== args.poamSha256 ||
        baseline.digests?.index !== args.indexSha256 || baseline.packetSha256 !== index.packetSha256)
      fail("Baseline does not describe these same retained document bytes.");
  }
  return {
    schema: "gp.cmmc.hub-export-check.v1", observationId: randomUUID(),
    capturedAt: new Date().toISOString(), phase: args.phase,
    phaseProvenance: "OPERATOR_SELECTED; not independent evidence of a restart",
    hostProcess: { platform: process.platform, architecture: process.arch },
    status: "EXPORTED_BYTES_MATCH_PINS",
    digests: { ssp: args.sspSha256, poam: args.poamSha256, index: args.indexSha256 },
    packetSha256: index.packetSha256, evidenceRecordCount: index.artifacts.length,
    baselineSha256: args.baselineSha256 ?? null,
    sameExportBytesAsBaseline: baseline ? true : null,
    authority: "EXPORTED_DOCUMENT_BYTES_ONLY", productionReady: false,
    physicalRestartVerified: false, samePhysicalHubVerified: false,
    sourceArtifactBytesVerified: false, signaturesVerified: false,
    humanIdentityVerified: false, zoProviderIdentityVerified: false,
    limitations: [
      "Expected digests must come from the authorized retained Hub revision, not from these downloaded files.",
      "Hashes establish byte equality, not release signatures, source custody, control satisfaction or certification.",
      "Phase labels and matching files do not prove a physical restart, same-host continuity or successful installation.",
      "Retain separate native build, installed-source, operator/restart and recovery observations before acceptance.",
    ],
  };
}

const FLAGS = {
  "--ssp": "ssp", "--poam": "poam", "--index": "index",
  "--ssp-sha256": "sspSha256", "--poam-sha256": "poamSha256",
  "--index-sha256": "indexSha256", "--baseline": "baseline",
  "--baseline-sha256": "baselineSha256", "--phase": "phase", "--output": "output",
};
function main(argv) {
  if (argv.length === 1 && argv[0] === "--help") {
    console.log("Offline exact-byte CMMC export check; no installation or readiness authority.\n" +
      "Required: --ssp FILE --ssp-sha256 HEX --poam FILE --poam-sha256 HEX " +
      "--index FILE --index-sha256 HEX --phase before-restart|after-restart --output NEW_FILE\n" +
      "After restart also requires: --baseline BEFORE_REPORT --baseline-sha256 BEFORE_REPORT_HEX\n" +
      "Use digests independently retained from the authorized Hub revision. Never calculate replacement pins from downloads.");
    return;
  }
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = FLAGS[argv[i]], value = argv[i + 1];
    if (!key || !value || value.startsWith("--") || Object.hasOwn(args, key)) fail("Invalid or duplicate argument.");
    args[key] = value;
  }
  if (!args.output) fail("An explicit new output report is required.");
  const report = verifyExports(args), bytes = Buffer.from(`${JSON.stringify(report, null, 2)}\n`);
  // Exclusive creation: never replace a previous observation, input or symlink.
  const fd = fs.openSync(args.output, "wx", 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  console.log(JSON.stringify({ status: report.status, reportSha256: sha256(bytes),
    sameExportBytesAsBaseline: report.sameExportBytesAsBaseline, productionReady: false,
    physicalRestartVerified: false }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch {
    console.error("CMMC export check failed. Verify arguments, independent pins and unchanged files. No installation, service, credential or network configuration was changed.");
    process.exitCode = 1;
  }
}
