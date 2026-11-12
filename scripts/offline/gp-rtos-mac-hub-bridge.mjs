#!/usr/bin/env node
/**
 * Prepared native Mac/Hub bridge, not a production activation installer.
 * Existing Hub authority issues signed, exact-job tickets; this bridge does
 * not turn enrollment or platform login into execution authority.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPrivateKey, createPublicKey, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ACTION, GENESIS, HASH, ID, canonical, keyId, sha256,
  signedEnvelope, validateTicket, validateWorkerResult, verifyReceiptPair,
  verifyEnvelope } from "./gp-rtos-bridge-contract.mjs";
import { runNativeWorker } from "./gp-rtos-bridge-process.mjs";

function ensureNoLinks(filename) {
  if (!path.isAbsolute(filename)) throw new Error("absolute_path_required");
  for (let p = filename; p !== path.dirname(p); p = path.dirname(p)) {
    if (fs.lstatSync(p).isSymbolicLink()) throw new Error("symlink_refused");
  }
}
export function readFile(filename, max, privateFile = false) {
  ensureNoLinks(filename);
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile() || s.size > max || s.uid !== process.getuid() ||
        (s.mode & (privateFile ? 0o077 : 0o022)) !== 0)
      throw new Error("file_permissions_or_size_invalid");
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}
export function syncDirectory(dir) {
  const fd = fs.openSync(dir, "r");
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
export function durableWrite(filename, value) {
  const temporary = path.join(path.dirname(filename), `.pending-${randomUUID()}`);
  const fd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, canonical(value) + "\n"); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  try {
    // Atomic no-clobber publication: readers never see a half-written ticket.
    fs.linkSync(temporary, filename);
    syncDirectory(path.dirname(filename));
  } finally { fs.unlinkSync(temporary); }
}
export function privateDirectory(dir) {
  ensureNoLinks(dir);
  const s = fs.lstatSync(dir);
  if (!s.isDirectory() || s.uid !== process.getuid() || (s.mode & 0o077))
    throw new Error("private_directory_required");
}
export function verifyMacBinary(binary, team) {
  const run = (command, args) => {
    const r = spawnSync(command, args, {
      encoding: "utf8", timeout: 5000, maxBuffer: 32768,
      env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LC_ALL: "C" },
    });
    if (r.error || r.status !== 0) throw new Error("mac_signature_or_gatekeeper_failed");
    return `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  };
  if (run("/usr/bin/lipo", ["-archs", binary]).trim() !== "arm64")
    throw new Error("arm64_binary_required");
  run("/usr/bin/codesign", ["--verify", "--strict", binary]);
  const info = run("/usr/bin/codesign", ["-dvv", binary]).split(/\r?\n/);
  if (!info.includes(`TeamIdentifier=${team}`) ||
      !info.some(s => s.startsWith("Authority=Developer ID Application:")))
    throw new Error("apple_identity_mismatch");
  run("/usr/sbin/spctl", ["--assess", "--type", "execute", binary]);
}
const CONFIG_FIELDS = ["schema", "ownerId", "workspaceId", "projectId", "nodeId",
  "policyDigest", "binaryPath", "binarySha256", "appleTeamId", "authorityPublicKeyFile",
  "authorityKeyId", "releasePublisherKeyId", "nodePublicKeyFile", "nodePrivateKeyFile", "nodeKeyId",
  "stateRoot", "maxInputBytes", "timeoutMs"];
/** Host checks can be injected by the Linux protocol tests, never via CLI flags. */
export function loadBridge(configFile, expectedHash, checks = {}) {
  const platform = checks.platform ?? process.platform;
  const arch = checks.arch ?? process.arch;
  const home = checks.home ?? os.homedir();
  if (platform !== "darwin" || arch !== "arm64") throw new Error("native_arm64_mac_required");
  const raw = readFile(configFile, 16384, true);
  if (!HASH.test(expectedHash) || sha256(raw) !== expectedHash) throw new Error("config_pin_mismatch");
  const config = JSON.parse(raw);
  if (Object.keys(config).sort().join(",") !== CONFIG_FIELDS.sort().join(",") ||
      config.schema !== "gp.rtos.mac.bridge-config.v1") throw new Error("config_contract_invalid");
  for (const k of ["ownerId", "workspaceId", "projectId", "nodeId"])
    if (!ID.test(config[k])) throw new Error("config_identity_invalid");
  for (const k of ["policyDigest", "binarySha256", "authorityKeyId", "nodeKeyId", "releasePublisherKeyId"])
    if (!HASH.test(config[k])) throw new Error("config_digest_invalid");
  if (!/^[A-Z0-9]{10}$/.test(config.appleTeamId) ||
      !Number.isInteger(config.maxInputBytes) || config.maxInputBytes < 1 ||
      config.maxInputBytes > 65536 || !Number.isInteger(config.timeoutMs) ||
      config.timeoutMs < 100 || config.timeoutMs > 5000)
    throw new Error("config_limits_invalid");
  const parent = path.join(home, "Library/Application Support/GuardianPosse/GP_RTOS/bridge");
  if (path.dirname(config.stateRoot) !== parent || path.basename(config.stateRoot) !== config.nodeId)
    throw new Error("dedicated_state_root_required");
  privateDirectory(config.stateRoot);
  if (sha256(readFile(config.binaryPath, 20000000)) !== config.binarySha256)
    throw new Error("binary_pin_mismatch");
  (checks.verifyBinary ?? verifyMacBinary)(config.binaryPath, config.appleTeamId);
  const authorityKey = createPublicKey(readFile(config.authorityPublicKeyFile, 16384));
  const nodeKey = createPublicKey(readFile(config.nodePublicKeyFile, 16384));
  const signingKey = createPrivateKey(readFile(config.nodePrivateKeyFile, 16384, true));
  if (keyId(authorityKey) !== config.authorityKeyId || keyId(nodeKey) !== config.nodeKeyId ||
      keyId(signingKey) !== config.nodeKeyId || config.authorityKeyId === config.nodeKeyId ||
      config.authorityKeyId === config.releasePublisherKeyId ||
      config.nodeKeyId === config.releasePublisherKeyId)
    throw new Error("distinct_pinned_authority_and_node_keys_required");
  const assertFresh = () => {
    if (sha256(readFile(configFile, 16384, true)) !== expectedHash ||
        sha256(readFile(config.binaryPath, 20000000)) !== config.binarySha256)
      throw new Error("configuration_or_binary_changed");
  };
  return { config, configHash: expectedHash, authorityKey, nodeKey, signingKey, assertFresh };
}
function xml(value) {
  return String(value).replace(/[<>&"']/g, c => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;",
  })[c]);
}
/** Proposal only. Same candidate label, no second startup stack or registration.
 * Node is the already selected runtime; this never installs or swaps toolchains.
 */
