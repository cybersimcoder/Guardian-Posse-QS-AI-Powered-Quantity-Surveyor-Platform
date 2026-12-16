import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";

export const fail = code => { throw Object.assign(Error(code), { code }); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
export const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export function nativeHost() {
  if (process.platform !== "darwin" || process.arch !== "arm64" ||
      !process.getuid?.() || Number(process.versions.node.split(".")[0]) < 22)
    fail("NATIVE_MAC_NODE22_USER_REQUIRED");
}

export function safePath(file, kind = "file", { lstat = fs.lstatSync } = {}) {
  const absolute = path.resolve(file);
  if (fs.realpathSync(absolute) !== absolute) fail("CANONICAL_OWNED_PATH_REQUIRED");
  const selected = lstat(absolute);
  if (selected.uid !== process.getuid() || selected.isSymbolicLink() ||
      (kind === "file" ? !selected.isFile() || selected.nlink !== 1 : !selected.isDirectory()))
    fail("OWNED_REGULAR_PATH_REQUIRED");
  for (let current = absolute;; current = path.dirname(current)) {
    const stat = lstat(current);
    if (stat.isSymbolicLink() || ![0, process.getuid()].includes(stat.uid) || (stat.mode & 0o022))
      fail("WRITABLE_OR_FOREIGN_PATH_COMPONENT");
    if (current === path.dirname(current)) break;
  }
  return absolute;
}

export function controlLocation(root, create = false) {
  const home = safePath(fs.realpathSync(os.homedir()), "directory");
  const parent = path.join(home, ".gp-api-control");
  if (create && !fs.existsSync(parent)) fs.mkdirSync(parent, { mode: 0o700 });
  safePath(parent, "directory");
  if (fs.statSync(parent).mode & 0o077) fail("PRIVATE_CONTROL_DIRECTORY_REQUIRED");
  const selected = path.join(parent, hash(root).slice(0, 24));
  if (create && !fs.existsSync(selected)) fs.mkdirSync(selected, { mode: 0o700 });
  safePath(selected, "directory");
  if (fs.statSync(selected).mode & 0o077) fail("PRIVATE_CONTROL_DIRECTORY_REQUIRED");
  const lease = path.join(selected, "active");
  const socket = path.join(lease, "api.sock");
  if (Buffer.byteLength(socket) + 1 > 104) fail("DARWIN_CONTROL_SOCKET_PATH_TOO_LONG");
  return { selected, lease, socket, record: path.join(lease, "manager.json") };
}

export function processRows() {
  const text = execFileSync("/bin/ps", ["-axo", "pid=,pgid=,uid=,lstart=,stat="], {
    encoding: "utf8", timeout: 5000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, LC_ALL: "C" },
  });
  return text.trim().split("\n").map(line => {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+\d+:\d+:\d+\s+\d+)\s+(\S+)\s*$/);
    if (!m) fail("PROCESS_GROUP_TABLE_UNRECOGNIZED");
    return { pid: +m[1], pgid: +m[2], uid: +m[3], birth: m[4].replace(/\s+/g, " "), state: m[5] };
  });
}

export function sourceDigest(root, validatePath = safePath) {
  const files = [];
  const walk = directory => {
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      if (["node_modules", "dist", ".git"].includes(item.name)) continue;
      const file = path.join(directory, item.name);
      if (item.isSymbolicLink()) fail("SOURCE_LINK_NOT_SUPPORTED");
      if (item.isDirectory()) walk(file);
      else if (/\.(?:ts|tsx|js|mjs|json)$/.test(item.name)) {
        validatePath(file);
        files.push([path.relative(root, file), hash(fs.readFileSync(file))]);
      }
    }
  };
  walk(path.join(root, "artifacts/api-server/src"));
  walk(path.join(root, "lib"));
  for (const file of ["artifacts/api-server/package.json", "pnpm-lock.yaml"]) {
    validatePath(path.join(root, file));
    files.push([file, hash(fs.readFileSync(path.join(root, file)))]);
  }
  return hash(JSON.stringify(files.sort((a, b) => a[0].localeCompare(b[0]))));
}

export function verifyDescriptor(root, descriptor, validatePath = safePath) {
  if (descriptor.kind === "source") {
    if (Object.keys(descriptor).some(key => !["kind", "digest"].includes(key))) fail("UNKNOWN_API_DESCRIPTOR_FIELD");
    if (descriptor.digest !== sourceDigest(root, validatePath)) fail("ORIGINAL_API_SOURCE_CHANGED");
  } else if (descriptor.kind === "compiled") {
    if (Object.keys(descriptor).some(key => !["kind", "entry", "sha256"].includes(key))) fail("UNKNOWN_API_DESCRIPTOR_FIELD");
    if (typeof descriptor.entry !== "string" || !path.isAbsolute(descriptor.entry) ||
        !descriptor.entry.endsWith("/artifacts/api-server/dist/index.mjs") ||
        !/^[a-f0-9]{64}$/.test(descriptor.sha256 ?? "")) fail("PINNED_COMPILED_API_REQUIRED");
    validatePath(descriptor.entry);
    if (fs.statSync(descriptor.entry).size > 256 * 1024 * 1024 ||
        hash(fs.readFileSync(descriptor.entry)) !== descriptor.sha256) fail("COMPILED_API_BYTES_CHANGED");
  } else fail("UNSUPPORTED_API_LAUNCH_KIND");
}

