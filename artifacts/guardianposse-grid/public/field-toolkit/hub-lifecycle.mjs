#!/usr/bin/env node
// Hub lifecycle. Preview first; complete installed root required. Checksums are not release signatures.

// scripts/offline/hub-lifecycle.mjs
import fs5 from "node:fs";
import path4 from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync as execFileSync3 } from "node:child_process";
import { createHash } from "node:crypto";

// scripts/offline/lifecycle/control.mjs
import fs2 from "node:fs";
import path2 from "node:path";
import { randomUUID } from "node:crypto";

// scripts/offline/lifecycle/processes.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
var sameProcess = (a, b) => Boolean(a && b && a.pid === b.pid && a.uid === b.uid && a.birth === b.birth && !b.state.startsWith("Z"));
function parseProcessTable(text) {
  const rows = /* @__PURE__ */ new Map();
  for (const line of text.trim().split("\n")) {
    if (!line.trim()) continue;
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(-?\d+)\s+(\S+\s+\S+\s+\d+\s+\d+:\d+:\d+\s+\d+)\s+(\S+)(?:\s+(.*))?$/);
    if (!m) throw Error("PROCESS_TABLE_UNRECOGNIZED");
    const row = { pid: +m[1], ppid: +m[2], uid: +m[3], birth: m[4].replace(/\s+/g, " "), state: m[5], executable: (m[6] || "").trim() };
    rows.set(row.pid, row);
  }
  return rows;
}
function processTable() {
  const text = execFileSync("/bin/ps", ["-axo", "pid=,ppid=,uid=,lstart=,stat=,comm="], {
    encoding: "utf8",
    timeout: 5e3,
    maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, LC_ALL: "C" }
  });
  return parseProcessTable(text);
}
function cwd(pid) {
  try {
    if (process.platform === "linux") return fs.realpathSync(`/proc/${pid}/cwd`);
    const text = execFileSync("/usr/sbin/lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"], {
      encoding: "utf8",
      timeout: 5e3,
      maxBuffer: 65536
    });
    const names = text.split("\n").filter((line) => line.startsWith("n"));
    if (names.length !== 1) return null;
    return fs.realpathSync(names[0].slice(1));
  } catch {
    return null;
  }
}
function command(pid) {
  if (process.platform === "linux")
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean).join(" ");
  return execFileSync("/bin/ps", ["-p", String(pid), "-o", "command="], {
    encoding: "utf8",
    timeout: 5e3,
    maxBuffer: 65536
  }).trim();
}
function isStartCommand(text, executable, root) {
  if (path.basename(executable) !== "bash") return false;
  for (const interpreter of /* @__PURE__ */ new Set([executable, "bash", "/bin/bash", "/usr/bin/bash"])) {
    for (const file of [path.join(root, "scripts/offline/start.sh"), "scripts/offline/start.sh", "./scripts/offline/start.sh"]) {
      const prefix = `${interpreter} ${file}`;
      if (text !== prefix && !text.startsWith(`${prefix} `)) continue;
      const flags = text.slice(prefix.length).trim().split(/\s+/).filter(Boolean);
      if (flags.every((flag) => ["--no-open", "--keep-running-not-ready"].includes(flag)) && new Set(flags).size === flags.length) return true;
    }
  }
  return false;
}
function findSupervisors(rows, root, uid, inspect = { cwd, command }) {
  const found = [];
  for (const row of rows.values()) {
    if (row.uid !== uid || row.state.startsWith("Z") || path.basename(row.executable) !== "bash") continue;
    if (inspect.cwd(row.pid) !== root) continue;
    try {
      if (isStartCommand(inspect.command(row.pid), row.executable, root)) found.push(row);
    } catch {
      if (sameProcess(row, processTable().get(row.pid))) throw Error("SUPERVISOR_IDENTITY_UNAVAILABLE");
    }
  }
  return found;
}
function descendants(rows, roots, uid) {
  const selected = new Map(roots.map((row) => [row.pid, row]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of rows.values()) {
      if (selected.has(row.pid) || !selected.has(row.ppid) || row.state.startsWith("Z")) continue;
      if (row.uid !== uid) throw Error("FOREIGN_USER_IN_PROCESS_TREE");
      selected.set(row.pid, row);
      changed = true;
    }
  }
  return selected;
}
async function terminate(identities, { timeoutMs = 12e3, exclude = [], table = processTable, signal = process.kill } = {}) {
  const excluded = /* @__PURE__ */ new Set([process.pid, ...exclude]);
  const signalled = /* @__PURE__ */ new Set();
  const deadline = Date.now() + timeoutMs;
  let remaining = [];
  do {
    const rows = table();
    const live = [...identities.values()].filter((row) => sameProcess(row, rows.get(row.pid)) && !excluded.has(row.pid));
    const expanded = descendants(rows, live, process.getuid());
    for (const [pid, row] of expanded) if (!excluded.has(pid)) identities.set(pid, row);
    remaining = [...identities.values()].filter((row) => sameProcess(row, rows.get(row.pid)) && !excluded.has(row.pid));
    for (const row of remaining) {
      if (signalled.has(row.pid)) continue;
      if (!sameProcess(row, table().get(row.pid))) continue;
      try {
        signal(row.pid, "SIGTERM");
      } catch (error) {
        if (error.code !== "ESRCH") throw Error("PROCESS_SIGNAL_REFUSED");
      }
      signalled.add(row.pid);
    }
    if (!remaining.length) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  } while (Date.now() < deadline);
  if ([...identities.values()].some((row) => !excluded.has(row.pid) && sameProcess(row, table().get(row.pid))))
    throw Error("STOP_INCOMPLETE_PROCESSES_STILL_RUNNING");
}

