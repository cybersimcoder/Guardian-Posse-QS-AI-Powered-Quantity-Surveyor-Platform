#!/usr/bin/env node
// Promote Pi 1 gp-nucleus-encoder.service to the physically accepted signed
// Path C runtime, with exact-target approval, private backup and explicit
// rollback. Subcommands: plan | apply | verify | restart-check | rollback.
//
// Boundaries: never generates, rotates or prints credentials; never changes the
// service account, capabilities, network or Mac; never adds a competing
// supervisor; never rolls monotonic state, receipts or Path C claims backward;
// never rolls back automatically. Requires root on the Pi for every subcommand
// because the environment file and credential files are owner-only.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  sha256, check, HEX64, realHost, readRegular, assertOwnerOnly, assertNotGroupWorldWritable,
  parseEnvFile, checkPathCPolicy, checkStateDirectory, bindTarget, expectedApproval, timestamp, createBackupDirectory,
  writePrivate, atomicReplace, writeReceipt, waitForHealth, probeUnauthenticatedRoute, parseArgs,
} from "./common.mjs";

export const CONFIG_SCHEMA = "gp.pi1-nucleus.managed-service-config.v1";
export const UNIT_MARKER = "# gp.pi1-nucleus.managed-unit.v1";
const SAFE_PATH = /^\/[A-Za-z0-9._/-]+$/;
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

export function loadConfig(file) {
  const config = JSON.parse(readRegular(path.resolve(file), 65536, "CONFIG_UNREADABLE").toString("utf8"));
  check(config.schema === CONFIG_SCHEMA, "CONFIG_SCHEMA");
  check(/^[A-Za-z0-9@._-]+\.service$/.test(config.serviceName ?? ""), "CONFIG_SERVICE_NAME");
  check(config.unitPath === `/etc/systemd/system/${config.serviceName}` || config.allowNonstandardUnitPathForTests === true,
    "CONFIG_UNIT_PATH_MUST_BE_EXISTING_SYSTEM_UNIT");
  check(HEX64.test(config.expectedOriginalUnitSha256 ?? ""), "CONFIG_ORIGINAL_UNIT_SHA256");
  for (const key of ["unitPath", "nodeExecutable", "environmentFile", "pathCPolicyFile", "workingDirectory", "backupRoot"])
    check(SAFE_PATH.test(config[key] ?? ""), `CONFIG_${key}_MUST_BE_SAFE_ABSOLUTE_PATH`);
  const c = config.candidate ?? {};
  for (const key of ["directory", "signatureFile", "publisherPublicKeyFile"])
    check(SAFE_PATH.test(c[key] ?? ""), `CONFIG_candidate.${key}_MUST_BE_SAFE_ABSOLUTE_PATH`);
  check(HEX64.test(c.manifestSha256 ?? "") && HEX64.test(c.publisherKeyId ?? ""), "CONFIG_CANDIDATE_PINS");
  check(typeof config.serviceUser === "string" && typeof config.serviceGroup === "string", "CONFIG_SERVICE_ACCOUNT_FIELDS");
  config.systemctl ??= "/usr/bin/systemctl";
  config.stabilizationSeconds ??= 10;
  check(Number.isInteger(config.stabilizationSeconds) && config.stabilizationSeconds >= 3 && config.stabilizationSeconds <= 120,
    "CONFIG_STABILIZATION_SECONDS");
  return config;
}

/** Parse User=/Group= from the [Service] section of the original unit. */
export function serviceAccount(unitText) {
  let section = "", user = "", group = "";
  for (const raw of unitText.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^\[.+\]$/.test(line)) { section = line; continue; }
    if (section !== "[Service]") continue;
    const m = /^(User|Group)\s*=\s*(.*)$/.exec(line);
    if (m) { if (m[1] === "User") user = m[2].trim(); else group = m[2].trim(); }
  }
  return { user, group };
}

