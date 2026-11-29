#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE_TREES = [
  "lib/nucleus-sdk/src", "lib/nucleus-pcm/src",
  "lib/verigate-contract/src", "lib/verigate-edge/src",
];
const SOURCE_FILES = [
  "package.json", "pnpm-lock.yaml", "lib/nucleus-sdk/package.json", "lib/nucleus-pcm/package.json",
  "artifacts/api-server/src/lib/embeddedCodec.ts",
  "artifacts/api-server/src/lib/governedNucleusRuntime.ts",
  "artifacts/api-server/src/lib/governedNucleusRuntime.test.ts",
  "artifacts/api-server/src/lib/nucleus-governed-probe.ts",
  "artifacts/api-server/src/lib/nucleus-governed-probe.test.ts",
  "artifacts/api-server/src/routes/nucleus-field.ts",
  "artifacts/api-server/src/routes/nucleus-field.auth.test.ts",
  "artifacts/api-server/src/middleware/nucleusFieldSignedPaths.ts",
  "artifacts/api-server/src/middleware/nucleusFieldSignedPaths.test.ts",
  "scripts/qualification/nucleus-pcm-qualification.mjs",
  "scripts/qualification/nucleus-pcm-qualification.test.mjs",
  "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md",
];
const sha = value => crypto.createHash("sha256").update(value).digest("hex");

// Never read credentials, node state, uploads, model files or working databases.
export function sourceSnapshot(root) {
  const files = [];
  const visit = relative => {
    const absolute = path.join(root, relative);
    if (fs.realpathSync(absolute) !== absolute) throw Error("LINKED_SOURCE");
    const stat = fs.lstatSync(absolute);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(absolute).sort()) visit(`${relative}/${child}`);
    } else {
      if (!stat.isFile() || stat.size > 8 * 1024 * 1024 || files.length >= 2000) throw Error("SOURCE_BOUND");
      files.push({ path: relative, bytes: stat.size, sha256: sha(fs.readFileSync(absolute)) });
    }
  };
  const base = fs.realpathSync(root);
  for (const relative of [...SOURCE_TREES, ...SOURCE_FILES]) {
    // Use a canonical root; linked source components are refused by visit.
    if (base !== root) throw Error("NONCANONICAL_ROOT");
    visit(relative);
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, sha256: sha(JSON.stringify(files)) };
}

export function assessTests(format, output, exitCode) {
  if (exitCode !== 0) return { passed: false, reason: "COMMAND_FAILED" };
  if (format === "exit") return { passed: true };
  try {
    if (format === "tap") {
      const read = name => {
        const matches = [...output.matchAll(new RegExp(`^# ${name} (\\d+)\\r?$`, "gm"))];
        if (matches.length !== 1) throw Error("AMBIGUOUS_SUMMARY");
        return Number(matches[0][1]);
      };
      const total = read("tests"), pass = read("pass"), fail = read("fail");
      const skipped = read("skipped"), todo = read("todo"), cancelled = read("cancelled");
      return { passed: total > 0 && pass === total && fail + skipped + todo + cancelled === 0,
        total, pass, skipped, todo, cancelled };
    }
    if (format !== "json") throw Error("UNKNOWN_FORMAT");
    const data = JSON.parse(output);
    const total = data.numTotalTests, pass = data.numPassedTests;
    const skipped = data.numPendingTests, todo = data.numTodoTests;
    return { passed: data.success === true && Number.isSafeInteger(total) && total > 0 &&
      pass === total && skipped === 0 && todo === 0 && data.numFailedTests === 0 &&
      Array.isArray(data.testResults) && data.testResults.length > 0 &&
      data.testResults.reduce((sum, suite) => sum + suite.assertionResults.length, 0) === total &&
      data.testResults.every(suite => suite.status === "passed" &&
        suite.assertionResults.length > 0 && suite.assertionResults.every(test => test.status === "passed")),
    total, pass, skipped, todo };
  } catch { return { passed: false, reason: "MISSING_OR_INVALID_TEST_SUMMARY" }; }
}

export function qualificationSteps(root, output) {
  const sdkTests = fs.readdirSync(path.join(root, "lib/nucleus-sdk/src")).filter(f => f.endsWith(".test.ts")).sort();
  const required = ["pathC.test.ts", "codebookPath.test.ts", "server.roundtrip.test.ts",
    "telemetryMirrorQualification.test.ts", "roundtripEvidence.test.ts",
    "offlineEventQueue.test.ts", "credentials.test.ts"];
  if (required.some(file => !sdkTests.includes(file))) throw Error("MISSING_REQUIRED_SDK_TEST");
  return [
    { id: "qualification-gate-tests", cwd: ".", format: "tap",
      args: ["exec", "node", "--test", "--test-reporter=tap", "scripts/qualification/nucleus-pcm-qualification.test.mjs"] },
    { id: "sdk-build", cwd: "lib/nucleus-sdk", args: ["run", "build"], format: "exit" },
    { id: "pcm-typecheck", cwd: "lib/nucleus-pcm", args: ["run", "typecheck"], format: "exit" },
    { id: "signed-field-and-path-c", cwd: "lib/nucleus-sdk", format: "tap",
      args: ["exec", "tsx", "--test", "--test-reporter=tap", ...sdkTests.map(f => `src/${f}`)] },
    { id: "pcm-governance", cwd: "lib/nucleus-pcm", format: "json",
      report: path.join(output, "pcm-tests.json"),
      args: ["exec", "vitest", "run", "--maxWorkers=2", "--reporter=json", `--outputFile=${path.join(output, "pcm-tests.json")}`] },
    { id: "receiver-auth-and-runtime", cwd: "artifacts/api-server", format: "json",
      report: path.join(output, "receiver-tests.json"),
      args: ["exec", "vitest", "run", "--maxWorkers=2", "--testTimeout=30000",
        "--reporter=json", `--outputFile=${path.join(output, "receiver-tests.json")}`,
        "src/lib/governedNucleusRuntime.test.ts", "src/lib/nucleus-governed-probe.test.ts",
        "src/routes/nucleus-field.auth.test.ts", "src/middleware/nucleusFieldSignedPaths.test.ts"] },
  ];
}

