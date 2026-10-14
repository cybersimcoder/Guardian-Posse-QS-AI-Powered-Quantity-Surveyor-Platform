"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const crypto = require("node:crypto"), vm = require("node:vm");
const { ownerProfileRunner, nativeOwnerBuild, build, render } = require("./build-mac-owner-native-command.cjs");
const fixture = () => ({ manifest: { reviewFolder: "GuardianPosseHub-owner-review",
  reviewCommit: "a".repeat(40), files: [] },
  helpers: [{ path: "scripts/offline/mac-generated-timestamp-guard.cjs", sha256: "b".repeat(64) },
    { path: "scripts/offline/ensure-staged-nucleus-launcher.cjs", sha256: "c".repeat(64) }] });

test("owner frontend profile is explicit only on Guardian QS compiler steps", () => {
  const seen = [], run = ownerProfileRunner((c, a, o) => { seen.push(o); return "result"; });
  for (const step of ["guardian-qs-typecheck", "guardian-qs-build", "api-server-build", "frozen-dependency-install", "other-build"])
    assert.equal(run("node", ["private-pnpm"], { step, env: { HOME: "private-build-home" } }), "result");
  for (const row of seen) {
    const native = row.step.startsWith("guardian-qs-");
    assert.equal(row.env.HOME, "private-build-home");
    assert.equal(row.env.VITE_GP_AUTH_MODE, native ? "local" : undefined);
    assert.equal(row.env.VITE_GP_LOCAL_OPERATOR_ACCESS, native ? "loopback" : undefined);
  }
});
test("profile wrapper preserves private logs and original environment without mutating inputs", () => {
  const options = { step: "guardian-qs-build", log: "private.log", env: Object.freeze({ CI: "true" }) };
  const result = ownerProfileRunner((c, a, o) => o)("node", [], options);
  assert.equal(result.log, "private.log");
  assert.equal(result.env.CI, "true");
  assert.deepEqual(options.env, { CI: "true" });
});
test("delivery command is self-contained, clean-environment and syntax-valid", () => {
  const result = build(fixture());
  assert.doesNotThrow(() => new Function(result.body));
  assert.equal(spawnSync("/bin/bash", ["-n"], { input: result.command }).status, 0);
  assert.ok(result.command.includes('/usr/bin/env -i HOME="$HOME"'));
  assert.ok(result.command.includes("/opt/homebrew/opt/node@22/bin/node --input-type=commonjs"));
  assert.ok(!result.command.includes("require('./"));
  assert.ok(result.command.includes("UNINVENTORIED_MANAGER_INPUT"));
  assert.ok(result.command.includes("check-mac-owner-candidate.mjs"));
});
test("non-native execution stops before filesystem or package-manager execution", () => {
  if (process.platform === "darwin" && process.arch === "arm64" && process.getuid?.() !== 0) return;
  const prior = process.exitCode, old = console.log, output = [];
  try {
    console.log = line => output.push(JSON.parse(line));
    nativeOwnerBuild(fixture());
    assert.equal(output[0].status, "NATIVE_OWNER_BUILD_STOPPED");
    assert.equal(output[0].reason, "NATIVE_NODE22_USER_REQUIRED");
    assert.equal(output[0].automaticRetry, false);
  } finally { console.log = old; process.exitCode = prior; }
});
test("guide distinguishes native owner frontend compilation from native release acceptance", () => {
  const html = render(fixture());
  assert.ok(html.includes("Guardian QS alone"));
  assert.ok(html.includes("other applications retain"));
  assert.ok(html.includes("not build native field binaries"));
  assert.ok(html.includes("unsigned candidate records"));
  assert.ok(html.includes("frozen, hook-disabled"));
  assert.ok(html.includes("do not retry"));
});
test("unknown source context is refused before generating runnable commands", () => {
  for (const context of [null, {}, { ...fixture(), helpers: [] },
    { ...fixture(), manifest: { ...fixture().manifest, reviewFolder: "GuardianPosseHub" } }])
    assert.throws(() => build(context), /INVALID_OWNER_BUILD_CONTEXT/);
});
function simulatedMac(t, changes = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-owner-compile-test-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const context = fixture(), source = path.join(home, "GuardianPosseHub-owner-review");
  const sha = b => crypto.createHash("sha256").update(b).digest("hex");
  const write = (root, relative, content) => {
    const p = path.join(root, relative); fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content); return Buffer.from(content);
  };
  const inspectorPath = "scripts/offline/mac-isolated-build-source.cjs";
  const builderPath = "scripts/offline/build-isolated-mac-hub.cjs";
  context.manifest.files = [inspectorPath, builderPath].map(p => ({
    path: p, sha256: sha(write(source, p, "// synthetic pinned helper\n")),
  }));
  context.helpers = context.helpers.map(file => ({ ...file,
    sha256: sha(write(source, file.path, "// synthetic transitive helper\n")) }));
  const tools = path.join(home, "GuardianPosseHub-governance-stage-pnpm10/private-pnpm-10.26.1");
  const rows = [
    ["package/bin/pnpm.cjs", sha(write(tools, "package/bin/pnpm.cjs", "// synthetic manager; never executed\n"))],
    ["package/package.json", sha(write(tools, "package/package.json", JSON.stringify({ name: "pnpm", version: "10.26.1" })))],
  ];
  const inventory = write(tools, "inventory.json", JSON.stringify(rows) + "\n");
  write(tools, "receipt.json", JSON.stringify({ status: "PRIVATE_BUILD_MANAGER_PREPARED",
    pnpm: "10.26.1", extractedFiles: rows.length, inventorySha256: sha(inventory) }));
  if (changes.extraManagerFile) write(tools, "package/unlisted.cjs", "// not inventoried\n");
  const stage = fs.mkdtempSync(path.join(home, "GuardianPosseHub-isolated-build."));
  const events = [], output = [];
  const audit = { status: "BUILD_AND_DELIVERY_CHECKED_NATIVE_ACCEPTANCE_PENDING",
    installationReady: false, inventorySha256: "d".repeat(64), ...changes.audit };
  const builder = {
    runner(c, a, o) { events.push({ step: o.step, env: o.env }); return JSON.stringify(audit); },
    childEnvironment() { return { HOME: "private-build-home", CI: "true" }; },
    build(options) {
      events.push({ step: "build" });
      options.run("node", ["synthetic-manager"], { step: "guardian-qs-build", env: { CI: "true" } });
      return { status: changes.buildFailed ? "NATIVE_BUILD_FAILED" : "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
        stage, sourceCommit: context.manifest.reviewCommit, node: "22.23.1", pnpm: "10.26.1",
        frontendCount: 1, artifactCount: 5, installHooks: "DISABLED", signing: "NOT_PERFORMED_OR_VERIFIED",
        steps: changes.buildFailed ? [{ id: "synthetic-build", status: "FAILED" }] : [],
        targets: changes.buildFailed ? [{ id: "synthetic", status: "FAILED" }] : [] };
    },
  };
  const uid = process.getuid?.() || 1000;
  const fakeProcess = { platform: "darwin", arch: "arm64", getuid: () => uid,
    versions: { node: "22.23.1" }, env: { HOME: home }, execPath: process.execPath, umask() {} };
  const fakeFs = { ...fs,
    lstatSync(p) { const s = fs.lstatSync(p); return new Proxy(s, { get: (target, key) => key === "uid" ? uid : target[key] }); },
    statfsSync() { return { bavail: 20 * 1024 ** 3, bsize: 1 }; },
  };
  const loaded = p => {
    if (p === "node:fs") return fakeFs;
    if (p === path.join(source, inspectorPath)) return { inspectSource() { events.push({ step: "inspect-source" }); return { source }; } };
    if (p === path.join(source, builderPath)) return builder;
    return require(p);
  };
  vm.runInNewContext(build(context).body, { require: loaded, process: fakeProcess,
    console: { log: line => output.push(line) } });
  return { events, output, process: fakeProcess, final: JSON.parse(output.at(-1)) };
}
test("synthetic Mac control flow applies native profile and audits without claiming acceptance", t => {
  const f = simulatedMac(t);
  assert.equal(f.final.status, "NATIVE_OWNER_BUILDS_AND_AUDIT_COMPLETED_NOT_ACCEPTED");
  assert.equal(f.events.find(e => e.step === "guardian-qs-build").env.VITE_GP_AUTH_MODE, "local");
  assert.ok(f.events.some(e => e.step === "owner-candidate-audit"));
  assert.equal(f.final.installationReady, false);
  assert.equal(f.final.databaseAccessed, false);
  assert.equal(f.final.ownerEnrollment, "NOT_RUN");
});
test("unlisted private manager input refuses before source import or build", t => {
  const f = simulatedMac(t, { extraManagerFile: true });
  assert.equal(f.final.reason, "UNINVENTORIED_MANAGER_INPUT");
  assert.equal(f.events.length, 0);
  assert.equal(f.process.exitCode, 1);
});
test("failed synthetic target never runs owner audit or retries", t => {
  const f = simulatedMac(t, { buildFailed: true });
  assert.equal(f.final.status, "NATIVE_BUILD_FAILED");
  assert.equal(f.final.ownerCandidateAudit, "NOT_RUN");
  assert.deepEqual(f.final.failedTargets, ["synthetic"]);
  assert.ok(!f.events.some(e => e.step === "owner-candidate-audit"));
  assert.equal(f.process.exitCode, 1);
});
test("a successful compile cannot promote an invalid audit to READY", t => {
  const f = simulatedMac(t, { audit: { installationReady: true } });
  assert.equal(f.final.status, "NATIVE_OWNER_BUILD_STOPPED");
  assert.equal(f.final.reason, "OWNER_CANDIDATE_AUDIT_REFUSED");
  assert.equal(f.final.automaticRetry, false);
  assert.equal(f.process.exitCode, 1);
});