/** Deterministic managed unit. Preserves the original service account exactly. */
export function renderUnit(config) {
  const c = config.candidate;
  const lines = [
    UNIT_MARKER,
    `# Managed by scripts/offline/nucleus-service-promotion/pi1-encoder-service.mjs`,
    `# candidateManifestSha256=${c.manifestSha256}`,
    `# publisherKeyId=${c.publisherKeyId}`,
    `# Rollback restores the recorded original unit; see the private backup record.`,
    "[Unit]",
    "Description=Guardian Posse Nucleus encoder (Pi 1, signed Path C runtime)",
    "After=network-online.target",
    "Wants=network-online.target",
    "StartLimitIntervalSec=300",
    "StartLimitBurst=5",
    "",
    "[Service]",
    "Type=simple",
    ...(config.serviceUser ? [`User=${config.serviceUser}`] : []),
    ...(config.serviceGroup ? [`Group=${config.serviceGroup}`] : []),
    `WorkingDirectory=${config.workingDirectory}`,
    `EnvironmentFile=${config.environmentFile}`,
    "Environment=NODE_ENV=production",
    // Re-verify the exact candidate bytes before every start, including after reboot.
    `ExecStartPre=${config.nodeExecutable} ${c.directory}/verify-candidate.mjs ${c.directory} ${c.manifestSha256}`,
    `ExecStart=${config.nodeExecutable} ${c.directory}/runtime/bin/nucleus-field.js --path-c-config ${config.pathCPolicyFile}`,
    "Restart=on-failure",
    "RestartSec=5",
    "KillMode=control-group",
    "TimeoutStopSec=20",
    "UMask=0077",
    "",
    "[Install]",
    "WantedBy=multi-user.target",
    "",
  ];
  return lines.join("\n");
}

function uidFor(host, user) {
  if (!user) return 0;
  const r = host.run("/usr/bin/id", ["-u", user]);
  check(r.status === 0 && /^\d+$/.test(r.stdout.trim()), "SERVICE_USER_UNKNOWN");
  return Number(r.stdout.trim());
}

export function systemctlShow(host, config) {
  const r = host.run(config.systemctl, ["show", config.serviceName, "--no-pager",
    "-p", "ActiveState,SubState,MainPID,NRestarts,UnitFileState,FragmentPath,DropInPaths,LoadState"]);
  check(r.status === 0, "SYSTEMCTL_SHOW_FAILED");
  const props = {};
  for (const line of r.stdout.split("\n")) {
    const i = line.indexOf("=");
    if (i > 0) props[line.slice(0, i)] = line.slice(i + 1).trim();
  }
  return props;
}

function systemctl(host, config, ...args) {
  const r = host.run(config.systemctl, [...args], { timeoutMs: 90_000 });
  check(r.status === 0, `SYSTEMCTL_${args[0].toUpperCase().replace(/-/g, "_")}_FAILED`);
}

/** Publisher signature over candidate.json plus the candidate's own exact-byte verifier. */
export function verifyCandidate(host, config) {
  const c = config.candidate;
  const dirStat = fs.lstatSync(c.directory, { throwIfNoEntry: false });
  check(dirStat?.isDirectory() && !dirStat.isSymbolicLink(), "CANDIDATE_DIRECTORY_MISSING");
  check(dirStat.uid === (host.rootUid ?? 0), "CANDIDATE_DIRECTORY_NOT_ROOT_OWNED");
  assertNotGroupWorldWritable(c.directory, "CANDIDATE_DIRECTORY_WRITABLE");
  const pubText = readRegular(c.publisherPublicKeyFile, 16384, "PUBLISHER_KEY_UNREADABLE").toString("utf8");
  check(!pubText.includes("PRIVATE KEY"), "PRIVATE_KEY_REFUSED_AS_PUBLIC_PIN");
  const publicKey = crypto.createPublicKey(pubText);
  check(publicKey.asymmetricKeyType === "ed25519", "PUBLISHER_KEY_NOT_ED25519");
  check(sha256(publicKey.export({ type: "spki", format: "der" })) === c.publisherKeyId, "PUBLISHER_KEY_ID_MISMATCH");
  const signature = readRegular(c.signatureFile, 128, "SIGNATURE_UNREADABLE");
  check(signature.length === 64, "SIGNATURE_LENGTH");
  const manifestFile = path.join(c.directory, "candidate.json");
  const manifestBytes = readRegular(manifestFile, 4 * 1024 * 1024, "MANIFEST_UNREADABLE");
  check(sha256(manifestBytes) === c.manifestSha256, "MANIFEST_HASH_MISMATCH");
  check(crypto.verify(null, manifestBytes, publicKey, signature), "PUBLISHER_SIGNATURE_INVALID");
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const entry = name => manifest.files?.find(f => f.path === name);
  check(manifest.runtimeEntry === "runtime/bin/nucleus-field.js" && entry(manifest.runtimeEntry), "MANIFEST_RUNTIME_ENTRY");
  const verifier = entry("verify-candidate.mjs");
  check(verifier, "MANIFEST_VERIFIER_ENTRY");
  check(sha256(readRegular(path.join(c.directory, "verify-candidate.mjs"), 1 << 20, "VERIFIER_UNREADABLE")) === verifier.sha256,
    "VERIFIER_BYTES_MISMATCH");
  const r = host.run(config.nodeExecutable, [path.join(c.directory, "verify-candidate.mjs"), c.directory, c.manifestSha256]);
  check(r.status === 0 && r.stdout.includes("CANDIDATE_BYTES_MATCH_NOT_RELEASE_ACCEPTANCE"), "CANDIDATE_BYTES_VERIFICATION_FAILED");
  return { manifestSha256: c.manifestSha256, publisherKeyId: c.publisherKeyId, nc2RuntimeSha256: manifest.nc2Runtime?.sha256 ?? null,
    files: manifest.files.length, signatureVerified: true };
}

