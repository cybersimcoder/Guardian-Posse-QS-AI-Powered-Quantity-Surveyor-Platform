#!/usr/bin/env node
// Blocked Windows foreground candidate. A private authenticated local broker
// owns startup and serializes control; it never steals a legacy process/service.
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { randomBytes, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { rootPath, ordinary, settings, same, tree, assertListeners, probe, protect, powershell, requestStop } from "./lifecycle/windows-session.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const controls = root => path.join(root, ".guardian-posse/windows-control");
const safeCode = error => /^[A-Z0-9_]+$/.test(error.message) ? error.message : "WINDOWS_CONTROL_FAILED";
function read(file) { ordinary(file); return JSON.parse(fs.readFileSync(file, "utf8")); }
function save(file, value) { fs.writeFileSync(file, JSON.stringify(value) + "\n", { mode: 0o600 }); }
function lineSocket(socket, callback) {
  let text = "";
  socket.on("error", () => {});
  socket.on("data", chunk => {
    text += chunk;
    if (text.length > 8192) { socket.destroy(); return; }
    const end = text.indexOf("\n");
    if (end < 0) return;
    socket.pause();
    try { callback(JSON.parse(text.slice(0, end))); } catch { socket.destroy(); }
  });
}
export function parse(args) {
  const options = { action: args.shift(), root: path.resolve(here, "../.."), apply: false };
  if (!["start", "status", "stop", "uninstall"].includes(options.action)) throw Error("CHOOSE_START_STATUS_STOP_OR_UNINSTALL");
  const seen = new Set();
  while (args.length) {
    const flag = args.shift();
    if (seen.has(flag)) throw Error("DUPLICATE_ARGUMENT");
    seen.add(flag);
    if (flag === "--root" && args[0] && !args[0].startsWith("--")) options.root = args.shift();
    else if (["--apply", "--confirm-no-active-work", "--confirm-uninstall", "--no-open"].includes(flag)) options[flag.slice(2)] = true;
    else throw Error("INVALID_ARGUMENT");
  }
  if (options.apply && (!["stop", "uninstall"].includes(options.action) || !options["confirm-no-active-work"]))
    throw Error("CONFIRM_NO_ACTIVE_WORK_REQUIRED");
  if (options.apply && options.action === "uninstall" && !options["confirm-uninstall"]) throw Error("CONFIRM_UNINSTALL_REQUIRED");
  return options;
}
export function assertExecutionQualified(options) {
  if (options.action === "start" || options.apply)
    throw Error("MANAGED_WINDOWS_EXECUTION_BLOCKED_APPLICATION_TEARDOWN_NOT_QUALIFIED");
}
function summary(status, action, count = 0) {
  return { schema: "gp-windows-hub-control/v1", status, action, ownedProcessCount: count,
    profile: "blocked managed foreground core candidate; application teardown not qualified; no autostart registered",
    preserves: ["program files", "database", "keys", "evidence", "models", "shared dependencies", "SpiderClaw standalone service", "Pi identities", "network configuration"],
    note: "No physical acceptance implied. Closing a window is not a verified stop. No force fallback." };
}

export async function serve(root, options = {}, adapter = {}) {
  const inspect = adapter.probe || probe;
  const ports = Object.values(settings(root));
  const first = inspect();
  assertListeners(first, ports); // Never launch onto occupied ports.
  const owner = first.rows.find(r => r.pid === process.pid);
  if (!owner || owner.sid !== first.sid || !owner.birth || !owner.executable) throw Error("CONTROLLER_IDENTITY_UNAVAILABLE");
  const parent = path.dirname(controls(root));
  if (!fs.existsSync(parent)) fs.mkdirSync(parent, { mode: 0o700 });
  ordinary(parent, true);
  const directory = controls(root);
  if (!fs.existsSync(directory)) fs.mkdirSync(directory, { mode: 0o700 });
  ordinary(directory, true);
  (adapter.protect || protect)(directory);
  const active = path.join(directory, "active.json");
  const stopFile = path.join(directory, "stop-request");
  if (fs.existsSync(active)) throw Error("SESSION_EXISTS_REVIEW_STATUS_NO_LOCK_STEALING");
  try { fs.lstatSync(stopFile); throw Error("STOP_MARKER_EXISTS_REVIEW_RECOVERY"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const token = randomBytes(32).toString("hex");
  const pipe = adapter.pipe || `\\\\.\\pipe\\gp-hub-${createHash("sha256").update(root.toLowerCase()).digest("hex").slice(0, 20)}-${token.slice(0, 16)}`;
  const record = { schema: 1, root, token, pipe, owner, children: [] };
  const fd = fs.openSync(active, "wx", 0o600); // Exclusive start lease, retained if interrupted.
  fs.writeFileSync(fd, JSON.stringify(record)); fs.closeSync(fd);
  const nodes = new Map();
  const observed = new Map();
  let busy = false, child, childExited = false, stopping = false, finished = false;
  function persist() { save(active, record); }
  function inventory() {
    const snapshot = inspect();
    const members = tree(snapshot, owner);
    // Retain live identities already witnessed under our tree even if an
    // intermediate wrapper exits. Reparenting never loses stop postconditions.
    for (const row of observed.values()) {
      const current = snapshot.rows.find(r => r.pid === row.pid);
      if (current && !same(current, row)) throw Error("OBSERVED_PROCESS_IDENTITY_CHANGED");
      if (current) for (const [pid, member] of tree(snapshot, row)) members.set(pid, member);
    }
    for (const [pid, row] of members) if (pid !== owner.pid) observed.set(pid, row);
    record.children = [...observed.values()]; persist();
    assertListeners(snapshot, ports, members);
    for (const node of nodes.values()) {
      const current = snapshot.rows.find(r => r.pid === node.identity.pid);
      if (current && !same(current, node.identity)) throw Error("REGISTERED_PROCESS_IDENTITY_CHANGED");
    }
    return { snapshot, members };
  }
  async function drain(action) {
    // A fresh inventory is mandatory before admitting the stop request.
    inventory();
    requestStop(stopFile, token);
    stopping = true;
    for (const node of nodes.values()) node.socket.write(JSON.stringify({ action: "drain", token }) + "\n");
    const deadline = Date.now() + (adapter.stopMs || 20000);
    do {
      await sleep(200);
      const { members } = inventory();
      if (childExited && members.size === 1) {
        const after = inspect();
        assertListeners(after, ports);
        const result = summary(action === "uninstall" ? "DEACTIVATED_DATA_PRESERVED" : "STOPPED", action);
        save(path.join(directory, `last-${action}.json`), result);
        finished = true;
        return result;
      }
    } while (Date.now() < deadline);
    throw Error("COOPERATIVE_STOP_INCOMPLETE_NO_FORCE_USED");
  }
  const server = net.createServer(socket => {
    socket.setTimeout(5000, () => socket.destroy());
    lineSocket(socket, message => {
      if (message.token !== token) { socket.end('{"status":"DENIED"}\n'); return; }
      socket.setTimeout(0); // Authenticated operations may outlast the handshake timeout.
      if (message.action === "register") {
        try {
          const { members } = inventory();
          const identity = members.get(message.pid);
          if (!identity || identity.pid === process.pid || !/node(?:\.exe)?$/i.test(path.basename(identity.executable)))
            throw Error("CHILD_REGISTRATION_REFUSED");
          if (nodes.has(message.pid)) throw Error("DUPLICATE_CHILD_REGISTRATION");
          socket.setTimeout(0);
          nodes.set(message.pid, { identity, socket });
          if (stopping) socket.write(JSON.stringify({ action: "drain", token }) + "\n");
        } catch { socket.destroy(); }
        return;
      }
      if (busy) { socket.end('{"status":"REFUSED_OR_INCOMPLETE","code":"OPERATION_BUSY"}\n'); return; }
      busy = true;
      (async () => {
        try {
          if (!["status", "stop", "uninstall"].includes(message.action)) throw Error("INVALID_ACTION");
          const { members } = inventory();
          if (message.apply && (!["stop", "uninstall"].includes(message.action) || !message.confirmNoActiveWork))
            throw Error("CONFIRM_NO_ACTIVE_WORK_REQUIRED");
          if (message.apply && message.action === "uninstall" && !message.confirmUninstall) throw Error("CONFIRM_UNINSTALL_REQUIRED");
          const result = message.apply ? await drain(message.action) : summary("PREVIEW", message.action, members.size - 1);
          socket.end(JSON.stringify(result) + "\n");
          if (finished) {
            finish();
          }
        } catch (error) { socket.end(JSON.stringify({ status: "REFUSED_OR_INCOMPLETE", code: safeCode(error) }) + "\n"); }
        finally { busy = false; }
      })();
    });
  });
  function finish() {
    clearInterval(monitor);
    for (const node of nodes.values()) node.socket.destroy();
    fs.unlinkSync(active);
    if (fs.existsSync(stopFile)) fs.unlinkSync(stopFile);
    server.close();
  }
  // Readiness failure/exception in the PS runner asks the same broker to drain.
  // No second stop implementation and no pipeline-abort cleanup is used.
  const monitor = setInterval(() => {
    if (busy || stopping || !fs.existsSync(stopFile)) return;
    try {
      ordinary(stopFile);
      if (fs.readFileSync(stopFile, "utf8") !== token) return;
    } catch { return; }
    busy = true;
    drain("stop").then(() => finish()).catch(error => console.error(safeCode(error))).finally(() => { busy = false; });
  }, 500);
  monitor.unref();
  try {
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(pipe, resolve); });
    const environment = { ...process.env,
      NODE_OPTIONS: `--import=${JSON.stringify(pathToFileURL(path.join(here, "lifecycle/windows-shutdown-hook.mjs")).href)}`,
      GP_WINDOWS_CONTROL_TOKEN: token, GP_WINDOWS_CONTROL_PIPE: pipe, GP_WINDOWS_STOP_FILE: stopFile,
      GP_WINDOWS_MANAGED_SESSION: "1", OFFLINE_NO_BROWSER: "1" };
    delete environment.GP_PARENT_PID;
    delete environment.NODE_PATH;
    child = (adapter.launch || (() => spawn(powershell(), ["-NoProfile", "-File", path.join(root, "scripts/offline/start-windows.ps1"), "-NoOpen"],
      { cwd: root, env: environment, stdio: "inherit", windowsHide: true })))(environment);
    child.once("exit", () => {
      childExited = true;
      // Unexpected startup failure still requests a cooperative drain, never a kill.
      if (!stopping) console.error("STARTUP_EXITED: inspect status and use the approved stop procedure; no readiness claimed.");
    });
    child.once("error", () => { childExited = true; console.error("STARTUP_FAILED: inspect status; no readiness claimed."); });
    return { server, record, directory, inventory };
  } catch (error) {
    clearInterval(monitor);
    server.close();
    // Keep a lease if anything might have launched; an unknown outcome is not success.
    if (!child) fs.unlinkSync(active);
    throw error;
  }
}

export async function request(root, options, inspect = probe) {
  const directory = controls(root), active = path.join(directory, "active.json");
  if (!fs.existsSync(active)) {
    assertListeners(inspect(), Object.values(settings(root)));
    // A missing lease cannot establish that a legacy/custom supervisor stopped.
    if (options.apply) throw Error("NO_MANAGED_SESSION_USE_COMMISSIONED_CONTROL");
    return summary("NO_MANAGED_SESSION", options.action);
  }
  ordinary(directory, true);
  ordinary(path.dirname(directory), true);
  const record = read(active);
  const snapshot = inspect();
  if (record.root !== root || record.schema !== 1 || !/^[a-f0-9]{64}$/.test(record.token || "") ||
      !same(record.owner, snapshot.rows.find(r => r.pid === record.owner?.pid)) || record.owner.sid !== snapshot.sid)
    throw Error("STALE_OR_FOREIGN_SESSION_REQUIRES_ADMIN_REVIEW");
  const expected = `\\\\.\\pipe\\gp-hub-${createHash("sha256").update(root.toLowerCase()).digest("hex").slice(0, 20)}-${record.token.slice(0, 16)}`;
  if (record.pipe !== expected) throw Error("CONTROL_PIPE_BINDING_CHANGED");
  return new Promise((resolve, reject) => {
    const socket = net.connect(record.pipe);
    socket.setTimeout(90000, () => { socket.destroy(); reject(Error("CONTROL_TIMEOUT_INSPECT_CURRENT_STATE")); });
    socket.once("error", () => reject(Error("CONTROL_UNAVAILABLE_NO_SIGNAL_SENT")));
    socket.once("connect", () => socket.write(JSON.stringify({ action: options.action, token: record.token, apply: options.apply,
      confirmNoActiveWork: options["confirm-no-active-work"], confirmUninstall: options["confirm-uninstall"] }) + "\n"));
    lineSocket(socket, response => { socket.destroy(); resolve(response); });
  });
}
export async function main(args) {
  if (args.includes("--help") || !args.length) {
    console.log("Windows Hub candidate: status|stop|uninstall [--root PATH], preview only.\nSTART AND APPLY BLOCKED: application teardown is not qualified.\nNo service/autostart registration, purge or forced termination.");
    return;
  }
  try {
    if (process.platform !== "win32") throw Error("RUN_ON_WINDOWS_TARGET");
    const options = parse([...args]), root = rootPath(options.root);
    assertExecutionQualified(options);
    if (options.action === "start") {
      await serve(root, options);
      console.log("MANAGED_SESSION_STARTED: startup is not readiness. Keep this terminal open; review runtime checks.");
    } else {
      const result = await request(root, options);
      console.log(JSON.stringify(result));
      if (!["PREVIEW", "NO_MANAGED_SESSION", "STOPPED", "DEACTIVATED_DATA_PRESERVED"].includes(result.status)) process.exitCode = 1;
    }
  } catch (error) { console.error(JSON.stringify({ status: "REFUSED_OR_INCOMPLETE", code: safeCode(error) })); process.exitCode = 1; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
