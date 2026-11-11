/**
 * Read-only Hub projection. Public verification keys only; never loads a
 * signing key, spawns a process, issues an approval, or edits a native journal.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPublicKey } from "node:crypto";
import { ACTION, GENESIS, HASH, ID, keyId, sha256, verifyEnvelope,
  verifyReceiptPair } from "./gp-rtos-bridge-contract.mjs";

const ROOT = () => path.join(os.homedir(), "Library/Application Support/GuardianPosse/GP_RTOS");
function regularFile(filename, max = 16384, privateFile = true) {
  if (!path.isAbsolute(filename) || path.resolve(filename) !== filename) throw new Error("unsafe_projection_path");
  for (let p = filename; p !== path.dirname(p); p = path.dirname(p))
    if (fs.lstatSync(p).isSymbolicLink()) throw new Error("projection_symlink_refused");
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile() || s.uid !== process.getuid() || s.size > max ||
        (s.mode & (privateFile ? 0o077 : 0o022))) throw new Error("projection_permissions_invalid");
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}
function directory(dir) {
  const s = fs.lstatSync(dir);
  if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== process.getuid() || (s.mode & 0o077))
    throw new Error("projection_directory_invalid");
}
function entries(dir, suffix = "") {
  directory(dir);
  const names = fs.readdirSync(dir);
  if (names.length > 1000) throw new Error("projection_limit_exceeded");
  return names.filter(n => !n.startsWith(".pending-") && (!suffix || n.endsWith(suffix)));
}
const json = p => JSON.parse(regularFile(p).toString("utf8"));
function scope(body, config, binding) {
  for (const key of ["ownerId", "projectId", "workspaceId", "nodeId"])
    if (String(body[key]) !== String(binding[key])) throw new Error("projection_scope_invalid");
  if (body.configHash !== binding.configHash || body.productionReady !== false)
    throw new Error("projection_config_invalid");
  if (body.policyDigest !== config.policyDigest || body.binarySha256 !== config.binarySha256 ||
      body.action !== ACTION || !ID.test(body.jobId) || !HASH.test(body.inputSha256) ||
      !HASH.test(body.ticketHash) || !Number.isInteger(body.inputBytes) ||
      body.inputBytes < 1 || body.inputBytes > config.maxInputBytes ||
      body.targetRtosReady !== false || body.certification !== false)
    throw new Error("projection_receipt_invalid");
}
function jobDTO(body, hash, phase = body.phase) {
  return { jobId: body.jobId, action: ACTION, phase, timestamp: body.timestamp ?? body.issuedAt,
    inputSha256: body.inputSha256, inputBytes: body.inputBytes,
    encodedBytes: body.result?.encodedBytes ?? null, encodedSha256: body.result?.encodedSha256 ?? null,
    ticketHash: body.ticketHash, receiptHash: hash, signatureVerified: true,
    processTerminationVerified: body.processTerminationVerified ?? null, reason: body.reason ?? null };
}
export function readBridgeProjection(binding, now = Date.now(), home = os.homedir()) {
  const raw = regularFile(binding.configFile);
  if (sha256(raw) !== binding.configHash) throw new Error("projection_config_pin_invalid");
  const config = JSON.parse(raw);
  for (const key of ["ownerId", "projectId", "workspaceId", "nodeId"])
    if (String(config[key]) !== String(binding[key])) throw new Error("projection_scope_invalid");
  const expectedRoot = path.join(home, "Library/Application Support/GuardianPosse/GP_RTOS/bridge", binding.nodeId);
  if (config.schema !== "gp.rtos.mac.bridge-config.v1" || config.stateRoot !== expectedRoot ||
      !HASH.test(config.nodeKeyId) || !HASH.test(config.authorityKeyId) ||
      !HASH.test(config.policyDigest) || !HASH.test(config.binarySha256) ||
      !Number.isInteger(config.maxInputBytes) || config.maxInputBytes < 1 || config.maxInputBytes > 65536)
    throw new Error("projection_config_invalid");
  directory(expectedRoot);
  const nodeKey = createPublicKey(regularFile(config.nodePublicKeyFile, 16384, false));
  const authority = createPublicKey(regularFile(config.authorityPublicKeyFile, 16384, false));
  if (keyId(nodeKey) !== config.nodeKeyId || keyId(authority) !== config.authorityKeyId ||
      config.nodeKeyId === config.authorityKeyId || config.nodeKeyId === config.releasePublisherKeyId ||
      config.authorityKeyId === config.releasePublisherKeyId)
    throw new Error("projection_key_pin_invalid");
  const jobs = new Map();
  const jobRoot = path.join(expectedRoot, "jobs");
  if (fs.existsSync(jobRoot)) for (const id of entries(jobRoot)) {
    if (!ID.test(id)) throw new Error("projection_job_invalid");
    const dir = path.join(jobRoot, id);
    directory(dir);
    const accepted = json(path.join(dir, "accepted.json"));
    const a = verifyEnvelope(accepted, nodeKey);
    scope(a, config, binding);
    const fields = ["schema","ownerId","workspaceId","projectId","nodeId","policyDigest","binarySha256",
      "configHash","jobId","action","ticketHash","inputSha256","inputBytes","productionReady",
      "targetRtosReady","certification","evidenceScope","phase","sequence","previousHash","timestamp"];
    if (Object.keys(a).sort().join(",") !== fields.sort().join(",") ||
        a.schema !== "gp.rtos.hub.receipt.v1" || a.jobId !== id || a.phase !== "accepted" ||
        a.sequence !== 0 || a.previousHash !== GENESIS || !Number.isFinite(Date.parse(a.timestamp)))
      throw new Error("projection_acceptance_invalid");
    const terminalPath = path.join(dir, "terminal.json");
    if (fs.existsSync(terminalPath)) {
      const terminal = json(terminalPath);
      const pair = verifyReceiptPair(accepted, terminal, { ...config, configHash: binding.configHash }, nodeKey);
      jobs.set(id, jobDTO(pair.terminal, terminal.hash));
    } else jobs.set(id, jobDTO(a, accepted.hash));
  }
  const inbox = path.join(expectedRoot, "inbox");
  if (fs.existsSync(inbox)) for (const name of entries(inbox, ".json")) {
    const id = name.slice(0, -5);
    if (!ID.test(id)) throw new Error("projection_job_invalid");
    if (jobs.has(id)) continue;
    const envelope = json(path.join(inbox, name));
    const t = verifyEnvelope(envelope, authority);
    const fields = ["schema","jobId","ownerId","workspaceId","projectId","nodeId","action",
      "policyDigest","binarySha256","inputSha256","inputBytes","issuedAt","expiresAt"];
    if (Object.keys(t).sort().join(",") !== fields.sort().join(",") ||
        t.schema !== "gp.rtos.hub.approval.v1" || t.jobId !== id || t.action !== ACTION ||
        t.policyDigest !== config.policyDigest || t.binarySha256 !== config.binarySha256 ||
        !HASH.test(t.inputSha256) || !Number.isInteger(t.inputBytes) ||
        t.inputBytes < 1 || t.inputBytes > config.maxInputBytes)
      throw new Error("projection_ticket_invalid");
    for (const key of ["ownerId", "projectId", "workspaceId", "nodeId"])
      if (String(t[key]) !== String(binding[key])) throw new Error("projection_scope_invalid");
    const issued = Date.parse(t.issuedAt), expires = Date.parse(t.expiresAt);
    if (!Number.isFinite(issued) || !Number.isFinite(expires) || issued > now ||
        expires <= issued || expires - issued > 30000) throw new Error("projection_lease_invalid");
    // Metadata only: do not read or return payload bytes to render queued jobs.
    const revoked = fs.existsSync(path.join(expectedRoot, "revoked", id));
    jobs.set(id, jobDTO({ ...t, ticketHash: envelope.hash,
      reason: revoked ? "approval_revoked" : expires <= now ? "lease_expired_before_acceptance" : null },
    null, revoked ? "denied" : expires <= now ? "expired" : "queued"));
  }
  const denials = path.join(expectedRoot, "denials");
  if (fs.existsSync(denials)) for (const name of entries(denials, ".json")) {
    if (!ID.test(name.slice(0, -5))) throw new Error("projection_denial_invalid");
    const envelope = json(path.join(denials, name)), d = verifyEnvelope(envelope, nodeKey);
    const fields = ["schema","ownerId","workspaceId","projectId","nodeId","configHash",
      "submittedTicketHash","phase","reason","timestamp","productionReady"];
    if (Object.keys(d).sort().join(",") !== fields.sort().join(",") ||
        d.schema !== "gp.rtos.hub.denial.v1" || d.phase !== "denied" ||
        d.configHash !== binding.configHash || d.productionReady !== false ||
        !HASH.test(d.submittedTicketHash) || !Number.isFinite(Date.parse(d.timestamp)) ||
        !/^[a-z_]{1,80}$/.test(d.reason)) throw new Error("projection_denial_invalid");
    for (const key of ["ownerId", "projectId", "workspaceId", "nodeId"])
      if (String(d[key]) !== String(binding[key])) throw new Error("projection_scope_invalid");
    jobs.set(`denial-${name}`, { jobId: `denial-${name.slice(0,-5)}`, action: ACTION,
      phase: "denied", timestamp: d.timestamp, inputSha256: null, inputBytes: null,
      encodedBytes: null, encodedSha256: null, ticketHash: d.submittedTicketHash,
      receiptHash: envelope.hash, signatureVerified: true, processTerminationVerified: null,
      reason: d.reason });
  }
  return { projectId: Number(binding.projectId), nodeId: binding.nodeId,
    state: fs.existsSync(path.join(expectedRoot, "quarantine.json")) ? "quarantined" : "available",
    reason: fs.existsSync(path.join(expectedRoot, "quarantine.json")) ? "target_reconciliation_required" : null,
    jobs: [...jobs.values()].sort((a,b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0,250),
    totalJobs: jobs.size, truncated: jobs.size > 250,
    capturedAt: new Date(now).toISOString() };
}

/** Registry paths/pins are operator-owned files, never URL/body parameters.
 * Missing registry is an explicit unconfigured source, not an empty live fleet.
 */
