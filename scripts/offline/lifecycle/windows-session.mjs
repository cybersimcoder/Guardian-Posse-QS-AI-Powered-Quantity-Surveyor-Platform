// Shared, testable policy. No signal-by-name, signal-by-port, or force fallback.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const native = fileURLToPath(new URL("./windows-native.ps1", import.meta.url));
export const powershell = () => path.join(process.env.SystemRoot || "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe");
export function withoutInspector(snapshot, expected) {
  // spawnSync has reaped exactly this helper before returning its snapshot.
  // Exclude that exact identity only, never a process merely named PowerShell.
  const helper = snapshot.rows?.find(row => row.pid === expected.pid);
  if (!helper || helper.ppid !== expected.parentPid || helper.sid !== snapshot.sid ||
      !helper.birth || !Number.isFinite(Date.parse(helper.birth)) || !helper.executable ||
      helper.executable.toLowerCase() !== expected.executable.toLowerCase())
    throw Error("INSPECTOR_IDENTITY_UNAVAILABLE");
  if (!Array.isArray(snapshot.listeners) || snapshot.listeners.some(row => row.pid === helper.pid) ||
      snapshot.rows.some(row => row.ppid === helper.pid))
    throw Error("INSPECTOR_HAS_UNEXPECTED_RUNTIME_ACTIVITY");
  return { ...snapshot, rows: snapshot.rows.filter(row => row.pid !== helper.pid) };
}
export function probe() {
  const executable = powershell();
  const result = spawnSync(executable, ["-NoProfile", "-NonInteractive", "-File", native, "inventory"],
    { encoding: "utf8", timeout: 20000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
  if (result.error || result.status !== 0 || !Number.isSafeInteger(result.pid)) throw Error("PROCESS_INVENTORY_UNAVAILABLE");
  return withoutInspector(JSON.parse(result.stdout), { pid: result.pid, parentPid: process.pid, executable });
}
export function ordinary(file, directory = false) {
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile())) throw Error("UNSAFE_CONTROL_PATH");
  if (process.getuid && stat.uid !== process.getuid()) throw Error("FOREIGN_PATH_OWNER");
  return stat;
}
export function requestStop(file, token) {
  try { fs.writeFileSync(file, token, { flag: "wx", mode: 0o600 }); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    ordinary(file);
    if (fs.readFileSync(file, "utf8") !== token) throw Error("STOP_MARKER_BINDING_CHANGED");
  }
}
export function rootPath(input) {
  const root = path.resolve(input);
  // Reject junctions/symlinks at every existing ancestor, not just the leaf.
  for (let at = root; ; at = path.dirname(at)) {
    if (fs.lstatSync(at).isSymbolicLink()) throw Error("REPARSE_POINT_REFUSED");
    if (at === path.dirname(at)) break;
  }
  ordinary(root, true);
  ordinary(path.join(root, "scripts/offline/start-windows.ps1"));
  ordinary(path.join(root, ".env.offline"));
  return root;
}
export function settings(root) {
  const text = fs.readFileSync(path.join(root, ".env.offline"), "utf8");
  const values = {};
  for (const key of ["PORT", "GUARDIAN_PORT", "NUCLEUS_ENCODER_PORT", "NUCLEUS_DECODER_PORT"]) {
    const matches = [...text.matchAll(new RegExp(`^${key}=(.*)$`, "gm"))];
    if (matches.length > 1) throw Error("AMBIGUOUS_PORT_CONFIGURATION");
    const value = matches[0]?.[1].trim().replace(/^"([^"]*)"$/, "$1");
    if (value !== undefined && !/^[1-9]\d{0,4}$/.test(value)) throw Error("INVALID_PORT");
    values[key] = Number(value ?? ({ PORT: 8080, GUARDIAN_PORT: 5173, NUCLEUS_ENCODER_PORT: 7340, NUCLEUS_DECODER_PORT: 7341 })[key]);
    if (values[key] > 65535) throw Error("INVALID_PORT");
  }
  if (new Set(Object.values(values)).size !== 4) throw Error("AMBIGUOUS_PORT_CONFIGURATION");
  return values;
}
export const same = (a, b) => !!a && !!b && a.pid === b.pid && a.birth === b.birth &&
  !!a.birth && a.sid === b.sid && !!a.sid && a.executable === b.executable && !!a.executable;
export function tree(snapshot, leader) {
  if (!same(leader, snapshot.rows.find(r => r.pid === leader.pid)) || leader.sid !== snapshot.sid)
    throw Error("SUPERVISOR_IDENTITY_CHANGED");
  const members = new Map([[leader.pid, leader]]);
  let added = true;
  while (added) {
    added = false;
    for (const row of snapshot.rows) {
      if (!members.has(row.pid) && members.has(row.ppid)) {
        if (row.sid !== snapshot.sid || !row.birth || !row.executable ||
            !(Date.parse(row.birth) >= Date.parse(members.get(row.ppid).birth))) throw Error("CHILD_IDENTITY_UNAVAILABLE");
        members.set(row.pid, row); added = true;
      }
    }
  }
  return members;
}
export function assertListeners(snapshot, ports, members = new Map()) {
  if (!Array.isArray(snapshot.listeners)) throw Error("LISTENER_INSPECTION_UNAVAILABLE");
  if (snapshot.listeners.some(row => ports.includes(row.port) && !members.has(row.pid)))
    throw Error("UNOWNED_CONFIGURED_LISTENER");
}
export function protect(directory) {
  execFileSync(powershell(), ["-NoProfile", "-NonInteractive", "-File", native, "protect", "-Directory", directory],
    { windowsHide: true, timeout: 15000, stdio: "pipe" });
}
