"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { collect, command, render } = require("./mac-nucleus-esbuild-diagnostic.cjs");
function fixture(t, log = 'ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL Command "esbuild" not found\nPRIVATE_MARKER never return this\n') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-esbuild-diag-")), uid = process.getuid() || 1000;
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const own = p => { if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid()); };
  own(home);
  const stageName = "GuardianPosseHub-isolated-build.U4NUA6", stage = path.join(home, stageName);
  function write(name, content) {
    const p = path.join(stage, name); fs.mkdirSync(path.dirname(p), { recursive: true });
    for (let d = path.dirname(p); d.startsWith(home) && d !== home; d = path.dirname(d)) own(d);
    fs.writeFileSync(p, content, { mode: 0o600 }); own(p); return p;
  }
  const receipt = { schema: "gp.mac-hub.isolated-build.v1", sourceCommit: "3babec0c8e062dffa38164b99454644c7d265a15",
    status: "NATIVE_BUILD_FAILED", productionReady: false, failure: "PRIVATE_RECEIPT_MARKER",
    steps: [{ id: "esbuild-toolcheck", status: "FAILED", log: "logs/2-esbuild-toolcheck.log" }] };
  write("build-receipt.json", JSON.stringify(receipt)); write("logs/2-esbuild-toolcheck.log", log);
  write("source/artifacts/api-server/package.json", JSON.stringify({ name: "@workspace/api-server", devDependencies: { esbuild: "^0.28.1" } }));
  write("source/artifacts/api-server/node_modules/esbuild/package.json", JSON.stringify({ name: "esbuild", version: "0.28.2" }));
  write("source/artifacts/api-server/node_modules/esbuild/bin/esbuild", "THIS IS NOT EXECUTABLE JS AND MUST NOT RUN");
  return { home, host: { platform: "darwin", arch: "arm64", uid }, stageName, stage, write, receipt };
}
test("classifies the failed log without returning private text or executing tool/package code", t => {
  const f = fixture(t), result = collect(f), output = JSON.stringify(result);
  assert.ok(result.failureSignatures.includes("CLI_COMMAND_NOT_FOUND"));
  assert.equal(result.esbuildPackage.version, "0.28.2");
  assert.equal(result.darwinArm64Package.status, "NOT_RESOLVED_INSIDE_FAILED_STAGE");
  assert.equal(result.binaryExecuted, false); assert.equal(result.packageManagerInvoked, false);
  assert.equal(result.productionReady, false); assert.ok(!output.includes("PRIVATE_")); assert.ok(!output.includes(f.home));
});
test("bounds first/tail sampling while preserving unclassified text privately", t => {
  const f = fixture(t, "PRIVATE_UNKNOWN_MESSAGE\n" + "x".repeat(100000));
  const result = collect(f);
  assert.equal(result.sampledLogBytes, 32768); assert.deepEqual(result.failureSignatures, ["UNCLASSIFIED_WITHHELD"]);
  assert.ok(!JSON.stringify(result).includes("PRIVATE_UNKNOWN_MESSAGE"));
});
test("recognizes the exact private Mac pnpm-option failure without returning its raw text", t => {
  const log = "\u2009ERROR\u2009 Unknown option: 'ignore-pnpmfile'\nDid you mean 'ignore-workspace'? Use \"--config.unknown=value\" to force an unknown option.\nFor help, run: pnpm help exec\n";
  const f = fixture(t, log), result = collect(f);
  assert.equal(result.logBytes, 166);
  assert.equal(result.sampledLogSha256, "e33915eef61d759d4e9bc750bcfffba09c93af317434ecf654a0556e8dbd6761");
  assert.ok(result.failureSignatures.includes("PNPM_OPTION_REJECTED"));
  assert.equal(result.rawLogReturned, false);
});
test("mismatched receipt, wrong host/root and external log links stop", t => {
  const f = fixture(t); f.receipt.sourceCommit = "f".repeat(40);
  f.write("build-receipt.json", JSON.stringify(f.receipt));
  assert.throws(() => collect(f), /FAILED_STEP_BINDING_MISMATCH/);
  for (const changed of [{ platform: "linux" }, { arch: "x64" }, { uid: 0 }]) {
    const g = fixture(t); Object.assign(g.host, changed);
    assert.throws(() => collect(g), /NATIVE_MAC_USER_REQUIRED/);
  }
  const g = fixture(t), log = path.join(g.stage, "logs/2-esbuild-toolcheck.log");
  fs.unlinkSync(log); fs.symlinkSync("/outside-private-log", log);
  assert.throws(() => collect(g), /UNSAFE_FAILED_LOG/);
});
test("package symlinks outside the failed stage are rejected and never exposed", t => {
  const f = fixture(t), p = path.join(f.stage, "source/artifacts/api-server/node_modules/esbuild/package.json");
  const outside = path.join(f.home, "outside-package.json"); fs.writeFileSync(outside, '{"name":"esbuild","version":"PRIVATE_VERSION"}');
  fs.unlinkSync(p); fs.symlinkSync(outside, p);
  const result = collect(f);
  assert.equal(result.esbuildPackage.status, "UNSAFE_OR_UNREADABLE");
  assert.ok(!JSON.stringify(result).includes("PRIVATE_VERSION"));
});
test("self-contained command is syntactically valid and clearly read-only", () => {
  const text = command(), js = text.slice(text.indexOf("\n") + 1, text.lastIndexOf("GP_ESBUILD_READ_ONLY"));
  assert.doesNotThrow(() => new Function(js)); assert.ok(render().includes("does not retry the build"));
});
