#!/usr/bin/env node
// Promote the isolated, physically accepted Mac Path C receiver (decoder on
// 127.0.0.1:7342 behind the existing nginx TLS route on 8443) into a managed
// per-user launchd agent. Subcommands: plan | apply | verify | restart-check | rollback.
//
// Boundaries: run as the logged-in Hub user (never root). Ports 8080, 7340 and
// 7341 are observed before and after every action and must be unchanged. Never
// stops another process, edits nginx, rotates keys, changes the existing
// hub-decoder/hub-encoder services or rolls Path C state back. The plist holds
// no secrets: the field token stays in the owner-only .env in the private
// working directory, which the field runtime loads itself.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  sha256, check, HEX64, realHost, readRegular, assertOwnerOnly, assertPrivateDirectory, parseEnvFile,
  checkPathCPolicy, checkStateDirectory, bindTarget, expectedApproval, timestamp, createBackupDirectory,
  writePrivate, atomicReplace, writeReceipt, waitForHealth, probeUnauthenticatedRoute, parseArgs,
} from "./common.mjs";

export const CONFIG_SCHEMA = "gp.mac-path-c-receiver.managed-service-config.v1";
export const RECEIVER_PORT = 7342;
export const PRESERVED_PORTS = [8080, 7340, 7341];
const SAFE_PATH = /^\/[A-Za-z0-9._/-]+$/;
const LAUNCHCTL = "/bin/launchctl";
const LSOF = "/usr/sbin/lsof";

export function loadConfig(file, host) {
  const config = JSON.parse(readRegular(path.resolve(file), 65536, "CONFIG_UNREADABLE").toString("utf8"));
  check(config.schema === CONFIG_SCHEMA, "CONFIG_SCHEMA");
  check(/^com\.guardianposse\.[a-z0-9.-]+$/.test(config.label ?? ""), "CONFIG_LABEL");
  check(config.plistPath === path.join(host.home, "Library/LaunchAgents", `${config.label}.plist`), "CONFIG_PLIST_PATH_MUST_BE_USER_LAUNCH_AGENT");
  for (const key of ["nodeExecutable", "workingDirectory", "pathCPolicyFile", "logDirectory", "backupRoot"])
    check(SAFE_PATH.test(config[key] ?? ""), `CONFIG_${key}_MUST_BE_SAFE_ABSOLUTE_PATH`);
  const r = config.runtime ?? {};
  check(SAFE_PATH.test(r.entry ?? "") && SAFE_PATH.test(r.nc2Path ?? "") && HEX64.test(r.entrySha256 ?? "") &&
    HEX64.test(r.nc2Sha256 ?? ""), "CONFIG_RUNTIME_PINS");
  check(config.port === RECEIVER_PORT, "CONFIG_RECEIVER_PORT_MUST_BE_7342");
  const g = config.gateway ?? {};
  const url = new URL(g.url ?? "");
  check(url.protocol === "https:" && url.port === "8443" && url.pathname === "/path-c/receive" && !url.search,
    "CONFIG_GATEWAY_MUST_BE_EXISTING_8443_ROUTE");
  check(SAFE_PATH.test(g.caFile ?? ""), "CONFIG_GATEWAY_CA_FILE");
  config.stabilizationSeconds ??= 10;
  check(Number.isInteger(config.stabilizationSeconds) && config.stabilizationSeconds >= 3 && config.stabilizationSeconds <= 120,
    "CONFIG_STABILIZATION_SECONDS");
  return config;
}

