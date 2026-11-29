#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { assessTests } from "./nucleus-pcm-qualification.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const CORE_TESTS = [
  "keeps compression storage out of generic serving paths",
  "authenticates jobs, restores exact data, handles retries, cancels and recovers stale jobs, and purges only copies",
  "rejects unsupported input, blocks expired or altered results, and rechecks named operator authority",
];
export const VIDEO_TESTS = [
  "runs both video modes through authorized upload, worker, result, and playable download",
];

// Deliberately do not spread process.env: libpq has many credential/service
// fallbacks, and imported modules must not see cloud credentials or NODE_OPTIONS.
export function fixtureEnvironment(home, searchPath) {
  return { PATH: searchPath, HOME: home, TMPDIR: home, CI: "1",
    NO_COLOR: "1", LANG: "C.UTF-8", NODE_ENV: "test" };
}

export function assessWorkspace(output, exitCode, video = false) {
  if (video && output.includes("Video qualification requires isolated FFmpeg/ffprobe"))
    return { passed: false, reason: "UNSUPPORTED_ISOLATED_FFMPEG_TARGET" };
  const assessment = assessTests("json", output, exitCode);
  if (!assessment.passed) return assessment;
  const names = JSON.parse(output).testResults.flatMap(suite =>
    suite.assertionResults.map(test => test.title));
  const required = video ? VIDEO_TESTS : CORE_TESTS;
  if (names.length !== required.length || required.some(name => !names.includes(name)))
    return { passed: false, reason: "REQUIRED_WORKSPACE_CASE_MISSING" };
  return assessment;
}

function runFixture({ env, report, video, log }) {
  return new Promise(resolve => {
    const child = spawn("bash", ["artifacts/api-server/scripts/test-with-ephemeral-db.sh",
      "src/services/compression/jobs.integration.test.ts",
      "--reporter=json", `--outputFile=${report}`], { cwd: ROOT,
      env: { ...env, COMPRESSION_DATABASE_QUALIFICATION: video ? "video" : "nc2",
        ...(video ? { COMPRESSION_VIDEO_QUALIFICATION: "1" } : {}) },
      detached: true,
      // On interruption the shell's EXIT trap still owns cluster shutdown.
      stdio: ["ignore", log, log] });
    let timedOut = false;
    const terminate = () => {
      timedOut = true;
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* already exited */ }
    };
    const timeout = setTimeout(terminate, 240_000);
    process.once("SIGINT", terminate);
    process.once("SIGTERM", terminate);
    child.once("error", () => {});
    child.once("close", code => {
      clearTimeout(timeout);
      process.off("SIGINT", terminate);
      process.off("SIGTERM", terminate);
      resolve(timedOut ? null : code);
    });
  });
}

export async function main(args = process.argv.slice(2)) {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--video"))
    throw Error("Only --video is accepted; database URLs and test filters cannot be supplied.");
  const video = args[0] === "--video";
  const parent = path.join(ROOT, "generated-artifacts");
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  if (fs.realpathSync(parent) !== parent) throw Error("LINKED_OUTPUT");
  const output = fs.mkdtempSync(path.join(parent, "nucleus-file-workspace-"));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-file-workspace-"));
  const env = fixtureEnvironment(home, process.env.PATH);
  const tests = path.join(output, "tests.json");
  const log = fs.openSync(path.join(output, "fixture.log"), "wx", 0o600);
  let result;
  try {
    const exitCode = await runFixture({ env, report: tests, video, log });
    let text = "";
    try { text = fs.readFileSync(tests, "utf8"); } catch { /* fail closed below */ }
    result = {
      schema: "gp.nucleus.file-workspace-qualification.v1",
      status: "QUALIFICATION_FAILED",
      profile: video ? "VIDEO_FFMPEG" : "NC2_FILE_WORKSPACE",
      database: "FRESH_DISPOSABLE_POSTGRESQL_PRIVATE_SOCKET",
      assessment: assessWorkspace(text, exitCode, video),
      video: video ? "NOT_VERIFIED" : "NOT_RUN_SEPARATE_QUALIFICATION_REQUIRED",
      nativeMac: "NOT_VERIFIED", pi1: "NOT_VERIFIED",
      interruptedWorker: "ORPHANED_RUNNING_ROW_FIXTURE_NOT_PHYSICAL_RESTART",
      receipts: "SERVER_RETAINED_CHECKSUMS_NOT_SIGNATURES",
      productionReady: false, activationAuthorized: false,
    };
    if (result.assessment.passed) {
      result.status = "DISPOSABLE_DATABASE_CHECKS_PASSED_NATIVE_NOT_VERIFIED";
      if (video) result.video = "DISPOSABLE_LINUX_FIXTURE_PASSED";
    } else if (video && result.assessment.reason === "UNSUPPORTED_ISOLATED_FFMPEG_TARGET") {
      result.video = "UNSUPPORTED_ISOLATED_FFMPEG_TARGET";
    }
    fs.writeFileSync(path.join(output, "qualification.json"),
      JSON.stringify(result, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    console.log(JSON.stringify({ ...result, report: path.relative(ROOT, path.join(output, "qualification.json")) }, null, 2));
    process.exitCode = result.assessment.passed ? 0 : 1;
  } finally {
    fs.closeSync(log);
    fs.rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error("File-workspace qualification could not complete; no persistence or video acceptance established.");
    process.exitCode = 1;
  });
}
