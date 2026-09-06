#!/usr/bin/env node
/**
 * Outbound-only C2 Edge bridge client.  It intentionally has no command,
 * shell, or plugin execution surface.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CONFIG = process.env.C2_EDGE_BRIDGE_CONFIG || "/etc/guardian-posse/c2-edge-bridge.json";
const STATE = process.env.C2_EDGE_BRIDGE_STATE || "/var/lib/guardian-posse/c2-edge-bridge";
const allowedCapabilities = new Set(["ACTIVITY_LEDGER", "HEARTBEAT", "PI_BINDING_ELIGIBLE", "WIREGUARD_DECLARED", "FABRIC_ELIGIBLE", "FABRIC_DECLARED", "NUCLEUS_LOCAL_INFERENCE_DECLARED"]);
const allowedEvent = new Set(["eventId", "runId", "actionId", "occurredAt", "actionType", "status", "observability", "targetRef", "toolRef", "apiRef", "documentRef", "promptSha256", "promptBytes", "inputSha256", "inputBytes", "outputSha256", "outputBytes", "resultSha256", "resultBytes"]);
const actionTypes = new Set(["RUN_STARTED", "PROMPT_SUBMITTED", "DOCUMENT_ACCESSED", "TOOL_CALLED", "API_CALLED", "POLICY_DECISION", "APPROVAL_REQUESTED", "APPROVAL_GRANTED", "OUTPUT_PRODUCED", "ERROR", "RUN_COMPLETED"]);
const statuses = new Set(["SUCCESS", "FAILURE", "PENDING", "DENIED", "UNKNOWN"]);
const observability = new Set(["GATEWAY_OBSERVED", "VENDOR_REPORTED", "IMPORT_REPORTED", "INTERNAL_OBSERVED", "NOT_PROVIDED"]);
const hex = value => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const iso = value => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value));
const uuid = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const canonicalJson = value => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
};
export const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");
const nonce = () => crypto.randomBytes(32).toString("base64url");
const nofollow = fs.constants.O_NOFOLLOW || 0;
const custodyParts = file => {
  if (!path.isAbsolute(file) || file.split(path.sep).includes("..")) throw new Error("absolute path without traversal required");
  const parts = file.split(path.sep).filter(Boolean), all = [path.sep], current = [];
  for (const part of parts) { current.push(part); all.push(`${path.sep}${current.join(path.sep)}`); }
  return all;
};
export function assertCustody(file, kind, mode, fileSystem = fs) {
  const parts = custodyParts(file);
  for (let i = 0; i < parts.length; i++) {
    const directory = i < parts.length - 1, item = parts[i];
    let stat; try { stat = fileSystem.lstatSync(item); } catch { throw new Error(`custody path missing: ${item}`); }
    if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : kind === "file" ? !stat.isFile() : !stat.isDirectory())) throw new Error(`unsafe custody path: ${item}`);
    if (stat.uid !== 0) throw new Error(`custody path is not root-owned: ${item}`);
    if (!directory && (stat.mode & 0o777) !== mode) throw new Error(`custody mode is not ${mode.toString(8)}: ${item}`);
  }
}
const secureRead = file => {
  assertCustody(file, "file", 0o600);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | nofollow);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o777) !== 0o600) throw new Error("custody changed while opening file");
    return fs.readFileSync(fd, "utf8");
  } finally { fs.closeSync(fd); }
};
const atomicJson = (file, value) => {
  assertCustody(path.dirname(file), "directory", 0o700);
  if (fs.existsSync(file)) assertCustody(file, "file", 0o600);
  const temp = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const fd = fs.openSync(temp, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | nofollow, 0o600);
  try { fs.writeFileSync(fd, `${JSON.stringify(value)}\n`); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file); assertCustody(file, "file", 0o600);
};
const atomicText = (file, value) => {
  assertCustody(path.dirname(file), "directory", 0o700);
  if (fs.existsSync(file)) assertCustody(file, "file", 0o600);
  const temp = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const fd = fs.openSync(temp, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | nofollow, 0o600);
  try { fs.writeFileSync(fd, value); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file); assertCustody(file, "file", 0o600);
};
const readJson = (file, fallback = {}) => {
  try { return JSON.parse(secureRead(file)); } catch { return fallback; }
};
const modeIsSafe = file => {
  try { assertCustody(file, "file", 0o600); return true; } catch { return false; }
};
const keyPath = () => path.join(STATE, "identity-ed25519.pem");
const statusPath = () => path.join(STATE, "status.json");
const spoolPath = () => path.join(STATE, "spool");
export function publicIdentity(privatePem) {
  const publicKey = crypto.createPublicKey(privatePem);
  if (publicKey.asymmetricKeyType !== "ed25519") throw new Error("identity key is not Ed25519");
  const publicKeyPem = String(publicKey.export({ type: "spki", format: "pem" }));
  return { publicKeyPem, fingerprint: sha256(publicKey.export({ type: "spki", format: "der" })) };
}
export function ensureIdentity() {
  assertCustody(STATE, "directory", 0o700);
  if (!fs.existsSync(keyPath())) {
    const pair = crypto.generateKeyPairSync("ed25519");
    atomicText(keyPath(), pair.privateKey.export({ type: "pkcs8", format: "pem" }));
  }
  if (!modeIsSafe(keyPath())) throw new Error("identity key permissions are not root-only");
  const privatePem = secureRead(keyPath());
  return { privatePem, ...publicIdentity(privatePem) };
}
const config = () => {
  if (!modeIsSafe(CONFIG)) throw new Error("bridge configuration must be root-only");
  let value; try { value = JSON.parse(secureRead(CONFIG)); } catch { throw new Error("invalid bridge configuration"); }
  if (!Number.isInteger(value.projectId) || !/^[A-Za-z0-9_.:-]{3,48}$/.test(value.nodeId) || !/^https?:\/\/[^/?#]+(?:\/[^?#]*)?$/i.test(value.hubUrl) || typeof value.apiKey !== "string" || !value.apiKey || !hex(value.softwareBuildSha256) || !Number.isInteger(value.heartbeatIntervalSeconds)) throw new Error("invalid bridge configuration");
  if (!Array.isArray(value.capabilities) || !value.capabilities.length || value.capabilities.some(x => !allowedCapabilities.has(x))) throw new Error("invalid bridge capabilities");
  if (value.capabilities.includes("WIREGUARD_DECLARED") && !hex(value.wireguardPublicKeyFingerprint)) throw new Error("WireGuard capability requires its public-key fingerprint");
  return value;
};
const signed = (privatePem, preimage) => crypto.sign(null, Buffer.from(canonicalJson(preimage)), privatePem).toString("base64");
const endpoint = (cfg, route) => `${cfg.hubUrl.replace(/\/$/, "")}/api/c2edge/bridge/v1/${route}`;
async function post(cfg, route, body) {
  const response = await fetch(endpoint(cfg, route), { method: "POST", headers: { "content-type": "application/json", "x-api-key": cfg.apiKey, "x-gp-node-id": cfg.nodeId }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`hub_${response.status}:${json.error || "request_failed"}`);
  return json;
}
function assertPinned(cfg, identity) {
  if (cfg.keyFingerprint && cfg.keyFingerprint !== identity.fingerprint) throw new Error("identity key mismatch; refusing transmission");
}
function updateStatus(change) { atomicJson(statusPath(), { ...readJson(statusPath()), ...change, updatedAt: new Date().toISOString() }); }
export function heartbeatPreimage(cfg, observedAt, freshNonce) {
  return { nodeId: cfg.nodeId, projectId: cfg.projectId, observedAt, nonce: freshNonce, capabilityDigest: sha256(canonicalJson(cfg.capabilities)) };
}
export function activityPreimage(cfg, event, observedAt, freshNonce) { return { nodeId: cfg.nodeId, projectId: cfg.projectId, observedAt, nonce: freshNonce, event }; }
function validateEvent(event) {
  if (!event || typeof event !== "object" || Object.keys(event).some(key => !allowedEvent.has(key))) throw new Error("activity must be a content-free projection with no extra fields");
  if (!uuid(event.eventId) || !uuid(event.runId) || !uuid(event.actionId) || !iso(event.occurredAt) || !actionTypes.has(event.actionType) || !observability.has(event.observability)) throw new Error("invalid activity projection");
  if (event.status != null && !statuses.has(event.status)) throw new Error("invalid activity status");
  const refs = { targetRef: /^target:[a-z0-9][a-z0-9._-]{0,47}$/, toolRef: /^tool:[a-z0-9][a-z0-9._-]{0,47}$/, apiRef: /^api:[a-z0-9][a-z0-9._-]{0,47}$/, documentRef: /^document:([a-z0-9][a-z0-9._-]{0,47}|sha256:[a-f0-9]{64})$/ };
  for (const [field, pattern] of Object.entries(refs)) if (event[field] != null && (typeof event[field] !== "string" || !pattern.test(event[field]))) throw new Error(`invalid ${field}`);
  for (const field of ["promptSha256", "inputSha256", "outputSha256", "resultSha256"]) if (event[field] != null && !hex(event[field])) throw new Error("invalid activity hash");
  for (const field of ["promptBytes", "inputBytes", "outputBytes", "resultBytes"]) if (event[field] != null && (!Number.isInteger(event[field]) || event[field] < 0 || event[field] > 1_048_576_000)) throw new Error("invalid activity byte count");
  return event;
}
export function spoolEvent(event) {
  validateEvent(event); assertCustody(STATE, "directory", 0o700);
  if (!fs.existsSync(spoolPath())) fs.mkdirSync(spoolPath(), { mode: 0o700 });
  assertCustody(spoolPath(), "directory", 0o700);
  const file = path.join(spoolPath(), `${event.eventId}.json`);
  if (!fs.existsSync(file)) atomicJson(file, event); // event ID makes retries stable
  return file;
}
async function sendHeartbeat(cfg, identity) {
  assertPinned(cfg, identity); const observedAt = new Date().toISOString(), n = nonce(), preimage = heartbeatPreimage(cfg, observedAt, n);
  updateStatus({ lastAttemptedAt: observedAt, offline: false });
  const receipt = await post(cfg, "heartbeat", { ...preimage, signature: signed(identity.privatePem, preimage) });
  updateStatus({ lastVerifiedResponseAt: new Date().toISOString(), lastVerifiedResponse: receipt, offline: false });
}
export async function flushActivity(cfg, identity) {
  for (const file of fs.readdirSync(spoolPath(), { withFileTypes: true }).filter(x => x.isFile() && x.name.endsWith(".json")).map(x => path.join(spoolPath(), x.name)).sort()) {
    const event = validateEvent(readJson(file)); const observedAt = new Date().toISOString(), n = nonce(), preimage = activityPreimage(cfg, event, observedAt, n);
    updateStatus({ lastAttemptedAt: observedAt, offline: false });
    await post(cfg, "activity", { ...preimage, signature: signed(identity.privatePem, preimage) });
    fs.unlinkSync(file);
    updateStatus({ lastVerifiedResponseAt: new Date().toISOString(), offline: false });
  }
}
async function enroll() {
  const ticket = fs.readFileSync(0, "utf8").trim(); // never put ticket in argv, config, state, or diagnostics
  if (ticket.length < 32 || ticket.length > 512) throw new Error("invalid enrollment ticket");
  const cfg = config(), identity = ensureIdentity();
  if (cfg.keyFingerprint) assertPinned(cfg, identity);
  const body = { projectId: cfg.projectId, nodeId: cfg.nodeId, ticket, publicKeyPem: identity.publicKeyPem, protocolVersion: "c2-edge-bridge/v1", capabilities: cfg.capabilities, softwareBuildSha256: cfg.softwareBuildSha256.toLowerCase(), heartbeatIntervalSeconds: cfg.heartbeatIntervalSeconds };
  if (cfg.wireguardPublicKeyFingerprint) body.wireguardPublicKeyFingerprint = cfg.wireguardPublicKeyFingerprint;
  const receipt = await post(cfg, "enroll", body);
  if (receipt.fingerprint !== identity.fingerprint || receipt.nodeId !== cfg.nodeId || receipt.projectId !== cfg.projectId) throw new Error("hub enrollment identity mismatch");
  atomicJson(CONFIG, { ...cfg, keyFingerprint: identity.fingerprint, enrolledAt: new Date().toISOString() });
  updateStatus({ enrolled: true, offline: false, lastVerifiedResponseAt: new Date().toISOString(), lastVerifiedResponse: { state: receipt.state, fingerprint: receipt.fingerprint } });
}
async function cycle() {
  const cfg = config(), identity = ensureIdentity(); assertPinned(cfg, identity);
  if (!cfg.keyFingerprint) throw new Error("not enrolled");
  try { await sendHeartbeat(cfg, identity); await flushActivity(cfg, identity); }
  catch (error) { updateStatus({ offline: true, lastError: String(error.message || error) }); throw error; }
}
async function run() {
  let delay = 1_000;
  for (;;) { try { await cycle(); delay = Math.max(1_000, config().heartbeatIntervalSeconds * 1_000); } catch {} await new Promise(resolve => setTimeout(resolve, delay)); delay = Math.min(delay * 2, 300_000); }
}
function status() {
  const cfg = config(), identity = ensureIdentity(), state = readJson(statusPath());
  console.log(JSON.stringify({ enrolled: !!cfg.keyFingerprint, identityMatches: !cfg.keyFingerprint || cfg.keyFingerprint === identity.fingerprint, lastAttemptedAt: state.lastAttemptedAt || null, lastVerifiedResponseAt: state.lastVerifiedResponseAt || null, offline: state.offline === true, queuedActivity: fs.existsSync(spoolPath()) ? fs.readdirSync(spoolPath()).filter(x => x.endsWith(".json")).length : 0 }));
}
async function main() {
  const command = process.argv[2];
  if (command === "enroll" && process.argv[3] === "--ticket-stdin") return enroll();
  if (command === "run") return run();
  if (command === "status") return status();
  if (command === "queue-activity" && process.argv[3]) return spoolEvent(JSON.parse(fs.readFileSync(process.argv[3], "utf8")));
  throw new Error("usage: c2-edge-bridge-agent {enroll --ticket-stdin|run|status|queue-activity FILE}");
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(error => { console.error(`c2-edge-bridge: ${error.message}`); process.exitCode = 1; });