"use strict";
// One operator-authorized native attempt. Never invoked by importing this module.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { pathToFileURL } = require("node:url");
const baseline = require("./mac-telemetry-reboot-baseline.cjs");
const postedit = require("./mac-telemetry-postedit-readonly.cjs");
const { plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const fail = code => { throw Object.assign(Error(code), { code }); };
const run = (file, args, env) => cp.execFileSync(file, args, {
  encoding: "utf8", timeout: 10000, maxBuffer: 2 * 1024 * 1024,
  stdio: ["ignore", "pipe", "pipe"], ...(env ? { env } : {}),
});
const LABEL = "com.guardianposse.hub";

function disabledPolicy(text) {
  const lines = text.trim().split(/\r?\n/).map(x => x.trim());
  if (lines.shift() !== "disabled services = {" || lines.pop() !== "}") fail("DISABLED_POLICY_UNRECOGNIZED");
  const entries = new Map();
  for (const line of lines.filter(Boolean)) {
    const match = line.match(/^"([^"\r\n]+)"\s*=>\s*(true|false|enabled|disabled)$/);
    if (!match || entries.has(match[1])) fail("DISABLED_POLICY_UNRECOGNIZED");
    entries.set(match[1], ["true", "disabled"].includes(match[2]));
  }
  if (entries.get(LABEL) === true) fail("HUB_DISABLED_REFUSED");
  return entries.has(LABEL) ? "EXPLICITLY_ENABLED" : "NO_DISABLED_OVERRIDE";
}

function safeFile(file, uid, expectedHash) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== uid || st.nlink !== 1 ||
      (st.mode & 0o7022) || st.size > 2 * 1024 * 1024) fail("UNSAFE_RESTART_FILE");
  const bytes = fs.readFileSync(file);
  const after = fs.lstatSync(file);
  if (["dev", "ino", "size", "mtimeMs", "ctimeMs", "mode"].some(k => st[k] !== after[k]) ||
      (expectedHash && hash(bytes) !== expectedHash)) fail("RESTART_SOURCE_CHANGED");
  return { sha256: hash(bytes), metadata: [st.dev, st.ino, st.uid, st.mode, st.mtimeMs, st.ctimeMs] };
}

