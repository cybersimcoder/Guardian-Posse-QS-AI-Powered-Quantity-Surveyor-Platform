"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { configureStartup, parseDisabledFlags } = require("./configure-mac-hub-startup.cjs");
function fixture() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-startup-test-"));
  const agents = path.join(home, "Library/LaunchAgents");
  fs.mkdirSync(agents, { recursive: true, mode: 0o700 });
  const runtime = path.join(home, "GuardianPosseHub-fresh");
  fs.mkdirSync(runtime);
  const hub = path.join(agents, "com.guardianposse.hub.plist");
  const tray = path.join(agents, "com.guardianposse.tray.plist");
  fs.writeFileSync(hub, "fixed Hub fixture");
  fs.writeFileSync(tray, "fixed Electron fixture");
  const calls = [], flags = { hub: false, tray: false };
  const options = { platform: "darwin", home, uid: process.getuid(), apply: true, execute: (tool, args) => {
    calls.push([tool, ...args]);
    if (tool.endsWith("plutil")) return args[1] === "Label"
      ? args.at(-1).includes(".tray.") ? "com.guardianposse.tray" : "com.guardianposse.hub"
      : args[1] === "WorkingDirectory" ? runtime : "true";
    if (args[0] === "print-disabled") return `"com.guardianposse.hub" => ${flags.hub}\n"com.guardianposse.tray" => ${flags.tray}`;
    flags[args[1].endsWith(".tray") ? "tray" : "hub"] = args[0] === "disable";
    return "";
  } };
  return { home, hub, tray, runtime, options, calls, flags, cleanup: () => fs.rmSync(home, { recursive: true, force: true }) };
}
test("read-only status does not change files or service policy", () => {
  const f = fixture();
  try {
    const result = configureStartup({ ...f.options, apply: false });
    assert.equal(result.mode, "READ_ONLY");
    assert.ok(fs.existsSync(f.tray));
    assert.ok(!f.calls.some(call => ["enable", "disable", "bootout", "bootstrap"].includes(call[1])));
  } finally { f.cleanup(); }
});
test("manual Electron changes next-login policy only and retains exact private recovery", () => {
  const f = fixture();
  try {
    const result = configureStartup(f.options);
    assert.equal(result.mode, "CONFIGURED_FOR_NEXT_LOGIN");
    assert.equal(fs.readFileSync(f.hub, "utf8"), "fixed Hub fixture");
    assert.equal(fs.existsSync(f.tray), false);
    assert.equal(fs.readFileSync(path.join(result.recovery, "tray.plist"), "utf8"), "fixed Electron fixture");
    assert.equal(fs.statSync(result.recovery).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(result.recovery, "tray.plist")).mode & 0o777, 0o600);
    assert.equal(f.flags.tray, true); assert.equal(f.flags.hub, false);
    assert.ok(!f.calls.some(call => ["bootout", "bootstrap", "kickstart", "kill"].includes(call[1])));
  } finally { f.cleanup(); }
});
test("a failed enable restores flags and retains the original Electron configuration", () => {
  const f = fixture(); const original = f.options.execute; let failed = false;
  f.options.execute = (tool, args) => {
    if (args[0] === "enable" && args[1].endsWith(".hub") && !failed) { failed = true; throw new Error("fixture failure"); }
    return original(tool, args);
  };
  try {
    assert.throws(() => configureStartup(f.options), /failed at enable_hub; recovery verified/);
    assert.equal(fs.readFileSync(f.tray, "utf8"), "fixed Electron fixture");
    assert.equal(f.flags.tray, false);
  } finally { f.cleanup(); }
});
test("protected runtime fails before changing policy", () => {
  const f = fixture(); const original = f.options.execute;
  const downloads = path.join(f.home, "Downloads"); fs.mkdirSync(downloads);
  f.options.execute = (tool, args) => args[1] === "WorkingDirectory" ? downloads : original(tool, args);
  try {
    assert.throws(() => configureStartup(f.options), /protected folder/);
    assert.ok(!f.calls.some(call => ["enable", "disable"].includes(call[1])));
  } finally { f.cleanup(); }
});
test("foreign tray configuration and symlinked service files are not removed", () => {
  const f = fixture(); const original = f.options.execute;
  try {
    f.options.execute = (tool, args) => args[1] === "Label" && args.at(-1) === f.tray
      ? "another.service" : original(tool, args);
    assert.throws(() => configureStartup(f.options), /Unexpected tray/);
    f.options.execute = original;
    fs.unlinkSync(f.tray); fs.symlinkSync(f.hub, f.tray);
    assert.throws(() => configureStartup(f.options), /owner-controlled/);
    assert.equal(fs.readFileSync(f.hub, "utf8"), "fixed Hub fixture");
    assert.ok(!f.calls.some(call => ["enable", "disable"].includes(call[1])));
  } finally { f.cleanup(); }
});
test("unverified launchctl postconditions cause rollback, never apparent success", () => {
  const f = fixture(); const original = f.options.execute; let reads = 0;
  f.options.execute = (tool, args) => args[0] === "print-disabled" && ++reads > 1
    ? '"com.guardianposse.tray" => false' : original(tool, args);
  try {
    assert.throws(() => configureStartup(f.options), /Startup policy failed/);
    assert.ok(fs.existsSync(f.tray));
    assert.equal(f.flags.tray, false);
  } finally { f.cleanup(); }
});
test("cloud invocation cannot mutate a Mac policy", () => {
  assert.throws(() => configureStartup({ platform: "linux", apply: true }), /native Mac/);
});
test("native word-format and legacy boolean-format flags have identical meanings", () => {
  for (const [enabled, disabled] of [["enabled", "disabled"], ["false", "true"]]) {
    assert.deepEqual(parseDisabledFlags(`disabled services = {
      "com.guardianposse.hub" => ${enabled}
      "com.guardianposse.tray" => ${disabled}
      "com.example.unrelated" => ${disabled}
    }`), { hubDisabled: false, trayDisabled: true });
  }
  assert.deepEqual(parseDisabledFlags("disabled services = {\n}"), { hubDisabled: false, trayDisabled: false });
});
test("word-format apply verifies real policy and removes only the backed-up tray", () => {
  const f = fixture(); const original = f.options.execute;
  f.options.execute = (tool, args) => {
    const output = original(tool, args);
    return args[0] === "print-disabled"
      ? `disabled services = {\n${output.replaceAll("=> true", "=> disabled").replaceAll("=> false", "=> enabled")}\n}`
      : output;
  };
  try {
    assert.equal(configureStartup(f.options).mode, "CONFIGURED_FOR_NEXT_LOGIN");
    assert.equal(f.flags.tray, true); assert.equal(f.flags.hub, false);
    assert.equal(fs.existsSync(f.tray), false);
    assert.equal(fs.readFileSync(f.hub, "utf8"), "fixed Hub fixture");
  } finally { f.cleanup(); }
});
test("unknown, incomplete, duplicate and empty policy output fail before mutation", () => {
  for (const output of ["", "permission denied", '"com.guardianposse.tray" => disabled',
    'disabled services = {\n"com.guardianposse.tray" => maybe\n}',
    'disabled services = {\n"com.guardianposse.tray" => enabled\n"com.guardianposse.tray" => disabled\n}']) {
    const f = fixture(); const original = f.options.execute;
    f.options.execute = (tool, args) => args[0] === "print-disabled" ? output : original(tool, args);
    try {
      assert.throws(() => configureStartup(f.options), /launchctl policy output/);
      assert.ok(!f.calls.some(call => ["enable", "disable"].includes(call[1])));
      assert.ok(fs.existsSync(f.tray));
    } finally { f.cleanup(); }
  }
});
test("rollback command success with unverifiable flags is never reported as verified recovery", () => {
  const f = fixture(); const original = f.options.execute; let reads = 0;
  f.options.execute = (tool, args) => args[0] === "print-disabled" && ++reads > 1
    ? "unknown native output" : original(tool, args);
  try {
    assert.throws(() => configureStartup(f.options), /failed at verify_login_flags; recovery requires operator review/);
    assert.ok(fs.existsSync(f.tray));
    assert.equal(f.flags.tray, false);
    const recovery = fs.readdirSync(path.join(f.home, "Library/Application Support/Guardian Posse"))[0];
    const record = JSON.parse(fs.readFileSync(path.join(f.home, "Library/Application Support/Guardian Posse", recovery, "policy.json"), "utf8"));
    assert.equal(record.failureStage, "verify_login_flags");
    assert.equal(record.applied, false); assert.equal(record.recoveryVerified, false);
  } finally { f.cleanup(); }
});
test("verified recovery restores previously disabled overrides rather than blindly enabling jobs", () => {
  const f = fixture(); const original = f.options.execute; let failed = false;
  f.flags.hub = true; f.flags.tray = true;
  f.options.execute = (tool, args) => {
    if (args[0] === "enable" && args[1].endsWith(".hub") && !failed) {
      failed = true; throw new Error("fixture failure");
    }
    return original(tool, args);
  };
  try {
    assert.throws(() => configureStartup(f.options), /recovery verified/);
    assert.deepEqual(f.flags, { hub: true, tray: true });
    assert.ok(fs.existsSync(f.tray));
  } finally { f.cleanup(); }
});
test("a concurrently changed Hub plist is preserved and recovery requires review", () => {
  const f = fixture(); const original = f.options.execute; let reads = 0;
  f.options.execute = (tool, args) => {
    if (args[0] === "print-disabled" && ++reads === 2) fs.writeFileSync(f.hub, "concurrent owner change");
    return original(tool, args);
  };
  try {
    assert.throws(() => configureStartup(f.options), /failed at verify_hub_configuration; recovery requires operator review/);
    assert.equal(fs.readFileSync(f.hub, "utf8"), "concurrent owner change");
    assert.ok(fs.existsSync(f.tray));
  } finally { f.cleanup(); }
});