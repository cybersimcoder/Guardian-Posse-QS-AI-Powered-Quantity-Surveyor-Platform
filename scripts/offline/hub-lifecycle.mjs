#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { validateRoot, regular, acquireLock, readLock, releaseLock, controlDirectory } from "./lifecycle/control.mjs";
import { processTable, sameProcess, cwd, command, findSupervisors, descendants, terminate, isStartCommand } from "./lifecycle/processes.mjs";
import { selectedListeners } from "./lifecycle/listeners.mjs";

const labels = ["com.guardianposse.hub", "com.guardianposse.tray"];
const run = (file, args) => execFileSync(file, args, { encoding: "utf8", timeout: 7000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
const hash = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

export function parse(args) {
  const options = { action: args.shift(), root: fileURLToPath(new URL("../../", import.meta.url)) };
  if (!["stop", "uninstall", "status", "begin-start", "end-start", "cleanup-children"].includes(options.action)) throw Error("CHOOSE_STOP_UNINSTALL_OR_STATUS");
  const seen = new Set();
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
  const found = new Map();
  for (const line of run("/bin/launchctl", ["list"]).split("\n")) {
    const m = line.match(/^\s*(-|\d+)\s+(-?\d+)\s+(\S+)\s*$/);
    if (m && labels.includes(m[3])) found.set(m[3], m[1] === "-" ? null : Number(m[1]));
  }
  return found;
}

/** A plist name alone never authorizes unloading a service from a different installation. */
export function inspectAgents(root, { platform = process.platform, home = os.homedir(), jobs = loadedJobs, extract = (file, key, type) =>
  run("/usr/bin/plutil", ["-extract", key, type, "-o", "-", file]), table = processTable, inspectCwd = cwd, inspectCommand = command } = {}) {
  if (platform !== "darwin") return [];
  const loaded = jobs();
  const rows = table();
  const agents = [];
  const folder = path.join(home, "Library/LaunchAgents");
  if (fs.existsSync(folder) && fs.realpathSync(folder) !== folder) throw Error("SYMLINK_SERVICE_DIRECTORY_REFUSED");
  for (const label of labels) {
    const file = path.join(folder, `${label}.plist`);
    let present;
    try { present = fs.lstatSync(file); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (!present) {
      if (loaded.has(label)) throw Error("LOADED_SERVICE_WITHOUT_OWNED_CONFIGURATION");
      continue;
    }
    const stat = regular(file);
    const digest = hash(file);
    const working = label === labels[0] ? root : path.join(root, "scripts/offline/macos-app");
    const args = JSON.parse(extract(file, "ProgramArguments", "json"));
    const expectedScript = label === labels[0] ? path.join(root, "scripts/offline/start.sh") : working;
    if (extract(file, "Label", "raw") !== label ||
        fs.realpathSync(extract(file, "WorkingDirectory", "raw")) !== working ||
        !Array.isArray(args) || !args.every(arg => typeof arg === "string") ||
        args[1] !== path.join(root, "scripts/offline/log-stream.mjs") || !args.includes(expectedScript))
      throw Error("SERVICE_BELONGS_TO_ANOTHER_OR_UNRECOGNIZED_INSTALLATION");
    const pid = loaded.get(label);
    let identity = null;
    if (pid) {
      identity = rows.get(pid);
      if (!identity || identity.uid !== process.getuid() || inspectCwd(pid) !== working ||
          inspectCommand(pid) !== args.join(" "))
        throw Error("LIVE_SERVICE_RUNTIME_BINDING_UNVERIFIED");
    }
    agents.push({ label, file, digest, dev: stat.dev, ino: stat.ino, loaded: loaded.has(label), identity });
  }
  return agents;
}

export function inventory(root, adapter = {}) {
  const rows = (adapter.table || processTable)();
  const agents = inspectAgents(root, { ...adapter, table: () => rows });
  const supervisors = findSupervisors(rows, root, process.getuid(), adapter.inspect || { cwd, command });
  const managed = descendants(rows, agents.flatMap(agent => agent.identity ? [agent.identity] : []), process.getuid());
  for (const supervisor of supervisors) {
    if (managed.has(supervisor.pid)) continue;
    const parent = rows.get(supervisor.ppid);
    if (!parent || !["bash", "zsh", "sh", "dash", "fish", "ksh"].includes(path.basename(parent.executable)))
      throw Error("UNRECOGNIZED_EXTERNAL_SUPERVISOR_USE_COMMISSIONED_CONTROL");
  }
  const roots = [...supervisors, ...agents.flatMap(agent => agent.identity ? [agent.identity] : [])];
  const members = descendants(rows, roots, process.getuid());
  const listenerPids = (adapter.listeners || selectedListeners)(root);
  const unknownListeners = listenerPids.filter(pid => !members.has(pid));
  return { agents, members, supervisors, unknownListeners };
}

function publicPlan(root, action, state) {
  return {
    schema: "gp-hub-lifecycle/v1", action, root, status: "PREVIEW",
    ownedSupervisorCount: state.supervisors.length, ownedProcessCount: state.members.size,
    unownedConfiguredListenerCount: state.unknownListeners.length,
    eligible: state.unknownListeners.length === 0,
    blockers: state.unknownListeners.length ? ["UNOWNED_LISTENER_REQUIRES_ADMIN_REVIEW"] : [],
    startupServices: state.agents.map(agent => ({ label: agent.label, loaded: agent.loaded })),
    preserves: ["database", "keys", "evidence", "logs", "models", "codebooks", "installation folder", "PostgreSQL/Ollama shared services", "Pi 1/Pi 2", "network/gateway configuration"],
    uninstallScope: "Stop owned Hub tree and remove owned Mac login registrations; retained program/data files are NOT purged.",
    note: "Stop interrupts Hub availability. Finish/stop jobs and reconcile unknown writes first. No physical acceptance is implied.",
  };
}

function checkAgentUnchanged(agent) {
  const stat = regular(agent.file);
  if (stat.dev !== agent.dev || stat.ino !== agent.ino || hash(agent.file) !== agent.digest)
    throw Error("SERVICE_CONFIGURATION_CHANGED");
}

export async function execute(options, adapter = {}) {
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
    if (!supervisor || supervisor.pid !== process.ppid || supervisor.uid !== process.getuid() ||
        cwd(supervisor.pid) !== root || !isStartCommand(command(supervisor.pid), supervisor.executable, root))
      throw Error("DIRECT_OWNED_SUPERVISOR_REQUIRED");
    if (options.action === "begin-start") {
      return { internal: true, token: acquireLock(root, "start", supervisor).token };
    }
    if (options.action === "end-start") {
      const lock = readLock(root);
      if (lock.action !== "start" || lock.token !== options.token || !sameProcess(supervisor, lock.owner))
        throw Error("STARTUP_LOCK_OWNERSHIP_CHANGED");
      releaseLock(lock);
      return { internal: true };
    }
    // The external controller already owns termination when its lock is live.
    try {
      const lock = readLock(root);
      if (["stop", "uninstall"].includes(lock.action) && sameProcess(lock.owner, rows.get(lock.owner.pid)))
        return { internal: true };
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    await terminate(descendants(rows, [supervisor], process.getuid()), { exclude: [supervisor.pid] });
    return { internal: true };
  }
  if (!options.apply) return publicPlan(root, options.action, inventory(root, adapter));
  const lock = acquireLock(root, options.action, owner, options["recover-stale-lock"]);
  try {
    // Re-inventory AFTER the exclusive lock; never execute an old dry-run's PIDs.
    const state = inventory(root, adapter);
    if (state.unknownListeners.length) throw Error("UNOWNED_LISTENER_REQUIRES_ADMIN_REVIEW");
    for (const agent of state.agents) checkAgentUnchanged(agent);
    for (const row of state.members.values())
      if (!sameProcess(row, processTable().get(row.pid))) throw Error("PROCESS_IDENTITY_CHANGED_RETRY_PREVIEW");
    for (const agent of state.agents.filter(agent => agent.loaded).reverse()) {
      checkAgentUnchanged(agent);
      if (adapter.unload) adapter.unload(agent.label);
      else run("/bin/launchctl", ["bootout", `gui/${process.getuid()}/${agent.label}`]);
    }
    await terminate(state.members);
    if ((adapter.platform || process.platform) === "darwin") {
      const jobs = (adapter.jobs || loadedJobs)();
      if (state.agents.some(agent => jobs.has(agent.label))) throw Error("SERVICE_STILL_REGISTERED");
    }
    const after = inventory(root, adapter);
    if (after.members.size || after.unknownListeners.length) throw Error("STOP_INCOMPLETE_OWNED_RUNTIME_OR_LISTENER_STILL_RUNNING");
    const result = publicPlan(root, options.action, state);
    const removed = [];
    if (options.action === "uninstall") {
      const backup = path.join(controlDirectory(root), `removed-startup-${lock.token}`);
      fs.mkdirSync(backup, { mode: 0o700 });
      for (const agent of state.agents) {
        checkAgentUnchanged(agent);
        const copy = path.join(backup, path.basename(agent.file));
        fs.copyFileSync(agent.file, copy, fs.constants.COPYFILE_EXCL);
        fs.chmodSync(copy, 0o600);
        if (hash(copy) !== agent.digest) throw Error("STARTUP_BACKUP_VERIFICATION_FAILED");
      }
      for (const agent of state.agents) checkAgentUnchanged(agent);
      for (const agent of state.agents) {
        checkAgentUnchanged(agent);
        fs.unlinkSync(agent.file);
        removed.push(agent.label);
      }
      result.removedStartupRegistrations = removed;
      result.retainedStartupBackup = backup;
    }
    result.status = options.action === "uninstall" ? "DEACTIVATED_DATA_PRESERVED" : "STOPPED";
    result.restart = options.action === "stop" ?
      "Mac managed service: validate the retained plist, then bootstrap it in the same user GUI session. Manual profile: use the maintained start.sh. Next-login autostart remains configured." :
      "Startup registration removed; reviewed reinstallation/reactivation required for autostart. Retained source can still be started manually; this is not secure erasure.";
    fs.writeFileSync(path.join(controlDirectory(root), `${options.action}-${lock.token}.json`),
      JSON.stringify(result, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    return result;
  } finally { releaseLock(lock); }
}

export async function main(args) {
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
    if (result.internal) { if (result.token) console.log(result.token); }
    else console.log(JSON.stringify(result, null, 2));
    return 0;
  } catch (error) {
    console.error(JSON.stringify({ schema: "gp-hub-lifecycle/v1", status: "REFUSED_OR_INCOMPLETE",
      code: /^[A-Z0-9_]+$/.test(error.message) ? error.message : "LIFECYCLE_OPERATION_FAILED",
      note: "No success claimed. Some earlier stop/unregister steps may have completed; preserve evidence and inspect before retrying." }));
    return 1;
  }
}
if (process.argv[1] && fs.existsSync(process.argv[1]) &&
    fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)))
  process.exitCode = await main(process.argv.slice(2));
