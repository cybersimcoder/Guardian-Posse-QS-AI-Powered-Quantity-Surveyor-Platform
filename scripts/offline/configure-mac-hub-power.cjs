#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");
const HUB = "com.guardianposse.hub";
const CAFFEINATE = "/usr/bin/caffeinate";
const FLAGS = "-is";
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw new Error(code); };

function powerArguments(args, startup) {
  if (!Array.isArray(args) || args.some(a => typeof a !== "string")) fail("INVALID_ARGUMENTS");
  const original = ["/bin/bash", startup, "--no-open", "--keep-running-not-ready"];
  if (JSON.stringify(args) === JSON.stringify(original)) return [CAFFEINATE, FLAGS, ...original];
  if (JSON.stringify(args) === JSON.stringify([CAFFEINATE, FLAGS, ...original])) return args;
  fail("UNSUPPORTED_LAUNCH_CHAIN");
}

function hubState(listing) {
  const rows = String(listing).trim().split(/\r?\n/);
  if (!/^PID\s+Status\s+Label$/.test(rows.shift()?.trim() || "")) fail("JOB_LIST_UNVERIFIED");
  const matches = rows.map(line => line.trim().split(/\s+/)).filter(row => row[2] === HUB);
  if (matches.length > 1) fail("DUPLICATE_JOB");
  if (!matches.length) return { registered: false, pid: null };
  if (matches[0][0] === "-") return { registered: true, pid: null };
  if (!/^[1-9]\d*$/.test(matches[0][0])) fail("JOB_PID_UNVERIFIED");
  return { registered: true, pid: Number(matches[0][0]) };
}

function hubPid(listing) { return hubState(listing).pid; }

function ownedAssertions(text, pid) {
  const own = String(text).split(/\r?\n/).filter(line =>
    new RegExp(`^\\s*pid\\s+${pid}\\(caffeinate\\):`).test(line));
  return {
    idle: own.some(line => /\bPreventUserIdleSystemSleep\b/.test(line)),
    system: own.some(line => /\bPreventSystemSleep\b/.test(line)),
  };
}