/** Injection is solely for testing the gate's failure handling, not a CLI option. */
export function executeQualification({ root, output, steps, snapshot = sourceSnapshot, run, env }) {
  if (!Array.isArray(steps) || steps.length === 0) throw Error("NO_CHECKS");
  const started = new Date().toISOString();
  const before = snapshot(root);
  const results = [];
  for (const step of steps) {
    const result = run(step, env);
    let text = result.stdout ?? "";
    try { if (step.report) text = fs.readFileSync(step.report, "utf8"); }
    catch { text = ""; }
    const assessment = assessTests(step.format, text, result.status);
    results.push({ id: step.id, ...assessment });
    if (!assessment.passed) break;
  }
  const after = snapshot(root);
  const sourceUnchanged = before.sha256 === after.sha256;
  const passed = sourceUnchanged && results.length === steps.length &&
    results.every(result => result.passed);
  const report = {
    schema: "gp.nucleus-pcm.workspace-qualification.v1",
    status: passed ? "WORKSPACE_CHECKS_PASSED_NATIVE_NOT_VERIFIED" : "QUALIFICATION_FAILED",
    startedAt: started, completedAt: new Date().toISOString(),
    source: { scope: "SELECTED_SOURCE_AND_TEST_INPUTS_NOT_COMPLETE_RELEASE", before, afterSha256: after.sha256, sourceUnchanged },
    results, checksNotRun: steps.slice(results.length).map(step => step.id),
    scope: "ISOLATED_FIXTURES_NOT_CUSTOMER_WORKLOAD_OR_HARDWARE_ACCEPTANCE",
    nativeMac: "NOT_VERIFIED", pi1: "NOT_VERIFIED", deployedReceiver: "NOT_VERIFIED",
    physicalPcmHardware: "NOT_VERIFIED", fileWorkspacePersistence: "NOT_VERIFIED",
    separateFileWorkspaceQualification: "pnpm run qualify:nucleus-file-workspace-db",
    stagedReleaseContent: "NOT_VERIFIED",
    productionReady: false, activationAuthorized: false,
    limitations: [
      "Path C exercises real NC2, signed authority and two loopback HTTP peers with synthetic capture; it does not observe a physical Pi or production network.",
      "PCM library tests include surrogate hardware and mocked codec adapters; their results do not establish memristor-hardware or NC2-to-hardware integration.",
      "Receiver authentication tests use isolated storage fixtures, not a production database.",
      "A workspace pass cannot authorize capture, enrollment, installation, signing or service changes.",
      "Run the separate release-content gate on actual staged delivery bytes before distribution.",
    ],
  };
  fs.writeFileSync(path.join(output, "qualification.json"), `${JSON.stringify(report, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  return report;
}

export function main() {
  if (process.argv.length !== 2) throw Error("NO_ARGUMENTS_ACCEPTED");
  const root = fs.realpathSync(ROOT);
  const parent = path.join(root, "generated-artifacts");
  if (!fs.existsSync(parent)) fs.mkdirSync(parent, { mode: 0o700 });
  if (fs.realpathSync(parent) !== parent) throw Error("LINKED_OUTPUT");
  const output = fs.mkdtempSync(path.join(parent, "nucleus-pcm-qualification-"));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-nucleus-qualification-"));
  // Do not inherit NODE_OPTIONS, DB URLs, signing material or integration secrets.
  const env = { PATH: process.env.PATH, HOME: home, TMPDIR: home, CI: "1", NO_COLOR: "1",
    LANG: "C.UTF-8", NODE_ENV: "test" };
  try {
    const report = executeQualification({ root, output, env,
      steps: qualificationSteps(root, output),
      run: step => {
        const result = spawnSync("pnpm", step.args, { cwd: path.join(root, step.cwd), env,
          detached: process.platform !== "win32",
          encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024, killSignal: "SIGKILL" });
        // pnpm can have grandchildren. Terminate only this invocation's process
        // group after a timeout/output-limit failure, never unrelated services.
        if ((result.error || result.signal) && result.pid && process.platform !== "win32") {
          try { process.kill(-result.pid, "SIGKILL"); } catch { /* group already ended */ }
        }
        fs.writeFileSync(path.join(output, `${step.id}.log`),
          `${result.stdout ?? ""}\n${result.stderr ?? ""}`, { flag: "wx", mode: 0o600 });
        return result;
      } });
    console.log(JSON.stringify({ status: report.status, results: report.results,
      report: path.relative(root, path.join(output, "qualification.json")),
      productionReady: false, activationAuthorized: false }, null, 2));
    process.exitCode = report.status === "QUALIFICATION_FAILED" ? 1 : 0;
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); }
  catch { console.error("Nucleus/PCM qualification could not complete; no native acceptance was established."); process.exitCode = 1; }
}