export function readOwnedNativeResults(ownerId, projectIds, options = {}) {
  const now = options.now ?? Date.now();
  const registry = options.registry ?? path.join(ROOT(), "bridge-bindings.json");
  const base = { schema: "gp.rtos.hub.live-results.v1", identityDomain: "platform",
    capturedAt: new Date(now).toISOString(), productionReady: false };
  if (!fs.existsSync(registry)) return { ...base, status: "unconfigured", bridges: [],
    reason: "native_bridge_bindings_not_configured" };
  const record = json(registry);
  if (record.schema !== "gp.rtos.hub.bindings.v1" || Object.keys(record).sort().join(",") !== "bindings,schema" ||
      !Array.isArray(record.bindings) || record.bindings.length > 100)
    throw new Error("projection_registry_invalid");
  const owned = record.bindings.filter(b => b.ownerId === ownerId && projectIds.includes(Number(b.projectId)));
  if (!owned.length) return { ...base, status: "unconfigured", bridges: [],
    reason: "no_authorized_native_bridge_binding" };
  const seen = new Set();
  const bridges = owned.map(binding => {
    const fields = ["ownerId","projectId","workspaceId","nodeId","configFile","configHash"];
    if (Object.keys(binding).sort().join(",") !== fields.sort().join(",") ||
        !Number.isSafeInteger(binding.projectId) || binding.projectId < 1 ||
        !ID.test(binding.nodeId) || !ID.test(binding.workspaceId) || !HASH.test(binding.configHash) ||
        seen.has(binding.nodeId)) throw new Error("projection_binding_invalid");
    seen.add(binding.nodeId);
    try { return readBridgeProjection(binding, now, options.home ?? os.homedir()); }
    catch (e) {
      return { projectId: binding.projectId, nodeId: binding.nodeId,
        state: e.code === "ENOENT" ? "unavailable" : "integrity_error",
        reason: e.code === "ENOENT" ? "native_journal_source_missing" : "native_journal_verification_failed",
        jobs: [], totalJobs: 0, truncated: false, capturedAt: new Date(now).toISOString() };
    }
  });
  return { ...base, status: "available", bridges, reason: null };
}
