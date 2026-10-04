import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const { configurePower, powerArguments, hubPid, hubState, ownedAssertions, FLAGS } = require("./configure-mac-hub-power.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

function fixture(behavior = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-power-"));
  const uid = fs.statSync(home).uid;
  const agents = path.join(home, "Library/LaunchAgents");
  const root = path.join(home, "working-hub");
  fs.mkdirSync(agents, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true, mode: 0o700 });
  const startup = path.join(root, "scripts/offline/start.sh");
  fs.writeFileSync(startup, "fixture startup with port fix", { mode: 0o700 });
  const file = path.join(agents, "com.guardianposse.hub.plist");
  const config = { Label: "com.guardianposse.hub", RunAtLoad: true, KeepAlive: true,
    WorkingDirectory: root, ProgramArguments: ["/bin/bash", startup, "--no-open", "--keep-running-not-ready"],
    EnvironmentVariables: { PATH: "/existing/node", FIXTURE_SECRET: "NEVER_LOG_THIS" } };
  fs.writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
  const original = fs.readFileSync(file);
  let pid = 123, comm = "bash", groups = new Set([123]);
  let pendingShutdown = 0;
  const calls = [];
  const execute = (bin, args) => {
    calls.push({ bin, args });
    if (bin === "/usr/bin/git") return "a".repeat(40);
    if (bin === "/usr/bin/plutil") {
      const target = args.at(-1);
      if (args[0] === "-convert") {
        const obj = JSON.parse(fs.readFileSync(target));
        return JSON.stringify(Object.fromEntries(Object.entries(obj).reverse()));
      }
      if (args[0] === "-replace") {
        const obj = JSON.parse(fs.readFileSync(target));
        obj.ProgramArguments = JSON.parse(args[3]);
        if (behavior.corruptCandidate) obj.EnvironmentVariables.FIXTURE_SECRET = "CHANGED";
        fs.writeFileSync(target, JSON.stringify(obj));
      }
      return "";
    }
    if (bin === "/bin/launchctl") {
      if (args[0] === "list") {
        if (pendingShutdown > 0 && --pendingShutdown === 0) { pid = null; groups.clear(); }
        const row = pid ? `${pid}\t0\tcom.guardianposse.hub\n` :
          (behavior.idleRegistration && pendingShutdown > 0 ? "-\t0\tcom.guardianposse.hub\n" : "");
        return `PID\tStatus\tLabel\n${row}`;
      }
      if (args[0] === "print-disabled") return "disabled services = {\n}";
      if (args[0] === "bootout") {
        if (behavior.shutdownNeverFinishes) return "";
        if (behavior.delayedBootout) {
          pendingShutdown = 5;
          if (behavior.idleRegistration) pid = null;
          return "";
        }
        pid = null; if (!behavior.stuckGroup) groups.clear(); return "";
      }
      if (args[0] === "bootstrap") {
        const next = JSON.parse(fs.readFileSync(file));
        const wrapped = next.ProgramArguments[0] === "/usr/bin/caffeinate";
        if (wrapped && behavior.failBootstrap) throw new Error("fixture failure");
        pid = wrapped ? 456 : 789; comm = wrapped ? "caffeinate" : "bash";
        groups = new Set([pid]); return "";
      }
    }
    if (bin === "/bin/ps") {
      if (args[0] === "-axo") return ["0", "1", ...groups].join("\n");
      if (args.at(-1) === "pgid=") return args[1];
      if (args.at(-1) === "comm=") return comm;
      if (args.at(-1) === "uid=") return String(uid);
    }
    if (bin === "/usr/bin/pmset") {
      if (args.at(-1) === "batt") return `Now drawing from '${behavior.battery ? "Battery Power" : "AC Power"}'`;
      const owner = behavior.foreignAssertions ? 999 : pid;
      return `pid ${owner}(caffeinate): [0x1] PreventUserIdleSystemSleep named: "fixture"\npid ${owner}(caffeinate): [0x2] PreventSystemSleep named: "fixture"`;
    }
    throw new Error("Unexpected native command");
  };
  const options = { home, uid, platform: "darwin", arch: "arm64", execute,
    pause: () => {}, verifyTool: () => true,
    expectedSourceCommit: "a".repeat(40), expectedPlistSha256: sha(original),
    expectedStartupSha256: sha(fs.readFileSync(startup)), approveRestart: true, apply: true };
  return { home, file, startup, original, config, options, calls,
    close: () => fs.rmSync(home, { recursive: true, force: true }) };
}

