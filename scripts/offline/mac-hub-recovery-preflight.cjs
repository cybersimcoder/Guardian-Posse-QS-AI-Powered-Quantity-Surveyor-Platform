"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const dns = require("node:dns/promises"), crypto = require("node:crypto");
const core = require("./mac-hub-local-db-preflight.cjs");
const CLIENT_DIR = "/opt/homebrew/Cellar/postgresql@16/16.14_1/bin";
class RecoveryStop extends Error {
  constructor(code, checks) { super("Recovery preflight stopped"); this.code = code; this.checks = checks; }
}
const stop = (code, checks) => { throw new RecoveryStop(code, checks); };
function metadataSQL(restoreName) {
  if (!/^gp_hub_recovery_\d{8}_\d{6}$/.test(restoreName)) stop("INVALID_RESTORE_NAME");
  return `BEGIN READ ONLY;
SELECT pg_catalog.json_build_object(
 'version', pg_catalog.current_setting('server_version_num'),
 'database', pg_catalog.current_database(), 'user', SESSION_USER::text,
 'readOnly', pg_catalog.current_setting('transaction_read_only'),
 'address', pg_catalog.host(pg_catalog.inet_server_addr()),
 'port', pg_catalog.inet_server_port(),
 'dataDirectory', pg_catalog.current_setting('data_directory'),
 'systemIdentifier', (SELECT system_identifier::text FROM pg_catalog.pg_control_system()),
 'databaseBytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
 'canCreateDatabase', (SELECT rolcreatedb OR rolsuper FROM pg_catalog.pg_roles WHERE rolname = SESSION_USER),
 'restoreNameExists', EXISTS(SELECT 1 FROM pg_catalog.pg_database WHERE datname = '${restoreName}'),
 'extensions', (SELECT pg_catalog.json_agg(extname) FROM pg_catalog.pg_extension),
 'customFunctions', (SELECT count(*) FROM pg_catalog.pg_proc p
   JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%'
   AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
     WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')),
 'eventTriggers', (SELECT count(*) FROM pg_catalog.pg_event_trigger),
 'foreignServers', (SELECT count(*) FROM pg_catalog.pg_foreign_server),
 'foreignTables', (SELECT count(*) FROM pg_catalog.pg_foreign_table),
 'subscriptions', (SELECT count(*) FROM pg_catalog.pg_subscription
   WHERE subdbid = (SELECT oid FROM pg_catalog.pg_database WHERE datname = pg_catalog.current_database())),
 'publications', (SELECT count(*) FROM pg_catalog.pg_publication));
ROLLBACK;`;
}
function requireDirectory(io, directory, uid, privateDirectory = false) {
  const st = io.lstatSync(directory);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid ||
      (st.mode & (privateDirectory ? 0o077 : 0o022)))
    stop("DIRECTORY_ACCESS_METADATA_REQUIRES_REVIEW");
}
function restoreChecks(v) {
  return {
    databaseCreationPrivilege: v.canCreateDatabase === true,
    restoreNameUnused: v.restoreNameExists === false,
    databaseSizeRecognized: Number.isSafeInteger(v.databaseBytes) && v.databaseBytes > 0,
    controlIdentifierRecognized: typeof v.systemIdentifier === "string" && /^\d{1,20}$/.test(v.systemIdentifier),
    supportedExtensionsOnly: Array.isArray(v.extensions) && v.extensions.length > 0 &&
      v.extensions.every(e => ["plpgsql", "pgcrypto", "uuid-ossp"].includes(e)),
    noCustomFunctions: v.customFunctions === 0,
    noEventTriggers: v.eventTriggers === 0,
    noForeignServers: v.foreignServers === 0,
    noForeignTables: v.foreignTables === 0,
    noSubscriptions: v.subscriptions === 0,
    noPublications: v.publications === 0
  };
}
function availableBytes(io, directory) {
  const s = io.statfsSync(directory);
  const bytes = s.bavail * s.bsize;
  if (!Number.isSafeInteger(bytes) || bytes < 0) stop("FREE_SPACE_UNRECOGNIZED");
  return bytes;
}
function volumeInfo(directory, base, execute) {
  const df = core.execRead("/bin/df", ["-P", directory], base, undefined, execute);
  const lines = df.split(/\r?\n/);
  if (lines.length !== 2) stop("VOLUME_MAPPING_UNRECOGNIZED");
  const device = lines[1].trim().split(/\s+/)[0];
  if (!/^\/dev\/disk\d+(?:s\d+)+$/.test(device)) stop("VOLUME_MAPPING_UNRECOGNIZED");
  const plist = core.execRead("/usr/sbin/diskutil", ["info", "-plist", device], base, undefined, execute);
  const json = core.execRead("/usr/bin/plutil", ["-convert", "json", "-o", "-", "-"], base, plist, execute);
  let v;
  try { v = JSON.parse(json); } catch { stop("VOLUME_METADATA_UNRECOGNIZED"); }
  if (!v || typeof v.VolumeUUID !== "string" ||
      !/^[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}$/i.test(v.VolumeUUID))
    stop("VOLUME_IDENTITY_UNRECOGNIZED");
  return v;
}
function encryptedVolume(v, startup) {
  // Hardware encryption alone is not equivalent to FileVault user protection.
  return v.FileVault === true ||
    (v.VolumeUUID.toUpperCase() === startup.VolumeUUID.toUpperCase());
}
function noGrantingACL(directory, base, execute, inheritedOnly = false) {
  const text = core.execRead("/bin/ls", ["-lde", directory], base, undefined, execute);
  const lines = text.split(/\r?\n/);
  if (!/^d[rwxStTs-]{9}(?:[+@])?\s/.test(lines[0]) ||
      lines.slice(1).some(line => line.trim() && !/^\s*\d+:\s/.test(line)))
    stop("ACL_METADATA_UNRECOGNIZED");
  return !lines.slice(1).some(line => /^\s*\d+:\s/.test(line) &&
    /\ballow\b/.test(line) && (!inheritedOnly || /\b(?:file_inherit|directory_inherit)\b/.test(line)));
}
function reportFailure(error) {
  if (!(error instanceof RecoveryStop)) return core.reportFailure(error);
  console.error(JSON.stringify({ status: "STOP", reason: error.code,
    ...(error.checks ? { checks: error.checks } : {}),
    rawErrorsAndCredentials: "NOT_EMITTED", backupsRestoresWrites: "NOT_RUN",
    productionReady: false }, null, 2));
  process.exitCode = 1;
}
async function run(deps = {}) {
  const io = deps.fs || fs, platform = deps.platform || process.platform;
  const uid = deps.uid ?? process.getuid(), execute = deps.execute;
  if (platform !== "darwin" || uid === 0) stop("NATIVE_MAC_USER_REQUIRED");
  const home = io.realpathSync(deps.home || os.homedir());
  requireDirectory(io, home, uid);
  const root = path.join(home, "GuardianPosseHub");
  requireDirectory(io, root, uid);
  const config = path.join(root, ".env.offline"), cs = io.lstatSync(config);
  if (!cs.isFile() || cs.isSymbolicLink() || cs.uid !== uid || (cs.mode & 0o077) || cs.size > 131072)
    stop("UNSAFE_CONFIG_METADATA");
  const before = io.readFileSync(config);
  if (before.length > 131072) stop("CONFIG_TOO_LARGE");
  const target = core.targetFrom(before.toString("utf8"), deps.macUser || os.userInfo().username);
  const address = target.host === "localhost"
    ? (await (deps.lookup || dns.lookup)("localhost")).address : target.host;
  if (!["127.0.0.1", "::1"].includes(address)) stop("RESOLUTION_NOT_LOOPBACK");
  const base = { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" };
  const clients = {};
  for (const name of ["psql", "pg_dump", "pg_restore"]) {
    const file = path.join(CLIENT_DIR, name), real = io.realpathSync(file), st = io.lstatSync(real);
    if (real !== file || !st.isFile() || st.isSymbolicLink() ||
        ![0, uid].includes(st.uid) || (st.mode & 0o022) || !(st.mode & 0o111))
      stop("PINNED_CLIENT_METADATA_REQUIRES_REVIEW");
    const text = core.execRead(real, ["--version"], base, undefined, execute);
    if (!new RegExp(`^${name} \\(PostgreSQL\\) 16\\.14(?:\\s|$)`).test(text))
      stop("PINNED_CLIENT_VERSION_CHANGED");
    clients[name] = real;
  }
  const stamp = (deps.now || new Date()).toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15);
  const restoreName = `gp_hub_recovery_${stamp}`;
  const text = core.execRead(clients.psql, ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"],
    core.connectionEnv(target, address, base), metadataSQL(restoreName), execute);
  const serverVersion = core.verifyResult(text, target, address);
  if (serverVersion !== 160014) stop("SERVER_VERSION_CHANGED");
  const v = JSON.parse(text), checks = restoreChecks(v);
  if (Object.values(checks).some(ok => !ok)) stop("RESTORE_PREREQUISITES_REQUIRE_REVIEW", checks);
  if (typeof v.dataDirectory !== "string" || !path.isAbsolute(v.dataDirectory) ||
      v.dataDirectory.length > 4096 || /[\0\r\n]/.test(v.dataDirectory))
    stop("DATA_DIRECTORY_UNRECOGNIZED");
  const dataDirectory = io.realpathSync(v.dataDirectory);
  requireDirectory(io, dataDirectory, uid, true);
  const recoveryBase = path.join(home, "GuardianPosseHub-recovery");
  const baseExists = io.existsSync(recoveryBase);
  if (baseExists) requireDirectory(io, recoveryBase, uid, true);
  const parent = baseExists ? recoveryBase : home;
  const runDirectory = path.join(recoveryBase, stamp);
  if (io.existsSync(runDirectory)) stop("RECOVERY_DIRECTORY_COLLISION");
  if (core.execRead("/usr/bin/fdesetup", ["status"], base, undefined, execute) !== "FileVault is On.")
    stop("STARTUP_FILEVAULT_NOT_CONFIRMED");
  const startup = volumeInfo("/System/Volumes/Data", base, execute);
  const backupVolume = volumeInfo(parent, base, execute), databaseVolume = volumeInfo(dataDirectory, base, execute);
  const required = v.databaseBytes * 3 + 2 * 1024 ** 3;
  if (!Number.isSafeInteger(required)) stop("SPACE_ESTIMATE_UNRECOGNIZED");
  const storageChecks = {
    backupVolumeProtected: encryptedVolume(backupVolume, startup),
    databaseVolumeProtected: encryptedVolume(databaseVolume, startup),
    backupParentACLAcceptable: noGrantingACL(parent, base, execute, !baseExists),
    databaseDirectoryACLAcceptable: noGrantingACL(dataDirectory, base, execute),
    backupSpaceAvailable: availableBytes(io, parent) >= required,
    databaseSpaceAvailable: availableBytes(io, dataDirectory) >= required
  };
  if (Object.values(storageChecks).some(ok => !ok)) stop("STORAGE_PREREQUISITES_REQUIRE_REVIEW", storageChecks);
  const after = io.lstatSync(config);
  if (!after.isFile() || after.isSymbolicLink() || after.uid !== uid || (after.mode & 0o077) ||
      !before.equals(io.readFileSync(config))) stop("CONFIG_CHANGED_DURING_CHECK");
  return {
    status: "RECOVERY_PREFLIGHT_METADATA_OBSERVED",
    checks: { ...checks, ...storageChecks }, serverVersion: "16.14", clientVersion: "16.14",
    plannedRestoreDatabase: restoreName, plannedBackupLocation: "$HOME/GuardianPosseHub-recovery/" + stamp,
    estimatedRequiredGiB: Math.ceil(required / 1024 ** 3),
    sourceBinding: "CONFIGURED_ENDPOINT_PLUS_OBSERVED_CONTROL_IDENTIFIER_NOT_LIVE_HUB_SESSION",
    controlIdentifierDigest: crypto.createHash("sha256").update(v.systemIdentifier).digest("hex"),
    tableData: "NOT_READ_CATALOG_METADATA_ONLY", configBytesUnchanged: true,
    archiveReview: "NOT_RUN_REQUIRED_BEFORE_RESTORE",
    syncOrExternalBackupExclusion: "NOT_ESTABLISHED_REQUIRES_OPERATOR_CONFIRMATION",
    backupsRestoresWrites: "NOT_RUN", productionReady: false
  };
}
if (require.main === module || process.argv.length === 1)
  run().then(v => console.log(JSON.stringify(v, null, 2))).catch(reportFailure);
module.exports = { run, reportFailure, metadataSQL, restoreChecks, volumeInfo, encryptedVolume,
  requireDirectory, availableBytes, noGrantingACL, CLIENT_DIR };