"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { launch, selectNode } = require("./mac-restart-node-launcher.cjs");
const host = { platform: "darwin", arch: "arm64", uid: 501, node: 26 };
const options = { issuedAt: 100000, expiresAt: 200000, program: "synthetic reviewed controller" };
test("Terminal Node26 launches the verified retained service runtime once", () => {
  const calls = [];
  const report = { schema: "gp.mac.telemetry.controlled-restart.v1", status: "REFUSED_BEFORE_STOP", attemptRecordCreated: false };
  const result = launch(options, { host, clock: () => 100001,
    select: () => ({ node: "/synthetic-retained-node22", revalidate: () => calls.push("revalidate") }),
    spawn: (node, args, settings) => {
      calls.push(node);
      assert.deepEqual(args, ["--input-type=commonjs"]);
      assert.equal(settings.input, options.program);
      assert.equal(settings.env.NODE_OPTIONS, undefined);
      assert.equal(settings.env.NODE_PATH, undefined);
      return { status: 1, stdout: JSON.stringify(report), stderr: "never forwarded" };
    } });
  assert.deepEqual(calls, ["revalidate", "/synthetic-retained-node22"]);
  assert.deepEqual(result, { exitCode: 1, report });
});
test("host and authorization failures occur before runtime lookup", () => {
  for (const deps of [{ host: { ...host, platform: "linux" }, clock: () => 100001 },
    { host, clock: () => 300000 }]) {
    const result = launch(options, { ...deps, select: () => assert.fail("lookup after refusal") });
    assert.equal(result.report.status, "REFUSED_BEFORE_STOP");
    assert.equal(result.report.attemptRecordCreated, false);
    assert.equal(result.report.controllerLaunchRequested, false);
  }
});
test("runtime selection errors never launch the controller or print private error text", () => {
  const result = launch(options, { host, clock: () => 100001,
    select: () => { throw Error("/private/path/example"); }, spawn: () => assert.fail("unqualified launch") });
  assert.equal(result.report.status, "REFUSED_BEFORE_STOP");
  assert.ok(!JSON.stringify(result).includes("/private"));
});
test("timeout, signal, invalid child output or unexpected exit remains unknown with no retry", () => {
  for (const child of [{ error: Error("timeout") }, { signal: "SIGTERM" }, { status: 0, stdout: "bad output" }, { status: 2 }]) {
    let count = 0;
    const result = launch(options, { host, clock: () => 100001,
      select: () => ({ node: "/synthetic", revalidate() {} }), spawn: () => { count++; return child; } });
    assert.equal(result.report.status, "UNKNOWN_DO_NOT_RETRY");
    assert.equal(count, 1);
  }
});
test("retained executable selection accepts Node22+ and rejects older, changed or unsafe binaries", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "restart-selected-node-"));
  try {
    fs.mkdirSync(path.join(home, "Library/LaunchAgents"), { recursive: true, mode: 0o700 });
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    fs.writeFileSync(plist, "reviewed plist", { mode: 0o600 });
    const plistHash = crypto.createHash("sha256").update("reviewed plist").digest("hex");
    const node = path.join(home, "node22");
    fs.writeFileSync(node, "synthetic node", { mode: 0o700 });
    const uid = process.getuid();
    let major = 22;
    const run = (file, args) => {
      if (file === "/usr/bin/plutil") {
        assert.deepEqual(args, ["-extract", "ProgramArguments", "json", "-o", "-", plist]);
        return JSON.stringify([node, "reviewed wrapper"]);
      }
      assert.equal(file, node);
      return JSON.stringify({ nodeVersion: `${major}.1.0`, platform: "darwin", arch: "arm64", nonRoot: true });
    };
    const selected = selectNode({ home, uid, plistHash, run });
    assert.equal(selected.node, node);
    // Sparse fixture: exact field-observed size, without allocating/reading its contents.
    fs.truncateSync(node, 146898016);
    const fieldSized = selectNode({ home, uid, plistHash, run });
    assert.equal(fieldSized.node, node);
    fieldSized.revalidate();
    fs.truncateSync(node, 256 * 1024 * 1024 + 1);
    assert.throws(() => selectNode({ home, uid, plistHash, run }), /UNSAFE_SELECTED_RUNTIME_FILE/);
    fs.truncateSync(node, 146898016);
    // Other checks still apply to a field-sized executable.
    for (const supported of [22, 24, 26]) {
      major = supported;
      selectNode({ home, uid, plistHash, run }).revalidate();
    }
    for (const old of [20, 21]) {
      major = old;
      assert.throws(() => selectNode({ home, uid, plistHash, run }), /RETAINED_STARTUP_NODE22_OR_NEWER_REQUIRED/);
    }
    major = 22;
    fs.appendFileSync(node, "changed");
    assert.throws(() => fieldSized.revalidate(), /SELECTED_STARTUP_RUNTIME_CHANGED/);
    fs.chmodSync(node, 0o777);
    assert.throws(() => selectNode({ home, uid, plistHash, run }), /UNSAFE_SELECTED_RUNTIME_FILE/);
    fs.chmodSync(node, 0o700);
    fs.appendFileSync(plist, "changed");
    assert.throws(() => selectNode({ home, uid, plistHash, run }), /PINNED_STARTUP_CONFIGURATION_CHANGED/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