function startupPolicy({ root, home, uid, wrapperHash, command = run }) {
  const plist = path.join(home, "Library/LaunchAgents", LABEL + ".plist");
  const data = JSON.parse(command("/usr/bin/plutil", ["-convert", "json", "-o", "-", plist]));
  const args = data.ProgramArguments;
  const logDirs = [path.join(home, "Library/Logs/Guardian Posse"), path.join(root, ".nucleus/logs")];
  if (data.Label !== LABEL || data.WorkingDirectory !== root || data.RunAtLoad !== true ||
      data.KeepAlive !== true || data.Disabled === true || !Array.isArray(args) ||
      !args.every(x => typeof x === "string") || args[1] !== path.join(root, "scripts/offline/log-stream.mjs") ||
      !logDirs.some(dir => args[2] === path.join(dir, "launchd-hub.log")) || args[3] !== "--")
    fail("STARTUP_POLICY_UNREVIEWED");
  const tail = args.slice(4);
  const plain = ["/bin/bash", path.join(root, "scripts/offline/start.sh"), "--no-open", "--keep-running-not-ready"];
  const allowed = [plain, ["/usr/bin/caffeinate", "-is", ...plain], ["/usr/bin/caffeinate", "-dims", ...plain]];
  if (!allowed.some(value => JSON.stringify(tail) === JSON.stringify(value)))
    fail("STARTUP_ARGUMENTS_UNREVIEWED");
  if (data.ExitTimeOut !== undefined && (!Number.isInteger(data.ExitTimeOut) || data.ExitTimeOut < 30 || data.ExitTimeOut > 120))
    fail("SHUTDOWN_TIMEOUT_UNREVIEWED");
  const env = data.EnvironmentVariables;
  if (!env || env.HOME !== home || typeof env.PATH !== "string" || !env.PATH ||
      env.PATH.split(":").some(p => !path.isAbsolute(p) || p === "/" || p === ".")) fail("STARTUP_TOOLCHAIN_UNREVIEWED");
  if (Object.keys(env).some(key => !["PATH", "HOME", "GP_LOG_DIR"].includes(key))) fail("STARTUP_ENVIRONMENT_UNREVIEWED");
  if (env.GP_LOG_DIR !== undefined && (!logDirs.includes(env.GP_LOG_DIR) ||
      args[2] !== path.join(env.GP_LOG_DIR, "launchd-hub.log"))) fail("STARTUP_LOG_PATH_UNREVIEWED");
  // ProgramArguments[0] is an explicit Node path, never resolved by a shell.
  if (!path.isAbsolute(args[0])) fail("NODE_PATH_UNREVIEWED");
  const node = fs.realpathSync(args[0]), nodeStat = fs.statSync(node);
  if (!nodeStat.isFile() || ![0, uid].includes(nodeStat.uid) || (nodeStat.mode & 0o022)) fail("UNSAFE_SELECTED_NODE");
  fs.accessSync(node, fs.constants.X_OK);
  const lookup = name => {
    for (const folder of env.PATH.split(":")) {
      const file = path.join(folder, name);
      try { fs.accessSync(file, fs.constants.X_OK); return fs.realpathSync(file); }
      catch (error) { if (!["ENOENT", "EACCES"].includes(error.code)) throw error; }
    }
    fail("SELECTED_TOOL_MISSING");
  };
  if (lookup("node") !== node) fail("NODE_PATH_AND_STARTUP_PATH_DIFFER");
  const pnpm = lookup("pnpm"), pnpmStat = fs.statSync(pnpm);
  if (!pnpmStat.isFile() || ![0, uid].includes(pnpmStat.uid) || (pnpmStat.mode & 0o022)) fail("UNSAFE_SELECTED_PNPM");
  const minimalEnv = { HOME: home, PATH: env.PATH };
  const version = JSON.parse(command(node, ["-e", "console.log(JSON.stringify({major:Number(process.versions.node.split('.')[0]),arch:process.arch}))"], minimalEnv));
  if (!Number.isSafeInteger(version.major) || version.major < 22 || version.arch !== "arm64")
    fail("SELECTED_NODE22_OR_NEWER_ARM64_REQUIRED");
  const wrapper = safeFile(args[1], uid, wrapperHash);
  command("/bin/launchctl", ["print", `gui/${uid}`]); // Must be an existing GUI domain.
  const disabled = disabledPolicy(command("/bin/launchctl", ["print-disabled", `gui/${uid}`]));
  return { disabled, runAtLoad: true, keepAlive: true,
    exitTimeout: data.ExitTimeOut ?? "MACOS_DEFAULT_NOT_A_GRACEFUL_GUARANTEE",
    wrapper, nodePathSha256: hash(node), nodeMetadata: [nodeStat.dev, nodeStat.ino, nodeStat.mtimeMs, nodeStat.size],
    pnpmPathSha256: hash(pnpm), pnpmMetadata: [pnpmStat.dev, pnpmStat.ino, pnpmStat.mtimeMs, pnpmStat.size] };
}

function assertStopped(state) {
  if (!state || state.members?.size !== 0 || state.supervisors?.length !== 0 ||
      state.unknownListeners?.length !== 0 || state.agents?.length !== 1 ||
      state.agents[0].label !== LABEL || state.agents[0].loaded !== false) fail("COMPLETE_STOP_NOT_WITNESSED");
}

async function apiReady(response) {
  if (response?.status !== 200 || !response.body?.getReader) return false;
  const reader = response.body.getReader();
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) return false;
      chunks.push(Buffer.from(value));
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    // The bootstrap also returns 200 with status:ok while application code is loading.
    return data.status === "ok" && (data.phase === undefined || data.phase === "ready") &&
      Number.isFinite(data.ts) && Number.isFinite(data.uptime) && data.uptime >= 0;
  } catch { return false; }
  finally { await reader.cancel().catch(() => {}); }
}