// scripts/offline/lifecycle/control.mjs
function regular(file, uid = process.getuid()) {
  const st = fs2.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== uid || st.nlink !== 1 || st.mode & 18)
    throw Error("UNSAFE_CONTROL_FILE");
  return st;
}
function validateRoot(input) {
  if (!path2.isAbsolute(input) || !["darwin", "linux"].includes(process.platform) || process.getuid() === 0)
    throw Error("NATIVE_NON_ROOT_USER_AND_ABSOLUTE_ROOT_REQUIRED");
  const root = fs2.realpathSync(input);
  if (root === path2.parse(root).root || root === process.env.HOME) throw Error("INSTALLATION_ROOT_REQUIRED");
  const stat = fs2.statSync(root);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || stat.mode & 18) throw Error("UNSAFE_INSTALLATION_ROOT");
  regular(path2.join(root, "scripts/offline/start.sh"));
  return root;
}
function controlDirectory(root, create = false) {
  let current = root;
  for (const name of [".nucleus", "hub-control"]) {
    current = path2.join(current, name);
    if (create && !fs2.existsSync(current)) fs2.mkdirSync(current, { mode: 448 });
    const st = fs2.lstatSync(current);
    if (st.isSymbolicLink() || !st.isDirectory() || st.uid !== process.getuid() || st.mode & 18)
      throw Error("UNSAFE_CONTROL_DIRECTORY");
  }
  return current;
}
function readLock(root) {
  const dir = controlDirectory(root);
  const lock = path2.join(dir, "operation.lock");
  const st = fs2.lstatSync(lock);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || st.mode & 63)
    throw Error("UNSAFE_OPERATION_LOCK");
  const file = path2.join(lock, "owner.json");
  regular(file);
  const value = JSON.parse(fs2.readFileSync(file, "utf8"));
  if (value.root !== root || !["start", "stop", "uninstall"].includes(value.action) || !/^[a-f0-9-]{36}$/.test(value.token || "") || !Number.isSafeInteger(value.owner?.pid) || value.owner.uid !== process.getuid() || typeof value.owner.birth !== "string")
    throw Error("UNRECOGNIZED_OPERATION_LOCK");
  return { ...value, dir: lock, dev: st.dev, ino: st.ino };
}
function releaseLock(lock) {
  const current = readLock(lock.root);
  if (current.token !== lock.token || current.dev !== lock.dev || current.ino !== lock.ino)
    throw Error("OPERATION_LOCK_CHANGED");
  fs2.unlinkSync(path2.join(lock.dir, "owner.json"));
  fs2.rmdirSync(lock.dir);
}
function acquireLock(root, action, owner, recoverStale = false) {
  const dir = controlDirectory(root, true);
  const lockDir = path2.join(dir, "operation.lock");
  try {
    fs2.mkdirSync(lockDir, { mode: 448 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const old = readLock(root);
    if (sameProcess(old.owner, processTable().get(old.owner.pid))) throw Error("HUB_OPERATION_ALREADY_IN_PROGRESS");
    if (!recoverStale) throw Error("STALE_OPERATION_LOCK_ADMIN_REVIEW_REQUIRED");
    fs2.copyFileSync(path2.join(old.dir, "owner.json"), path2.join(dir, `stale-lock-${randomUUID()}.json`), fs2.constants.COPYFILE_EXCL);
    releaseLock(old);
    fs2.mkdirSync(lockDir, { mode: 448 });
  }
  const value = { root, action, owner, token: randomUUID() };
  fs2.writeFileSync(path2.join(lockDir, "owner.json"), JSON.stringify(value), { flag: "wx", mode: 384 });
  return readLock(root);
}

// scripts/offline/lifecycle/listeners.mjs
import path3 from "node:path";
import fs4 from "node:fs";
import { execFileSync as execFileSync2 } from "node:child_process";

// scripts/offline/workflow/config.mjs
import fs3 from "node:fs";
function regular2(file, limit = 262144) {
  const stat = fs3.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) throw Error("UNSUPPORTED_FILE");
  return fs3.readFileSync(file, "utf8");
}
function settings(file) {
  if (!fs3.existsSync(file)) return {};
  const values = {};
  const keys = ["PORT", "NUCLEUS_ENCODER_PORT", "NUCLEUS_DECODER_PORT", "GUARDIAN_PORT", "CORE_ONLY", "GP_AUTH_MODE"];
  for (let line of regular2(file).split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("#")) continue;
    line = line.replace(/^export\s+/, "");
    const key = keys.find((k) => new RegExp(`^${k}(?:\\s|=|$)`).test(line));
    if (!key) {
      if (new RegExp(`(^|[^A-Za-z0-9_])(${keys.join("|")})([^A-Za-z0-9_]|$)`).test(line)) throw Error("NON_LITERAL_RESERVED_CONFIGURATION");
      continue;
    }
    if (!line.startsWith(`${key}=`) || Object.hasOwn(values, key)) throw Error("AMBIGUOUS_RUNTIME_CONFIGURATION");
    let value = line.slice(key.length + 1).replace(/\s+#.*$/, "").trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (key === "GP_AUTH_MODE") {
      if (!["local", "cloud"].includes(value)) throw Error("UNSUPPORTED_IDENTITY_MODE");
    } else if (!/^\d{1,5}$/.test(value) || (key === "CORE_ONLY" ? !["0", "1"].includes(value) : +value < 1 || +value > 65535)) {
      throw Error("NON_LITERAL_PORT_CONFIGURATION");
    }
    values[key] = value;
  }
  return values;
}

