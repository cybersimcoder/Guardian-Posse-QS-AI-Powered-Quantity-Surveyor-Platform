"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const dns = require("node:dns/promises"), { spawnSync } = require("node:child_process");
const SQL = `BEGIN READ ONLY;
SELECT pg_catalog.json_build_object(
 'version', pg_catalog.current_setting('server_version_num'),
 'database', pg_catalog.current_database(), 'user', SESSION_USER::text,
 'readOnly', pg_catalog.current_setting('transaction_read_only'),
 'address', pg_catalog.host(pg_catalog.inet_server_addr()),
 'port', pg_catalog.inet_server_port());
ROLLBACK;`;
class PreflightStop extends Error {
  constructor(code) { super("Preflight stopped"); this.code = code; }
}
const stop = code => { throw new PreflightStop(code); };
function targetFrom(text, macUser) {
  if (/^\s*(?:export\s+)?PG[A-Z_]*\s*=/m.test(text)) stop("PG_OVERRIDES_REQUIRE_REVIEW");
  const rows = text.split(/\r?\n/).filter(s => /^\s*(?:export\s+)?DATABASE_URL\s*=/.test(s));
  if (rows.length !== 1) stop("DATABASE_URL_MISSING_OR_DUPLICATED");
  let value = rows[0].replace(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*/, "").trim();
  if (/^(['"])[\s\S]*\1$/.test(value)) value = value.slice(1, -1);
  if (/[\s$`\\'"]/.test(value)) stop("DATABASE_URL_NEEDS_LITERAL_REVIEW");
  let url;
  try { url = new URL(value); } catch { stop("DATABASE_URL_INVALID"); }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) stop("ENGINE_NOT_POSTGRESQL");
  if (url.hash || [...url.searchParams.keys()].some(k => k !== "sslmode") ||
      url.searchParams.getAll("sslmode").length > 1) stop("CONNECTION_OPTIONS_REQUIRE_REVIEW");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) stop("TARGET_NOT_EXPLICIT_LOOPBACK");
  const port = Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) stop("EXPLICIT_PORT_REQUIRED");
  let database, user, password;
  try {
    database = decodeURIComponent(url.pathname.slice(1));
    user = url.username ? decodeURIComponent(url.username) : macUser;
    password = decodeURIComponent(url.password);
  } catch { stop("CONNECTION_ENCODING_INVALID"); }
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/.test(database) ||
      !user || /[\0\r\n]/.test(user + password)) stop("CONNECTION_IDENTITY_REQUIRES_REVIEW");
  const sslmode = url.searchParams.get("sslmode") || "prefer";
  if (!["disable", "allow", "prefer", "require", "verify-ca", "verify-full"].includes(sslmode))
    stop("SSL_MODE_REQUIRES_REVIEW");
  return { host, port, database, user, password, sslmode,
    userSource: url.username ? "CONFIGURED_URL" : "MAC_USER_DEFAULT" };
}
function ownedFile(file, uid, privateFile = false) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || ![0, uid].includes(st.uid) ||
      (st.mode & (privateFile ? 0o077 : 0o022))) stop("UNSAFE_FILE_METADATA");
  if (privateFile && (st.uid !== uid || st.size > 131072)) stop("UNSAFE_CONFIG_METADATA");
  return st;
}
function pgTool(candidate, uid) {
  const real = fs.realpathSync(candidate);
  if (!/^\/(?:opt\/homebrew|usr\/local)\/Cellar\/(?:postgresql|libpq)(?:@\d+)?\/[^/]+\/bin\/(?:psql|pg_dump)$/.test(real))
    stop("CLIENT_LOCATION_REQUIRES_REVIEW");
  if (!(ownedFile(real, uid).mode & 0o111)) stop("CLIENT_NOT_EXECUTABLE");
  return real;
}
function findPsql(uid) {
  for (const base of ["/opt/homebrew", "/usr/local"]) {
    const linked = `${base}/bin/psql`;
    if (fs.existsSync(linked)) return pgTool(linked, uid);
    const opt = `${base}/opt`;
    if (!fs.existsSync(opt)) continue;
    const packages = fs.readdirSync(opt).filter(n => /^(postgresql|libpq)(@\d+)?$/.test(n))
      .sort((a, b) => Number(b.split("@")[1] || 999) - Number(a.split("@")[1] || 999));
    for (const name of packages) {
      const file = `${opt}/${name}/bin/psql`;
      if (fs.existsSync(file)) return pgTool(file, uid);
    }
  }
  stop("NO_EXISTING_HOMEBREW_PSQL_FOUND");
}
function execRead(tool, args, env, input, execute = spawnSync) {
  let r;
  try {
    r = execute(tool, args, { env, input, encoding: "utf8", timeout: 10000,
      killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["pipe", "pipe", "pipe"] });
  } catch { stop("NATIVE_CLIENT_QUERY_FAILED_NO_RAW_OUTPUT"); }
  if (r.error || r.status !== 0) stop("NATIVE_CLIENT_QUERY_FAILED_NO_RAW_OUTPUT");
  return r.stdout.trim();
}
function toolVersion(tool, env, execute) {
  const output = execRead(tool, ["--version"], env, undefined, execute);
  const match = /^(?:psql|pg_dump) \(PostgreSQL\) (\d+(?:\.\d+)+)(?:\s|$)/.exec(output);
  if (!match) stop("CLIENT_VERSION_UNRECOGNIZED");
  return match[1];
}
function connectionEnv(target, address, base) {
  return { ...base, PGHOST: target.host, PGHOSTADDR: address, PGPORT: String(target.port),
    PGDATABASE: target.database, PGUSER: target.user,
    ...(target.password ? { PGPASSWORD: target.password } : {}),
    PGSSLMODE: target.sslmode, PGCONNECT_TIMEOUT: "5", PGAPPNAME: "gp-readonly-preflight",
    PGGSSENCMODE: "disable",
    PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000" };
}
function verifyResult(text, target, address) {
  let v;
  try { v = JSON.parse(text); } catch { stop("SERVER_METADATA_UNRECOGNIZED"); }
  const checks = {
    readOnlyTransaction: v?.readOnly === "on",
    configuredDatabaseMatches: v?.database === target.database,
    authenticationIdentityMatches: v?.user === target.user,
    pinnedAddressMatches: v?.address === address,
    configuredPortMatches: v?.port === target.port,
    serverVersionRecognized: /^\d{5,6}$/.test(String(v?.version))
  };
  if (Object.values(checks).some(value => !value)) {
    const error = new PreflightStop("SERVER_IDENTITY_OR_READ_ONLY_MISMATCH");
    error.checks = checks;
    throw error;
  }
  return Number(v.version);
}
async function run() {
  if (process.platform !== "darwin" || process.getuid() === 0) stop("NATIVE_MAC_USER_REQUIRED");
  const uid = process.getuid(), home = fs.realpathSync(os.homedir());
  const root = path.join(home, "GuardianPosseHub");
  const rootStat = fs.lstatSync(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink() ||
      rootStat.uid !== uid || (rootStat.mode & 0o022)) stop("WORKING_ROOT_REQUIRES_REVIEW");
  const config = path.join(root, ".env.offline");
  ownedFile(config, uid, true);
  const before = fs.readFileSync(config);
  if (before.length > 131072) stop("CONFIG_TOO_LARGE");
  const target = targetFrom(before.toString("utf8"), os.userInfo().username);
  const address = target.host === "localhost" ? (await dns.lookup("localhost")).address : target.host;
  if (!["127.0.0.1", "::1"].includes(address)) stop("RESOLUTION_NOT_LOOPBACK");
  const base = { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" };
  const psql = findPsql(uid), psqlVersion = toolVersion(psql, base);
  const dumpCandidate = path.join(path.dirname(psql), "pg_dump");
  const pgDumpVersion = fs.existsSync(dumpCandidate)
    ? toolVersion(pgTool(dumpCandidate, uid), base) : null;
  const serverVersionNumber = verifyResult(execRead(psql,
    ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"],
    connectionEnv(target, address, base), SQL), target, address);
  ownedFile(config, uid, true);
  if (!before.equals(fs.readFileSync(config))) stop("CONFIG_CHANGED_DURING_CHECK");
  const serverMajor = Math.floor(serverVersionNumber / 10000);
  return { status: "LOCAL_DATABASE_READ_ONLY_METADATA_OBSERVED",
    configuredHost: target.host, connectedAddress: address, port: target.port,
    configuredDatabaseMatches: true, configuredAuthenticationIdentityMatches: true,
    authenticationIdentitySource: target.userSource, transactionReadOnly: true,
    psqlPath: psql, psqlVersion, pgDumpVersion, serverVersionNumber, serverMajor,
    pgDumpMajorAtLeastServerMajor: pgDumpVersion ? Number(pgDumpVersion.split(".")[0]) >= serverMajor : null,
    binding: "CONFIGURED_ENDPOINT_ONLY_NOT_LIVE_HUB_SESSION_OR_CLUSTER_ATTESTATION",
    configBytesUnchanged: true, tableData: "NOT_READ",
    backupsRestoresSchemaStateServiceChanges: "NOT_RUN", productionReady: false };
}
function reportFailure(error) {
  // Never print caught messages: filesystem/libpq errors can contain sensitive data.
  console.error(JSON.stringify({ status: "STOP",
    reason: error instanceof PreflightStop ? error.code : "LOCAL_METADATA_UNAVAILABLE",
    ...(error instanceof PreflightStop && error.checks ? { checks: error.checks } : {}),
    rawErrorsAndCredentials: "NOT_EMITTED", productionReady: false }, null, 2));
  process.exitCode = 1;
}
if (require.main === module || process.argv.length === 1)
  run().then(v => console.log(JSON.stringify(v, null, 2))).catch(reportFailure);
module.exports = { SQL, targetFrom, connectionEnv, verifyResult, execRead, toolVersion, pgTool, reportFailure };