function createAttempt(home, uid, id) {
  let folder = path.join(home, "Library/Application Support/GuardianPosse/Telemetry/activation");
  for (const name of ["restart-attempts", id]) {
    const parent = fs.lstatSync(folder);
    if (!parent.isDirectory() || parent.isSymbolicLink() || parent.uid !== uid || (parent.mode & 0o077)) fail("UNSAFE_ATTEMPT_DIRECTORY");
    folder = path.join(folder, name);
    try { fs.mkdirSync(folder, { mode: 0o700 }); }
    catch (error) {
      if (name === id && error.code === "EEXIST") fail("ATTEMPT_ALREADY_EXISTS_DO_NOT_RERUN");
      if (error.code !== "EEXIST") throw error;
    }
  }
  let sequence = 0;
  return event => {
    const fd = fs.openSync(path.join(folder, `${String(sequence++).padStart(2, "0")}-${event.phase}.json`),
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(event) + "\n"); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    const dir = fs.openSync(folder, fs.constants.O_RDONLY);
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    const parent = fs.openSync(path.dirname(folder), fs.constants.O_RDONLY);
    try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }
  };
}

async function execute(options, deps = {}) {
  const host = deps.host ?? { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) };
  const report = { schema: "gp.mac.telemetry.controlled-restart.v1", status: "REFUSED_BEFORE_STOP",
    phase: "NATIVE_GATE", servicesMayHaveChanged: false, attemptRecordCreated: false,
    rebootRequested: false, softwareUpdated: false, keysExported: false, stateRestored: false,
    hostedDelivery: "NOT_VERIFIED", queuePreservation: "NOT_VERIFIED", productionReady: false };
  let record;
  const now = deps.clock ?? Date.now, command = deps.command ?? run;
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isSafeInteger(host.uid) ||
        host.uid <= 0 || !Number.isSafeInteger(host.node) || host.node < 22)
      fail("NATIVE_MAC_NODE22_OR_NEWER_NONROOT_REQUIRED");
    const { expected, lifecycleHashes, wrapperHash, issuedAt, expiresAt } = options ?? {};
    const validWindow = () => {
      const time = now();
      if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt) ||
          expiresAt - issuedAt > 90 * 60000 || expiresAt <= issuedAt || time < issuedAt - 60000 || time > expiresAt)
        fail("AUTHORIZATION_WINDOW_EXPIRED_OR_INVALID");
    };
    validWindow();
    const home = deps.home ?? os.homedir();
    report.phase = "FRESH_READ_ONLY_GATE";
    const before = await (deps.baseline ?? baseline.collect)({ home, lifecycleHashes });
    if (before.status !== "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE" ||
        before.observation?.blockers?.length !== 0 ||
        before.observation?.journals?.length !== 2 ||
        before.observation.journals.some(j => j.lock !== "NO_WRITER_LOCK_OBSERVED")) fail("FRESH_PREFLIGHT_REFUSED");
    for (const key of ["installationBindingSha256", "staticSourceSnapshotSha256"])
      if (!/^[a-f0-9]{64}$/.test(expected?.[key] ?? "") || before[key] !== expected[key]) fail("APPROVED_BASELINE_CHANGED");
    if (before.boot?.sessionSha256 !== expected.bootSessionSha256 ||
        before.processes?.supervisorIdentitySha256 !== expected.supervisorIdentitySha256 ||
        before.processes?.startupJobIdentitySha256 !== expected.startupJobIdentitySha256) fail("APPROVED_RUNTIME_CHANGED");
    const plist = path.join(home, "Library/LaunchAgents", LABEL + ".plist");
    const root = (deps.discover ?? plistValue)(plist, "WorkingDirectory", host.uid);
    const lifecycle = await (deps.loadLifecycle ?? (file => import(pathToFileURL(file).href)))(path.join(root, "scripts/offline/hub-lifecycle.mjs"));
    const inspect = () => (deps.policy ?? startupPolicy)({ root, home, uid: host.uid, wrapperHash, command });
    const sources = () => (deps.staticFiles ?? baseline.staticFiles)(root, home, host.uid, lifecycleHashes, postedit.EDITED_HASH, postedit.PLIST_HASH);
    const pinnedSources = sources(), policy = inspect();
    const revalidate = () => {
      validWindow();
      if (JSON.stringify(sources()) !== JSON.stringify(pinnedSources) || JSON.stringify(inspect()) !== JSON.stringify(policy))
        fail("RESTART_PREREQUISITE_DRIFT");
    };
    report.startupPolicy = { runAtLoad: policy.runAtLoad, keepAlive: policy.keepAlive,
      disabled: policy.disabled, exitTimeout: policy.exitTimeout };
    // Deterministic for this captured runtime: regenerating the HTML never grants a second attempt.
    const id = hash(JSON.stringify(["gp-controlled-restart/v1", expected]));
    record = (deps.createAttempt ?? createAttempt)(home, host.uid, id);
    report.attemptRecordCreated = true;
    report.attemptId = id;
    const transition = phase => {
      report.phase = phase;
      record({ ...report, at: new Date(now()).toISOString() });
    };
    transition("AUTHORITY_CONSUMED");
    revalidate();
    report.servicesMayHaveChanged = true;
    transition("STOP_REQUESTED");
    // Maintained controller takes its own lifecycle lock and re-inventories before signaling.
    const stopped = await lifecycle.execute({ action: "stop", root, apply: true, "confirm-no-active-work": true });
    if (stopped.status !== "STOPPED") fail("STOP_NOT_COMPLETED");
    assertStopped(lifecycle.inventory(root));
    transition("COMPLETE_STOP_WITNESSED");
    revalidate();
    assertStopped(lifecycle.inventory(root));
    transition("BOOTSTRAP_REQUESTED");
    command("/bin/launchctl", ["bootstrap", `gui/${host.uid}`, plist]);
    transition("BOOTSTRAP_ACCEPTED");
    report.status = "START_REQUEST_ACCEPTED_RECOVERY_NOT_VERIFIED";
    const observe = deps.observe ?? postedit.collect, delay = deps.delay ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
    for (let attempt = 0; attempt < 18; attempt++) {
      const observation = await observe({ home, lifecycleHashes });
      report.observation = observation;
      if (observation.status === "READ_ONLY_POST_EDIT_OBSERVATION" && observation.blockers?.length === 0 &&
          observation.publishers?.length === 2 && observation.publishers.every(p =>
            p.health?.httpStatus === 200 && p.status?.httpStatus === 200)) {
        const api = await (deps.fetchImpl ?? fetch)("http://127.0.0.1:18080/api/healthz",
          { method: "GET", redirect: "error", credentials: "omit", signal: AbortSignal.timeout(2500) }).catch(() => null);
        if (await apiReady(api)) {
          const after = (deps.boot ?? baseline.bootObservation)(command, now());
          if (after.sessionSha256 !== expected.bootSessionSha256) fail("BOOT_CHANGED_DURING_RESTART");
          const snapshot = baseline.processSnapshot(lifecycle.inventory(root), after, host.uid);
          if (snapshot.supervisorIdentitySha256 === expected.supervisorIdentitySha256 ||
              snapshot.startupJobIdentitySha256 === expected.startupJobIdentitySha256) fail("NEW_PROCESS_BIRTHS_NOT_WITNESSED");
          report.processes = snapshot;
          report.localApiHttpStatus = 200;
          report.status = "LOCAL_RECOVERY_OBSERVED_HOSTED_DELIVERY_NOT_VERIFIED";
          transition("LOCAL_RECOVERY_OBSERVED");
          return report;
        }
      }
      if (attempt < 17) await delay(5000);
    }
    transition("RECOVERY_OBSERVATION_INCOMPLETE");
    return report;
  } catch (error) {
    report.status = report.servicesMayHaveChanged ? "INCOMPLETE_OR_UNKNOWN_DO_NOT_RETRY" : "REFUSED_BEFORE_STOP";
    report.reason = /^[A-Z][A-Z0-9_]{0,99}$/.test(error.code ?? "") ? error.code : "RESTART_PREREQUISITE_OR_OPERATION_FAILED";
    if (record) {
      try { record({ ...report, phase: "TERMINAL_REFUSAL_OR_UNKNOWN", at: new Date(now()).toISOString() }); }
      catch { report.recordFinalization = "UNKNOWN_PRESERVE_PARTIAL_RECORDS"; }
    }
    return report;
  }
}
module.exports = { execute, disabledPolicy, assertStopped, startupPolicy, createAttempt, apiReady };
