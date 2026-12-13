// Shared, dependency-free helpers for promoting the physically accepted Pi 1
// encoder and Mac Path C receiver into managed services. Every host effect goes
// through an injected `host` object so the procedures are testable off-target.
// These helpers never print credential values and never rotate identities.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { spawnSync } from "node:child_process";

export const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export const check = (ok, reason) => { if (!ok) throw Error(reason); };
export const HEX64 = /^[a-f0-9]{64}$/;

/** Real host adapter. Tests substitute a fake with the same shape. */
export function realHost() {
  return {
    platform: process.platform,
    arch: process.arch,
    euid: process.geteuid?.() ?? -1,
    rootUid: 0,
    home: os.homedir(),
    uid: process.getuid?.() ?? -1,
    hostname: () => os.hostname(),
    now: () => new Date(),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    run(command, args, options = {}) {
      check(path.isAbsolute(command), "COMMAND_MUST_BE_ABSOLUTE");
      const result = spawnSync(command, args, {
        encoding: "utf8", timeout: options.timeoutMs ?? 60_000,
        env: { PATH: "/usr/sbin:/usr/bin:/sbin:/bin", LANG: "C", ...(options.env ?? {}) },
      });
      return { status: result.status ?? -1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
    },
    request: httpRequest,
    tcpConnect,
    /** SHA-256 of the platform machine identity; never reported in full by itself. */
    machineIdentitySha256() {
      if (process.platform === "linux") return sha256(Buffer.from(fs.readFileSync("/etc/machine-id", "utf8").trim()));
      if (process.platform === "darwin") {
        const out = spawnSync("/usr/sbin/ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], { encoding: "utf8" }).stdout ?? "";
        const match = /"IOPlatformUUID" = "([0-9A-F-]{36})"/.exec(out);
        check(match, "MACHINE_IDENTITY_UNAVAILABLE");
        return sha256(Buffer.from(match[1]));
      }
      throw Error("UNSUPPORTED_PLATFORM");
    },
  };
}

/** Bounded HTTP(S) request. Never follows redirects; CA is explicit, never disabled. */
export function httpRequest({ url, method = "GET", caFile, timeoutMs = 5000, body }) {
  return new Promise(resolve => {
    const target = new URL(url);
    const client = target.protocol === "https:" ? https : http;
    const options = { method, timeout: timeoutMs, headers: { "content-type": "application/json" } };
    if (target.protocol === "https:" && caFile) options.ca = fs.readFileSync(caFile);
    const req = client.request(target, options, res => {
      const chunks = []; let size = 0;
      res.on("data", chunk => { size += chunk.length; if (size <= 65536) chunks.push(chunk); });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("timeout", () => req.destroy(Error("TIMEOUT")));
    req.on("error", error => resolve({ status: 0, error: error.code || error.message, body: "" }));
    req.end(body ?? undefined);
  });
}

/** Loopback TCP connect probe; used when another account's listener PID is not visible. */
export function tcpConnect(port, timeoutMs = 1500) {
  return new Promise(resolve => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const done = ok => { socket.destroy(); resolve(ok); };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.on("connect", () => done(true));
    socket.on("error", () => done(false));
  });
}

export function readRegular(file, maxBytes, reason) {
  check(typeof file === "string" && path.isAbsolute(file), `${reason}_PATH_MUST_BE_ABSOLUTE`);
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  check(st && st.isFile() && !st.isSymbolicLink() && st.size > 0 && st.size <= maxBytes, reason);
  return fs.readFileSync(file);
}

/** Owner-only regular file, single link, owned by the expected UID. */
export function assertOwnerOnly(file, expectedUid, reason) {
  check(path.isAbsolute(file), `${reason}_PATH_MUST_BE_ABSOLUTE`);
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  check(st && st.isFile() && !st.isSymbolicLink(), `${reason}_MISSING_OR_SYMLINK`);
  check(st.nlink === 1, `${reason}_HARD_LINKED`);
  check((st.mode & 0o077) === 0, `${reason}_NOT_OWNER_ONLY`);
  check(st.uid === expectedUid, `${reason}_WRONG_OWNER`);
  return st;
}

/** Private directory (0700 or stricter), no symlink, owned by the expected UID. */
export function assertPrivateDirectory(dir, expectedUid, reason) {
  check(path.isAbsolute(dir), `${reason}_PATH_MUST_BE_ABSOLUTE`);
  const st = fs.lstatSync(dir, { throwIfNoEntry: false });
  check(st && st.isDirectory() && !st.isSymbolicLink(), `${reason}_MISSING_OR_SYMLINK`);
  check((st.mode & 0o077) === 0 && st.uid === expectedUid, `${reason}_NOT_PRIVATE`);
}

/** Not writable by group/other; used for immutable runtime directories. */
export function assertNotGroupWorldWritable(file, reason) {
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  check(st && !st.isSymbolicLink() && (st.mode & 0o022) === 0, reason);
}

/**
 * Parse KEY=VALUE env-file lines. Values are returned to the caller for policy
 * checks; callers must only ever report key names and non-secret values.
 */
export function parseEnvFile(text) {
  const values = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    check(match, "ENV_FILE_UNPARSEABLE_LINE");
    let value = match[2];
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    check(!values.has(match[1]), `ENV_FILE_DUPLICATE_KEY_${match[1]}`);
    values.set(match[1], value);
  }
  return values;
}

/**
 * Validate a Path C trust policy for promotion. The policy must be the reviewed
 * public trust file: no private material, absolute private state directory and,
 * by default, an empty activeAdmissionHashes list.
 */
export function checkPathCPolicy(text, { role, nodeId, allowActiveAdmissions = false }) {
  check(!/PRIVATE KEY/.test(text), "POLICY_CONTAINS_PRIVATE_KEY");
  const policy = JSON.parse(text);
  for (const field of ["owner", "workspace", "sourceNode", "receiverNode", "sourcePublicKey", "receiverPublicKey", "operatorPublicKey", "stateDirectory"])
    check(typeof policy[field] === "string" && policy[field].length > 0, `POLICY_FIELD_${field}`);
  check(policy.sourceNode !== policy.receiverNode, "POLICY_SOURCE_EQUALS_RECEIVER");
  const keys = ["sourcePublicKey", "receiverPublicKey", "operatorPublicKey"].map(field => {
    const key = crypto.createPublicKey(policy[field]);
    check(key.asymmetricKeyType === "ed25519", `POLICY_${field}_NOT_ED25519`);
    return sha256(key.export({ type: "spki", format: "der" }));
  });
  check(new Set(keys).size === 3, "POLICY_ROLE_KEYS_NOT_DISTINCT");
  check(path.isAbsolute(policy.stateDirectory), "POLICY_STATE_DIRECTORY_NOT_ABSOLUTE");
  check(Array.isArray(policy.activeAdmissionHashes), "POLICY_ACTIVE_ADMISSIONS_MISSING");
  check(policy.activeAdmissionHashes.every(h => HEX64.test(h)), "POLICY_ACTIVE_ADMISSIONS_INVALID");
  check(allowActiveAdmissions || policy.activeAdmissionHashes.length === 0, "POLICY_ACTIVE_ADMISSIONS_NOT_EMPTY");
  if (role === "encoder") {
    check(policy.sourceNode === nodeId, "POLICY_SOURCE_NODE_MISMATCH");
    const url = new URL(policy.receiverUrl ?? "");
    check(url.protocol === "https:" && url.pathname === "/path-c/receive" && !url.search && !url.hash &&
      !url.username && !url.password, "POLICY_RECEIVER_URL_NOT_APPROVED_HTTPS_ROUTE");
  } else {
    check(policy.receiverNode === nodeId, "POLICY_RECEIVER_NODE_MISMATCH");
  }
  return {
    owner: policy.owner, workspace: policy.workspace, sourceNode: policy.sourceNode,
    receiverNode: policy.receiverNode, receiverUrl: policy.receiverUrl ?? null,
    stateDirectory: policy.stateDirectory, activeAdmissionCount: policy.activeAdmissionHashes.length,
    sourceKeyId: keys[0], receiverKeyId: keys[1], operatorKeyId: keys[2],
  };
}

/** Existing Path C state must already be private to the service account; absent is allowed (runtime creates 0700). */
export function checkStateDirectory(dir, expectedUid) {
  const st = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!st) return { exists: false };
  check(st.isDirectory() && !st.isSymbolicLink() && st.uid === expectedUid && (st.mode & 0o077) === 0,
    "PATH_C_STATE_DIRECTORY_NOT_PRIVATE_TO_SERVICE");
  return { exists: true };
}

/** Exact-target approval string: `<hostname>:<first 12 hex of machine-identity SHA-256>`. */
export function expectedApproval(target) {
  check(typeof target?.hostname === "string" && target.hostname.length > 0, "TARGET_HOSTNAME_REQUIRED");
  check(HEX64.test(target?.machineIdentitySha256 ?? ""), "TARGET_MACHINE_IDENTITY_SHA256_REQUIRED");
  return `${target.hostname}:${target.machineIdentitySha256.slice(0, 12)}`;
}

export function bindTarget(target, live, approval, { requireApproval }) {
  check(live.hostname === target.hostname, "TARGET_HOSTNAME_MISMATCH");
  check(live.machineIdentitySha256 === target.machineIdentitySha256, "TARGET_MACHINE_IDENTITY_MISMATCH");
  if (requireApproval) check(approval === expectedApproval(target), "EXACT_TARGET_APPROVAL_MISSING_OR_WRONG");
}

export function timestamp(host) {
  return host.now().toISOString().replace(/[:.]/g, "-");
}

/** Create a new private evidence/backup directory outside the managed paths. */
export function createBackupDirectory(root, name, forbiddenPrefixes) {
  check(path.isAbsolute(root), "BACKUP_ROOT_NOT_ABSOLUTE");
  const resolved = path.resolve(root);
  for (const prefix of forbiddenPrefixes)
    check(resolved !== prefix && !resolved.startsWith(`${prefix}/`), "BACKUP_ROOT_INSIDE_MANAGED_PATH");
  fs.mkdirSync(resolved, { recursive: true, mode: 0o700 });
  const st = fs.lstatSync(resolved);
  check(st.isDirectory() && !st.isSymbolicLink() && (st.mode & 0o077) === 0, "BACKUP_ROOT_NOT_PRIVATE");
  const dir = path.join(resolved, name);
  fs.mkdirSync(dir, { mode: 0o700 }); // exclusive: never reuse an existing backup
  fs.mkdirSync(path.join(dir, "receipts"), { mode: 0o700 });
  return dir;
}

export function writePrivate(file, data) {
  const fd = fs.openSync(file, "wx", 0o600);
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

/** Atomic same-directory replace with explicit mode. */
export function atomicReplace(file, data, mode) {
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.promotion-${process.pid}-${Date.now()}`);
  const fd = fs.openSync(temp, "wx", mode);
  try { fs.writeFileSync(fd, data); fs.fchmodSync(fd, mode); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file);
  const dir = fs.openSync(path.dirname(file), "r");
  try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
}

/**
 * Write an operational receipt. Receipts are checksummed local records, not
 * signatures and not physical acceptance by themselves.
 */
export function writeReceipt(backupDir, operation, host, body) {
  const record = {
    schema: "gp.nucleus.managed-service-receipt.v1",
    operation, recordedAt: host.now().toISOString(), ...body,
    evidenceClass: "Unsigned local operational record; checksum is not a signature",
  };
  const text = `${JSON.stringify(record, null, 2)}\n`;
  if (backupDir) {
    const file = path.join(backupDir, "receipts", `${timestamp(host)}-${operation}.json`);
    writePrivate(file, text);
    record.receiptFile = file;
    record.receiptSha256 = sha256(Buffer.from(text));
  }
  return record;
}

/** Poll a loopback /health endpoint until it reports the expected role and node. */
export async function waitForHealth(host, url, { mode, nodeId, attempts = 30, intervalMs = 500 }) {
  let last = { status: 0 };
  for (let i = 0; i < attempts; i += 1) {
    last = await host.request({ url, timeoutMs: 2000 });
    if (last.status === 200) {
      try {
        const body = JSON.parse(last.body);
        if (body.ok === true && body.mode === mode && body.nodeId === nodeId)
          return { ok: true, mode: body.mode, nodeId: body.nodeId, codebookArtifactDigest: body.codebookArtifactDigest ?? null };
      } catch { /* keep polling */ }
    }
    await host.sleep(intervalMs);
  }
  return { ok: false, lastStatus: last.status, lastError: last.error ?? null };
}

/**
 * Prove an authenticated Path C route reaches a live field process without
 * presenting credentials: the field server must answer 401 JSON. 502/503/504
 * means the gateway upstream is down; anything else is not the expected route.
 */
export async function probeUnauthenticatedRoute(host, url, caFile) {
  const result = await host.request({ url, method: "POST", caFile, body: "{}" });
  let fieldAuth = false;
  try { fieldAuth = result.status === 401 && /field API authentication required/.test(JSON.parse(result.body).error ?? ""); } catch { /* not JSON */ }
  return { url, status: result.status, error: result.error ?? null, reachedFieldProcess: fieldAuth };
}

export function parseArgs(argv, flags) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) { out._.push(arg); continue; }
    const name = arg.slice(2);
    if (flags.boolean?.includes(name)) { out[name] = true; continue; }
    check(flags.value?.includes(name) && i + 1 < argv.length, `UNKNOWN_OR_INCOMPLETE_ARGUMENT_${name}`);
    out[name] = argv[++i];
  }
  return out;
}
