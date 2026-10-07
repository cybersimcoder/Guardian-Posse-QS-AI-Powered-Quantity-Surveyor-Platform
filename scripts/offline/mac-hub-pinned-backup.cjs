"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const crypto = require("node:crypto"), { spawnSync } = require("node:child_process");
const custody = require("./mac-api-account-custody-readonly.cjs");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const storage = require("./mac-hub-recovery-preflight.cjs");
function stop(code) { throw Object.assign(new Error(code), { code }); }
const META_SQL = `SELECT pg_catalog.json_build_object(
 'database', pg_catalog.current_database(),
 'databaseOid', (SELECT oid::text FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database()),
 'version', pg_catalog.current_setting('server_version_num'),
 'dataDirectory', pg_catalog.current_setting('data_directory'),
 'bytes', pg_catalog.pg_database_size(pg_catalog.current_database()));`;
function runTool(tool, args, env, execute, fd) {
  const result = execute(tool, args, { env, encoding: "utf8", timeout: 300000,
    killSignal: "SIGKILL", maxBuffer: 65536,
    stdio: ["ignore", fd === undefined ? "pipe" : fd, "pipe"] });
  if (result.error || result.status !== 0) stop("BACKUP_TOOL_FAILED_NO_RAW_OUTPUT");
  return result.stdout?.trim() || "";
}
function selectClients(context, io, execute, uid = process.getuid()) {
  const env = { PATH: context.localClient.envPath, HOME: "/nonexistent", LC_ALL: "C" };
  for (const directory of [...new Set([path.dirname(context.localClient.path),
    "/opt/homebrew/opt/postgresql@16/bin", "/opt/homebrew/opt/libpq/bin"])]) {
    const pair = {};
    let compatible = true;
    for (const name of ["pg_dump", "pg_restore"]) {
      const candidate = path.join(directory, name);
      if (!io.existsSync(candidate)) { compatible = false; break; }
      const real = io.realpathSync(candidate), st = io.lstatSync(real);
      if (!/^\/opt\/homebrew\/Cellar\/(?:postgresql(?:@\d+)?|libpq)\/[A-Za-z0-9_.-]+\/bin\/(?:pg_dump|pg_restore)$/.test(real) ||
          !st.isFile() || st.isSymbolicLink() || ![0, uid].includes(st.uid) ||
          (st.mode & 0o022) || !(st.mode & 0o111)) stop("BACKUP_CLIENT_METADATA_UNSAFE");
      const version = runTool(real, ["--version"], env, execute);
      if (!new RegExp(`^${name} \\(PostgreSQL\\) 16\\.\\d+(?:\\s|$)`).test(version)) {
        compatible = false; break;
      }
      pair[name] = real;
    }
    if (compatible) return pair;
  }
  stop("EXISTING_POSTGRES16_BACKUP_CLIENTS_REQUIRED");
}
function readStorageConfirmation(io, fd, onBlank = () => {}) {
  const byte = Buffer.alloc(1);
  // Pasted heredocs can leave newline(s) queued on the controlling terminal.
  // Empty lines are never approval; wait for an explicit nonempty answer.
  for (let skipped = 0; skipped <= 8; skipped++) {
    let answer = "";
    for (;;) {
      if (!io.readSync(fd, byte, 0, 1, null)) return false;
      if (byte[0] === 10 || byte[0] === 13) break;
      answer += String.fromCharCode(byte[0]);
      if (answer.length > 64) return false;
    }
    const phrase = answer.replace(/^[ \t]+|[ \t]+$/g, "");
    if (phrase === "MAC_LOCAL_BACKUP_ONLY") return true;
    if (phrase !== "") return false;
    if (skipped === 0) onBlank();
  }
  return false;
}
function confirmLocalStorage() {
  // This is a non-secret custody attestation, never a password prompt.
  const fd = fs.openSync("/dev/tty", fs.constants.O_RDWR | fs.constants.O_NOFOLLOW);
  try {
    if (!fs.fstatSync(fd).isCharacterDevice()) stop("LOCAL_STORAGE_CONFIRMATION_REQUIRED");
    fs.writeSync(fd, "\nConfirm $HOME/GuardianPosseHub-recovery is excluded from cloud sync and external backup/export. " +
      "No secrets requested. Surrounding spaces/tabs are accepted. Type MAC_LOCAL_BACKUP_ONLY (or Ctrl+C to stop): ");
    return readStorageConfirmation(fs, fd, () => fs.writeSync(fd,
      "\nNo confirmation yet. Type MAC_LOCAL_BACKUP_ONLY only if the storage exclusion is confirmed, " +
      "or Ctrl+C to stop: "));
  } finally { fs.closeSync(fd); }
}
function privateFile(io, file, uid) {
  const st = io.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== uid ||
      (st.mode & 0o077) || st.nlink !== 1 || st.size < 1) stop("BACKUP_FILE_METADATA_UNSAFE");
  return st;
}
function sameFile(a, b) {
  return ["dev", "ino", "uid", "mode", "size", "nlink", "mtimeMs", "ctimeMs"].every(k => a[k] === b[k]);
}
function digestFile(io, file, uid) {
  const before = privateFile(io, file, uid);
  const fd = io.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    if (!sameFile(before, io.fstatSync(fd))) stop("BACKUP_FILE_CHANGED");
    const hash = crypto.createHash("sha256"), buffer = Buffer.alloc(65536);
    let position = 0;
    for (;;) {
      const n = io.readSync(fd, buffer, 0, buffer.length, position);
      if (!n) break;
      position += n; if (position > before.size) stop("BACKUP_FILE_CHANGED");
      hash.update(buffer.subarray(0, n));
    }
    buffer.fill(0);
    if (position !== before.size || !sameFile(before, io.fstatSync(fd)) ||
        !sameFile(before, privateFile(io, file, uid))) stop("BACKUP_FILE_CHANGED");
    return { bytes: position, sha256: hash.digest("hex") };
  } finally { io.closeSync(fd); }
}
function newOutput(io, file, write) {
  const fd = io.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { write(fd); io.fsyncSync(fd); } finally { io.closeSync(fd); }
}
function writeReceipt(io, file, receipt) {
  newOutput(io, file, fd => io.writeSync(fd, JSON.stringify(receipt, null, 2) + "\n"));
}
function assertSocket(context, io, uid) {
  const st = io.lstatSync(context.localClient.socket), old = context.localClient.socketIdentity;
  if (!st.isSocket() || st.uid !== uid || st.dev !== old.dev || st.ino !== old.ino)
    stop("SOURCE_SOCKET_CHANGED");
}
function sourceMetadata(context) {
  const meta = context.read(context.database, shared.guardedSql(context.cluster, META_SQL));
  if (meta.guard || meta.database !== context.database || meta.databaseOid !== context.databaseOid ||
      meta.version !== "160014" || !Number.isSafeInteger(meta.bytes) || meta.bytes < 1)
    stop("PINNED_BACKUP_SOURCE_METADATA_UNVERIFIED");
  return meta;
}
async function backup(context, approval, deps, state) {
  if (custody.fingerprint("pg-system-identifier", context.cluster) !== approval.expectedClusterFingerprint)
    stop("APPROVED_CLUSTER_FINGERPRINT_MISMATCH");
  if (shared.databaseFingerprint(context.cluster, context.databaseOid, context.database) !== approval.expectedBoundDatabaseFingerprint)
    stop("APPROVED_API_DATABASE_FINGERPRINT_MISMATCH");
  if (!context.localClient) stop("BOUND_LOCAL_CLIENT_REQUIRED");
  const io = deps.fs || fs, execute = deps.execute || spawnSync;
  const uid = deps.uid ?? process.getuid();
  const home = io.realpathSync(deps.home || os.userInfo().homedir);
  storage.requireDirectory(io, home, uid);
  const source = sourceMetadata(context);
  if (typeof source.dataDirectory !== "string" || !path.isAbsolute(source.dataDirectory) ||
      source.dataDirectory.length > 4096 || /[\0\r\n]/.test(source.dataDirectory))
    stop("SOURCE_DATA_DIRECTORY_UNVERIFIED");
  const dataDirectory = io.realpathSync(source.dataDirectory);
  storage.requireDirectory(io, dataDirectory, uid, true);
  assertSocket(context, io, uid);
  const clients = deps.selectClients ? deps.selectClients(context, io, execute) : selectClients(context, io, execute, uid);
  const baseEnv = { PATH: context.localClient.envPath, HOME: "/nonexistent", LC_ALL: "C" };
  const base = path.join(home, "GuardianPosseHub-recovery"), exists = io.existsSync(base);
  if (exists) storage.requireDirectory(io, base, uid, true);
  const parent = exists ? base : home;
  if (storage.noGrantingACL(parent, baseEnv, execute, !exists) !== true)
    stop("BACKUP_PARENT_ACL_UNSAFE");
  if (runTool("/usr/bin/fdesetup", ["status"], baseEnv, execute) !== "FileVault is On.")
    stop("BACKUP_FILEVAULT_NOT_CONFIRMED");
  const startup = storage.volumeInfo("/System/Volumes/Data", baseEnv, execute);
  if (!storage.encryptedVolume(storage.volumeInfo(parent, baseEnv, execute), startup))
    stop("BACKUP_VOLUME_NOT_PROTECTED");
  if (!storage.encryptedVolume(storage.volumeInfo(dataDirectory, baseEnv, execute), startup) ||
      !storage.noGrantingACL(dataDirectory, baseEnv, execute))
    stop("SOURCE_DATA_STORAGE_NOT_PROTECTED");
  const required = source.bytes * 3 + 2 * 1024 ** 3;
  if (!Number.isSafeInteger(required) || storage.availableBytes(io, parent) < required)
    stop("BACKUP_SPACE_INSUFFICIENT");
  if (!(deps.confirmLocalStorage || confirmLocalStorage)()) stop("LOCAL_STORAGE_CONFIRMATION_REQUIRED");
  // New paths only; never normalize permissions or overwrite existing media.
  if (!exists) {
    io.mkdirSync(base, { mode: 0o700 });
    state.filesWritten = true; state.location = "$HOME/GuardianPosseHub-recovery";
  }
  storage.requireDirectory(io, base, uid, true);
  if (!storage.noGrantingACL(base, baseEnv, execute)) stop("BACKUP_DIRECTORY_ACL_UNSAFE");
  const runId = `backup_${crypto.randomBytes(12).toString("hex")}`;
  const directory = path.join(base, runId);
  io.mkdirSync(directory, { mode: 0o700 });
  state.location = `$HOME/GuardianPosseHub-recovery/${runId}`;
  state.filesWritten = true;
  storage.requireDirectory(io, directory, uid, true);
  if (!storage.noGrantingACL(directory, baseEnv, execute)) stop("BACKUP_DIRECTORY_ACL_UNSAFE");
  const directoryBefore = io.lstatSync(directory);
  const rootBefore = io.lstatSync(base);
  const sourceBinding = { clusterFingerprint: approval.expectedClusterFingerprint,
    databaseFingerprint: approval.expectedBoundDatabaseFingerprint };
  const bindings = () => {
    storage.requireDirectory(io, base, uid, true); storage.requireDirectory(io, directory, uid, true);
    const r = io.lstatSync(base), d = io.lstatSync(directory);
    if (r.dev !== rootBefore.dev || r.ino !== rootBefore.ino ||
        d.dev !== directoryBefore.dev || d.ino !== directoryBefore.ino)
      stop("BACKUP_DIRECTORY_CHANGED");
    assertSocket(context, io, uid); sourceMetadata(context);
  };
  writeReceipt(io, path.join(directory, "intent.json"), {
    schema: "gp.mac-hub.pinned-backup-intent.v1", ...sourceBinding,
    status: "BACKUP_REQUESTED", scope: "DATABASE_SNAPSHOT_AND_PRIVATE_ARCHIVE_REVIEW_MATERIAL_ONLY",
    signature: "NONE", restoreAuthorizedOnlyAfterArchiveReview: true
  });
  try {
    const archive = path.join(directory, "database.dump");
    const env = custody.clientEnv(context.localClient.socketDirectory, context.database,
      context.localClient.username, context.localClient.envPath);
    // Metadata's 3.5-second query cap is unsuitable for a data COPY. Keep the
    // dump read-only, with an explicit four-minute statement/five-second lock
    // budget inside the five-minute process cap. No persistent settings change.
    env.PGOPTIONS = "-c default_transaction_read_only=on -c statement_timeout=240000 " +
      "-c lock_timeout=5000 -c search_path=pg_catalog";
    bindings();
    newOutput(io, archive, fd => runTool(clients.pg_dump,
      ["--format=custom", "--no-password", "--no-owner", "--no-privileges", "--lock-wait-timeout=5000"],
      env, execute, fd));
    bindings();
    const dump = digestFile(io, archive, uid);
    const toc = path.join(directory, "archive-list.txt"), schema = path.join(directory, "schema-review.sql");
    newOutput(io, toc, fd => runTool(clients.pg_restore, ["--list", archive], baseEnv, execute, fd));
    newOutput(io, schema, fd => runTool(clients.pg_restore,
      ["--schema-only", "--no-owner", "--no-privileges", "--file=-", archive], baseEnv, execute, fd));
    const files = [
      { name: "database.dump", ...dump },
      { name: "archive-list.txt", ...digestFile(io, toc, uid) },
      { name: "schema-review.sql", ...digestFile(io, schema, uid) }
    ];
    bindings();
    if (digestFile(io, archive, uid).sha256 !== dump.sha256) stop("BACKUP_FILE_CHANGED");
    const receipt = { schema: "gp.mac-hub.pinned-backup.v1",
      status: "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING", ...sourceBinding, location: state.location, files,
      archiveReadableByPgRestore: true, schemaExtractedNotExecuted: true,
      archiveReview: "NOT_PERFORMED", restoreGate: "BLOCKED_PENDING_ARCHIVE_REVIEW",
      operatorDeclaredLocalStorageExclusion: true, syncExclusionIndependentlyVerified: false,
      backupScope: "PG_DUMP_DATABASE_SNAPSHOT_NOT_APPLICATION_OR_KEY_RECOVERY",
      sourceBinding: "PINNED_PREFLIGHT_AND_GUARDED_METADATA_SOCKET_RECHECKED_NOT_PER_DUMP_SESSION_ATTESTATION",
      configuredPasswordsUsed: false, appSecretsUsed: false, protectedConfigRead: false,
      sourceDatabaseWrites: false, testDatabaseCreated: false, restoreExecuted: false,
      originalHubFilesChanged: false, servicesRestarted: false, accountsCreated: false,
      encodeRequested: false, signature: "NONE", acceptedRecovery: "NOT_VERIFIED" };
    writeReceipt(io, path.join(directory, "backup-receipt.json"), receipt);
    state.backupComplete = true;
    return receipt;
  } catch (error) {
    // Partial archives and their local failure receipt stay private and retained.
    try { writeReceipt(io, path.join(directory, "failure-receipt.json"), failure(error, state)); } catch {}
    throw error;
  }
}
async function collect({ approvalBinding, ...deps } = {}) {
  const state = { filesWritten: false, backupComplete: false, location: null };
  try {
    const approval = shared.validateApprovalBinding(approvalBinding);
    const platform = deps.platform || process.platform, arch = deps.arch || process.arch;
    const node = deps.node ?? Number(process.versions.node.split(".")[0]);
    const uid = deps.uid ?? process.getuid?.();
    if (platform !== "darwin" || arch !== "arm64" || !Number.isInteger(node) || node < 22 ||
        !Number.isInteger(uid) || uid <= 0) stop("NATIVE_MAC_NODE22_USER_REQUIRED");
    const observation = await custody.collect({ ...deps,
      afterBoundObservation: context => backup(context, approval, deps, state) });
    return observation.additionalDatabases;
  } catch (error) {
    error.backupState = state;
    throw error;
  }
}
function failure(error, state = error?.backupState || {}) {
  const own = new Set(["BACKUP_TOOL_FAILED_NO_RAW_OUTPUT", "BACKUP_CLIENT_METADATA_UNSAFE",
    "EXISTING_POSTGRES16_BACKUP_CLIENTS_REQUIRED", "BACKUP_FILE_METADATA_UNSAFE", "BACKUP_FILE_CHANGED",
    "SOURCE_SOCKET_CHANGED", "PINNED_BACKUP_SOURCE_METADATA_UNVERIFIED", "BOUND_LOCAL_CLIENT_REQUIRED",
    "BACKUP_PARENT_ACL_UNSAFE", "BACKUP_FILEVAULT_NOT_CONFIRMED", "BACKUP_VOLUME_NOT_PROTECTED",
    "BACKUP_SPACE_INSUFFICIENT", "BACKUP_DIRECTORY_ACL_UNSAFE", "BACKUP_DIRECTORY_CHANGED",
    "LOCAL_STORAGE_CONFIRMATION_REQUIRED", "SOURCE_DATA_DIRECTORY_UNVERIFIED",
    "SOURCE_DATA_STORAGE_NOT_PROTECTED", "NATIVE_MAC_NODE22_USER_REQUIRED"]);
  return { schema: "gp.mac-hub.pinned-backup.v1", status: "STOPPED",
    reason: own.has(error?.code) ? error.code : custody.failure(error).reason,
    localFilesWritten: state.filesWritten === true, retainedLocation: state.location || null,
    partialFilesMayExist: state.filesWritten === true, configuredPasswordsUsed: false,
    rawErrorsAndDataReturned: false, sourceDatabaseWrites: false, testDatabaseCreated: false,
    restoreExecuted: false, servicesRestarted: false, accountsCreated: false,
    acceptedRecovery: "NOT_VERIFIED" };
}
module.exports = { collect, backup, failure, sourceMetadata, digestFile, selectClients, runTool, newOutput, confirmLocalStorage, readStorageConfirmation };
