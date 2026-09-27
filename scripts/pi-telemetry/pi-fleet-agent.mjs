#!/usr/bin/env node
/**
 * Signed GP Pi telemetry agent.  The private key and pending receipts never
 * leave the node; retries replay the exact receipt bytes accepted by signing.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DEFAULTS = {
  sovereign: { nodeId: "pi1-sovereign", role: "sovereign", label: "Sovereign Pi" },
  pentest: { nodeId: "pi2-pentesting", role: "pentest", label: "Pentesting Pi" },
};
const root = process.env.PI_FLEET_ROOT || "/var/lib/pi-fleet";
const configFile = process.env.PI_FLEET_CONFIG || "/etc/pi-fleet/agent.json";
const keyFile = path.join(root, "identity-ed25519.pem");
const stateFile = path.join(root, "chain.json");
const spool = path.join(root, "spool");
const sendLockFile = path.join(root, "sendOnce.lock");
const sendLockRecoveryFile = path.join(root, "sendOnce.lock-recovery");
const SEND_LOCK_WAIT_MS = 30_000;
const SEND_LOCK_POLL_MS = 25;
const HEARTBEAT_FRESHNESS_MS = 150_000;
export const HEARTBEAT_INTERVAL_MS = 30_000;
export const MIN_RETRY_DELAY_MS = 30_000;
export const MAX_RETRY_DELAY_MS = 5 * 60_000;
export const MAX_SPOOL_RECEIPTS = 512;
export const MAX_SPOOL_BYTES = 64 * 1024 * 1024;
const mode = (file) => fs.statSync(file).mode & 0o777;
let testOwnerOverride = null;
const expectedOwner = () => testOwnerOverride || { uid: 0, gid: 0 };
export function enableTestOwnerOverride() {
  if (process.env.NODE_ENV !== "test") throw new Error("test owner override is unavailable outside tests");
  testOwnerOverride = { uid: process.getuid?.() ?? 0, gid: process.getgid?.() ?? 0 };
}
const safeDir = (dir) => {
  const owner = expectedOwner();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chownSync(dir, owner.uid, owner.gid);
  fs.chmodSync(dir, 0o700);
};
function fsyncDirectory(dir) {
  const fd = fs.openSync(dir, fs.constants.O_RDONLY);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
const atomic = (file, text) => {
  const parent = path.dirname(file);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, "wx", 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  const owner = expectedOwner();
  fs.chownSync(tmp, owner.uid, owner.gid);
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, file);
  fsyncDirectory(parent);
};
export const readProtected = (file) => {
  const s = fs.lstatSync(file);
  if (!s.isFile() || s.isSymbolicLink() || s.uid !== expectedOwner().uid || mode(file) !== 0o600) {
    throw new Error(`unsafe protected file: ${file}`);
  }
  return fs.readFileSync(file, "utf8");
};
export const canonicalJson = (v) => {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(",")}}`;
};
export const signingPayload = (r) => canonicalJson({
  algorithm: r.algorithm, epochSeq: r.epochSeq, formatVersion: r.formatVersion,
  issuedAt: r.issuedAt, keyId: r.keyId, nodeId: r.nodeId, payload: r.payload,
  prevReceiptHash: r.prevReceiptHash,
});
export const receiptHash = (p) => crypto.createHash("sha256").update("GP-PI-RECEIPT-v1\0").update(p).digest("hex");
const endpoint = (base, route) => `${base.replace(/\/$/, "")}${route}`;
export function assertApiUrl(url) {
  let u; try { u = new URL(url); } catch { throw new Error("invalid API base URL"); }
  if (u.protocol === "https:") return url;
  const octets = u.hostname.split(".").map(Number);
  const ipv4 = octets.length === 4 && octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
  const privateIp = u.hostname === "localhost" || (ipv4 &&
    (octets[0] === 127 || octets[0] === 10 ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)));
  if (u.protocol === "http:" && privateIp) { process.stderr.write("WARNING: HTTP LAN transport is not secure; use HTTPS when available.\n"); return url; }
  throw new Error("HTTPS is required except for explicit RFC1918/loopback Hub URLs");
}
function identity() {
  safeDir(root);
  if (!fs.existsSync(keyFile)) {
    const pair = crypto.generateKeyPairSync("ed25519");
    atomic(keyFile, pair.privateKey.export({ type: "pkcs8", format: "pem" }));
  }
  const pem = readProtected(keyFile);
  const pub = crypto.createPublicKey(pem);
  return { pem, publicKeyPem: pub.export({ type: "spki", format: "pem" }).toString(), fingerprint: crypto.createHash("sha256").update(pub.export({ type: "spki", format: "der" })).digest("hex") };
}
function cfg() {
  const c = JSON.parse(readProtected(configFile));
  if (!c.apiBaseUrl || !c.nodeId || !c.role || !c.label) throw new Error("invalid agent configuration");
  if (c.homeId !== undefined && (c.role !== "sovereign" || !validHomeId(c.homeId))) throw new Error("invalid office Home ID in agent configuration");
  assertApiUrl(c.apiBaseUrl); return c;
}
export const validHomeId = (value) => typeof value === "string" && /^[A-Za-z0-9._:-]{2,128}$/.test(value);
export function withHomeId(config, homeId) {
  if (config.role !== "sovereign" || !validHomeId(homeId)) throw new Error("a valid Home ID can only be set on a Sovereign Pi");
  return { ...config, homeId };
}
export function setHomeId(homeId) {
  if (process.getuid?.() !== 0) throw new Error("set-home-id must be run as root on the physical Pi");
  const c = cfg();
  atomic(configFile, JSON.stringify(withHomeId(c, homeId)) + "\n");
}
async function post(url, body, headers = {}) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const error = new Error(`HTTP ${r.status}: ${data.error || "request failed"}`);
    error.name = "ApiResponseError";
    error.status = r.status;
    throw error;
  }
  return data;
}
export async function enroll(ticket) {
  if (!ticket || ticket.length > 512) throw new Error("missing enrollment ticket");
  const c = cfg(), id = identity();
  const result = await post(endpoint(c.apiBaseUrl, "/api/telemetry/pi2/enroll"), {
    nodeId: c.nodeId, keyId: `${c.nodeId}-ed25519`, publicKeyPem: id.publicKeyPem,
  }, { authorization: `Bearer ${ticket}` });
  if (result.key?.nodeId !== c.nodeId) throw new Error("enrollment identity mismatch");
  atomic(configFile, JSON.stringify({ ...c, keyId: `${c.nodeId}-ed25519`, enrolled: true }) + "\n");
}
export function isNetworkFailure(error) {
  const codes = new Set(["ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "EHOSTUNREACH",
    "EAI_AGAIN", "ENOTFOUND", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
  for (let current = error; current; current = current.cause) {
    if (current.name === "ApiResponseError" && current.status >= 500) return true;
    if (current.name === "AbortError" || current.name === "TimeoutError" ||
        (typeof current.code === "string" && codes.has(current.code))) return true;
  }
  // Node fetch also uses TypeError("fetch failed") for TLS verification failures.
  // Unknown causes must not be disguised as an offline network interruption.
  return error instanceof TypeError && !error.cause && /fetch failed/i.test(error.message);
}
export class SpoolCapacityError extends Error {
  constructor(message) {
    super(message);
    this.name = "SpoolCapacityError";
  }
}
export function spoolUsage(directory = spool) {
  const names = fs.readdirSync(directory).filter(name => /^\d+\.json$/.test(name));
  let bytes = 0;
  for (const name of names) {
    const file = path.join(directory, name);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== expectedOwner().uid || mode(file) !== 0o600) {
      throw new Error(`unsafe queued receipt: ${file}`);
    }
    bytes += stat.size;
  }
  return { receipts: names.length, bytes };
}
export function assertSpoolCapacity(directory = spool, incomingBytes = 0) {
  const usage = spoolUsage(directory);
  if (usage.receipts >= MAX_SPOOL_RECEIPTS || usage.bytes + incomingBytes > MAX_SPOOL_BYTES) {
    throw new SpoolCapacityError(
      `signed receipt spool is full (${usage.receipts}/${MAX_SPOOL_RECEIPTS} receipts, ${usage.bytes}/${MAX_SPOOL_BYTES} bytes); no heartbeat was discarded`,
    );
  }
  return usage;
}
function currentProcessIdentity(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const endOfCommand = stat.lastIndexOf(")");
    if (endOfCommand < 0) return null;
    const fields = stat.slice(endOfCommand + 1).trim().split(/\s+/);
    const startTime = fields[19];
    const bootId = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
    if (!startTime || !bootId) return null;
    return { startTime, bootId };
  } catch {
    return null;
  }
}
function readLockOwner(file) {
  try {
    const stat = fs.lstatSync(file);
    if (stat.uid !== expectedOwner().uid) {
      throw new Error(`unsafe lock owner: ${file}`);
    }
    let bytes;
    if (stat.isSymbolicLink()) {
      bytes = fs.readlinkSync(file);
    } else if (stat.isFile() && mode(file) === 0o600) {
      // Read files written by versions predating atomic symlink lock creation.
      bytes = fs.readFileSync(file, "utf8");
    } else {
      throw new Error(`unsafe lock owner: ${file}`);
    }
    const owner = JSON.parse(bytes);
    if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0 ||
        typeof owner.token !== "string" || owner.token.length === 0) {
      throw new Error(`malformed lock owner at ${file}; inspect and remove it only after confirming no pi-fleet-agent send is running`);
    }
    return { owner, stat };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    if (error instanceof SyntaxError) {
      throw new Error(`malformed lock at ${file}; inspect and remove it only after confirming no pi-fleet-agent send is running`);
    }
    throw error;
  }
}
function lockOwnerStatus(owner) {
  try {
    process.kill(owner.pid, 0);
  } catch (error) {
    // ESRCH is the only proof that a recorded process is gone.
    return error.code === "ESRCH" ? "stale" : "ambiguous";
  }
  const identity = currentProcessIdentity(owner.pid);
  if (!identity) return "ambiguous";
  // Old-format live owners cannot be distinguished from a reused PID. Never
  // guess: an operator can inspect the lock and running process explicitly.
  if (typeof owner.startTime !== "string" || typeof owner.bootId !== "string") return "ambiguous";
  return identity.startTime === owner.startTime && identity.bootId === owner.bootId
    ? "alive"
    : "stale";
}
const lockHelp = file =>
  `cannot safely recover ${file}; inspect its owner and remove the lock only after confirming no pi-fleet-agent send is running`;
function removeObservedLock(file, observed) {
  const current = readLockOwner(file);
  if (!current || current.stat.dev !== observed.stat.dev ||
      current.stat.ino !== observed.stat.ino) return false;
  fs.unlinkSync(file);
  fsyncDirectory(root);
  return true;
}
function newLockOwner(token = crypto.randomUUID()) {
  const identity = currentProcessIdentity(process.pid);
  if (!identity) throw new Error("cannot determine this process identity for the send lock");
  return { pid: process.pid, token, ...identity };
}
function createLockLink(file, owner) {
  // symlink creation is atomic and includes the complete owner record. Unlike
  // O_EXCL followed by write, SIGKILL cannot leave an ownerless lock.
  fs.symlinkSync(JSON.stringify(owner), file);
  fsyncDirectory(root);
}
function acquireRecoveryLock() {
  const recoveryOwner = newLockOwner();
  while (true) {
    try {
      createLockLink(sendLockRecoveryFile, recoveryOwner);
      const stat = fs.lstatSync(sendLockRecoveryFile);
      return () => {
        const current = readLockOwner(sendLockRecoveryFile);
        if (current?.stat.dev === stat.dev && current.stat.ino === stat.ino &&
            current.owner.token === recoveryOwner.token) {
          fs.unlinkSync(sendLockRecoveryFile);
          fsyncDirectory(root);
        }
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const observed = readLockOwner(sendLockRecoveryFile);
    if (!observed) continue;
    const status = lockOwnerStatus(observed.owner);
    if (status === "alive") return null;
    if (status === "ambiguous") throw new Error(lockHelp(sendLockRecoveryFile));
    removeObservedLock(sendLockRecoveryFile, observed);
  }
}
function removeStaleSendLock() {
  const observed = readLockOwner(sendLockFile);
  if (!observed) return false;
  const status = lockOwnerStatus(observed.owner);
  if (status === "alive") return false;
  if (status === "ambiguous") throw new Error(lockHelp(sendLockFile));
  const releaseRecovery = acquireRecoveryLock();
  if (!releaseRecovery) return false;
  try {
    const current = readLockOwner(sendLockFile);
    if (!current || current.stat.dev !== observed.stat.dev ||
        current.stat.ino !== observed.stat.ino ||
        current.owner.token !== observed.owner.token) return false;
    const currentStatus = lockOwnerStatus(current.owner);
    if (currentStatus === "ambiguous") throw new Error(lockHelp(sendLockFile));
    if (currentStatus !== "stale") return false;
    return removeObservedLock(sendLockFile, current);
  } finally {
    releaseRecovery();
  }
}
async function acquireSendLock() {
  safeDir(root);
  const deadline = Date.now() + SEND_LOCK_WAIT_MS;
  const token = crypto.randomUUID();
  const owner = newLockOwner(token);
  while (true) {
    try {
      createLockLink(sendLockFile, owner);
      const stat = fs.lstatSync(sendLockFile);
      return () => {
        const current = readLockOwner(sendLockFile);
        if (current?.stat.dev === stat.dev && current.stat.ino === stat.ino &&
            current.owner.pid === process.pid && current.owner.token === token) {
          fs.unlinkSync(sendLockFile);
          fsyncDirectory(root);
        }
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (removeStaleSendLock()) continue;
      if (Date.now() >= deadline) {
        throw new Error("timed out waiting for another pi-fleet-agent sendOnce invocation; inspect sendOnce.lock and sendOnce.lock-recovery before retrying");
      }
      await new Promise(resolve => setTimeout(resolve, SEND_LOCK_POLL_MS));
    }
  }
}
function makeReceipt(c, id, state, payload) {
  const r = { formatVersion: 1, nodeId: c.nodeId, keyId: c.keyId, algorithm: "Ed25519",
    epochSeq: state.epochSeq + 1, issuedAt: new Date().toISOString(), payload,
    prevReceiptHash: state.receiptHash || "GENESIS" };
  r.signature = crypto.sign(null, Buffer.from(signingPayload(r)), id.pem).toString("base64");
  return r;
}
export async function sendOnce(payload) {
  const releaseLock = await acquireSendLock();
  try {
    return await sendOnceWithLock(payload);
  } finally {
    releaseLock();
  }
}
async function sendOnceWithLock(payload) {
  const c = cfg(), id = identity(); if (!c.enrolled || !c.keyId) throw new Error("agent is not enrolled");
  payload ??= { role: c.role, label: c.label, health: "ok", ...(c.homeId ? { homeId: c.homeId } : {}) };
  safeDir(spool);
  const state = fs.existsSync(stateFile) ? JSON.parse(readProtected(stateFile)) : { epochSeq: 0, receiptHash: "GENESIS" };
  // Replays send the exact bytes fsynced before the first network attempt.
  const queued = fs.readdirSync(spool).filter(name => /^\d+\.json$/.test(name)).sort()[0];
  let file;
  let receipt;
  let receiptBytes;
  if (queued) {
    file = path.join(spool, queued);
    receiptBytes = readProtected(file);
    receipt = JSON.parse(receiptBytes);
    if (receipt.nodeId !== c.nodeId || receipt.keyId !== c.keyId ||
        !Number.isSafeInteger(receipt.epochSeq) ||
        queued !== `${String(receipt.epochSeq).padStart(20, "0")}.json`) {
      throw new Error("queued signed receipt does not match the configured identity and sequence");
    }
  } else {
    assertSpoolCapacity(spool);
    receipt = makeReceipt(c, id, state, payload);
    receiptBytes = `${JSON.stringify(receipt)}\n`;
    assertSpoolCapacity(spool, Buffer.byteLength(receiptBytes));
    file = path.join(spool, `${String(receipt.epochSeq).padStart(20, "0")}.json`);
    atomic(file, receiptBytes);
  }
  try {
    const result = await post(endpoint(c.apiBaseUrl, "/api/telemetry/ingest"), receiptBytes);
    const verification = result.receipt?.verification;
    const verifiedAt = typeof verification?.verifiedAt === "string" ? Date.parse(verification.verifiedAt) : NaN;
    const issuedAt = Date.parse(receipt.issuedAt);
    if (!result.ok || result.receipt?.accepted !== true ||
        result.receipt?.nodeId !== receipt.nodeId ||
        result.receipt?.epochSeq !== receipt.epochSeq ||
        verification?.status !== "verified" ||
        verification?.method !== "Ed25519" ||
        verification?.keyId !== receipt.keyId ||
        verification?.receiptHash !== receiptHash(signingPayload(receipt)) ||
        !Number.isFinite(issuedAt) || !Number.isFinite(verifiedAt)) {
      throw new Error("server did not confirm this signed receipt");
    }
    const hash = verification.receiptHash;
    atomic(stateFile, JSON.stringify({
      epochSeq: receipt.epochSeq,
      receiptHash: hash,
      lastAcceptedHeartbeat: {
        nodeId: receipt.nodeId,
        keyId: receipt.keyId,
        issuedAt: receipt.issuedAt,
        verifiedAt: new Date(verifiedAt).toISOString(),
        receiptHash: hash,
      },
    }) + "\n");
    fs.unlinkSync(file);
    fsyncDirectory(spool);
    return result;
  } catch (error) { throw error; }
}
export function retryDelayMs(error, consecutiveFailures) {
  if (error instanceof SpoolCapacityError) return MAX_RETRY_DELAY_MS;
  if (!isNetworkFailure(error)) return HEARTBEAT_INTERVAL_MS;
  const exponent = Math.max(0, Math.min(20, consecutiveFailures - 1));
  return Math.min(MAX_RETRY_DELAY_MS, MIN_RETRY_DELAY_MS * (2 ** exponent));
}
export async function runLoop({
  send = sendOnce,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  log = message => process.stderr.write(`${message}\n`),
  shouldStop = () => false,
} = {}) {
  let consecutiveNetworkFailures = 0;
  while (!shouldStop()) {
    try {
      await send();
      consecutiveNetworkFailures = 0;
      await sleep(HEARTBEAT_INTERVAL_MS);
    } catch (error) {
      consecutiveNetworkFailures = isNetworkFailure(error) ? consecutiveNetworkFailures + 1 : 0;
      log(`pi-fleet-agent: heartbeat failed: ${error instanceof Error ? error.message : "unknown error"}`);
      await sleep(retryDelayMs(error, consecutiveNetworkFailures));
    }
  }
}
export function heartbeatFreshness(ack, now = Date.now()) {
  if (!ack || typeof ack.nodeId !== "string" || typeof ack.keyId !== "string" ||
      typeof ack.issuedAt !== "string" || typeof ack.verifiedAt !== "string" ||
      typeof ack.receiptHash !== "string") return { accepted: false, fresh: false };
  const issuedAt = Date.parse(ack.issuedAt);
  const verifiedAt = Date.parse(ack.verifiedAt);
  const age = now - verifiedAt;
  return {
    accepted: Number.isFinite(issuedAt) && Number.isFinite(verifiedAt) &&
      /^[a-f0-9]{64}$/i.test(ack.receiptHash),
    fresh: Number.isFinite(issuedAt) && Number.isFinite(verifiedAt) &&
      /^[a-f0-9]{64}$/i.test(ack.receiptHash) &&
      issuedAt <= now && now - issuedAt <= HEARTBEAT_FRESHNESS_MS &&
      verifiedAt <= now + 30_000 && age >= 0 && age <= HEARTBEAT_FRESHNESS_MS,
  };
}
export function prepareIdentity() {
  cfg();
  identity();
  return identityStatus();
}
/** Read-only operator view. Does not generate a key, enroll, or contact the API. */
export function identityStatus() {
  const c = cfg();
  const privateKeyPresent = fs.existsSync(keyFile);
  const fingerprint = privateKeyPresent
    ? crypto.createHash("sha256").update(
      crypto.createPublicKey(readProtected(keyFile)).export({ type: "spki", format: "der" }),
    ).digest("hex")
    : null;
  let lastAcceptedHeartbeat = null;
  if (fs.existsSync(stateFile)) {
    const state = JSON.parse(readProtected(stateFile));
    lastAcceptedHeartbeat = state.lastAcceptedHeartbeat ?? null;
    if (lastAcceptedHeartbeat !== null &&
        (lastAcceptedHeartbeat.nodeId !== c.nodeId || lastAcceptedHeartbeat.keyId !== c.keyId)) {
      throw new Error("last accepted heartbeat does not match configured identity");
    }
  }
  const heartbeat = heartbeatFreshness(lastAcceptedHeartbeat);
  return {
    nodeId: c.nodeId, role: c.role, label: c.label, homeId: c.homeId ?? null,
    keyId: c.keyId || null, publicKeyFingerprintSha256: fingerprint,
    privateKeyPresent, localEnrollmentConfigured: c.enrolled === true && !!c.keyId,
    lastAcceptedHeartbeat,
    freshSignedHeartbeatAccepted: heartbeat.fresh,
  };
}
async function main() {
  const command = process.argv[2];
  if (command === "identity-status") {
    process.stdout.write(`${JSON.stringify(identityStatus(), null, 2)}\n`); return;
  }
  if (command === "prepare-identity") {
    process.stdout.write(`${JSON.stringify(prepareIdentity(), null, 2)}\n`); return;
  }
  if (command === "set-home-id") {
    if (process.argv.length !== 4) throw new Error("usage: pi-fleet-agent set-home-id <Home ID>");
    setHomeId(process.argv[3]); return;
  }
  if (command === "enroll") {
    if (process.argv[3] !== "--ticket-stdin") throw new Error("ticket must be supplied on protected stdin");
    const allowOffline = process.argv.includes("--allow-offline");
    const ticket = fs.readFileSync(0, "utf8").trim();
    try {
      await enroll(ticket);
    } catch (error) {
      if (!allowOffline || !isNetworkFailure(error)) throw error;
      prepareIdentity();
      process.stdout.write(`${JSON.stringify({ enrollment: "pending", reason: "api_unreachable" })}\n`);
      return;
    }
    return;
  }
  if (command === "run") {
    await runLoop();
    return;
  }
  throw new Error("usage: pi-fleet-agent identity-status | prepare-identity | set-home-id <Home ID> | enroll --ticket-stdin [--allow-offline] | run");
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { process.stderr.write(`pi-fleet-agent: ${e.message}\n`); process.exitCode = 1; });