/** A local owner-approved migration of one existing job, never an installer. */
function configurePower(options = {}) {
  if ((options.platform || process.platform) !== "darwin" ||
      (options.arch || process.arch) !== "arm64") fail("NATIVE_APPLE_SILICON_REQUIRED");
  const uid = options.uid === undefined ? process.getuid() : options.uid;
  if (!Number.isInteger(uid) || uid <= 0) fail("SIGNED_IN_USER_REQUIRED_NO_SUDO");
  const home = fs.realpathSync(options.home || os.homedir());
  const execute = options.execute || execFileSync;
  const pause = options.pause || (() => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250));
  const tool = (bin, args) => String(execute(bin, args, {
    encoding: "utf8", timeout: 30000, maxBuffer: 262144,
    stdio: ["ignore", "pipe", "pipe"],
  })).trim();
  const agents = path.join(home, "Library/LaunchAgents");
  const file = path.join(agents, `${HUB}.plist`);
  const lock = path.join(agents, ".gp-hub-power-update.lock");
  const domain = `gui/${uid}`;
  const service = `${domain}/${HUB}`;
  const owned = (target, directory = false) => {
    const s = fs.lstatSync(target);
    if (s.uid !== uid || s.isSymbolicLink() || (s.mode & 0o022) ||
        (directory ? !s.isDirectory() : !s.isFile()) ||
        (!directory && s.size > 65536)) fail("UNSAFE_OWNER_OR_PATH");
    return s;
  };
  owned(home, true);
  owned(path.join(home, "Library"), true);
  owned(agents, true);
  const stat = owned(file);
  const original = fs.readFileSync(file);
  const beforeHash = sha(original);
  const originalConfig = JSON.parse(tool("/usr/bin/plutil", ["-convert", "json", "-o", "-", file]));
  if (originalConfig.Label !== HUB || originalConfig.RunAtLoad !== true ||
      originalConfig.KeepAlive !== true || originalConfig.AbandonProcessGroup === true)
    fail("UNSUPPORTED_EXISTING_JOB");
  const root = fs.realpathSync(originalConfig.WorkingDirectory);
  owned(root, true);
  const startup = path.join(root, "scripts/offline/start.sh");
  const startupStat = fs.lstatSync(startup);
  if (!startupStat.isFile() || startupStat.isSymbolicLink() || startupStat.uid !== uid ||
      (startupStat.mode & 0o022) || fs.realpathSync(startup) !== startup || startupStat.size > 1048576)
    fail("STARTUP_BINDING_UNVERIFIED");
  const startupHash = sha(fs.readFileSync(startup));
  const targetArgs = powerArguments(originalConfig.ProgramArguments, startup);
  const gitEnv = { ...process.env };
  for (const key of Object.keys(gitEnv)) if (key.startsWith("GIT_")) delete gitEnv[key];
  Object.assign(gitEnv, { GIT_NO_REPLACE_OBJECTS: "1", GIT_OPTIONAL_LOCKS: "0",
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1" });
  const commit = String(execute("/usr/bin/git", ["-C", root, "rev-parse", "--verify", "HEAD"],
    { env: gitEnv, encoding: "utf8", timeout: 5000, maxBuffer: 1024,
      stdio: ["ignore", "pipe", "pipe"] })).trim();
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) fail("SOURCE_COMMIT_UNVERIFIED");
  const state = () => hubState(tool("/bin/launchctl", ["list"]));
  const waitJobAbsent = () => {
    for (let i = 0; i < 120; i++) {
      if (!state().registered) return;
      pause();
    }
    fail("OLD_JOB_STILL_PRESENT");
  };
  const oldPid = state().pid;
  if (!oldPid) fail("EXISTING_JOB_NOT_RUNNING");
  if (path.basename(tool("/bin/ps", ["-p", String(oldPid), "-o", "comm="])) !==
      path.basename(originalConfig.ProgramArguments[0]) ||
      tool("/bin/ps", ["-p", String(oldPid), "-o", "uid="]) !== String(uid))
    fail("EXISTING_JOB_EXECUTABLE_OR_OWNER_UNVERIFIED");
  if (tool("/bin/ps", ["-p", String(oldPid), "-o", "pgid="]) !== String(oldPid))
    fail("EXISTING_PROCESS_GROUP_UNVERIFIED");
  const groupPresent = pid => {
    const ids = tool("/bin/ps", ["-axo", "pgid="]).split(/\s+/).filter(Boolean);
    if (ids.some(id => !/^(?:0|[1-9]\d*)$/.test(id))) fail("PROCESS_GROUP_LIST_UNVERIFIED");
    return ids.includes(String(pid));
  };
  const waitGroupExit = pid => {
    for (let i = 0; i < 20; i++) {
      if (!groupPresent(pid)) return;
      pause();
    }
    fail("OLD_PROCESS_GROUP_STILL_PRESENT");
  };
  const disabled = tool("/bin/launchctl", ["print-disabled", domain]);
  const override = disabled.match(/"com\.guardianposse\.hub"\s*=>\s*(true|false|enabled|disabled)\b/);
  if (!/^disabled services\s*=\s*\{[\s\S]*\}\s*$/.test(disabled) ||
      (disabled.includes(`"${HUB}"`) && (!override || ["true", "disabled"].includes(override[1]))))
    fail("LOGIN_JOB_POLICY_UNVERIFIED");
  const observation = {
    schema: "gp.mac-hub.power-change-observation.v1", label: HUB,
    sourceCommit: commit, startupSha256: startupHash, plistSha256: beforeHash,
    scope: "existing-user-job-only", restart: "NOT_REQUESTED",
    hubHealth: "UNVERIFIED", productionReady: false, signature: "NOT_PROVIDED",
    capturedAt: new Date().toISOString(),
  };
  if (!options.apply) return { ...observation, status: "READ_ONLY" };
  if (!options.approveRestart || options.expectedPlistSha256 !== beforeHash ||
      options.expectedStartupSha256 !== startupHash || options.expectedSourceCommit !== commit)
    fail("EXACT_TARGET_APPROVAL_REQUIRED");
  if (options.verifyTool) {
    if (!options.verifyTool(CAFFEINATE)) fail("CAFFEINATE_UNAVAILABLE");
  } else fs.accessSync(CAFFEINATE, fs.constants.X_OK);
  if (!/Now drawing from 'AC Power'/.test(tool("/usr/bin/pmset", ["-g", "batt"])))
    fail("AC_POWER_NOT_OBSERVED");
  if (JSON.stringify(targetArgs) === JSON.stringify(originalConfig.ProgramArguments)) {
    const assertions = ownedAssertions(tool("/usr/bin/pmset", ["-g", "assertions"]), oldPid);
    if (path.basename(tool("/bin/ps", ["-p", String(oldPid), "-o", "comm="])) !== "caffeinate" ||
        tool("/bin/ps", ["-p", String(oldPid), "-o", "uid="]) !== String(uid) ||
        !assertions.idle || !assertions.system) fail("EXISTING_WRAPPER_EFFECT_UNVERIFIED");
    return { ...observation, status: "ALREADY_CONFIGURED", restart: "NOT_PERFORMED", powerAssertions: assertions };
  }
  let fd;
  try { fd = fs.openSync(lock, "wx", 0o600); } catch { fail("MAINTENANCE_LOCK_PRESENT"); }
  const lockStat = fs.fstatSync(fd);
  fs.closeSync(fd);
  let recovery, staged, candidateHash, changed = false, shutdownAttempted = false;
  const atomicOriginal = () => {
    const tmp = path.join(agents, `.gp-hub-power-restore-${process.pid}.tmp`);
    fs.writeFileSync(tmp, original, { mode: stat.mode & 0o777, flag: "wx" });
    fs.renameSync(tmp, file);
  };
  try {
    const support = path.join(home, "Library/Application Support");
    const base = path.join(support, "Guardian Posse");
    for (const dir of [support, base]) {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
      owned(dir, true);
    }
    recovery = fs.mkdtempSync(path.join(base, "hub-power-recovery-"));
    fs.chmodSync(recovery, 0o700);
    fs.writeFileSync(path.join(recovery, "hub.original.plist"), original, { mode: 0o600, flag: "wx" });
    if (sha(fs.readFileSync(path.join(recovery, "hub.original.plist"))) !== beforeHash)
      fail("BACKUP_VERIFICATION_FAILED");
    const record = { ...observation, status: "PREPARED", candidatePlistSha256: null };
    const save = () => fs.writeFileSync(path.join(recovery, "change.json"),
      JSON.stringify(record, null, 2), { mode: 0o600 });
    staged = path.join(recovery, "hub.candidate.plist");
    fs.writeFileSync(staged, original, { mode: 0o600, flag: "wx" });
    tool("/usr/bin/plutil", ["-replace", "ProgramArguments", "-json", JSON.stringify(targetArgs), staged]);
    tool("/usr/bin/plutil", ["-lint", staged]);
    const candidate = JSON.parse(tool("/usr/bin/plutil", ["-convert", "json", "-o", "-", staged]));
    const expected = { ...originalConfig, ProgramArguments: targetArgs };
    if (!isDeepStrictEqual(candidate, expected)) fail("UNEXPECTED_CONFIGURATION_CHANGE");
    candidateHash = sha(fs.readFileSync(staged));
    record.candidatePlistSha256 = candidateHash;
    save();
    // Snapshot/CAS guards; operator must not run another installer concurrently.
    if (sha(fs.readFileSync(file)) !== beforeHash || sha(fs.readFileSync(startup)) !== startupHash ||
        state().pid !== oldPid) fail("TARGET_CHANGED_BEFORE_APPLY");
    const replacement = path.join(agents, `.gp-hub-power-${process.pid}.tmp`);
    fs.writeFileSync(replacement, fs.readFileSync(staged), { mode: stat.mode & 0o777, flag: "wx" });
    fs.renameSync(replacement, file);
    changed = true;
    record.status = "CONFIGURATION_WRITTEN";
    save();
    shutdownAttempted = true;
    tool("/bin/launchctl", ["bootout", service]);
    waitJobAbsent();
    waitGroupExit(oldPid);
    tool("/bin/launchctl", ["bootstrap", domain, file]);
    let pid = null, assertions = { idle: false, system: false };
    for (let i = 0; i < 40; i++) {
      pid = state().pid;
      if (pid) {
        const comm = tool("/bin/ps", ["-p", String(pid), "-o", "comm="]);
        const owner = tool("/bin/ps", ["-p", String(pid), "-o", "uid="]);
        if (path.basename(comm) === "caffeinate" && owner === String(uid)) {
          assertions = ownedAssertions(tool("/usr/bin/pmset", ["-g", "assertions"]), pid);
          if (assertions.idle && assertions.system) break;
        }
      }
      pause();
    }
    if (!pid || !assertions.idle || !assertions.system) fail("OWNED_POWER_ASSERTIONS_UNVERIFIED");
    if (sha(fs.readFileSync(file)) !== candidateHash || sha(fs.readFileSync(startup)) !== startupHash ||
        state().pid !== pid)
      fail("TARGET_CHANGED_AFTER_RESTART");
    record.status = "POWER_ASSERTIONS_OBSERVED";
    save();
    return { ...observation, status: record.status, restart: "NEW_JOB_PROCESS_OBSERVED",
      powerAssertions: assertions, plistSha256: candidateHash,
      recoveryFolder: path.relative(home, recovery), hubHealth: "UNVERIFIED",
      capturedAt: new Date().toISOString() };
  } catch (error) {
    let rollback = changed ? "MANUAL_RECOVERY_REQUIRED" : "NOT_NEEDED";
    let recoverable = false;
    try {
      recoverable = changed && sha(fs.readFileSync(file)) === candidateHash &&
        sha(fs.readFileSync(startup)) === startupHash;
    } catch { /* Never overwrite missing or concurrently changed files. */ }
    if (recoverable) {
      try {
        const activePid = state().pid;
        if (activePid === oldPid) {
          // A failure before bootout must not stop the still-working original.
          atomicOriginal();
          // A queued bootout may still finish after this snapshot. Restoring
          // the disk plist cannot cancel it or prove the original job survived.
          rollback = shutdownAttempted
            ? "ORIGINAL_CONFIGURATION_RESTORED_JOB_UNVERIFIED"
            : "ORIGINAL_CONFIGURATION_AND_JOB_RESTORED";
        } else {
          if (activePid !== null) {
            tool("/bin/launchctl", ["bootout", service]);
            waitGroupExit(activePid);
          }
          waitJobAbsent();
          waitGroupExit(oldPid);
          atomicOriginal();
          tool("/bin/launchctl", ["bootstrap", domain, file]);
          rollback = "ORIGINAL_CONFIGURATION_RESTORED_JOB_UNVERIFIED";
          for (let i = 0; i < 40; i++) {
            const restoredPid = state().pid;
            if (restoredPid &&
                path.basename(tool("/bin/ps", ["-p", String(restoredPid), "-o", "comm="])) ===
                  path.basename(originalConfig.ProgramArguments[0]) &&
                tool("/bin/ps", ["-p", String(restoredPid), "-o", "uid="]) === String(uid)) {
              rollback = "ORIGINAL_CONFIGURATION_AND_JOB_RESTORED";
              break;
            }
            pause();
          }
        }
      } catch { /* Keep recovery copies; never force another configuration. */ }
    }
    const result = { ...observation, status: "FAILED",
      reason: /^[A-Z_]+$/.test(error.message) ? error.message : "NATIVE_OPERATION_FAILED",
      restart: changed ? "CHANGE_ATTEMPTED" : "NOT_PERFORMED",
      rollback, recoveryFolder: recovery ? path.relative(home, recovery) : null };
    if (recovery) {
      try {
        fs.writeFileSync(path.join(recovery, "failure.json"), JSON.stringify(result, null, 2),
          { mode: 0o600, flag: "wx" });
      } catch { result.failureRecord = "NOT_RETAINED"; }
    }
    return result;
  } finally {
    if (fs.existsSync(lock)) {
      const currentLock = fs.lstatSync(lock);
      if (currentLock.ino === lockStat.ino && currentLock.dev === lockStat.dev)
        fs.unlinkSync(lock);
    }
  }
}

module.exports = { configurePower, powerArguments, hubPid, hubState, ownedAssertions, CAFFEINATE, FLAGS };
if (require.main === module) {
  try {
    const options = {};
    const names = { "--expected-plist-sha256": "expectedPlistSha256",
      "--expected-startup-sha256": "expectedStartupSha256", "--expected-source-commit": "expectedSourceCommit" };
    for (let i = 2; i < process.argv.length; i++) {
      const flag = process.argv[i];
      if (flag === "--apply" || flag === "--approve-hub-restart") {
        const key = flag === "--apply" ? "apply" : "approveRestart";
        if (options[key]) fail("INVALID_ARGUMENTS");
        options[key] = true;
      } else {
        const key = names[flag], value = process.argv[++i];
        if (!key || !value || options[key]) fail("INVALID_ARGUMENTS");
        options[key] = value;
      }
    }
    const result = configurePower(options);
    console.log(JSON.stringify(result, null, 2));
    if (result.status === "FAILED") process.exitCode = 1;
  } catch (error) {
    console.error(/^[A-Z_]+$/.test(error.message) ? error.message : "POWER_UPDATE_STOPPED");
    process.exitCode = 1;
  }
}