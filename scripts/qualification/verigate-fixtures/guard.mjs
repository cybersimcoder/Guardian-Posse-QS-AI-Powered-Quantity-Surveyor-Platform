import fs from "node:fs";
import net from "node:net";
import tls from "node:tls";
import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import dgram from "node:dgram";
import dns from "node:dns";
import child from "node:child_process";
import worker from "node:worker_threads";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const directory = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(directory, "../../..");
const readRoots = [
  directory, path.join(root, "package.json"),
  path.join(root, "lib/nucleus-sdk/package.json"),
  ...["codec", "fastCodec", "codebookBuilder"].map(n => path.join(root, `lib/nucleus-sdk/src/${n}.ts`)),
];
const imports = process.execArgv.filter(v => v.startsWith("--import="));
const reads = process.execArgv.filter(v => v.startsWith("--allow-fs-read=")).map(v => v.slice(16));
if (!process.permission || !process.execArgv.includes("--permission") ||
    ["child", "worker", "addons", "wasi", "fs.write"].some(scope => process.permission.has(scope)) ||
    process.execArgv.some(v => !["--permission", "--disable-warning=ExperimentalWarning"].includes(v) &&
      !v.startsWith("--allow-fs-read=") && !v.startsWith("--import=")) ||
    imports.length !== 1 || imports[0] !== `--import=${fileURLToPath(import.meta.url)}` ||
    reads.length !== readRoots.length || reads.some(v => !readRoots.includes(v)) ||
    readRoots.some(v => !reads.includes(v))) {
  process.stderr.write("FIXTURE_GUARD_REQUIRED: use the supplied run.sh; no permissive runtime flags are supported.\n");
  process.exit(1);
}

// run.sh starts Node with PATH only, preventing injected preloads/debug outputs.
// Remove that final variable too before any component code is evaluated.
for (const name of Object.keys(process.env)) delete process.env[name];

const attempts = [];
let expectedApi = null;
let violated = false;
function deny(api) {
  const expected = expectedApi === api;
  attempts.push(Object.freeze({ api, expected, decision: "DENIED" }));
  if (!expected) violated = true;
  const error = new Error("FIXTURE_BOUNDARY_DENIED");
  error.code = "FIXTURE_BOUNDARY_DENIED";
  error.api = api;
  throw error; // Never log call arguments, paths, URLs, environment or keys.
}
function block(object, name, api) {
  if (typeof object?.[name] === "function") {
    Object.defineProperty(object, name, {
      value: function () { return deny(api); }, configurable: false, writable: false,
    });
  }
}
for (const [object, names, prefix] of [
  [net, ["connect", "createConnection", "createServer"], "net"],
  [net.Socket.prototype, ["connect"], "net.Socket"],
  [net.Server.prototype, ["listen"], "net.Server"],
  [tls, ["connect", "createServer"], "tls"],
  [http, ["request", "get", "createServer"], "http"],
  [https, ["request", "get", "createServer"], "https"],
  [http2, ["connect", "createServer", "createSecureServer"], "http2"],
  [dgram, ["createSocket"], "dgram"],
  [dgram.Socket.prototype, ["send", "bind", "connect"], "dgram.Socket"],
  [child, ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"], "child_process"],
  [child.ChildProcess.prototype, ["spawn"], "child_process.ChildProcess"],
  [worker, ["Worker"], "worker_threads"],
  [process, ["execve", "dlopen", "binding", "_linkedBinding"], "process"],
]) for (const name of names) block(object, name, `${prefix}.${name}`);
for (const [object, prefix] of [
  [dns, "dns"], [dns.promises, "dns.promises"],
  [dns.Resolver.prototype, "dns.Resolver"],
  [dns.promises.Resolver.prototype, "dns.promises.Resolver"],
]) {
  for (const name of Object.getOwnPropertyNames(object))
    if (/^(resolve|lookup|reverse)/.test(name)) block(object, name, `${prefix}.${name}`);
}
const writes = [
  "write", "writeSync", "writeFile", "writeFileSync", "appendFile", "appendFileSync",
  "truncate", "truncateSync", "ftruncate", "ftruncateSync", "rename", "renameSync",
  "mkdir", "mkdirSync", "mkdtemp", "mkdtempSync", "rm", "rmSync", "rmdir", "rmdirSync",
  "unlink", "unlinkSync", "link", "linkSync", "symlink", "symlinkSync",
  "chmod", "chmodSync", "chown", "chownSync", "utimes", "utimesSync",
  "copyFile", "copyFileSync", "cp", "cpSync", "createWriteStream",
];
const writeInheritedDescriptor = fs.writeSync;
for (const name of writes) if (name !== "writeSync") block(fs, name, `fs.${name}`);
Object.defineProperty(fs, "writeSync", {
  configurable: false, writable: false,
  value: function (fd, ...args) {
    // Node's SyncWriteStream uses this when an operator redirects stdout/stderr.
    // Never open a path or allow another inherited descriptor.
    if (fd !== 1 && fd !== 2) return deny("fs.writeSync");
    return Reflect.apply(writeInheritedDescriptor, this, [fd, ...args]);
  },
});
// fs.promises is mutable; the ESM namespace itself is not.
for (const name of writes) block(fs.promises, name, `fs.promises.${name}`);
const realpath = fs.realpathSync.native;
function allowedPath(value) {
  try {
    if (typeof value === "number") return false;
    const absolute = path.resolve(value instanceof URL ? fileURLToPath(value) : String(value));
    const permitted = file => file === directory || file.startsWith(`${directory}${path.sep}`) ||
      readRoots.includes(file);
    return permitted(absolute) && permitted(realpath(absolute));
  } catch { return false; }
}
for (const [object, prefix] of [[fs, "fs"], [fs.promises, "fs.promises"]]) {
  for (const name of ["readFile", "readFileSync", "createReadStream", "open", "openSync"]) {
    const original = object[name];
    if (typeof original !== "function") continue;
    Object.defineProperty(object, name, {
      configurable: false, writable: false,
      value: function (file, ...args) {
        if (!allowedPath(file) || (name.startsWith("open") &&
            !["r", "rs", 0, undefined].includes(args[0]))) return deny(`${prefix}.${name}`);
        return Reflect.apply(original, this, [file, ...args]);
      },
    });
  }
}
for (const name of ["fetch", "WebSocket", "EventSource"]) {
  Object.defineProperty(globalThis, name, {
    value: function () { return deny(`global.${name}`); }, configurable: false, writable: false,
  });
}
syncBuiltinESMExports();

export async function expectDenial(api, action) {
  if (expectedApi !== null) throw Error("NESTED_DENIAL_PROBE");
  expectedApi = api;
  const before = attempts.length;
  try {
    await action();
    throw Error("DENIAL_NOT_OBSERVED");
  } catch (error) {
    if (error.code !== "FIXTURE_BOUNDARY_DENIED" || error.api !== api ||
        attempts.length !== before + 1) throw Error("DENIAL_PROBE_FAILED");
  } finally { expectedApi = null; }
}
export function boundarySnapshot() {
  return {
    model: "trusted-bundled-code-api-guards-plus-node-permissions",
    osNetworkNamespace: false,
    network: "DENY", children: "DENY", workers: "DENY", filesystemWrites: "DENY",
    environmentCleared: Object.keys(process.env).length === 0,
    violated, attempts: [...attempts],
  };
}
