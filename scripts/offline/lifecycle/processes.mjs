import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const sameProcess = (a, b) => Boolean(a && b && a.pid === b.pid &&
  a.uid === b.uid && a.birth === b.birth && !b.state.startsWith("Z"));

export function parseProcessTable(text) {
  const rows = new Map();
  for (const line of text.trim().split("\n")) {
    if (!line.trim()) continue;
    // macOS system daemons running as nobody (e.g. /usr/libexec/dhcp6d) report UID -2,
    // and exiting/zombie entries may have an empty comm column.
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(-?\d+)\s+(\S+\s+\S+\s+\d+\s+\d+:\d+:\d+\s+\d+)\s+(\S+)(?:\s+(.*))?$/);
    if (!m) throw Error("PROCESS_TABLE_UNRECOGNIZED");
    const row = { pid: +m[1], ppid: +m[2], uid: +m[3], birth: m[4].replace(/\s+/g, " "), state: m[5], executable: (m[6] || "").trim() };
    rows.set(row.pid, row);
  }
  return rows;
}

export function processTable() {
  const text = execFileSync("/bin/ps", ["-axo", "pid=,ppid=,uid=,lstart=,stat=,comm="], {
    encoding: "utf8", timeout: 5000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, LC_ALL: "C" },
  });
  return parseProcessTable(text);
}

export function cwd(pid) {
  try {
    if (process.platform === "linux") return fs.realpathSync(`/proc/${pid}/cwd`);
    const text = execFileSync("/usr/sbin/lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"], {
      encoding: "utf8", timeout: 5000, maxBuffer: 65536,
    });
    const names = text.split("\n").filter(line => line.startsWith("n"));
    if (names.length !== 1) return null;
    return fs.realpathSync(names[0].slice(1));
  } catch { return null; }
}

export function command(pid) {
  if (process.platform === "linux")
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean).join(" ");
  return execFileSync("/bin/ps", ["-p", String(pid), "-o", "command="], {
    encoding: "utf8", timeout: 5000, maxBuffer: 65536,
  }).trim();
}

export function isStartCommand(text, executable, root) {
  if (path.basename(executable) !== "bash") return false;
  for (const interpreter of new Set([executable, "bash", "/bin/bash", "/usr/bin/bash"])) {
    for (const file of [path.join(root, "scripts/offline/start.sh"), "scripts/offline/start.sh", "./scripts/offline/start.sh"]) {
      const prefix = `${interpreter} ${file}`;
      if (text !== prefix && !text.startsWith(`${prefix} `)) continue;
      const flags = text.slice(prefix.length).trim().split(/\s+/).filter(Boolean);
      if (flags.every(flag => ["--no-open", "--keep-running-not-ready"].includes(flag)) &&
          new Set(flags).size === flags.length) return true;
    }
  }
  return false;
}

export function findSupervisors(rows, root, uid, inspect = { cwd, command }) {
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

export function descendants(rows, roots, uid) {
  const selected = new Map(roots.map(row => [row.pid, row]));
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

/** Signal only live, same-owner, same-birth identities; never a port/name/PID-file guess. */
export async function terminate(identities, { timeoutMs = 12000, exclude = [], table = processTable, signal = process.kill } = {}) {
  const excluded = new Set([process.pid, ...exclude]);
  const signalled = new Set();
  const deadline = Date.now() + timeoutMs;
  let remaining = [];
  do {
    const rows = table();
    const live = [...identities.values()].filter(row => sameProcess(row, rows.get(row.pid)) && !excluded.has(row.pid));
    const expanded = descendants(rows, live, process.getuid());
    for (const [pid, row] of expanded) if (!excluded.has(pid)) identities.set(pid, row);
    remaining = [...identities.values()].filter(row => sameProcess(row, rows.get(row.pid)) && !excluded.has(row.pid));
    for (const row of remaining) {
      if (signalled.has(row.pid)) continue;
      // Re-read immediately before every signal to reject stale/reused PIDs.
      if (!sameProcess(row, table().get(row.pid))) continue;
      try { signal(row.pid, "SIGTERM"); }
      catch (error) { if (error.code !== "ESRCH") throw Error("PROCESS_SIGNAL_REFUSED"); }
      signalled.add(row.pid);
    }
    if (!remaining.length) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (Date.now() < deadline);
  if ([...identities.values()].some(row => !excluded.has(row.pid) && sameProcess(row, table().get(row.pid))))
    throw Error("STOP_INCOMPLETE_PROCESSES_STILL_RUNNING");
}