const xml = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Deterministic launchd plist. Bind host and port are fixed here, not in .env. */
export function renderPlist(config) {
  const args = [config.nodeExecutable, config.runtime.entry, "--path-c-config", config.pathCPolicyFile];
  const env = { NODE_ENV: "production", NUCLEUS_BIND_HOST: "127.0.0.1", NUCLEUS_MODE: "decoder", PORT: String(RECEIVER_PORT) };
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<!-- gp.mac-path-c-receiver.managed-agent.v1; managed by scripts/offline/nucleus-service-promotion/mac-path-c-receiver-service.mjs -->',
    '<plist version="1.0">', "<dict>",
    "  <key>Label</key>", `  <string>${xml(config.label)}</string>`,
    "  <key>ProgramArguments</key>", "  <array>", ...args.map(a => `    <string>${xml(a)}</string>`), "  </array>",
    "  <key>WorkingDirectory</key>", `  <string>${xml(config.workingDirectory)}</string>`,
    "  <key>EnvironmentVariables</key>", "  <dict>",
    ...Object.entries(env).flatMap(([k, v]) => [`    <key>${k}</key>`, `    <string>${xml(v)}</string>`]), "  </dict>",
    "  <key>RunAtLoad</key>", "  <true/>",
    "  <key>KeepAlive</key>", "  <dict>", "    <key>SuccessfulExit</key>", "    <false/>", "  </dict>",
    "  <key>ThrottleInterval</key>", "  <integer>10</integer>",
    "  <key>Umask</key>", "  <integer>63</integer>",
    "  <key>StandardOutPath</key>", `  <string>${xml(path.join(config.logDirectory, "path-c-receiver.out.log"))}</string>`,
    "  <key>StandardErrorPath</key>", `  <string>${xml(path.join(config.logDirectory, "path-c-receiver.err.log"))}</string>`,
    "</dict>", "</plist>", "",
  ].join("\n");
}

const domain = host => `gui/${host.uid}`;
const service = (host, config) => `${domain(host)}/${config.label}`;

export function agentState(host, config) {
  const r = host.run(LAUNCHCTL, ["print", service(host, config)]);
  if (r.status !== 0) return { loaded: false, pid: 0, state: "not-loaded" };
  const pid = Number(/^\s*pid = (\d+)/m.exec(r.stdout)?.[1] ?? 0);
  const state = /^\s*state = (\S+)/m.exec(r.stdout)?.[1] ?? "unknown";
  const runs = Number(/^\s*runs = (\d+)/m.exec(r.stdout)?.[1] ?? 0);
  return { loaded: true, pid, state, runs };
}

function launchctl(host, ...args) {
  const r = host.run(LAUNCHCTL, args, { timeoutMs: 60_000 });
  check(r.status === 0, `LAUNCHCTL_${args[0].toUpperCase()}_FAILED`);
}