/** Effective configuration review. Reports key names and non-secret facts only. */
export function reviewConfiguration(host, config, serviceUid) {
  const envText = assertOwnerOnly(config.environmentFile, serviceUid, "ENVIRONMENT_FILE") &&
    fs.readFileSync(config.environmentFile, "utf8");
  const env = parseEnvFile(envText);
  for (const forbidden of ["NUCLEUS_ED25519_PRIVATE_KEY", "NODE_TLS_REJECT_UNAUTHORIZED", "NUCLEUS_SESSION_KEY_HEX"])
    check(!env.has(forbidden), `ENV_FORBIDDEN_${forbidden}`);
  check(env.get("NUCLEUS_ALLOW_LEGACY_INLINE_KEY") !== "true", "ENV_LEGACY_INLINE_KEY_ENABLED");
  check(env.get("NUCLEUS_ALLOW_FILE_KEY_FALLBACK") !== "true", "ENV_SILENT_FILE_FALLBACK_ENABLED");
  check(env.get("NUCLEUS_MODE") === "encoder", "ENV_MODE_NOT_ENCODER");
  check(env.get("NUCLEUS_CREDENTIAL_BACKEND") === "file", "ENV_CREDENTIAL_BACKEND_NOT_EXPLICIT_FILE");
  const nodeId = env.get("NUCLEUS_NODE_ID") ?? "";
  check(nodeId.length > 0, "ENV_NODE_ID_MISSING");
  check((env.get("NUCLEUS_CREDENTIAL_ID") ?? "").length > 0, "ENV_CREDENTIAL_ID_MISSING");
  check((env.get("NUCLEUS_FIELD_API_TOKEN") ?? "").length >= 32, "ENV_FIELD_TOKEN_MISSING_OR_SHORT");
  const bind = env.get("NUCLEUS_BIND_HOST") || "127.0.0.1";
  check(LOOPBACK.has(bind), "ENV_ENCODER_BIND_NOT_LOOPBACK");
  const port = Number(env.get("PORT"));
  check(Number.isInteger(port) && port > 1023 && port < 65536, "ENV_PORT_MISSING_OR_INVALID");
  for (const key of ["NUCLEUS_ED25519_PRIVATE_KEY_FILE", "NUCLEUS_CREDENTIAL_STATE_FILE"]) {
    check(SAFE_PATH.test(env.get(key) ?? ""), `ENV_${key}_MISSING`);
    assertOwnerOnly(env.get(key), serviceUid, key);
  }
  for (const key of ["NUCLEUS_OFFLINE_QUEUE_KEY_FILE"]) if (env.has(key)) assertOwnerOnly(env.get(key), serviceUid, key);
  const caFile = env.get("NODE_EXTRA_CA_CERTS");
  if (caFile) {
    const ca = readRegular(caFile, 65536, "RECEIVER_CA_UNREADABLE").toString("utf8");
    check(!ca.includes("PRIVATE KEY") && ca.includes("BEGIN CERTIFICATE"), "RECEIVER_CA_NOT_PUBLIC_CERTIFICATE");
  }
  const work = fs.lstatSync(config.workingDirectory, { throwIfNoEntry: false });
  check(work?.isDirectory() && !work.isSymbolicLink(), "WORKING_DIRECTORY_MISSING_OR_SYMLINK");
  check(!fs.existsSync(path.join(config.workingDirectory, ".env")), "WORKING_DIRECTORY_HAS_IMPLICIT_DOTENV");
  const policyStat = fs.lstatSync(config.pathCPolicyFile, { throwIfNoEntry: false });
  check(policyStat?.isFile() && !policyStat.isSymbolicLink() && policyStat.uid === serviceUid && (policyStat.mode & 0o022) === 0,
    "PATH_C_POLICY_OWNERSHIP");
  const policy = checkPathCPolicy(fs.readFileSync(config.pathCPolicyFile, "utf8"), { role: "encoder", nodeId });
  checkStateDirectory(policy.stateDirectory, serviceUid);
  return {
    environmentKeys: [...env.keys()].sort(), nodeId, port, bindHost: bind, credentialBackend: "file",
    receiverCaConfigured: Boolean(caFile), receiverCaFile: caFile ?? null, policy,
    healthUrl: `http://127.0.0.1:${port}/health`,
  };
}