// scripts/offline/lifecycle/listeners.mjs
function parseListeningPorts(text, platform) {
  const ports = /* @__PURE__ */ new Set();
  for (const line of text.trim().split("\n")) {
    const cells = line.trim().split(/\s+/);
    if (platform === "linux") {
      if (cells[0] === "sl" || !line.trim()) continue;
      if (cells.length < 4 || !/^\d+:$/.test(cells[0])) throw Error("SOCKET_TABLE_UNRECOGNIZED");
      if (cells[3] === "0A") {
        const port = cells[1].match(/:([a-fA-F0-9]{4})$/);
        if (!port) throw Error("SOCKET_TABLE_UNRECOGNIZED");
        ports.add(parseInt(port[1], 16));
      }
    } else if (/^tcp/.test(cells[0]) && cells.at(-1) === "LISTEN") {
      const port = cells[3]?.match(/\.(\d+)$/);
      if (!port) throw Error("SOCKET_TABLE_UNRECOGNIZED");
      ports.add(Number(port[1]));
    }
  }
  return ports;
}
function allListeningPorts() {
  try {
    if (process.platform === "linux") {
      let text = fs4.readFileSync("/proc/net/tcp", "utf8");
      try {
        text += "\n" + fs4.readFileSync("/proc/net/tcp6", "utf8");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      return parseListeningPorts(text, "linux");
    }
    return parseListeningPorts(execFileSync2("/usr/sbin/netstat", ["-an", "-p", "tcp"], {
      encoding: "utf8",
      timeout: 7e3,
      maxBuffer: 4 * 1024 * 1024
    }), "darwin");
  } catch {
    throw Error("GLOBAL_SOCKET_INSPECTION_UNAVAILABLE");
  }
}
function parseListenerOwnership(output, globallyListening, selectedPorts) {
  const invalid = () => {
    throw Error("LISTENER_OWNERSHIP_PROBE_UNRECOGNIZED");
  };
  const text = output.trim();
  if (!text) invalid();
  const pids = /* @__PURE__ */ new Set(), attributedPorts = /* @__PURE__ */ new Set(), selected = new Set(selectedPorts);
  let pid = null, processEndpoints = 0, descriptor = false, descriptorEndpoints = 0;
  const finishRecord = () => {
    if (pid !== null && (!processEndpoints || descriptor && !descriptorEndpoints)) invalid();
  };
  for (const line of text.split("\n")) {
    if (/^p[1-9]\d*$/.test(line)) {
      finishRecord();
      pid = Number(line.slice(1));
      if (!Number.isSafeInteger(pid)) invalid();
      processEndpoints = 0;
      descriptor = false;
      descriptorEndpoints = 0;
    } else if (/^f\d+(?:[rwu])?$/.test(line)) {
      if (pid === null || descriptor && !descriptorEndpoints || !Number.isSafeInteger(Number(line.slice(1).replace(/[rwu]$/, "")))) invalid();
      descriptor = true;
      descriptorEndpoints = 0;
    } else if (/^n.+:\d+$/.test(line)) {
      const port = Number(line.slice(line.lastIndexOf(":") + 1));
      if (pid === null || !Number.isSafeInteger(port) || port < 1 || port > 65535 || !selected.has(port)) invalid();
      pids.add(pid);
      attributedPorts.add(port);
      processEndpoints++;
      descriptorEndpoints++;
    } else invalid();
  }
  finishRecord();
  if (globallyListening.some((port) => !attributedPorts.has(port))) pids.add(0);
  return [...pids];
}
function selectedListeners(root) {
  const file = path3.join(root, ".env.offline");
  regular(file);
  const config = settings(file);
  if (!config.PORT) throw Error("SAVED_API_PORT_REQUIRED_FOR_STOP_VERIFICATION");
  const ports = [
    Number(config.PORT),
    +(config.NUCLEUS_ENCODER_PORT || 7340),
    +(config.NUCLEUS_DECODER_PORT || 7341),
    +(config.GUARDIAN_PORT || 5173)
  ];
  if (config.CORE_ONLY !== "1") ports.push(5174, 5176, 5177, 5178, 5179, 5180, 5181, 5182, 5183, 5184);
  if (new Set(ports).size !== ports.length) throw Error("AMBIGUOUS_SELECTED_LISTENER_PORTS");
  const globallyListening = [...allListeningPorts()].filter((port) => ports.includes(port));
  let output;
  try {
    output = execFileSync2(
      process.platform === "darwin" ? "/usr/sbin/lsof" : "lsof",
      ["-nP", `-iTCP:${ports.join(",")}`, "-sTCP:LISTEN", "-Fpn"],
      {
        encoding: "utf8",
        timeout: 7e3,
        maxBuffer: 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"]
      }
    );
  } catch (error) {
    if (error.status === 1 && !String(error.stdout || "").trim() && !String(error.stderr || "").trim())
      return globallyListening.length ? [0] : [];
    throw Error("LISTENER_OWNERSHIP_PROBE_UNAVAILABLE");
  }
  return parseListenerOwnership(output, globallyListening, ports);
}

// scripts/offline/hub-lifecycle.mjs
var labels = ["com.guardianposse.hub", "com.guardianposse.tray"];
var run = (file, args) => execFileSync3(file, args, { encoding: "utf8", timeout: 7e3, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
var hash = (file) => createHash("sha256").update(fs5.readFileSync(file)).digest("hex");
function parse(args) {
  const options = { action: args.shift(), root: fileURLToPath(new URL("../../", import.meta.url)) };
  if (!["stop", "uninstall", "status", "begin-start", "end-start", "cleanup-children"].includes(options.action)) throw Error("CHOOSE_STOP_UNINSTALL_OR_STATUS");
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (seen.has(flag)) throw Error("DUPLICATE_ARGUMENT");
    seen.add(flag);
    if (["--apply", "--confirm-no-active-work", "--confirm-uninstall", "--recover-stale-lock"].includes(flag))
      options[flag.slice(2)] = true;
    else if (["--root", "--pid", "--token"].includes(flag) && args[i + 1] && !args[i + 1].startsWith("--"))
      options[flag.slice(2)] = args[++i];
    else throw Error("INVALID_ARGUMENT");
  }
  if (options.apply && (!["stop", "uninstall"].includes(options.action) || !options["confirm-no-active-work"]))
    throw Error("CONFIRM_NO_ACTIVE_WORK_REQUIRED");
  if (options.apply && options.action === "uninstall" && !options["confirm-uninstall"])
    throw Error("CONFIRM_UNINSTALL_REQUIRED");
  if (options["recover-stale-lock"] && !options.apply) throw Error("STALE_LOCK_RECOVERY_REQUIRES_APPLY");
  return options;
}
function loadedJobs() {
  const found = /* @__PURE__ */ new Map();
  for (const line of run("/bin/launchctl", ["list"]).split("\n")) {
    const m = line.match(/^\s*(-|\d+)\s+(-?\d+)\s+(\S+)\s*$/);
    if (m && labels.includes(m[3])) found.set(m[3], m[1] === "-" ? null : Number(m[1]));
  }
  return found;
}
function inspectAgents(root, { platform = process.platform, home = os.homedir(), jobs = loadedJobs, extract = (file, key, type) => run("/usr/bin/plutil", ["-extract", key, type, "-o", "-", file]), table = processTable, inspectCwd = cwd, inspectCommand = command } = {}) {
  if (platform !== "darwin") return [];
  const loaded = jobs();
  const rows = table();
  const agents = [];
  const folder = path4.join(home, "Library/LaunchAgents");
  if (fs5.existsSync(folder) && fs5.realpathSync(folder) !== folder) throw Error("SYMLINK_SERVICE_DIRECTORY_REFUSED");
  for (const label of labels) {
    const file = path4.join(folder, `${label}.plist`);
    let present;
    try {
      present = fs5.lstatSync(file);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!present) {
      if (loaded.has(label)) throw Error("LOADED_SERVICE_WITHOUT_OWNED_CONFIGURATION");
      continue;
    }
    const stat = regular(file);
    const digest = hash(file);
    const working = label === labels[0] ? root : path4.join(root, "scripts/offline/macos-app");
    const args = JSON.parse(extract(file, "ProgramArguments", "json"));
    const expectedScript = label === labels[0] ? path4.join(root, "scripts/offline/start.sh") : working;
    if (extract(file, "Label", "raw") !== label || fs5.realpathSync(extract(file, "WorkingDirectory", "raw")) !== working || !Array.isArray(args) || !args.every((arg) => typeof arg === "string") || args[1] !== path4.join(root, "scripts/offline/log-stream.mjs") || !args.includes(expectedScript))
      throw Error("SERVICE_BELONGS_TO_ANOTHER_OR_UNRECOGNIZED_INSTALLATION");
    const pid = loaded.get(label);
    let identity = null;
    if (pid) {
      identity = rows.get(pid);
      if (!identity || identity.uid !== process.getuid() || inspectCwd(pid) !== working || inspectCommand(pid) !== args.join(" "))
        throw Error("LIVE_SERVICE_RUNTIME_BINDING_UNVERIFIED");
    }
    agents.push({ label, file, digest, dev: stat.dev, ino: stat.ino, loaded: loaded.has(label), identity });
  }
  return agents;
}
function inventory(root, adapter = {}) {
  const rows = (adapter.table || processTable)();
  const agents = inspectAgents(root, { ...adapter, table: () => rows });
  const supervisors = findSupervisors(rows, root, process.getuid(), adapter.inspect || { cwd, command });
  const managed = descendants(rows, agents.flatMap((agent) => agent.identity ? [agent.identity] : []), process.getuid());
  for (const supervisor of supervisors) {
    if (managed.has(supervisor.pid)) continue;
    const parent = rows.get(supervisor.ppid);
    if (!parent || !["bash", "zsh", "sh", "dash", "fish", "ksh"].includes(path4.basename(parent.executable)))
      throw Error("UNRECOGNIZED_EXTERNAL_SUPERVISOR_USE_COMMISSIONED_CONTROL");
  }
  const roots = [...supervisors, ...agents.flatMap((agent) => agent.identity ? [agent.identity] : [])];
  const members = descendants(rows, roots, process.getuid());
  const listenerPids = (adapter.listeners || selectedListeners)(root);
  const unknownListeners = listenerPids.filter((pid) => !members.has(pid));
  return { agents, members, supervisors, unknownListeners };
}
function publicPlan(root, action, state) {
  return {
    schema: "gp-hub-lifecycle/v1",
    action,
    root,
    status: "PREVIEW",
    ownedSupervisorCount: state.supervisors.length,
    ownedProcessCount: state.members.size,
    unownedConfiguredListenerCount: state.unknownListeners.length,
    eligible: state.unknownListeners.length === 0,
    blockers: state.unknownListeners.length ? ["UNOWNED_LISTENER_REQUIRES_ADMIN_REVIEW"] : [],
    startupServices: state.agents.map((agent) => ({ label: agent.label, loaded: agent.loaded })),
    preserves: ["database", "keys", "evidence", "logs", "models", "codebooks", "installation folder", "PostgreSQL/Ollama shared services", "Pi 1/Pi 2", "network/gateway configuration"],
    uninstallScope: "Stop owned Hub tree and remove owned Mac login registrations; retained program/data files are NOT purged.",
    note: "Stop interrupts Hub availability. Finish/stop jobs and reconcile unknown writes first. No physical acceptance is implied."
  };
}
function checkAgentUnchanged(agent) {
  const stat = regular(agent.file);
  if (stat.dev !== agent.dev || stat.ino !== agent.ino || hash(agent.file) !== agent.digest)
    throw Error("SERVICE_CONFIGURATION_CHANGED");
}
async function execute(options, adapter = {}) {
  if (options.apply && (!["stop", "uninstall"].includes(options.action) || !options["confirm-no-active-work"]))
    throw Error("CONFIRM_NO_ACTIVE_WORK_REQUIRED");
  if (options.apply && options.action === "uninstall" && !options["confirm-uninstall"])
    throw Error("CONFIRM_UNINSTALL_REQUIRED");
  const root = validateRoot(options.root);
  const owner = processTable().get(process.pid);
  if (!owner) throw Error("CONTROLLER_IDENTITY_UNAVAILABLE");
  if (["begin-start", "end-start", "cleanup-children"].includes(options.action)) {
    if (!/^[1-9]\d*$/.test(options.pid || "")) throw Error("SUPERVISOR_PID_REQUIRED");
    const rows = processTable(), supervisor = rows.get(Number(options.pid));
    if (!supervisor || supervisor.pid !== process.ppid || supervisor.uid !== process.getuid() || cwd(supervisor.pid) !== root || !isStartCommand(command(supervisor.pid), supervisor.executable, root))
      throw Error("DIRECT_OWNED_SUPERVISOR_REQUIRED");
    if (options.action === "begin-start") {
      return { internal: true, token: acquireLock(root, "start", supervisor).token };
    }
    if (options.action === "end-start") {
      const lock2 = readLock(root);
      if (lock2.action !== "start" || lock2.token !== options.token || !sameProcess(supervisor, lock2.owner))
        throw Error("STARTUP_LOCK_OWNERSHIP_CHANGED");
      releaseLock(lock2);
      return { internal: true };
    }
    try {
      const lock2 = readLock(root);
      if (["stop", "uninstall"].includes(lock2.action) && sameProcess(lock2.owner, rows.get(lock2.owner.pid)))
        return { internal: true };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await terminate(descendants(rows, [supervisor], process.getuid()), { exclude: [supervisor.pid] });
    return { internal: true };
  }
  if (!options.apply) return publicPlan(root, options.action, inventory(root, adapter));
  const lock = acquireLock(root, options.action, owner, options["recover-stale-lock"]);
  try {
    const state = inventory(root, adapter);
    if (state.unknownListeners.length) throw Error("UNOWNED_LISTENER_REQUIRES_ADMIN_REVIEW");
    for (const agent of state.agents) checkAgentUnchanged(agent);
    for (const row of state.members.values())
      if (!sameProcess(row, processTable().get(row.pid))) throw Error("PROCESS_IDENTITY_CHANGED_RETRY_PREVIEW");
    for (const agent of state.agents.filter((agent2) => agent2.loaded).reverse()) {
      checkAgentUnchanged(agent);
      if (adapter.unload) adapter.unload(agent.label);
      else run("/bin/launchctl", ["bootout", `gui/${process.getuid()}/${agent.label}`]);
    }
    await terminate(state.members);
    if ((adapter.platform || process.platform) === "darwin") {
      const jobs = (adapter.jobs || loadedJobs)();
      if (state.agents.some((agent) => jobs.has(agent.label))) throw Error("SERVICE_STILL_REGISTERED");
    }
    const after = inventory(root, adapter);
    if (after.members.size || after.unknownListeners.length) throw Error("STOP_INCOMPLETE_OWNED_RUNTIME_OR_LISTENER_STILL_RUNNING");
    const result = publicPlan(root, options.action, state);
    const removed = [];
    if (options.action === "uninstall") {
      const backup = path4.join(controlDirectory(root), `removed-startup-${lock.token}`);
      fs5.mkdirSync(backup, { mode: 448 });
      for (const agent of state.agents) {
        checkAgentUnchanged(agent);
        const copy = path4.join(backup, path4.basename(agent.file));
        fs5.copyFileSync(agent.file, copy, fs5.constants.COPYFILE_EXCL);
        fs5.chmodSync(copy, 384);
        if (hash(copy) !== agent.digest) throw Error("STARTUP_BACKUP_VERIFICATION_FAILED");
      }
      for (const agent of state.agents) checkAgentUnchanged(agent);
      for (const agent of state.agents) {
        checkAgentUnchanged(agent);
        fs5.unlinkSync(agent.file);
        removed.push(agent.label);
      }
      result.removedStartupRegistrations = removed;
      result.retainedStartupBackup = backup;
    }
    result.status = options.action === "uninstall" ? "DEACTIVATED_DATA_PRESERVED" : "STOPPED";
    result.restart = options.action === "stop" ? "Mac managed service: validate the retained plist, then bootstrap it in the same user GUI session. Manual profile: use the maintained start.sh. Next-login autostart remains configured." : "Startup registration removed; reviewed reinstallation/reactivation required for autostart. Retained source can still be started manually; this is not secure erasure.";
    fs5.writeFileSync(
      path4.join(controlDirectory(root), `${options.action}-${lock.token}.json`),
      JSON.stringify(result, null, 2) + "\n",
      { flag: "wx", mode: 384 }
    );
    return result;
  } finally {
    releaseLock(lock);
  }
}
async function main(args) {
  if (!args.length || args.includes("--help")) {
    console.log(`Hub lifecycle (Mac login service + Mac/Linux maintained foreground supervisor)
Preview: stop | uninstall | status [--root /absolute/installed/hub]
Apply stop: stop --apply --confirm-no-active-work
Apply data-preserving uninstall: uninstall --apply --confirm-no-active-work --confirm-uninstall
Administrator-reviewed stale-lock recovery adds --recover-stale-lock to an apply command.
Never run as root/sudo. No shared service stop, port/name kill, purge, Pi or network changes.
0 = scoped preview/completion; 1 = refused/incomplete. Inspect status; preview is not shutdown.
Other custom supervisors and Windows require their commissioned native lifecycle procedure.`);
    return 0;
  }
  try {
    const result = await execute(parse([...args]));
    if (result.internal) {
      if (result.token) console.log(result.token);
    } else console.log(JSON.stringify(result, null, 2));
    return 0;
  } catch (error) {
    console.error(JSON.stringify({
      schema: "gp-hub-lifecycle/v1",
      status: "REFUSED_OR_INCOMPLETE",
      code: /^[A-Z0-9_]+$/.test(error.message) ? error.message : "LIFECYCLE_OPERATION_FAILED",
      note: "No success claimed. Some earlier stop/unregister steps may have completed; preserve evidence and inspect before retrying."
    }));
    return 1;
  }
}
if (process.argv[1] && fs5.existsSync(process.argv[1]) && fs5.realpathSync(process.argv[1]) === fs5.realpathSync(fileURLToPath(import.meta.url)))
  process.exitCode = await main(process.argv.slice(2));
export {
  execute,
  inspectAgents,
  inventory,
  main,
  parse
};
