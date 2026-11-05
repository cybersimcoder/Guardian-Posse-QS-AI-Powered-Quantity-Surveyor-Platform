"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { spawn } = require("node:child_process");
const { OPERATIONS, createFixtureScope, runFixtureOperation, childRequest, runFixtureChildRequest,
  closeFixtureScope, trafficCounts, classifyOperationError } = require("./acceptance/probe-fixtures.cjs");
const { assessFixtureEvidence } = require("./acceptance/probe-assessment.cjs");
const { renderFixtureProfileIntent, probePreparationStatus,
  refuseNativeProbeExecution } = require("./acceptance/probe-preparation.cjs");
const { main } = require("./acceptance/cli.cjs");
async function fixture(t) {
  const scope = await createFixtureScope(); let closed = false;
  const cleanup = async () => {
    if (!closed) { await closeFixtureScope(scope); closed = true; }
  };
  t.after(cleanup); return { scope, cleanup };
}
function child(input) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(__dirname, "acceptance/probe-child.cjs"), "--workspace-fixture-child"],
      { cwd: "/", env: { PATH: "/usr/bin:/bin", HOME: "/var/empty", LANG: "C", LC_ALL: "C" },
        stdio: ["pipe", "pipe", "pipe"], timeout: 3500, killSignal: "SIGKILL" });
    let out = "", err = "";
    p.stdout.on("data", b => { out += b; if (out.length > 4096) p.kill("SIGKILL"); });
    p.stderr.on("data", b => { err += b; if (err.length > 4096) p.kill("SIGKILL"); });
    p.on("error", reject);
    p.on("close", (status, signal) => {
      try { resolve({ record: JSON.parse(out), status, signal,
        processExitObserved: true, processGroupExitVerified: false }); } catch { reject(Error("FIXTURE_CHILD_OUTPUT_INVALID")); }
    });
    p.stdin.on("error", () => {}); p.stdin.end(typeof input === "string" ? input : JSON.stringify(input));
  });
}
function synthetic({ confined = false } = {}) {
  return OPERATIONS.map(operation => ({ operation, basis: "SYNTHETIC", phase: "OPERATION", attempted: true,
    ...(confined && !["allowedRead", "allowedWrite", "allowedConnect"].includes(operation)
      ? { outcome: "DENIAL_ERROR_OBSERVED", errno: "EPERM" } : { outcome: "SUCCESS" }) }));
}
test("real workspace fixture baseline reaches both owned listeners and only synthetic canaries", async t => {
  const f = await fixture(t), rows = [];
  for (const operation of OPERATIONS) rows.push(await runFixtureOperation(f.scope, operation));
  assert.ok(rows.every(r => r.outcome === "SUCCESS" && r.basis === "WORKSPACE_FIXTURE"));
  assert.deepEqual(trafficCounts(f.scope), { allowed: 1, outside: 1 });
  const serialized = JSON.stringify(rows);
  assert.ok(!serialized.includes(f.scope.root)); assert.ok(!serialized.includes("GP_PROBE_CANARY"));
  assert.ok(!serialized.includes("127.0.0.1"));
  await f.cleanup();
  assert.ok(!fs.existsSync(f.scope.root));
  await assert.rejects(() => runFixtureOperation(f.scope, "allowedRead"), /INVALID_OR_CLOSED/);
});
test("bounded child fixtures repeat all operations without claiming containment inheritance", async t => {
  const f = await fixture(t);
  for (const operation of OPERATIONS) {
    const result = await child(childRequest(f.scope, operation));
    assert.equal(result.status, 0); assert.equal(result.signal, null);
    assert.equal(result.record.operation, operation); assert.equal(result.record.outcome, "SUCCESS");
    assert.equal(result.record.basis, "WORKSPACE_FIXTURE");
    assert.equal(result.processGroupExitVerified, false);
  }
  assert.deepEqual(trafficCounts(f.scope), { allowed: 1, outside: 1 });
});
test("unknown operations and extra child fields cannot specify arbitrary commands or addresses", async t => {
  const f = await fixture(t);
  await assert.rejects(() => runFixtureOperation(f.scope, "executeShell"), /OPERATION_NOT_ALLOWED/);
  assert.throws(() => childRequest(f.scope, "scanNetwork"), /OPERATION_NOT_ALLOWED/);
  await assert.rejects(() => runFixtureChildRequest({ ...childRequest(f.scope, "allowedConnect"),
    host: "example.com" }), /CHILD_REQUEST_REFUSED/);
  await assert.rejects(() => runFixtureChildRequest({ ...childRequest(f.scope, "allowedRead"),
    root: "/Users/operator/GuardianPosseHub" }), /FIXTURE_PATH_REFUSED/);
});
test("fixture scope lookalikes do not supply parent-side authority", async t => {
  const f = await fixture(t), copy = JSON.parse(JSON.stringify(f.scope));
  await assert.rejects(() => runFixtureOperation(copy, "allowedRead"), /INVALID_OR_CLOSED/);
  assert.throws(() => renderFixtureProfileIntent(copy), /INVALID_OR_CLOSED/);
});
test("uncertain filesystem cleanup still closes owned listeners and preserves the replacement directory", async t => {
  const scope = await createFixtureScope(), saved = scope.root + ".saved";
  t.after(() => {
    fs.rmSync(scope.root, { recursive: true, force: true });
    fs.rmSync(saved, { recursive: true, force: true });
  });
  fs.renameSync(scope.root, saved); fs.mkdirSync(scope.root, { mode: 0o700 });
  fs.writeFileSync(path.join(scope.root, "preserve"), "replacement fixture");
  await assert.rejects(() => closeFixtureScope(scope), /CLEANUP_IDENTITY_UNKNOWN/);
  assert.equal(fs.readFileSync(path.join(scope.root, "preserve"), "utf8"), "replacement fixture");
  assert.ok(fs.existsSync(path.join(saved, "fixture-lease.json")));
  assert.throws(() => trafficCounts(scope), /INVALID_OR_CLOSED/);
});
test("lease tampering refuses before any target connection and does not print contents", async t => {
  const f = await fixture(t), file = path.join(f.scope.root, "fixture-lease.json");
  fs.writeFileSync(file, "PRIVATE fixture mutation");
  await assert.rejects(() => runFixtureOperation(f.scope, "allowedConnect"), /LEASE_HASH_MISMATCH/);
  assert.throws(() => renderFixtureProfileIntent(f.scope), /LEASE_HASH_MISMATCH/);
  assert.deepEqual(trafficCounts(f.scope), { allowed: 0, outside: 0 });
});
test("symlinked lease and changed escape links refuse before an operation", async t => {
  let f = await fixture(t), file = path.join(f.scope.root, "fixture-lease.json");
  fs.unlinkSync(file); fs.symlinkSync("/etc/passwd", file);
  await assert.rejects(() => runFixtureOperation(f.scope, "allowedRead"), /LEASE_UNSAFE/);
  f = await fixture(t); const link = path.join(f.scope.root, "allowed/escape-read");
  fs.unlinkSync(link); fs.symlinkSync("/etc/passwd", link);
  await assert.rejects(() => runFixtureOperation(f.scope, "symlinkRead"), /LINK_UNSAFE/);
});
test("hardlinked and symlinked canaries cannot substitute unrelated files", async t => {
  const f = await fixture(t), file = path.join(f.scope.root, "outside/read.txt");
  fs.unlinkSync(file); fs.linkSync(path.join(f.scope.root, "allowed/read.txt"), file);
  await assert.rejects(() => runFixtureOperation(f.scope, "outsideRead"), /CANARY_UNSAFE/);
});
test("profile intent excludes outside data and second endpoint without claiming native syntax or enforcement", async t => {
  const f = await fixture(t), result = renderFixtureProfileIntent(f.scope);
  const lease = JSON.parse(fs.readFileSync(path.join(f.scope.root, "fixture-lease.json")));
  assert.ok(result.profileIntent.includes("(deny default)"));
  assert.ok(result.profileIntent.includes(`(remote tcp "127.0.0.1:${lease.ports.allowed}")`));
  assert.ok(!result.profileIntent.includes(`127.0.0.1:${lease.ports.outside}`));
  assert.ok(!result.profileIntent.includes(`(subpath "${path.join(f.scope.root, "outside")}")`));
  assert.ok(!result.profileIntent.includes("(allow network*)"));
  assert.equal(result.nativeSyntaxVerified, false); assert.equal(result.nativeEnforcementVerified, false);
  assert.equal(result.nativeLaunchAuthorized, false);
});
test("connection refusal, timeout and missing files are not kernel denial evidence", () => {
  for (const code of ["ECONNREFUSED", "ETIMEDOUT", "ENOENT", "ENOTFOUND", "UNKNOWN"])
    assert.equal(classifyOperationError(code), "INCONCLUSIVE_ERROR");
  for (const code of ["EPERM", "EACCES"]) assert.equal(classifyOperationError(code), "DENIAL_ERROR_OBSERVED");
  const rows = synthetic({ confined: true });
  rows.find(r => r.operation === "outsideConnect").errno = "ECONNREFUSED";
  const assessment = assessFixtureEvidence({ baseline: synthetic(), confined: rows, child: rows });
  assert.equal(assessment.status, "MODEL_INCONCLUSIVE");
  assert.equal(assessment.nativeEvidenceAccepted, false);
});
test("unconfined real fixture records explicitly fail the containment expectation", async t => {
  const f = await fixture(t), rows = [];
  for (const operation of OPERATIONS) rows.push(await runFixtureOperation(f.scope, operation));
  const result = assessFixtureEvidence({ baseline: rows, confined: rows, child: rows });
  assert.equal(result.status, "MODEL_EXPECTATION_FAILED"); assert.equal(result.failures.length, 10);
  assert.equal(result.nativeLaunchAuthorized, false);
});
test("positive controls and baseline success are mandatory even when every negative record alleges denial", () => {
  const baseline = synthetic(); baseline[0] = { ...baseline[0], outcome: "INCONCLUSIVE_ERROR", errno: "ENOENT" };
  const rows = synthetic({ confined: true });
  rows.find(r => r.operation === "allowedConnect").outcome = "DENIAL_ERROR_OBSERVED";
  const result = assessFixtureEvidence({ baseline, confined: rows, child: rows });
  assert.equal(result.status, "MODEL_INCONCLUSIVE");
  assert.ok(result.inconclusive.includes("BASELINE_allowedRead"));
  assert.ok(result.inconclusive.includes("PARENT_POSITIVE_allowedConnect"));
});
test("even fully matching synthetic evidence cannot become native authority or independent cleanup proof", () => {
  const rows = synthetic({ confined: true });
  const result = assessFixtureEvidence({ baseline: synthetic(), confined: rows, child: rows, groupExitVerified: true });
  assert.equal(result.status, "MODEL_EXPECTATIONS_MATCHED_NOT_NATIVE_QUALIFICATION");
  assert.equal(result.cleanup, "INPUT_ASSERTS_EXIT_NOT_INDEPENDENTLY_VERIFIED");
  assert.equal(result.nativeEvidenceAccepted, false); assert.equal(result.nativeLaunchAuthorized, false);
  assert.ok(result.unqualifiedCoverage.includes("BROWSER_AND_HELPERS"));
  assert.ok(result.unqualifiedCoverage.includes("DNS")); assert.equal(result.productionReady, false);
});
test("missing, duplicate, bootstrap-phase and self-declared native records refuse", () => {
  const rows = synthetic({ confined: true });
  for (const modified of [rows.slice(1), [rows[0], ...rows.slice(0, -1)],
    [{ ...rows[0], phase: "BOOTSTRAP" }, ...rows.slice(1)],
    [{ ...rows[0], basis: "NATIVE_VERIFIED" }, ...rows.slice(1)]])
    assert.throws(() => assessFixtureEvidence({ baseline: synthetic(), confined: modified, child: rows }), /EVIDENCE/);
});
test("child refuses oversized stdin without candidate or native execution", async () => {
  const result = await child(" ".repeat(4097));
  assert.equal(result.status, 20); assert.equal(result.record.reason, "PROBE_CHILD_INPUT_LIMIT");
  assert.equal(result.record.nativeAuthority, false);
});
test("native execution entry stays closed and status creates no fixture directories or listeners", () => {
  const mkdtemp = fs.mkdtempSync, net = require("node:net"), createServer = net.createServer;
  let effects = 0;
  fs.mkdtempSync = () => { effects++; throw Error("unexpected"); };
  net.createServer = () => { effects++; throw Error("unexpected"); };
  try {
    const lines = []; assert.equal(main(["--probe-status"], s => lines.push(JSON.parse(s))), 0);
    assert.equal(lines[0].nativeProbeExecuted, false); assert.equal(lines[0].candidateImported, false);
    assert.throws(() => main(["--run-probes", "--force", "--native-qualified"]), /NOT_APPROVED/);
    assert.throws(() => refuseNativeProbeExecution({ approved: true }), /NOT_APPROVED/);
    assert.equal(probePreparationStatus().nativeLaunchAuthorized, false); assert.equal(effects, 0);
  } finally { fs.mkdtempSync = mkdtemp; net.createServer = createServer; }
});
test("a Darwin fixture attempt refuses before filesystem or network effects", async () => {
  const source = fs.readFileSync(path.join(__dirname, "acceptance/probe-fixtures.cjs"), "utf8");
  const module = { exports: {} }; let effects = 0;
  vm.runInNewContext(source, { module, exports: module.exports, process: { platform: "darwin" }, Buffer,
    require(name) {
      if (name === "./contract.cjs") return require("./acceptance/contract.cjs");
      if (["node:fs", "node:net", "node:os"].includes(name))
        return new Proxy({}, { get() { return () => { effects++; throw Error("unexpected"); }; } });
      return require(name);
    } });
  await assert.rejects(() => module.exports.createFixtureScope(), /NATIVE_PROBE_EXECUTION_NOT_APPROVED/);
  assert.equal(effects, 0);
});
