"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { collect, command, render } = require("./mac-nucleus-build-failure-diagnostic.cjs");
function fixture(t, text = "src/components/NucleusCodecPanel.tsx(33,12): error TS2322: PRIVATE_CODE_MESSAGE\n" +
  "/outside/private-owner.ts(2,1): error TS2307: PRIVATE_MODULE_MESSAGE\n") {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-build-diag-")), uid = process.getuid() || 1000;
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const own = p => { if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid()); };
  own(home);
  const stageName = "GuardianPosseHub-isolated-build.Tkx53d", stage = path.join(home, stageName);
  fs.mkdirSync(stage); own(stage);
  function write(name, bytes) {
    const p = path.join(stage, name); fs.mkdirSync(path.dirname(p), { recursive: true });
    own(path.dirname(p)); fs.writeFileSync(p, bytes, { mode: 0o600 }); own(p);
  }
  const receipt = { schema: "gp.mac-hub.isolated-build.v1",
    sourceCommit: "3d05c99ab8bf6d422d91709f0564e5682f61d553", status: "NATIVE_BUILD_FAILED",
    productionReady: false, originalSourceReverification: "PASS",
    failure: "STOP: unexpected staged source mutation",
    steps: [{ id: "guardian-qs-typecheck", status: "FAILED", log: "logs/0-guardian-qs-typecheck.log" }] };
  write("build-receipt.json", JSON.stringify(receipt)); write("logs/0-guardian-qs-typecheck.log", text);
  return { home, stage, stageName, host: { platform: "darwin", arch: "arm64", uid }, write, receipt };
}
test("identifies compiler locations and a separate postbuild blocker without returning messages or private paths", t => {
  const f = fixture(t), result = collect(f), text = JSON.stringify(result);
  assert.equal(result.terminalFailureCategory, "POSTBUILD_SOURCE_MUTATION");
  assert.equal(result.originalSourceReverification, "PASS"); assert.equal(result.artifactInventoryRecorded, false);
  assert.deepEqual(result.typeScriptCodes, ["TS2307", "TS2322"]);
  assert.equal(result.sourceLocations[0].file, "src/components/NucleusCodecPanel.tsx");
  assert.equal(result.sourceLocations[1].file, "PATH_WITHHELD");
  for (const secret of ["PRIVATE_", "private-owner", f.home, "/outside"]) assert.ok(!text.includes(secret));
  assert.equal(result.sourceFilesRead, false); assert.equal(result.compilerInvoked, false);
  assert.equal(result.productionReady, false);
});
test("unknown terminal messages and compiler-free samples stay withheld", t => {
  const f = fixture(t, "PRIVATE_TERMINAL_TRACE\n"); f.receipt.failure = "PRIVATE_RECEIPT_TRACE";
  f.write("build-receipt.json", JSON.stringify(f.receipt));
  const r = collect(f); assert.equal(r.terminalFailureCategory, "UNCLASSIFIED_WITHHELD");
  assert.deepEqual(r.typeScriptCodes, []); assert.ok(!JSON.stringify(r).includes("PRIVATE_"));
});
test("large logs are bounded and return first/tail diagnostic codes with an explicit incomplete label", t => {
  const f = fixture(t, "src/first.ts(1,1): error TS2305: PRIVATE_FIRST\n" + "x".repeat(100000) +
    "\nsrc/last.ts(2,3): error TS7006: PRIVATE_LAST\n");
  const r = collect(f); assert.equal(r.sampleComplete, false); assert.equal(r.sampledLogBytes, 32768);
  assert.deepEqual(r.typeScriptCodes, ["TS2305", "TS7006"]);
  assert.ok(!JSON.stringify(r).includes("PRIVATE_"));
});
test("wrong source, step, host, root and oversized receipts stop", t => {
  for (const changes of [{ sourceCommit: "f".repeat(40) }, { productionReady: true }, { status: "READY" }]) {
    const f = fixture(t); Object.assign(f.receipt, changes); f.write("build-receipt.json", JSON.stringify(f.receipt));
    assert.throws(() => collect(f), /FAILED_BUILD_BINDING_MISMATCH/);
  }
  const f = fixture(t); f.receipt.steps[0].log = "../private.log";
  f.write("build-receipt.json", JSON.stringify(f.receipt)); assert.throws(() => collect(f), /FAILED_STEP_BINDING_MISMATCH/);
  for (const changes of [{ platform: "linux" }, { arch: "x64" }, { uid: 0 }]) {
    const g = fixture(t); Object.assign(g.host, changes);
    assert.throws(() => collect(g), /NATIVE_MAC_USER_REQUIRED/);
  }
  const g = fixture(t); g.write("build-receipt.json", "x".repeat(1024 * 1024 + 1));
  assert.throws(() => collect(g), /OVERSIZED_DIAGNOSTIC_INPUT/);
});
test("log symlinks and escaping log directories cannot read outside the stage", t => {
  for (const directory of [false, true]) {
    const f = fixture(t), log = path.join(f.stage, "logs/0-guardian-qs-typecheck.log");
    if (directory) {
      fs.rmSync(path.dirname(log), { recursive: true }); fs.symlinkSync(f.home, path.dirname(log));
      fs.writeFileSync(path.join(f.home, path.basename(log)), "PRIVATE_EXTERNAL_LOG");
    } else {
      fs.unlinkSync(log); fs.symlinkSync(path.join(f.home, "absent"), log);
    }
    assert.throws(() => collect(f));
  }
});
test("locations are deduplicated and capped, and traversal paths are withheld", t => {
  const f = fixture(t, "../src/secret.ts(2,1): error TS2307: PRIVATE\n" +
    Array.from({ length: 100 }, (_, i) => `src/file.ts(${i + 1},1): error TS2322: PRIVATE`).join("\n"));
  const r = collect(f); assert.equal(r.sourceLocations.length, 80);
  assert.equal(r.sourceLocations[0].file, "PATH_WITHHELD");
  assert.ok(!JSON.stringify(r).includes("secret.ts"));
});
test("delivered shell/JavaScript are valid and Linux execution stops before reading any stage", () => {
  const text = command(), js = text.slice(text.indexOf("\n") + 1, text.lastIndexOf("GP_NUCLEUS_BUILD_DIAGNOSTIC"));
  assert.doesNotThrow(() => new Function(js));
  assert.equal(spawnSync("/bin/bash", ["-n"], { input: text }).status, 0);
  if (process.platform !== "darwin") {
    const r = spawnSync(process.execPath, ["--input-type=commonjs"], { input: js, encoding: "utf8", timeout: 10000 });
    assert.equal(r.status, 1); assert.equal(JSON.parse(r.stdout).reason, "NATIVE_MAC_USER_REQUIRED");
  }
  assert.ok(render().includes("No rebuild")); assert.ok(render().includes("Tkx53d"));
});