test("policy preserves the exact legacy arguments and matches the shared installer fragment", () => {
  const start = "/own/hub/scripts/offline/start.sh";
  assert.deepEqual(powerArguments(["/bin/bash", start, "--no-open", "--keep-running-not-ready"], start),
    ["/usr/bin/caffeinate", "-is", "/bin/bash", start, "--no-open", "--keep-running-not-ready"]);
  assert.throws(() => powerArguments(["/bin/bash", start, "--arbitrary"], start));
  const xml = execFileSync("/bin/bash", ["-c",
    'source scripts/offline/lib/mac-hub-power-profile.sh; mac_hub_power_arguments 1'], { encoding: "utf8" });
  assert.ok(xml.includes(`<string>${FLAGS}</string>`));
  assert.ok(xml.includes("<string>/usr/bin/caffeinate</string>"));
});
test("PID and assertion parsers never adopt another job or another caffeinate", () => {
  assert.equal(hubPid("PID Status Label\n12 0 other.job"), null);
  assert.throws(() => hubPid("12 0 com.guardianposse.hub"));
  assert.deepEqual(hubState("PID Status Label\n- 0 com.guardianposse.hub"),
    { registered: true, pid: null });
  assert.deepEqual(ownedAssertions("pid 999(caffeinate): PreventSystemSleep", 12), { idle: false, system: false });
});
for (const idleRegistration of [false, true]) {
  test(`bounded shutdown waiting handles delayed ${idleRegistration ? "idle registration removal" : "running job removal"}`, () => {
    const f = fixture({ delayedBootout: true, idleRegistration });
    try {
      assert.equal(configurePower(f.options).status, "POWER_ASSERTIONS_OBSERVED");
    } finally { f.close(); }
  });
}
test("a pending shutdown cannot be reported as a restored running job", () => {
  const f = fixture({ shutdownNeverFinishes: true });
  try {
    const result = configurePower(f.options);
    assert.equal(result.reason, "OLD_JOB_STILL_PRESENT");
    assert.equal(result.rollback, "ORIGINAL_CONFIGURATION_RESTORED_JOB_UNVERIFIED");
    assert.deepEqual(fs.readFileSync(f.file), f.original);
    assert.ok(!f.calls.some(c => c.args[0] === "bootstrap"));
  } finally { f.close(); }
});
test("inspection is non-mutating and hides secret environment values", () => {
  const f = fixture();
  try {
    const result = configurePower({ ...f.options, apply: false });
    assert.equal(result.status, "READ_ONLY");
    assert.deepEqual(fs.readFileSync(f.file), f.original);
    assert.ok(!f.calls.some(c => ["bootout", "bootstrap"].includes(c.args[0])));
    assert.ok(!JSON.stringify(result).includes("NEVER_LOG_THIS"));
    assert.ok(!fs.existsSync(path.join(f.home, "Library/Application Support")));
  } finally { f.close(); }
});
test("exact target and restart approval are mandatory", () => {
  const f = fixture();
  try {
    assert.throws(() => configurePower({ ...f.options, approveRestart: false }), /EXACT_TARGET/);
    assert.throws(() => configurePower({ ...f.options, expectedStartupSha256: "wrong" }), /EXACT_TARGET/);
    assert.deepEqual(fs.readFileSync(f.file), f.original);
  } finally { f.close(); }
});
test("backed-up migration preserves all configuration and source bytes, and verifies owned assertions", () => {
  const f = fixture();
  try {
    const result = configurePower(f.options);
    assert.equal(result.status, "POWER_ASSERTIONS_OBSERVED");
    assert.equal(result.productionReady, false);
    assert.equal(result.hubHealth, "UNVERIFIED");
    const next = JSON.parse(fs.readFileSync(f.file));
    assert.deepEqual(next, { ...f.config, ProgramArguments: powerArguments(f.config.ProgramArguments, f.startup) });
    assert.equal(sha(fs.readFileSync(f.startup)), f.options.expectedStartupSha256);
    const backup = path.join(f.home, result.recoveryFolder, "hub.original.plist");
    assert.deepEqual(fs.readFileSync(backup), f.original);
    assert.equal(fs.statSync(backup).mode & 0o777, 0o600);
    assert.ok(!JSON.stringify(result).includes("NEVER_LOG_THIS"));
    const again = configurePower({ ...f.options, expectedPlistSha256: sha(fs.readFileSync(f.file)) });
    assert.equal(again.status, "ALREADY_CONFIGURED");
  } finally { f.close(); }
});
test("candidate drift fails before the installed configuration changes", () => {
  const f = fixture({ corruptCandidate: true });
  try {
    const result = configurePower(f.options);
    assert.equal(result.status, "FAILED");
    assert.equal(result.rollback, "NOT_NEEDED");
    assert.deepEqual(fs.readFileSync(f.file), f.original);
  } finally { f.close(); }
});
for (const [name, behavior] of [["bootstrap failure", { failBootstrap: true }],
  ["foreign power assertions", { foreignAssertions: true }]]) {
  test(`${name} restores the original job and configuration`, () => {
    const f = fixture(behavior);
    try {
      const result = configurePower(f.options);
      assert.equal(result.status, "FAILED");
      assert.equal(result.rollback, "ORIGINAL_CONFIGURATION_AND_JOB_RESTORED");
      assert.deepEqual(fs.readFileSync(f.file), f.original);
      assert.ok(!fs.existsSync(path.join(f.home, "Library/LaunchAgents/.gp-hub-power-update.lock")));
    } finally { f.close(); }
  });
}
test("a surviving old process group prevents starting a competing Hub", () => {
  const f = fixture({ stuckGroup: true });
  try {
    const result = configurePower(f.options);
    assert.equal(result.status, "FAILED");
    assert.equal(result.rollback, "MANUAL_RECOVERY_REQUIRED");
    assert.ok(!f.calls.some(c => c.args[0] === "bootstrap"));
  } finally { f.close(); }
});
test("battery-only mode and nonnative/root callers cannot mutate the Hub", () => {
  const f = fixture({ battery: true });
  try {
    assert.throws(() => configurePower(f.options), /AC_POWER_NOT_OBSERVED/);
    assert.throws(() => configurePower({ ...f.options, platform: "linux" }), /NATIVE/);
    assert.throws(() => configurePower({ ...f.options, uid: 0 }), /NO_SUDO/);
    assert.deepEqual(fs.readFileSync(f.file), f.original);
  } finally { f.close(); }
});
test("an occupied maintenance lock is not removed or replaced", () => {
  const f = fixture();
  try {
    const lock = path.join(f.home, "Library/LaunchAgents/.gp-hub-power-update.lock");
    fs.writeFileSync(lock, "other maintenance", { mode: 0o600 });
    assert.throws(() => configurePower(f.options), /MAINTENANCE_LOCK/);
    assert.equal(fs.readFileSync(lock, "utf8"), "other maintenance");
    assert.deepEqual(fs.readFileSync(f.file), f.original);
  } finally { f.close(); }
});
test("a symlinked service configuration is rejected", () => {
  const f = fixture();
  try {
    fs.renameSync(f.file, f.file + ".other");
    fs.symlinkSync(f.file + ".other", f.file);
    assert.throws(() => configurePower(f.options), /UNSAFE_OWNER/);
    assert.deepEqual(fs.readFileSync(f.file + ".other"), f.original);
  } finally { f.close(); }
});
test("installed wrapper settings without matching live effects never count as configured", () => {
  const f = fixture();
  try {
    fs.writeFileSync(f.file, JSON.stringify({ ...f.config,
      ProgramArguments: powerArguments(f.config.ProgramArguments, f.startup) }));
    assert.throws(() => configurePower({ ...f.options, expectedPlistSha256: sha(fs.readFileSync(f.file)) }),
      /EXISTING_JOB_EXECUTABLE/);
    assert.ok(!f.calls.some(c => c.args[0] === "bootout"));
  } finally { f.close(); }
});