function dropIns(config) {
  const dir = `${config.unitPath}.d`;
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).sort();
}

/** Read-only checks shared by every subcommand. */
export function preflight(host, config, { approval, requireApproval }) {
  check(host.platform === "linux" && host.arch === "arm64", "NATIVE_PI_ARM64_REQUIRED");
  check(host.euid === 0, "ROOT_REQUIRED");
  bindTarget(config.target, { hostname: host.hostname(), machineIdentitySha256: host.machineIdentitySha256() },
    approval, { requireApproval });
  check(dropIns(config).length === 0, "UNIT_DROP_INS_PRESENT_REVIEW_REQUIRED");
  const serviceUid = uidFor(host, config.serviceUser);
  const nodeVersion = host.run(config.nodeExecutable, ["--version"]);
  check(nodeVersion.status === 0 && /^v(2[2-9]|[3-9]\d)\./.test(nodeVersion.stdout.trim()), "NODE_RUNTIME_UNSUPPORTED");
  return {
    serviceUid, nodeVersion: nodeVersion.stdout.trim(),
    candidate: verifyCandidate(host, config),
    configuration: reviewConfiguration(host, config, serviceUid),
  };
}

async function serviceVerification(host, config, facts, { stabilize = true } = {}) {
  const managedSha = sha256(Buffer.from(renderUnit(config)));
  const unitSha = sha256(fs.readFileSync(config.unitPath));
  const health = await waitForHealth(host, facts.configuration.healthUrl,
    { mode: "encoder", nodeId: facts.configuration.policy.sourceNode });
  const first = systemctlShow(host, config);
  if (stabilize) await host.sleep(config.stabilizationSeconds * 1000);
  const second = systemctlShow(host, config);
  const checks = {
    unitIsManagedRendering: unitSha === managedSha,
    loadedFromUnitPath: second.FragmentPath === config.unitPath,
    noDropIns: !second.DropInPaths,
    enabledForBoot: second.UnitFileState === "enabled",
    activeRunning: second.ActiveState === "active" && second.SubState === "running",
    healthy: health.ok,
    stableMainPid: first.MainPID === second.MainPID && Number(second.MainPID) > 0,
    noAutomaticRestarts: first.NRestarts === second.NRestarts,
  };
  return { passed: Object.values(checks).every(Boolean), checks, unitSha256: unitSha, managedUnitSha256: managedSha,
    mainPid: Number(second.MainPID), nRestarts: Number(second.NRestarts), health };
}

/**
 * Cross-host observation of the Mac receiver route. It is recorded but does not
 * gate the Pi service status: the Pi encoder's clean start does not depend on
 * the Mac, and the Mac tool verifies its own side.
 */
async function receiverRoute(host, facts) {
  const { receiverUrl } = facts.configuration.policy;
  const probe = await probeUnauthenticatedRoute(host, receiverUrl, facts.configuration.receiverCaFile ?? undefined);
  return { ...probe, affectsStatus: false, role: "Observational cross-host check; Pi service status does not depend on it" };
}