/** Visible listener PIDs plus a loopback connect probe for each port. */
export async function portSnapshot(host, ports) {
  const out = {};
  for (const port of ports) {
    const r = host.run(LSOF, ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fp"]);
    const pids = [...r.stdout.matchAll(/^p(\d+)$/gm)].map(m => Number(m[1])).sort((a, b) => a - b);
    out[port] = { visiblePids: [...new Set(pids)], listening: await host.tcpConnect(port) };
  }
  return out;
}

export function portsPreserved(before, after) {
  return PRESERVED_PORTS.every(p => before[p].listening === after[p].listening &&
    JSON.stringify(before[p].visiblePids) === JSON.stringify(after[p].visiblePids));
}

export function reviewConfiguration(host, config) {
  assertPrivateDirectory(config.workingDirectory, host.uid, "WORKING_DIRECTORY");
  assertPrivateDirectory(config.logDirectory, host.uid, "LOG_DIRECTORY");
  const envFile = path.join(config.workingDirectory, ".env");
  assertOwnerOnly(envFile, host.uid, "DOTENV");
  const env = parseEnvFile(fs.readFileSync(envFile, "utf8"));
  for (const forbidden of ["NUCLEUS_ED25519_PRIVATE_KEY", "NODE_TLS_REJECT_UNAUTHORIZED", "NUCLEUS_SESSION_KEY_HEX", "NUCLEUS_TELEMETRY_MIRROR_CONFIG"])
    check(!env.has(forbidden), `ENV_FORBIDDEN_${forbidden}`);
  check(env.get("NUCLEUS_ALLOW_LEGACY_INLINE_KEY") !== "true" && env.get("NUCLEUS_ALLOW_FILE_KEY_FALLBACK") !== "true",
    "ENV_INSECURE_KEY_FALLBACK_ENABLED");
  // The plist fixes role, bind host and port; conflicting .env values are refused rather than silently ignored.
  if (env.has("NUCLEUS_MODE")) check(env.get("NUCLEUS_MODE") === "decoder", "ENV_MODE_CONFLICT");
  if (env.has("PORT")) check(env.get("PORT") === String(RECEIVER_PORT), "ENV_PORT_CONFLICT");
  if (env.has("NUCLEUS_BIND_HOST")) check(env.get("NUCLEUS_BIND_HOST") === "127.0.0.1", "ENV_BIND_CONFLICT");
  const backend = env.get("NUCLEUS_CREDENTIAL_BACKEND");
  check(["keychain", "file"].includes(backend), "ENV_CREDENTIAL_BACKEND_NOT_EXPLICIT");
  const nodeId = env.get("NUCLEUS_NODE_ID") ?? "";
  check(nodeId && (env.get("NUCLEUS_CREDENTIAL_ID") ?? "").length > 0, "ENV_IDENTITY_MISSING");
  check((env.get("NUCLEUS_FIELD_API_TOKEN") ?? "").length >= 32, "ENV_FIELD_TOKEN_MISSING_OR_SHORT");
  check(SAFE_PATH.test(env.get("NUCLEUS_CREDENTIAL_STATE_FILE") ?? ""), "ENV_STATE_FILE_MISSING");
  assertOwnerOnly(env.get("NUCLEUS_CREDENTIAL_STATE_FILE"), host.uid, "CREDENTIAL_STATE_FILE");
  check(SAFE_PATH.test(env.get("NUCLEUS_ED25519_PRIVATE_KEY_FILE") ?? ""), "ENV_KEY_FILE_REFERENCE_MISSING");
  if (backend === "file") assertOwnerOnly(env.get("NUCLEUS_ED25519_PRIVATE_KEY_FILE"), host.uid, "PRIVATE_KEY_FILE");
  const policyStat = fs.lstatSync(config.pathCPolicyFile, { throwIfNoEntry: false });
  check(policyStat?.isFile() && !policyStat.isSymbolicLink() && policyStat.uid === host.uid && (policyStat.mode & 0o022) === 0,
    "PATH_C_POLICY_OWNERSHIP");
  const policy = checkPathCPolicy(fs.readFileSync(config.pathCPolicyFile, "utf8"), { role: "decoder", nodeId });
  checkStateDirectory(policy.stateDirectory, host.uid);
  return { environmentKeys: [...env.keys()].sort(), nodeId, credentialBackend: backend, policy,
    healthUrl: `http://127.0.0.1:${RECEIVER_PORT}/health` };
}

export function verifyRuntime(config) {
  const entry = sha256(readRegular(config.runtime.entry, 32 << 20, "RUNTIME_ENTRY_UNREADABLE"));
  const nc2 = sha256(readRegular(config.runtime.nc2Path, 32 << 20, "NC2_RUNTIME_UNREADABLE"));
  check(entry === config.runtime.entrySha256, "RUNTIME_ENTRY_HASH_MISMATCH");
  check(nc2 === config.runtime.nc2Sha256, "NC2_RUNTIME_HASH_MISMATCH");
  return { entrySha256: entry, nc2Sha256: nc2 };
}

export function preflight(host, config, { approval, requireApproval }) {
  check(host.platform === "darwin" && host.arch === "arm64", "APPLE_SILICON_MAC_REQUIRED");
  check(host.euid !== 0, "RUN_AS_LOGGED_IN_HUB_USER_NOT_ROOT");
  bindTarget(config.target, { hostname: host.hostname(), machineIdentitySha256: host.machineIdentitySha256() },
    approval, { requireApproval });
  const nodeVersion = host.run(config.nodeExecutable, ["--version"]);
  check(nodeVersion.status === 0 && /^v(2[2-9]|[3-9]\d)\./.test(nodeVersion.stdout.trim()), "NODE_RUNTIME_UNSUPPORTED");
  return { nodeVersion: nodeVersion.stdout.trim(), runtime: verifyRuntime(config), configuration: reviewConfiguration(host, config) };
}

/**
 * launchctl bootstrap and kickstart -k return before the new process exists
 * (and, for kickstart, while the old one may still be draining). Poll until a
 * running PID other than `notPid` is visible before probing health.
 */
export async function waitForAgentPid(host, config, { notPid = 0, attempts = 60, intervalMs = 500 } = {}) {
  let state = agentState(host, config);
  for (let i = 0; i < attempts && !(state.loaded && state.pid > 0 && state.pid !== notPid); i += 1) {
    await host.sleep(intervalMs);
    state = agentState(host, config);
  }
  return state;
}

async function agentVerification(host, config, facts, baselinePorts, { stabilize = true, notPid = 0, expectFirstRun = false } = {}) {
  const managedSha = sha256(Buffer.from(renderPlist(config)));
  const plistSha = fs.existsSync(config.plistPath) ? sha256(fs.readFileSync(config.plistPath)) : null;
  const spawned = await waitForAgentPid(host, config, { notPid });
  const health = await waitForHealth(host, facts.configuration.healthUrl,
    { mode: "decoder", nodeId: facts.configuration.policy.receiverNode });
  // Sample after health so the stabilization window compares one live process with itself.
  const first = agentState(host, config);
  if (stabilize) await host.sleep(config.stabilizationSeconds * 1000);
  const second = agentState(host, config);
  const receiver = (await portSnapshot(host, [RECEIVER_PORT]))[RECEIVER_PORT];
  const ports = await portSnapshot(host, PRESERVED_PORTS);
  const gateway = await probeUnauthenticatedRoute(host, config.gateway.url, config.gateway.caFile);
  const checks = {
    plistIsManagedRendering: plistSha === managedSha,
    agentRunning: second.loaded && second.state === "running" && second.pid > 0,
    healthy: health.ok,
    newProcessObserved: spawned.pid > 0 && spawned.pid !== notPid && first.pid === spawned.pid,
    stablePid: first.pid > 0 && first.pid === second.pid,
    noRelaunches: first.runs === second.runs && (!expectFirstRun || second.runs === 1),
    receiverListenerIsAgent: receiver.visiblePids.length === 1 && receiver.visiblePids[0] === second.pid,
    preservedPortsUnchanged: baselinePorts ? portsPreserved(baselinePorts, ports) : PRESERVED_PORTS.every(p => ports[p].listening),
    gatewayReachesReceiver: gateway.reachedFieldProcess,
  };
  return { passed: Object.values(checks).every(Boolean), checks, plistSha256: plistSha, managedPlistSha256: managedSha,
    pid: second.pid, runs: second.runs, health, preservedPorts: ports, gateway };
}

export async function plan(host, config) {
  const facts = preflight(host, config, { requireApproval: false });
  const rendered = renderPlist(config);
  return {
    status: "PLAN_ONLY_NO_CHANGES", target: config.target.hostname, requiredApproval: expectedApproval(config.target),
    plistExists: fs.existsSync(config.plistPath), agent: agentState(host, config),
    receiverPort: (await portSnapshot(host, [RECEIVER_PORT]))[RECEIVER_PORT],
    preservedPorts: await portSnapshot(host, PRESERVED_PORTS),
    nodeVersion: facts.nodeVersion, runtime: facts.runtime, configuration: facts.configuration,
    managedPlistSha256: sha256(Buffer.from(rendered)), managedPlist: rendered,
  };
}

export async function apply(host, config, { approval }) {
  const facts = preflight(host, config, { approval, requireApproval: true });
  check(!fs.existsSync(config.plistPath), "PLIST_ALREADY_EXISTS_REVIEW_REQUIRED");
  check(!agentState(host, config).loaded, "AGENT_ALREADY_LOADED");
  const receiver = (await portSnapshot(host, [RECEIVER_PORT]))[RECEIVER_PORT];
  // The isolated acceptance process must be stopped by the operator first; this tool never signals it.
  check(!receiver.listening && receiver.visiblePids.length === 0, "PORT_7342_OCCUPIED_STOP_ISOLATED_RECEIVER_FIRST");
  const baseline = await portSnapshot(host, PRESERVED_PORTS);
  check(PRESERVED_PORTS.every(p => baseline[p].listening), "PRESERVED_HUB_LISTENER_NOT_RUNNING");
  const rendered = Buffer.from(renderPlist(config));
  const backupDir = createBackupDirectory(config.backupRoot, `${timestamp(host)}-${config.target.hostname}-path-c-receiver`,
    [path.dirname(config.plistPath), "/opt/homebrew/etc/nginx", config.workingDirectory]);
  const record = {
    schema: "gp.mac-path-c-receiver.managed-service-backup.v1", label: config.label, plistPath: config.plistPath,
    target: config.target, priorPlist: "absent", managedPlistSha256: sha256(rendered), runtime: facts.runtime,
    baselinePorts: baseline,
  };
  writePrivate(path.join(backupDir, "record.json"), `${JSON.stringify(record, null, 2)}\n`);
  fs.mkdirSync(path.dirname(config.plistPath), { recursive: true, mode: 0o755 });
  atomicReplace(config.plistPath, rendered, 0o644);
  launchctl(host, "enable", service(host, config));
  launchctl(host, "bootstrap", domain(host), config.plistPath);
  const verification = await agentVerification(host, config, facts, baseline, { expectFirstRun: true });
  return writeReceipt(backupDir, "apply", host, {
    status: verification.passed ? "MANAGED_RECEIVER_CLEAN_START_VERIFIED" : "MANAGED_RECEIVER_START_FAILED_ROLLBACK_AVAILABLE",
    backupDirectory: backupDir, record, verification,
    activeAdmissionCount: facts.configuration.policy.activeAdmissionCount,
    rollbackCommand: `mac-path-c-receiver-service.mjs rollback --config <config> --backup ${backupDir} --approve-target ${expectedApproval(config.target)}`,
    automaticRollback: false,
  });
}

function loadRecord(config, backupDir) {
  check(typeof backupDir === "string" && path.isAbsolute(backupDir), "BACKUP_DIRECTORY_REQUIRED");
  const record = JSON.parse(readRegular(path.join(backupDir, "record.json"), 1 << 20, "BACKUP_RECORD_UNREADABLE").toString("utf8"));
  check(record.schema === "gp.mac-path-c-receiver.managed-service-backup.v1" && record.label === config.label &&
    record.plistPath === config.plistPath && record.target?.machineIdentitySha256 === config.target.machineIdentitySha256,
    "BACKUP_RECORD_NOT_FOR_THIS_TARGET");
  return record;
}

export async function verify(host, config, { backupDir } = {}) {
  const facts = preflight(host, config, { requireApproval: false });
  const baseline = backupDir ? loadRecord(config, backupDir).baselinePorts : undefined;
  const verification = await agentVerification(host, config, facts, baseline);
  return writeReceipt(backupDir, "verify", host, {
    status: verification.passed ? "MANAGED_RECEIVER_VERIFIED" : "MANAGED_RECEIVER_NOT_VERIFIED",
    verification, activeAdmissionCount: facts.configuration.policy.activeAdmissionCount,
  });
}

export async function restartCheck(host, config, { approval, backupDir }) {
  const facts = preflight(host, config, { approval, requireApproval: true });
  const baseline = backupDir ? loadRecord(config, backupDir).baselinePorts : await portSnapshot(host, PRESERVED_PORTS);
  const before = await agentVerification(host, config, facts, baseline, { stabilize: false });
  check(before.passed, "RECEIVER_NOT_HEALTHY_BEFORE_RESTART");
  launchctl(host, "kickstart", "-k", service(host, config));
  const after = await agentVerification(host, config, facts, baseline, { notPid: before.pid });
  const pidChanged = after.pid !== before.pid;
  return writeReceipt(backupDir, "restart-check", host, {
    status: after.passed && pidChanged ? "MANAGED_RECEIVER_RESTART_VERIFIED" : "MANAGED_RECEIVER_RESTART_FAILED",
    previousPid: before.pid, newPid: after.pid, pidChanged, verification: after,
  });
}

export async function rollback(host, config, { approval, backupDir }) {
  check(host.platform === "darwin" && host.euid !== 0, "RUN_AS_LOGGED_IN_HUB_USER_NOT_ROOT");
  bindTarget(config.target, { hostname: host.hostname(), machineIdentitySha256: host.machineIdentitySha256() },
    approval, { requireApproval: true });
  const record = loadRecord(config, backupDir);
  check(fs.existsSync(config.plistPath), "MANAGED_PLIST_ABSENT");
  check(sha256(fs.readFileSync(config.plistPath)) === record.managedPlistSha256, "CURRENT_PLIST_DRIFT_STOP");
  if (agentState(host, config).loaded) launchctl(host, "bootout", service(host, config));
  // Retain the managed plist with the backup (copy then unlink: safe across volumes).
  const retained = path.join(backupDir, `rolled-back-${timestamp(host)}.plist`);
  writePrivate(retained, fs.readFileSync(config.plistPath));
  check(sha256(fs.readFileSync(retained)) === record.managedPlistSha256, "RETAINED_PLIST_COPY_MISMATCH");
  fs.unlinkSync(config.plistPath);
  // Bounded wait for launchd to unload the agent and the field process to release 7342.
  let agent, receiver;
  for (let i = 0; i < 40; i += 1) {
    agent = agentState(host, config);
    receiver = (await portSnapshot(host, [RECEIVER_PORT]))[RECEIVER_PORT];
    if (!agent.loaded && !receiver.listening && receiver.visiblePids.length === 0) break;
    await host.sleep(500);
  }
  const ports = await portSnapshot(host, PRESERVED_PORTS);
  const checks = {
    agentUnloaded: !agent.loaded,
    plistRemovedFromLaunchAgents: !fs.existsSync(config.plistPath),
    receiverPortReleased: !receiver.listening && receiver.visiblePids.length === 0,
    preservedPortsUnchanged: portsPreserved(record.baselinePorts, ports),
  };
  return writeReceipt(backupDir, "rollback", host, {
    status: Object.values(checks).every(Boolean) ? "ROLLED_BACK_TO_RECORDED_PRE_PROMOTION_STATE" : "ROLLBACK_INCOMPLETE",
    checks, preservedPorts: ports,
    note: "Path C state, receipts, Keychain identity, nginx and the hub-decoder/hub-encoder services were not touched. The managed plist was retained in the backup directory.",
  });
}

const USAGE = `Usage (run as the logged-in Mac Hub user, not root):
  mac-path-c-receiver-service.mjs plan          --config FILE
  mac-path-c-receiver-service.mjs apply         --config FILE --approve-target HOST:ID12
  mac-path-c-receiver-service.mjs verify        --config FILE [--backup DIR]
  mac-path-c-receiver-service.mjs restart-check --config FILE --approve-target HOST:ID12 [--backup DIR]
  mac-path-c-receiver-service.mjs rollback      --config FILE --approve-target HOST:ID12 --backup DIR`;

export async function main(argv, host = realHost()) {
  const args = parseArgs(argv, { value: ["config", "approve-target", "backup"] });
  const command = args._[0];
  check(args._.length === 1 && args.config, USAGE);
  const config = loadConfig(args.config, host);
  const options = { approval: args["approve-target"], backupDir: args.backup };
  switch (command) {
    case "plan": return plan(host, config);
    case "apply": return apply(host, config, options);
    case "verify": return verify(host, config, options);
    case "restart-check": return restartCheck(host, config, options);
    case "rollback": return rollback(host, config, options);
    default: throw Error(USAGE);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(result => {
    console.log(JSON.stringify(result, null, 2));
    if (!/VERIFIED|ROLLED_BACK|PLAN_ONLY/.test(result.status) || /NOT_VERIFIED/.test(result.status)) process.exitCode = 2;
  }).catch(error => { console.error(`MAC_PATH_C_RECEIVER_SERVICE_REFUSED: ${error.message}`); process.exitCode = 1; });
}