export function members(group, rows = processRows()) {
  const selected = rows.filter(row => row.pgid === group && !row.state.startsWith("Z"));
  if (selected.some(row => row.uid !== process.getuid())) fail("FOREIGN_PROCESS_IN_API_GROUP");
  return selected;
}

export function ownedMembers(child, rows = processRows()) {
  const group = members(child.identity.pid, rows);
  const leader = group.find(row => row.pid === child.identity.pid);
  if (leader && (leader.birth !== child.identity.birth || leader.uid !== child.identity.uid))
    fail("API_PROCESS_IDENTITY_CHANGED");
  child.observed ??= new Map([[child.identity.pid, child.identity]]);
  if (!leader && group.length && !group.some(row => {
    const previous = child.observed.get(row.pid);
    return previous?.birth === row.birth && previous.uid === row.uid;
  })) fail("API_GROUP_CONTINUITY_NOT_VERIFIED");
  for (const row of group) child.observed.set(row.pid, row);
  return group;
}

export async function stopGroup(child, { rows = processRows, signal = process.kill, timeoutMs = 10000 } = {}) {
  const group = ownedMembers(child, rows());
  if (!group.length) return;
  // detached:true established this isolated API group. Never signal a port,
  // shared Hub group, launchd label, nginx, or either field-service group.
  if (child.identity.pid === process.pid || child.identity.pgid !== child.identity.pid)
    fail("API_GROUP_ISOLATION_NOT_VERIFIED");
  const check = members(child.identity.pid, rows());
  // Scheduling state and ps enumeration order are not process identity.
  // Still reject every PID, group, owner or birth change before signalling.
  const identities = rows => rows.map(row =>
    JSON.stringify([row.pid, row.pgid, row.uid, row.birth])).sort();
  if (JSON.stringify(identities(group)) !== JSON.stringify(identities(check)))
    fail("API_GROUP_CHANGED_BEFORE_SIGNAL");
  signal(-child.identity.pid, "SIGTERM");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!members(child.identity.pid, rows()).length) return;
    await pause(50);
  }
  if (members(child.identity.pid, rows()).length) fail("API_GROUP_STOP_NOT_VERIFIED");
}

export function portOwners(port) {
  return execFileSync("/usr/sbin/lsof",
    ["-nP", "-a", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"],
    { encoding: "utf8", timeout: 2000, maxBuffer: 8192 })
    .trim().split(/\s+/).filter(Boolean).map(Number);
}

export function nativeAdapter({ root, port, pnpm, record, listeners = portOwners,
  fetchImpl = fetch, healthTimeoutMs = 15000, validatePath = safePath }) {
  const environment = { ...process.env }; // Never serialize or return values.
  return {
    verify: descriptor => verifyDescriptor(root, descriptor, validatePath),
    record,
    async launch(descriptor) {
      verifyDescriptor(root, descriptor, validatePath);
      const executable = descriptor.kind === "source" ? pnpm : process.execPath;
      const args = descriptor.kind === "source"
        ? ["--filter", "@workspace/api-server", "run", "dev"] : [descriptor.entry];
      const child = spawn(executable, args, { cwd: path.join(root, "artifacts/api-server"),
        env: environment, detached: true, stdio: "inherit" });
      let spawnError = false;
      child.once("error", () => { spawnError = true; });
      for (let i = 0; i < 50; i++) {
        if (spawnError || child.exitCode !== null || child.signalCode !== null) fail("API_SPAWN_FAILED");
        const identity = processRows().find(row => row.pid === child.pid);
        if (identity) {
          if (identity.uid !== process.getuid() || identity.pgid !== child.pid) fail("API_GROUP_ISOLATION_NOT_VERIFIED");
          return { child, identity };
        }
        await pause(20);
      }
      // A spawn whose identity could not be established must not permit
      // another launch. Retain it for explicit inspection rather than retry.
      fail("API_SPAWN_IDENTITY_NOT_VERIFIED");
    },
    stop: child => stopGroup(child),
    async healthy(child) {
      const deadline = Date.now() + healthTimeoutMs;
      while (Date.now() < deadline) {
        const group = ownedMembers(child);
        if (!group.length) return false;
        try {
          const owners = listeners(port);
          if (owners.length && owners.every(pid => group.some(row => row.pid === pid))) {
            const response = await fetchImpl(`http://127.0.0.1:${port}/health`, {
              redirect: "error", signal: AbortSignal.timeout(1500),
            });
            const good = response.status === 200 &&
              response.headers.get("content-type")?.split(";")[0].trim() === "application/json";
            await response.body?.cancel();
            if (good) return true;
          }
        } catch { /* Not ready yet; bounded timeout is a failure, never a pass. */ }
        await pause(150);
      }
      return false;
    },
  };
}
