"use strict";

// Self-contained so the physical Mac need not update its installed checkout.
function inspectExistingRecovery(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const crypto = require("node:crypto"), uid = deps.uid ?? process.getuid?.();
  const home = deps.home || require("node:os").homedir();
  const execute = deps.execute || require("node:child_process").spawnSync;
  const now = deps.now || Date.now, deadline = now() + 60000;
  const result = { status: "READ_ONLY_RECOVERY_PREFLIGHT", database: {}, backup: {},
    filesWritten: false, servicesChanged: false, applicationCodeExecuted: false,
    tableContentsRead: false, backupCreated: false, restoreExecuted: false,
    schemaChanged: false, credentialsReturned: false, acceptedRecovery: "NOT_VERIFIED" };
  const stop = code => { throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const check = (ok, code) => { if (!ok) stop(code); };
  const safeError = e => e?.safeCode || (["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)
    ? e.code : "CHECK_UNAVAILABLE");
  const same = (a, b) => ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k => a[k] === b[k]);
  const hash = text => crypto.createHash("sha256").update(text).digest("hex");
  const directory = (target, privateMode = false) => {
    const s = fs.lstatSync(target);
    check(s.isDirectory() && !s.isSymbolicLink() && s.uid === uid &&
      !(s.mode & (privateMode ? 0o077 : 0o022)), "DIRECTORY_METADATA_REQUIRES_REVIEW");
    return s;
  };
  const file = (target, maximum, digest = false) => {
    const before = fs.lstatSync(target);
    check(before.isFile() && !before.isSymbolicLink() && before.uid === uid &&
      !(before.mode & 0o077) && before.nlink === 1 && Number.isSafeInteger(before.size) &&
      before.size > 0 && before.size <= maximum, "PRIVATE_FILE_METADATA_REQUIRES_REVIEW");
    let fd, buffer;
    try {
      fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      check(same(before, fs.fstatSync(fd)), "FILE_CHANGED_DURING_READ");
      buffer = Buffer.alloc(digest ? 65536 : before.size);
      const h = digest ? crypto.createHash("sha256") : null;
      let offset = 0;
      while (offset < before.size) {
        check(now() < deadline, "READ_TIME_BOUND_REACHED");
        const n = fs.readSync(fd, buffer, digest ? 0 : offset,
          Math.min(digest ? buffer.length : before.size, before.size - offset), offset);
        check(Number.isInteger(n) && n > 0, "FILE_CHANGED_DURING_READ");
        if (h) h.update(buffer.subarray(0, n));
        offset += n;
      }
      check(same(before, fs.fstatSync(fd)) && same(before, fs.lstatSync(target)), "FILE_CHANGED_DURING_READ");
      return digest ? { bytes: offset, sha256: h.digest("hex") } : buffer.toString("utf8");
    } finally { buffer?.fill(0); if (fd !== undefined) fs.closeSync(fd); }
  };
  const baseEnv = { HOME: "/nonexistent", PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C",
    PGPASSFILE: "/dev/null", PGSERVICEFILE: "/dev/null", PGSYSCONFDIR: "/nonexistent",
    PGCONNECT_TIMEOUT: "4", PGGSSENCMODE: "disable", KRB5_CONFIG: "/dev/null",
    KRB5CCNAME: "FILE:/dev/null" };
  const run = (tool, args, env = baseEnv, input) => {
    const r = execute(tool, args, { env, input, encoding: "utf8", timeout: 8000,
      killSignal: "SIGKILL", maxBuffer: 16384, stdio: ["pipe","pipe","pipe"] });
    check(!r.error && !r.signal && r.status === 0 && typeof r.stdout === "string",
      "CLIENT_CHECK_FAILED_RAW_OUTPUT_WITHHELD");
    return r.stdout.trim();
  };
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0 &&
      path.isAbsolute(home) && home !== "/" && fs.realpathSync(home) === home, "NATIVE_MAC_USER_REQUIRED");
    directory(home);
  } catch (e) { return { ...result, status: "PREFLIGHT_STOPPED", reason: safeError(e) }; }
  let identity;
  try {
    const root = path.join(home, "GuardianPosseHub"), rootBefore = directory(root);
    const config = path.join(root, ".env.offline"), text = file(config, 131072);
    check(!/^\s*(?:export\s+)?PG[A-Z_]*\s*=/m.test(text), "PG_OVERRIDES_REQUIRE_REVIEW");
    const rows = text.split(/\r?\n/).filter(s => /^\s*(?:export\s+)?DATABASE_URL\s*=/.test(s));
    check(rows.length === 1, "DATABASE_URL_MISSING_OR_DUPLICATED");
    let literal = rows[0].replace(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*/, "").trim();
    if (/^(['"])[\s\S]*\1$/.test(literal)) literal = literal.slice(1, -1);
    check(!/[\s$`\\'"]/.test(literal), "DATABASE_URL_LITERAL_REVIEW_REQUIRED");
    const url = new URL(literal), host = url.hostname.replace(/^\[|\]$/g, "");
    check(["postgres:","postgresql:"].includes(url.protocol) &&
      ["localhost","127.0.0.1","::1"].includes(host) && !url.hash &&
      [...url.searchParams.keys()].every(k => k === "sslmode") &&
      url.searchParams.getAll("sslmode").length <= 1, "LOCAL_CONNECTION_OPTIONS_REQUIRE_REVIEW");
    const port = Number(url.port), database = decodeURIComponent(url.pathname.slice(1));
    check(Number.isInteger(port) && port > 0 && port <= 65535 &&
      /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/.test(database), "EXPLICIT_LOCAL_TARGET_REQUIRED");
    const user = url.username ? decodeURIComponent(url.username) : (deps.username || require("node:os").userInfo().username);
    const password = decodeURIComponent(url.password), sslmode = url.searchParams.get("sslmode") || "prefer";
    check(user && !/[\0\r\n]/.test(user + password) &&
      ["disable","allow","prefer","require","verify-ca","verify-full"].includes(sslmode), "CONNECTION_IDENTITY_REQUIRES_REVIEW");
    const client = fs.realpathSync("/opt/homebrew/opt/postgresql@16/bin/psql"), st = fs.lstatSync(client);
    check(/^\/opt\/homebrew\/Cellar\/postgresql@16\/[A-Za-z0-9_.-]+\/bin\/psql$/.test(client) &&
      st.isFile() && !st.isSymbolicLink() && [0,uid].includes(st.uid) &&
      !(st.mode & 0o022) && !!(st.mode & 0o111), "EXISTING_CLIENT_METADATA_REQUIRES_REVIEW");
    check(/^psql \(PostgreSQL\) 16\.\d+(?:\s|$)/.test(run(client, ["--version"])), "EXISTING_CLIENT_VERSION_REQUIRES_REVIEW");
    const env = { ...baseEnv, PGHOST: host, PGHOSTADDR: host === "::1" ? "::1" : "127.0.0.1",
      PGPORT: String(port), PGDATABASE: database, PGUSER: user, PGPASSWORD: password, PGSSLMODE: sslmode,
      PGAPPNAME: "gp_existing_recovery_readonly",
      PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=4000 -c lock_timeout=1000 -c search_path=pg_catalog" };
    const sql = `BEGIN READ ONLY;
SELECT pg_catalog.json_build_object(
 'database', pg_catalog.current_database(), 'user', SESSION_USER::text,
 'oid', (SELECT oid::text FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database()),
 'cluster', CASE WHEN pg_catalog.has_function_privilege('pg_catalog.pg_control_system()', 'EXECUTE')
 THEN (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) ELSE NULL END,
 'readOnly', pg_catalog.current_setting('transaction_read_only'),
 'version', pg_catalog.current_setting('server_version_num'),
 'address', pg_catalog.host(pg_catalog.inet_server_addr()), 'port', pg_catalog.inet_server_port());
ROLLBACK;`;
    const v = JSON.parse(run(client, ["-X","-w","-qAt","-v","ON_ERROR_STOP=1"], env, sql));
    check(v.database === database && v.user === user && v.readOnly === "on" &&
      v.port === port && v.address === env.PGHOSTADDR && /^\d+$/.test(v.oid) &&
      /^\d{5,6}$/.test(v.version), "DATABASE_IDENTITY_OR_READ_ONLY_MISMATCH");
    check(text === file(config, 131072) && same(rootBefore, directory(root)), "CONFIG_CHANGED_DURING_CHECK");
    if (typeof v.cluster === "string" && /^\d{1,21}$/.test(v.cluster)) identity = {
      cluster: hash("pg-system-identifier:" + v.cluster),
      database: hash("pg-database:" + v.cluster + ":" + v.oid + ":" + database) };
    result.database = { status: "CONFIGURED_LOCAL_DATABASE_METADATA_OBSERVED", readOnlyTransaction: true,
      configuredDatabaseAndRoleMatch: true, configurationUnchanged: true,
      serverVersionNumber: v.version, clusterIdentityAvailable: !!identity,
      binding: "CONFIGURED_ENDPOINT_NOT_LIVE_API_SESSION_OR_HISTORICAL_ACCOUNT_CUSTODY" };
  } catch (e) { result.database = { status: "DATABASE_CHECK_STOPPED", reason: safeError(e) }; }
  try {
    const builds = path.join(home, "Builds"), base = path.join(builds, "GuardianPosseHub-recovery");
    const target = path.join(base, "backup_94bba76b33ce43b851102481");
    const dirs = [[builds, false], [base, true], [target, true]];
    const before = dirs.map(([p, privateMode]) => directory(p, privateMode));
    const receiptPath = path.join(target, "backup-receipt.json"), receiptText = file(receiptPath, 65536);
    const receipt = JSON.parse(receiptText), names = ["database.dump","archive-list.txt","schema-review.sql"];
    check(receipt.schema === "gp.mac-hub.pinned-backup.v1" &&
      receipt.status === "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING" &&
      /^[a-f0-9]{64}$/.test(receipt.clusterFingerprint) &&
      /^[a-f0-9]{64}$/.test(receipt.databaseFingerprint) &&
      Array.isArray(receipt.files) && receipt.files.length === names.length &&
      new Set(receipt.files.map(f => f?.name)).size === names.length &&
      receipt.files.every(f => f && names.includes(f.name) && Number.isSafeInteger(f.bytes) &&
        f.bytes > 0 && /^[a-f0-9]{64}$/.test(f.sha256)), "BACKUP_RECEIPT_REQUIRES_REVIEW");
    check(receipt.files.reduce((n, f) => n + f.bytes, 0) <= 2 * 1024 ** 3, "BACKUP_BYTE_BOUND_EXCEEDED");
    const checks = names.map(name => {
      const expected = receipt.files.find(f => f.name === name);
      const observed = file(path.join(target, name), expected.bytes, true);
      return { name, bytesMatch: observed.bytes === expected.bytes, checksumMatches: observed.sha256 === expected.sha256 };
    });
    check(receiptText === file(receiptPath, 65536) &&
      dirs.every(([p, privateMode], i) => same(before[i], directory(p, privateMode))), "BACKUP_CHANGED_DURING_CHECK");
    result.backup = { status: checks.every(c => c.bytesMatch && c.checksumMatches)
      ? "RETAINED_FILES_MATCH_UNSIGNED_RECEIPT" : "RETAINED_FILE_MISMATCH", files: checks,
      matchesConfiguredDatabaseIdentity: identity ? receipt.clusterFingerprint === identity.cluster &&
        receipt.databaseFingerprint === identity.database : null,
      signature: "NOT_VERIFIED", freshness: "NOT_ESTABLISHED", archiveReview: "NOT_RUN",
      syncExclusion: "NOT_RECHECKED", acceptedRecovery: "NOT_VERIFIED" };
  } catch (e) { result.backup = { status: "BACKUP_CHECK_STOPPED", reason: safeError(e) }; }
  return result;
}

function nativeCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_EXISTING_RECOVERY_READONLY\'\n' +
    inspectExistingRecovery.toString() + '\nconsole.log(JSON.stringify(inspectExistingRecovery(), null, 2));\nGP_EXISTING_RECOVERY_READONLY\n';
}
module.exports = { inspectExistingRecovery, nativeCommand };
if (require.main === module) console.log(JSON.stringify(inspectExistingRecovery(), null, 2));