export function launchdProposal(bridge, { nodePath, bridgePath, configPath }) {
  for (const p of [nodePath, bridgePath, configPath])
    if (!path.isAbsolute(p) || path.resolve(p) !== p) throw new Error("absolute_launchd_paths_required");
  const candidateParent = path.join(os.homedir(),
    "Library/Application Support/GuardianPosse/GP_RTOS/candidates") + path.sep;
  if (!bridgePath.startsWith(candidateParent)) throw new Error("approved_candidate_source_required");
  const args = [nodePath, bridgePath, "serve", "--config", configPath,
    "--config-sha256", bridge.configHash];
  const root = bridge.config.stateRoot;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.guardianposse.gp-rtos-host-candidate</string>
<key>ProgramArguments</key><array>${args.map(a => `<string>${xml(a)}</string>`).join("")}</array>
<key>WorkingDirectory</key><string>${xml(root)}</string>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><false/>
<key>StandardOutPath</key><string>${xml(path.join(root, "bridge.stdout.log"))}</string>
<key>StandardErrorPath</key><string>${xml(path.join(root, "bridge.stderr.log"))}</string>
</dict></plist>\n`;
}
function baseReceipt(bridge, ticket, ticketHash) {
  const c = bridge.config;
  return {
    schema: "gp.rtos.hub.receipt.v1", ownerId: c.ownerId, workspaceId: c.workspaceId,
    projectId: c.projectId, nodeId: c.nodeId, policyDigest: c.policyDigest,
    binarySha256: c.binarySha256, configHash: bridge.configHash, jobId: ticket.jobId,
    action: ACTION, ticketHash, inputSha256: ticket.inputSha256, inputBytes: ticket.inputBytes,
    productionReady: false, targetRtosReady: false, certification: false,
    evidenceScope: "owner-approved-hosted-nc2-roundtrip-not-native-rtos-qualification",
  };
}
function prepareState(root) {
  privateDirectory(root);
  for (const name of ["jobs", "outbox", "revoked", "denials", "inbox", "inputs"]) {
    const dir = path.join(root, name);
    try { fs.mkdirSync(dir, { mode: 0o700 }); syncDirectory(root); }
    catch (e) { if (e.code !== "EEXIST") throw e; }
    privateDirectory(dir);
  }
}
/** Durable one-shot acceptance. No raw input, private keys or worker stderr in receipts. */
export async function executeTicket(bridge, envelope, input, signal) {
  bridge.assertFresh();
  const c = bridge.config, root = c.stateRoot;
  prepareState(root);
  if (fs.existsSync(path.join(root, "quarantine.json"))) throw new Error("bridge_quarantined");
  let ticket;
  try {
    ticket = validateTicket(envelope, c, bridge.authorityKey, input);
    if (fs.existsSync(path.join(root, "revoked", ticket.jobId))) throw new Error("approval_revoked");
  } catch (e) {
    const preimage = canonical(envelope);
    if (Buffer.byteLength(preimage) > 16384) throw new Error("ticket_size_invalid");
    const denial = signedEnvelope({
      schema: "gp.rtos.hub.denial.v1", ownerId: c.ownerId, workspaceId: c.workspaceId,
      projectId: c.projectId, nodeId: c.nodeId, configHash: bridge.configHash,
      submittedTicketHash: sha256(preimage), phase: "denied",
      reason: /^[a-z_]{1,80}$/.test(e.message) ? e.message : "approval_invalid",
      timestamp: new Date().toISOString(), productionReady: false,
    }, bridge.signingKey);
    durableWrite(path.join(root, "denials", `${randomUUID()}.json`), denial);
    throw e;
  }
  // A stale lock is NEVER removed automatically or used to kill a historical PID.
  const lock = path.join(root, "run.lock");
  fs.mkdirSync(lock, { mode: 0o700 }); syncDirectory(root);
  let claimed = false, accepted, job;
  try {
    durableWrite(path.join(lock, "owner.json"), { pid: process.pid });
    // No new effects while another job has an unreconciled acceptance.
    for (const id of fs.readdirSync(path.join(root, "jobs"))) {
      const prior = path.join(root, "jobs", id);
      privateDirectory(prior);
      if (!fs.existsSync(path.join(prior, "terminal.json"))) {
        durableWrite(path.join(root, "quarantine.json"), {
          schema: "gp.rtos.bridge.quarantine.v1", reason: "incomplete_prior_job",
          processTerminationVerified: false, automaticRetry: false,
        });
        throw new Error("incomplete_prior_job_requires_review");
      }
      verifyReceiptPair(
        JSON.parse(readFile(path.join(prior, "accepted.json"), 16384, true)),
        JSON.parse(readFile(path.join(prior, "terminal.json"), 16384, true)),
        { ...c, configHash: bridge.configHash }, bridge.nodeKey);
    }
    job = path.join(root, "jobs", ticket.jobId);
    fs.mkdirSync(job, { mode: 0o700 }); syncDirectory(path.dirname(job)); claimed = true;
    const base = baseReceipt(bridge, ticket, envelope.hash);
    accepted = signedEnvelope({ ...base, phase: "accepted", sequence: 0,
      previousHash: GENESIS, timestamp: new Date().toISOString() }, bridge.signingKey);
    durableWrite(path.join(job, "accepted.json"), accepted);
    let phase = "completed", reason = null, result = null;
    try {
      bridge.assertFresh();
      validateTicket(envelope, c, bridge.authorityKey, input);
      const cancelled = () => {
        bridge.assertFresh();
        return signal?.aborted || fs.existsSync(path.join(root, "revoked", ticket.jobId));
      };
      const output = await runNativeWorker(c.binaryPath, input, {
        deadline: Math.min(Date.now() + c.timeoutMs, Date.parse(ticket.expiresAt)),
        cancelled,
        onSpawn: pid => durableWrite(path.join(job, "process.json"), {
          pid, automaticPidReplayForbidden: true,
        }),
      });
      if (cancelled() || Date.now() >= Date.parse(ticket.expiresAt))
        throw new Error("authority_revoked_or_expired");
      result = validateWorkerResult(JSON.parse(output), ticket);
    } catch (e) {
      phase = "failed";
      // Fixed codes only; never relay local paths or arbitrary native output.
      const allowed = new Set(["worker_output_limit", "worker_nonzero_exit", "worker_spawn_failed",
        "worker_deadline", "authority_revoked", "worker_stdin_failed", "pid_journal_failed",
        "worker_stdout_failed", "worker_stderr_failed",
        "worker_descendants", "process_termination_unknown", "worker_result_invalid",
        "configuration_or_binary_changed", "ticket_expired_or_invalid",
        "authority_revoked_or_expired", "authority_or_process_check_failed"]);
      reason = allowed.has(e.message) ? e.message : "native_execution_failed";
      if (reason === "process_termination_unknown" ||
          reason === "configuration_or_binary_changed" ||
          reason === "authority_or_process_check_failed") {
        durableWrite(path.join(root, "quarantine.json"), {
          schema: "gp.rtos.bridge.quarantine.v1", reason, processTerminationVerified: false,
          automaticRetry: false,
        });
      }
    }
    const terminal = signedEnvelope({ ...base, phase, sequence: 1, previousHash: accepted.hash,
      timestamp: new Date().toISOString(), reason, result,
      processTerminationVerified: reason !== "process_termination_unknown" }, bridge.signingKey);
    durableWrite(path.join(job, "terminal.json"), terminal);
    // Publication failure preserves the terminal journal; export can recover it.
    durableWrite(path.join(root, "outbox", `${ticket.jobId}.json`), { accepted, terminal });
    return { accepted, terminal };
  } catch (e) {
    if (claimed && !fs.existsSync(path.join(job, "terminal.json")) &&
        !fs.existsSync(path.join(root, "quarantine.json"))) {
      durableWrite(path.join(root, "quarantine.json"), {
        schema: "gp.rtos.bridge.quarantine.v1", reason: "journal_incomplete",
        processTerminationVerified: false, automaticRetry: false,
      });
    }
    throw e;
  } finally {
    const ownerFile = path.join(lock, "owner.json");
    if (fs.existsSync(ownerFile)) fs.unlinkSync(ownerFile);
    fs.rmdirSync(lock); syncDirectory(root);
  }
}
/** Read actual completed journals; never infer missing outcomes or upload data. */
export function collectHubReceipts(bridge) {
  bridge.assertFresh();
  privateDirectory(bridge.config.stateRoot);
  privateDirectory(path.join(bridge.config.stateRoot, "jobs"));
  const receipts = [];
  for (const id of fs.readdirSync(path.join(bridge.config.stateRoot, "jobs"))) {
    if (!ID.test(id)) throw new Error("job_identity_invalid");
    const dir = path.join(bridge.config.stateRoot, "jobs", id);
    privateDirectory(dir);
    const a = JSON.parse(readFile(path.join(dir, "accepted.json"), 16384, true));
    const t = JSON.parse(readFile(path.join(dir, "terminal.json"), 16384, true));
    verifyReceiptPair(a, t, { ...bridge.config, configHash: bridge.configHash }, bridge.nodeKey);
    if (a.body.jobId !== id) throw new Error("journal_identity_mismatch");
    receipts.push({ accepted: a, terminal: t });
  }
  return { schema: "gp.rtos.hub.feed.v1", productionReady: false,
    source: "verified-local-native-journals", receipts };
}
/** Hub-side submission accepts an already-authorized envelope, never an
 * untrusted boolean "approved". Ticket enters inbox only after input is durable.
 */
export function submitHubJob(bridge, envelope, input) {
  bridge.assertFresh();
  const ticket = validateTicket(envelope, bridge.config, bridge.authorityKey, input);
  prepareState(bridge.config.stateRoot);
  if (fs.existsSync(path.join(bridge.config.stateRoot, "quarantine.json")) ||
      fs.existsSync(path.join(bridge.config.stateRoot, "jobs", ticket.jobId)) ||
      fs.existsSync(path.join(bridge.config.stateRoot, "revoked", ticket.jobId)))
    throw new Error("submission_blocked");
  const inputPath = path.join(bridge.config.stateRoot, "inputs", `${ticket.jobId}.bin`);
  const fd = fs.openSync(inputPath, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, input); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  syncDirectory(path.dirname(inputPath));
  durableWrite(path.join(bridge.config.stateRoot, "inbox", `${ticket.jobId}.json`), envelope);
  return { schema: "gp.rtos.hub.submission.v1", jobId: ticket.jobId,
    ticketHash: envelope.hash, state: "queued_not_executed", productionReady: false };
}
/** Crash reconciliation never signals an old PID, releases stale locks, retries
 * inputs, or edits accepted hashes. An interrupted result is not proof of stop.
 */
export function reconcileInterrupted(bridge) {
  bridge.assertFresh();
  const root = bridge.config.stateRoot;
  prepareState(root);
  const lock = path.join(root, "run.lock");
  if (fs.existsSync(lock)) {
    privateDirectory(lock);
    const owner = JSON.parse(readFile(path.join(lock, "owner.json"), 1024, true));
    if (!Number.isInteger(owner.pid) || owner.pid < 1) throw new Error("lock_identity_invalid");
    try {
      // Observation only. PID reuse blocks reconciliation rather than risking
      // another application; even a dead supervisor does not prove worker stop.
      process.kill(owner.pid, 0);
      throw new Error("active_or_reused_pid_requires_review");
    } catch (e) { if (e.code !== "ESRCH") throw e; }
  }
  let count = 0;
  for (const id of fs.readdirSync(path.join(root, "jobs"))) {
    if (!ID.test(id)) throw new Error("job_identity_invalid");
    const dir = path.join(root, "jobs", id);
    privateDirectory(dir);
    if (fs.existsSync(path.join(dir, "terminal.json"))) continue;
    const accepted = JSON.parse(readFile(path.join(dir, "accepted.json"), 16384, true));
    const a = verifyEnvelope(accepted, bridge.nodeKey);
    for (const k of ["ownerId", "workspaceId", "projectId", "nodeId", "policyDigest", "binarySha256"])
      if (a[k] !== bridge.config[k]) throw new Error("recovery_scope_mismatch");
    const terminal = signedEnvelope({ ...a, phase: "interrupted", sequence: 1,
      previousHash: accepted.hash, timestamp: new Date().toISOString(),
      reason: "process_state_requires_target_review", result: null,
      processTerminationVerified: false }, bridge.signingKey);
    verifyReceiptPair(accepted, terminal, { ...bridge.config, configHash: bridge.configHash }, bridge.nodeKey);
    if (a.jobId !== id) throw new Error("recovery_identity_mismatch");
    durableWrite(path.join(dir, "terminal.json"), terminal);
    count++;
  }
  if (count && !fs.existsSync(path.join(root, "quarantine.json")))
    durableWrite(path.join(root, "quarantine.json"), {
      schema: "gp.rtos.bridge.quarantine.v1", reason: "interrupted_jobs",
      processTerminationVerified: false, automaticRetry: false,
    });
  return { schema: "gp.rtos.bridge.reconciliation.v1", interrupted: count,
    productionReady: false, processTerminationVerified: false,
    automaticRetry: false, lockReleased: false };
}
export async function serveInbox(bridge, signal) {
  prepareState(bridge.config.stateRoot);
  if (fs.existsSync(path.join(bridge.config.stateRoot, "run.lock")))
    throw new Error("stale_or_active_lock_requires_review");
  reconcileInterrupted(bridge);
  if (fs.existsSync(path.join(bridge.config.stateRoot, "quarantine.json")))
    throw new Error("bridge_quarantined");
  const seen = new Set();
  while (!signal.aborted) {
    bridge.assertFresh();
    if (fs.existsSync(path.join(bridge.config.stateRoot, "quarantine.json")))
      throw new Error("bridge_quarantined");
    for (const filename of fs.readdirSync(path.join(bridge.config.stateRoot, "inbox")).sort()) {
      const id = filename.endsWith(".json") ? filename.slice(0, -5) : null;
      if (!id || !ID.test(id) || seen.has(id)) continue;
      const existing = path.join(bridge.config.stateRoot, "jobs", id, "terminal.json");
      if (fs.existsSync(existing)) { seen.add(id); continue; }
      // Hub writes exact immutable ticket/input names before submitting to inbox.
      const ticket = JSON.parse(readFile(path.join(bridge.config.stateRoot, "inbox", filename), 16384, true));
      if (ticket.body?.jobId !== id) throw new Error("inbox_identity_mismatch");
      const input = readFile(path.join(bridge.config.stateRoot, "inputs", `${id}.bin`),
        bridge.config.maxInputBytes, true);
      try { await executeTicket(bridge, ticket, input, signal); }
      catch (e) {
        // Only a retained signed denial may be skipped. Infrastructure failures
        // stop the service, rather than silently losing pending work.
        if (!["signature_or_hash_invalid", "invalid_envelope", "ticket_contract_invalid",
          "ticket_scope_mismatch", "ticket_expired_or_invalid", "payload_binding_mismatch",
          "approval_revoked"].includes(e.message)) throw e;
      }
      seen.add(id);
      if (signal.aborted) break;
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}
async function main(args) {
  const mode = args.shift();
  const options = {};
  while (args.length) {
    const key = args.shift(), value = args.shift();
    if (!["--config", "--config-sha256", "--ticket", "--input", "--output"].includes(key) ||
        !value || options[key]) throw new Error("invalid_arguments");
    options[key] = value;
  }
  const needsInput = mode === "run" || mode === "submit";
  if (!["inspect", "run", "submit", "collect", "reconcile", "serve", "proposal"].includes(mode) || !options["--config"] ||
      !options["--config-sha256"] || needsInput !== !!options["--ticket"] ||
      needsInput !== !!options["--input"] || (mode === "proposal") !== !!options["--output"])
    throw new Error("invalid_arguments");
  const bridge = loadBridge(options["--config"], options["--config-sha256"]);
  let output;
  if (mode === "inspect") output = {
    schema: "gp.rtos.mac.bridge-status.v1", productionReady: false, readiness: "NOT_READY",
    action: ACTION, authorityKeyId: bridge.config.authorityKeyId,
    nodeKeyId: bridge.config.nodeKeyId, binarySha256: bridge.config.binarySha256,
    transport: "local-signed-ticket-and-receipt-files", activation: "not_performed",
  };
  else if (mode === "collect") output = collectHubReceipts(bridge);
  else if (mode === "reconcile") output = reconcileInterrupted(bridge);
  else if (mode === "proposal") {
    const target = options["--output"];
    if (path.dirname(target) !== bridge.config.stateRoot || path.basename(target) !== "launchd-proposal.plist")
      throw new Error("review_only_proposal_path_required");
    const body = launchdProposal(bridge, { nodePath: process.execPath,
      bridgePath: fileURLToPath(import.meta.url), configPath: options["--config"] });
    const fd = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_CREAT |
      fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    try { fs.writeFileSync(fd, body); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    syncDirectory(path.dirname(target));
    output = { schema: "gp.rtos.bridge.proposal.v1", activation: "not_performed",
      registration: "not_performed", productionReady: false };
  }
  else {
    const controller = new AbortController();
    const abort = () => controller.abort();
    process.once("SIGINT", abort); process.once("SIGTERM", abort);
    try {
      if (mode === "serve") {
        await serveInbox(bridge, controller.signal);
        output = { schema: "gp.rtos.bridge.service-stop.v1", productionReady: false };
      } else {
        const ticket = JSON.parse(readFile(options["--ticket"], 16384, true));
        const input = readFile(options["--input"], bridge.config.maxInputBytes, true);
        output = mode === "submit" ? submitHubJob(bridge, ticket, input) :
          await executeTicket(bridge, ticket, input, controller.signal);
      }
    } finally {
      process.removeListener("SIGINT", abort); process.removeListener("SIGTERM", abort);
    }
  }
  process.stdout.write(canonical(output) + "\n");
  if (output.terminal?.body.phase === "failed") process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch(e => {
    const code = /^[a-z_]{1,80}$/.test(e.message) ? e.message : "bridge_io_or_contract_failed";
    process.stderr.write(`GP_RTOS bridge: ${code}; retain journals. No automatic retry.\n`);
    process.exitCode = 1;
  });
