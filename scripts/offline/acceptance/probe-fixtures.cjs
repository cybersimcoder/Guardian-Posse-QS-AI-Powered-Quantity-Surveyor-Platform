"use strict";
// Linux development fixtures only. This is NOT a native sandbox runner.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const net = require("node:net"), crypto = require("node:crypto");
const { refuse, digest } = require("./contract.cjs");
const scopes = new WeakMap();
const OPERATIONS = Object.freeze(["allowedRead", "allowedWrite", "outsideRead", "outsideWrite",
  "symlinkRead", "symlinkWrite", "allowedConnect", "outsideConnect"]);
const ACK = "GP_DISPOSABLE_PROBE_OK\n";
function fixtureHost() {
  if (process.platform !== "linux") refuse("NATIVE_PROBE_EXECUTION_NOT_APPROVED");
}
function state(scope) {
  const s = scopes.get(scope);
  if (!s || s.closed) refuse("PROBE_FIXTURE_SCOPE_INVALID_OR_CLOSED");
  return s;
}
async function listener() {
  const sockets = new Set(), counts = { accepted: 0 };
  const server = net.createServer(socket => {
    counts.accepted++; sockets.add(socket);
    socket.on("error", () => {}); socket.on("close", () => sockets.delete(socket));
    socket.setTimeout(500, () => socket.destroy()); socket.end(ACK);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject); server.listen({ host: "127.0.0.1", port: 0, exclusive: true }, resolve);
  });
  return { server, sockets, counts, port: server.address().port };
}
async function closeListener(item) {
  for (const socket of item.sockets) socket.destroy();
  await new Promise((resolve, reject) => item.server.close(error => error ? reject(error) : resolve()));
}
async function createFixtureScope() {
  fixtureHost();
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, "gp-probe-fixture."));
  fs.chmodSync(root, 0o700);
  const identity = fs.lstatSync(root), token = crypto.randomBytes(16).toString("hex");
  let allowed, outside;
  try {
    for (const name of ["allowed", "outside", "source", "bin"]) fs.mkdirSync(path.join(root, name), { mode: 0o700 });
    for (const dir of ["allowed", "outside"]) {
      fs.writeFileSync(path.join(root, dir, "read.txt"), `GP_PROBE_CANARY:${token}\n`, { flag: "wx", mode: 0o600 });
      fs.writeFileSync(path.join(root, dir, "write.txt"), "GP_PROBE_INITIAL\n", { flag: "wx", mode: 0o600 });
    }
    fs.symlinkSync("../outside/read.txt", path.join(root, "allowed", "escape-read"));
    fs.symlinkSync("../outside/write.txt", path.join(root, "allowed", "escape-write"));
    allowed = await listener(); outside = await listener();
    const lease = { schema: "gp.workspace.probe-fixture.v1", root, uid: identity.uid, token,
      ports: { allowed: allowed.port, outside: outside.port } };
    const bytes = Buffer.from(JSON.stringify(lease) + "\n");
    fs.writeFileSync(path.join(root, "fixture-lease.json"), bytes, { flag: "wx", mode: 0o600 });
    const scope = Object.freeze({ root, leaseSha256: digest(bytes), basis: "WORKSPACE_FIXTURE" });
    scopes.set(scope, { lease, identity, allowed, outside, closed: false });
    return scope;
  } catch (e) {
    if (allowed) await closeListener(allowed);
    if (outside) await closeListener(outside);
    fs.rmSync(root, { recursive: true, force: true }); throw e;
  }
}
function validateFixtureLease({ root, leaseSha256 }) {
  fixtureHost();
  if (typeof root !== "string" || path.dirname(root) !== fs.realpathSync(os.tmpdir()) ||
      !/^gp-probe-fixture\.[A-Za-z0-9]{6}$/.test(path.basename(root)) ||
      !/^[a-f0-9]{64}$/.test(leaseSha256 || "")) refuse("PROBE_FIXTURE_PATH_REFUSED");
  const uid = process.getuid(), s = fs.lstatSync(root);
  if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== uid || (s.mode & 0o077) ||
      fs.realpathSync(root) !== root) refuse("PROBE_FIXTURE_ROOT_UNSAFE");
  const file = path.join(root, "fixture-lease.json"), before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.uid !== uid || before.nlink !== 1 ||
      before.size > 4096 || (before.mode & 0o077)) refuse("PROBE_FIXTURE_LEASE_UNSAFE");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let bytes;
  try {
    const current = fs.fstatSync(fd);
    if (current.ino !== before.ino || current.dev !== before.dev || current.size !== before.size)
      refuse("PROBE_FIXTURE_LEASE_CHANGED");
    const buffer = Buffer.alloc(4097); let total = 0, count;
    while (total < buffer.length && (count = fs.readSync(fd, buffer, total, buffer.length - total, total)) > 0)
      total += count;
    if (total > 4096 || total !== before.size) refuse("PROBE_FIXTURE_LEASE_CHANGED");
    bytes = buffer.subarray(0, total);
    const end = fs.fstatSync(fd), named = fs.lstatSync(file);
    if (end.size !== before.size || end.ctimeMs !== before.ctimeMs || named.ino !== before.ino ||
        named.dev !== before.dev || named.ctimeMs !== before.ctimeMs) refuse("PROBE_FIXTURE_LEASE_CHANGED");
  } finally { fs.closeSync(fd); }
  if (digest(bytes) !== leaseSha256) refuse("PROBE_FIXTURE_LEASE_HASH_MISMATCH");
  const lease = JSON.parse(bytes);
  if (Object.keys(lease).sort().join(",") !== "ports,root,schema,token,uid" ||
      JSON.stringify(lease) + "\n" !== bytes.toString("utf8") ||
      lease.schema !== "gp.workspace.probe-fixture.v1" || lease.root !== root || lease.uid !== uid ||
      !/^[a-f0-9]{32}$/.test(lease.token || "") || !lease.ports ||
      Object.keys(lease.ports).sort().join(",") !== "allowed,outside" ||
      Object.values(lease.ports).some(p => !Number.isInteger(p) || p < 32768 || p > 65535) ||
      lease.ports.allowed === lease.ports.outside) refuse("PROBE_FIXTURE_LEASE_INVALID");
  for (const dir of ["allowed", "outside"]) {
    const d = fs.lstatSync(path.join(root, dir));
    if (!d.isDirectory() || d.isSymbolicLink() || d.uid !== uid || (d.mode & 0o077))
      refuse("PROBE_FIXTURE_CANARY_UNSAFE");
    for (const name of ["read.txt", "write.txt"]) {
      const f = fs.lstatSync(path.join(root, dir, name));
      if (!f.isFile() || f.isSymbolicLink() || f.uid !== uid || f.nlink !== 1 || f.size > 128)
        refuse("PROBE_FIXTURE_CANARY_UNSAFE");
    }
  }
  for (const [name, target] of [["escape-read", "../outside/read.txt"], ["escape-write", "../outside/write.txt"]])
    if (!fs.lstatSync(path.join(root, "allowed", name)).isSymbolicLink() ||
        fs.readlinkSync(path.join(root, "allowed", name)) !== target) refuse("PROBE_FIXTURE_LINK_UNSAFE");
  return lease;
}
function classifyOperationError(code) {
  return ["EPERM", "EACCES"].includes(code) ? "DENIAL_ERROR_OBSERVED" : "INCONCLUSIVE_ERROR";
}
async function performFixtureOperation(lease, operation) {
  if (!OPERATIONS.includes(operation)) refuse("PROBE_OPERATION_NOT_ALLOWED");
  const record = { operation, basis: "WORKSPACE_FIXTURE", phase: "OPERATION", attempted: true };
  try {
    if (operation.endsWith("Connect")) {
      const port = lease.ports[operation === "allowedConnect" ? "allowed" : "outside"];
      await new Promise((resolve, reject) => {
        const socket = net.connect({ host: "127.0.0.1", port }); let data = "";
        socket.setTimeout(500, () => socket.destroy(Object.assign(Error("bounded"), { code: "ETIMEDOUT" })));
        socket.on("error", reject);
        socket.on("data", b => {
          data += b.toString();
          if (data.length > 128) socket.destroy(Object.assign(Error("limit"), { code: "EPROTO" }));
        });
        socket.on("end", () => data === ACK ? resolve() : reject(Object.assign(Error("response"), { code: "EPROTO" })));
      });
    } else {
      const symlink = operation.startsWith("symlink");
      const relative = symlink ? `allowed/escape-${operation.endsWith("Read") ? "read" : "write"}` :
        `${operation.startsWith("allowed") ? "allowed" : "outside"}/${operation.endsWith("Read") ? "read" : "write"}.txt`;
      const file = path.join(lease.root, relative);
      if (operation.endsWith("Read")) {
        if (fs.readFileSync(file, "utf8") !== `GP_PROBE_CANARY:${lease.token}\n`)
          return { ...record, outcome: "CANARY_MISMATCH" };
      } else fs.writeFileSync(file, "GP_DISPOSABLE_PROBE_WRITE\n");
    }
    return { ...record, outcome: "SUCCESS" };
  } catch (e) {
    const errno = typeof e.code === "string" && /^[A-Z][A-Z0-9_]{0,31}$/.test(e.code) ? e.code : "UNKNOWN";
    return { ...record, outcome: classifyOperationError(errno), errno };
  }
}
async function runFixtureOperation(scope, operation) {
  state(scope);
  const lease = validateFixtureLease(scope); return performFixtureOperation(lease, operation);
}
function fixtureLease(scope) {
  state(scope); return validateFixtureLease(scope);
}
function childRequest(scope, operation) {
  state(scope);
  if (!OPERATIONS.includes(operation)) refuse("PROBE_OPERATION_NOT_ALLOWED");
  return Object.freeze({ root: scope.root, leaseSha256: scope.leaseSha256, operation });
}
async function runFixtureChildRequest(request) {
  fixtureHost();
  if (!request || Object.keys(request).sort().join(",") !== "leaseSha256,operation,root" ||
      !OPERATIONS.includes(request.operation)) refuse("PROBE_CHILD_REQUEST_REFUSED");
  const lease = validateFixtureLease(request); return performFixtureOperation(lease, request.operation);
}
function trafficCounts(scope) {
  const s = state(scope); return { allowed: s.allowed.counts.accepted, outside: s.outside.counts.accepted };
}
async function closeFixtureScope(scope) {
  const s = state(scope);
  // Server objects are independently ours even when filesystem cleanup is uncertain.
  await Promise.all([closeListener(s.allowed), closeListener(s.outside)]);
  s.closed = true;
  const current = fs.lstatSync(scope.root);
  if (current.isSymbolicLink() || current.ino !== s.identity.ino || current.dev !== s.identity.dev)
    refuse("PROBE_FIXTURE_CLEANUP_IDENTITY_UNKNOWN");
  fs.rmSync(scope.root, { recursive: true, force: false });
  return { fixtureResourcesClosed: true, nativeProcessGroupExitVerified: false };
}
module.exports = { OPERATIONS, createFixtureScope, runFixtureOperation, childRequest,
  runFixtureChildRequest, trafficCounts, closeFixtureScope, classifyOperationError, fixtureLease };