export async function plan(host, config) {
  const facts = preflight(host, config, { requireApproval: false });
  const original = fs.readFileSync(config.unitPath);
  const originalSha = sha256(original);
  const account = serviceAccount(original.toString("utf8"));
  const rendered = renderUnit(config);
  return {
    status: "PLAN_ONLY_NO_CHANGES",
    target: config.target.hostname,
    requiredApproval: expectedApproval(config.target),
    originalUnitSha256: originalSha,
    originalMatchesExpected: originalSha === config.expectedOriginalUnitSha256,
    originalServiceAccount: account,
    serviceAccountPreserved: account.user === config.serviceUser && account.group === config.serviceGroup,
    currentState: systemctlShow(host, config),
    nodeVersion: facts.nodeVersion, candidate: facts.candidate, configuration: facts.configuration,
    managedUnitSha256: sha256(Buffer.from(rendered)), managedUnit: rendered,
  };
}

export async function apply(host, config, { approval }) {
  const facts = preflight(host, config, { approval, requireApproval: true });
  const original = fs.readFileSync(config.unitPath);
  const originalStat = fs.statSync(config.unitPath);
  const originalSha = sha256(original);
  check(originalSha === config.expectedOriginalUnitSha256, "ORIGINAL_UNIT_DRIFT_STOP");
  const account = serviceAccount(original.toString("utf8"));
  check(account.user === config.serviceUser && account.group === config.serviceGroup, "SERVICE_ACCOUNT_CHANGE_NOT_AUTHORIZED");
  const before = systemctlShow(host, config);
  const rendered = Buffer.from(renderUnit(config));
  const backupDir = createBackupDirectory(config.backupRoot, `${timestamp(host)}-${config.target.hostname}-pi1-encoder`,
    ["/etc/systemd", path.dirname(config.unitPath), config.candidate.directory]);
  writePrivate(path.join(backupDir, "original.service"), original);
  const record = {
    schema: "gp.pi1-nucleus.managed-service-backup.v1", serviceName: config.serviceName, unitPath: config.unitPath,
    target: config.target, originalUnitSha256: originalSha, originalUnitMode: originalStat.mode & 0o7777,
    originalUnitFileState: before.UnitFileState, originalActiveState: before.ActiveState,
    originalSubState: before.SubState, managedUnitSha256: sha256(rendered),
    candidateManifestSha256: config.candidate.manifestSha256, publisherKeyId: config.candidate.publisherKeyId,
  };
  writePrivate(path.join(backupDir, "record.json"), `${JSON.stringify(record, null, 2)}\n`);
  atomicReplace(config.unitPath, rendered, 0o644);
  systemctl(host, config, "daemon-reload");
  if (before.UnitFileState !== "enabled") systemctl(host, config, "enable", config.serviceName);
  systemctl(host, config, "restart", config.serviceName);
  const verification = await serviceVerification(host, config, facts);
  const route = await receiverRoute(host, facts);
  return writeReceipt(backupDir, "apply", host, {
    status: verification.passed ? "MANAGED_SERVICE_CLEAN_START_VERIFIED" : "MANAGED_SERVICE_START_FAILED_ROLLBACK_AVAILABLE",
    backupDirectory: backupDir, record, verification, receiverRoute: route,
    activeAdmissionCount: facts.configuration.policy.activeAdmissionCount,
    rollbackCommand: `pi1-encoder-service.mjs rollback --config <config> --backup ${backupDir} --approve-target ${expectedApproval(config.target)}`,
    automaticRollback: false,
  });
}

export async function verify(host, config, { backupDir } = {}) {
  const facts = preflight(host, config, { requireApproval: false });
  const verification = await serviceVerification(host, config, facts);
  const route = await receiverRoute(host, facts);
  return writeReceipt(backupDir, "verify", host, {
    status: verification.passed ? "MANAGED_SERVICE_VERIFIED" : "MANAGED_SERVICE_NOT_VERIFIED",
    verification, receiverRoute: route, activeAdmissionCount: facts.configuration.policy.activeAdmissionCount,
  });
}

