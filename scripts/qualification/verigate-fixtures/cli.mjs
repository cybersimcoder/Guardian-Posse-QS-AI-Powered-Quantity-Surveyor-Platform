import fs from "node:fs";
import { validateFixtures, outcome, sha256 } from "./report.mjs";
import { boundarySnapshot } from "./guard.mjs";
import { runControls } from "./controls.mjs";
import { observeSdk } from "./sdk-observations.mjs";
import { blockedAcceptanceCases } from "./catalog.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => !["--self-test", "--probe-unexpected"].includes(arg))) {
  process.stderr.write("Usage: sh scripts/qualification/verigate-fixtures/run.sh [--self-test|--probe-unexpected]\n");
  process.exit(64);
}
const manifestBytes = fs.readFileSync(new URL("./fixtures.json", import.meta.url));
let fixtures;
try {
  if (manifestBytes.length > 32768) throw Error("OVERSIZED_FIXTURES");
  fixtures = validateFixtures(JSON.parse(manifestBytes));
} catch {
  process.stderr.write("INVALID_BUNDLED_FIXTURES\n");
  process.exit(1);
}
let component = { status: "NOT_RUN" };
const controls = await runControls();
let failure = controls.some(result => result.status !== "PASS");
if (!failure && args[0] === "--probe-unexpected") {
  // Regression probe: an adapter that catches its own boundary exception still
  // cannot clear the sticky violation or produce a passing report.
  try { fetch("http://fixture.invalid"); } catch {}
}
if (!failure && !args.length && !boundarySnapshot().violated) {
  try { component = await observeSdk(fixtures); }
  catch {
    // Deliberately do not serialize arbitrary exception messages/stacks.
    component = { status: "FAIL", reason: "SDK_COMPONENT_OBSERVATION_FAILED" };
    failure = true;
  }
}
const boundary = boundarySnapshot();
failure ||= boundary.violated;
const cases = blockedAcceptanceCases();
const result = outcome({ controls, component, boundary, selfTest: args[0] === "--self-test" });
const { exitCode } = result;
const report = {
  schema: "gp.verigate.fixture-results.v1",
  runKind: args[0] === "--self-test" ? "harness-controls-only" : "fixture-acceptance",
  classification: fixtures.classification,
  fixtureManifestSha256: sha256(manifestBytes),
  runtime: { node: process.versions.node, platform: process.platform, arch: process.arch },
  sourceRevision: null,
  sourceRevisionNote: "Record checkout commit externally; the runner cannot read .git or launch git.",
  runnerSourceSha256: Object.fromEntries([
    "guard.mjs", "cli.mjs", "controls.mjs", "catalog.mjs", "sdk-observations.mjs",
    "report.mjs", "run.sh",
  ].map(file => [file, sha256(fs.readFileSync(new URL(file, import.meta.url)))])),
  sourcePins: fixtures.sourcePins,
  overall: result.overall,
  exitCode, acceptanceReady: false, productionReady: false,
  kernelChecked: false, nativeHardwareVerified: false,
  boundary, controls, componentObservations: component, acceptanceCases: cases,
  counts: {
    controlPass: controls.filter(c => c.status === "PASS").length,
    controlFail: controls.filter(c => c.status === "FAIL").length,
    acceptancePass: 0, acceptanceFail: 0, acceptanceBlocked: cases.length,
  },
};
report.reportDigestScope = "SHA-256 of UTF-8 JSON.stringify(report) excluding reportSha256; content integrity only, not a signature";
report.reportSha256 = sha256(JSON.stringify(report));
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exitCode = exitCode;