export async function restartCheck(host, config, { approval, backupDir }) {
  const facts = preflight(host, config, { approval, requireApproval: true });
  const before = await serviceVerification(host, config, facts, { stabilize: false });
  check(before.passed, "SERVICE_NOT_HEALTHY_BEFORE_RESTART");
  systemctl(host, config, "restart", config.serviceName);
  const after = await serviceVerification(host, config, facts);
  const pidChanged = after.mainPid !== before.mainPid;
  return writeReceipt(backupDir, "restart-check", host, {
    status: after.passed && pidChanged ? "MANAGED_SERVICE_RESTART_VERIFIED" : "MANAGED_SERVICE_RESTART_FAILED",
    previousMainPid: before.mainPid, newMainPid: after.mainPid, pidChanged, verification: after,
  });
}

export async function rollback(host, config, { approval, backupDir }) {
  check(host.euid === 0, "ROOT_REQUIRED");
  bindTarget(config.target, { hostname: host.hostname(), machineIdentitySha256: host.machineIdentitySha256() },
    approval, { requireApproval: true });
  check(typeof backupDir === "string" && path.isAbsolute(backupDir), "BACKUP_DIRECTORY_REQUIRED");
  const record = JSON.parse(readRegular(path.join(backupDir, "record.json"), 65536, "BACKUP_RECORD_UNREADABLE").toString("utf8"));
  check(record.schema === "gp.pi1-nucleus.managed-service-backup.v1" && record.unitPath === config.unitPath &&
    record.serviceName === config.serviceName && record.target?.machineIdentitySha256 === config.target.machineIdentitySha256,
    "BACKUP_RECORD_NOT_FOR_THIS_TARGET");
  const original = readRegular(path.join(backupDir, "original.service"), 1 << 20, "BACKUP_ORIGINAL_UNREADABLE");
  check(sha256(original) === record.originalUnitSha256, "BACKUP_ORIGINAL_INTEGRITY");
  const currentSha = sha256(fs.readFileSync(config.unitPath));
  check(currentSha === record.managedUnitSha256, "CURRENT_UNIT_DRIFT_STOP");
  systemctl(host, config, "stop", config.serviceName);
  atomicReplace(config.unitPath, original, record.originalUnitMode || 0o644);
  systemctl(host, config, "daemon-reload");
  if (record.originalUnitFileState === "disabled") systemctl(host, config, "disable", config.serviceName);
  const restartBaseline = ["active", "activating"].includes(record.originalActiveState);
  if (restartBaseline) systemctl(host, config, "start", config.serviceName);
  const restoredSha = sha256(fs.readFileSync(config.unitPath));
  const after = systemctlShow(host, config);
  return writeReceipt(backupDir, "rollback", host, {
    status: restoredSha === record.originalUnitSha256 ? "ROLLED_BACK_TO_RECORDED_ORIGINAL_UNIT" : "ROLLBACK_UNIT_MISMATCH",
    restoredUnitSha256: restoredSha, expectedOriginalUnitSha256: record.originalUnitSha256,
    unitFileState: after.UnitFileState, activeState: after.ActiveState, subState: after.SubState,
    baselineRestarted: restartBaseline,
    note: "The recorded original unit launched a missing legacy launcher; restoring it restores a failed baseline, not a working encoder. Credentials, sequence state, queues, receipts and Path C claims were not touched.",
  });
}

const USAGE = `Usage (run as root on Pi 1):
  pi1-encoder-service.mjs plan          --config FILE
  pi1-encoder-service.mjs apply         --config FILE --approve-target HOST:ID12
  pi1-encoder-service.mjs verify        --config FILE [--backup DIR]
  pi1-encoder-service.mjs restart-check --config FILE --approve-target HOST:ID12 [--backup DIR]
  pi1-encoder-service.mjs rollback      --config FILE --approve-target HOST:ID12 --backup DIR`;

export async function main(argv, host = realHost()) {
  const args = parseArgs(argv, { value: ["config", "approve-target", "backup"] });
  const command = args._[0];
  check(args._.length === 1 && args.config, USAGE);
  const config = loadConfig(args.config);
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
  }).catch(error => { console.error(`PI1_ENCODER_SERVICE_REFUSED: ${error.message}`); process.exitCode = 1; });
}
