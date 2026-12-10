"use strict";
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { createHash } = require("node:crypto");

function stop(code) { throw Object.assign(new Error(code), { code }); }
function fingerprint(kind, value) {
  return value === null || value === undefined ? null :
    createHash("sha256").update(`${kind}:${value}`).digest("hex");
}
function processes(text) {
  const rows = []; let row;
  for (const line of text.split("\n")) {
    if (/^p\d+$/.test(line)) { row = { pid: line.slice(1), command: "" }; rows.push(row); }
    else if (row && line.startsWith("c")) row.command = line.slice(1);
  }
  return rows;
}
function endpoint(text) {
  const m = /^(?:\[([^\]]+)\]|(.+)):(\d+)$/.exec(text);
  if (!m) return null;
  const address = m[1] || m[2], port = Number(m[3]);
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address) ||
      !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { address, port };
}
function apiPeers(text) {
  const unique = new Map();
  for (const line of text.split("\n")) {
    if (!line.startsWith("n")) continue;
    const parts = line.slice(1).split("->");
    if (parts.length !== 2) continue;
    const local = endpoint(parts[0]), remote = endpoint(parts[1]);
    if (local && remote && remote.port === 5432 && local.port !== 18080)
      unique.set(`${local.address}:${local.port}`, local);
  }
  const rows = [...unique.values()];
  if (!rows.length || rows.length > 32) stop("API_POSTGRES_CONNECTION_NOT_UNIQUELY_BOUNDED");
  return rows;
}
function bindingSql(peers) {
  // Addresses and ports must remain literal, strictly validated observations.
  if (!Array.isArray(peers) || !peers.length || peers.length > 32) stop("INVALID_PEER_SET");
  const clauses = peers.map(p => {
    if (!endpoint(`${p.address}:${p.port}`) || !Number.isInteger(p.port)) stop("INVALID_PEER_SET");
    return `(client_addr = '${p.address}'::pg_catalog.inet AND client_port = ${p.port})`;
  }).join(" OR ");
  return `SELECT pg_catalog.json_build_object(
    'serverPort', pg_catalog.current_setting('port')::integer,
    'serverVersion', pg_catalog.current_setting('server_version_num'),
    'cluster', CASE WHEN pg_catalog.has_function_privilege(
      'pg_catalog.pg_control_system()', 'EXECUTE')
      THEN (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) ELSE NULL END,
    'bindings', COALESCE((SELECT pg_catalog.json_agg(x) FROM (
      SELECT datname AS database, pid FROM pg_catalog.pg_stat_activity
      WHERE backend_type = 'client backend' AND datname IS NOT NULL AND (${clauses})
    ) x), '[]'::pg_catalog.json));`;
}
const TABLE_SQL = `SELECT pg_catalog.json_build_object(
  'database', pg_catalog.current_database(),
  'databaseOid', (SELECT oid::text FROM pg_catalog.pg_database WHERE datname = pg_catalog.current_database()),
  'tables', COALESCE((SELECT pg_catalog.json_agg(x) FROM (
    SELECT c.oid::text AS oid, n.nspname AS schema, c.relkind AS kind,
      c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
      EXISTS(SELECT 1 FROM pg_catalog.pg_inherits WHERE inhparent = c.oid) AS children
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = 'platform_users' AND n.nspname NOT LIKE 'pg_%'
      AND n.nspname <> 'information_schema'
  ) x), '[]'::pg_catalog.json));`;
const IDENTITY_SQL = `SELECT pg_catalog.json_build_object(
  'database', pg_catalog.current_database(),
  'databaseOid', (SELECT oid::text FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database()),
  'readOnly', pg_catalog.current_setting('transaction_read_only'),
  'cluster', CASE WHEN pg_catalog.has_function_privilege(
    'pg_catalog.pg_control_system()', 'EXECUTE')
    THEN (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) ELSE NULL END);`;
function countSql(table) {
  if (!table || !/^\d+$/.test(table.oid) || table.kind !== "r" ||
      table.rls !== false || table.forced !== false || table.children !== false ||
      typeof table.schema !== "string" || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(table.schema))
    stop("ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW");
  const safe = `EXISTS(SELECT 1 FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE c.oid = ${table.oid}::pg_catalog.oid AND c.relname = 'platform_users'
      AND n.nspname = '${table.schema}' AND c.relkind = 'r'
      AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity
      AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_inherits WHERE inhparent = c.oid))`;
  return `SELECT pg_catalog.json_build_object('safe', ${safe},
    'accountCount', CASE WHEN ${safe} THEN
      (SELECT pg_catalog.count(*)::text FROM ONLY "${table.schema}"."platform_users")
    ELSE NULL END);`;
}
function clientEnv(socketDirectory, database, username, envPath) {
  if (!/^[A-Za-z0-9_.-]{1,63}$/.test(database)) stop("DATABASE_NAME_REQUIRES_PRIVATE_REVIEW");
  return {
    PATH: envPath, HOME: "/nonexistent", LC_ALL: "C", PGHOST: socketDirectory, PGPORT: "5432",
    PGDATABASE: database, PGUSER: username, PGCONNECT_TIMEOUT: "3",
    PGPASSFILE: "/dev/null", PGSERVICEFILE: "/dev/null", PGSYSCONFDIR: "/nonexistent",
    PGSSLMODE: "disable", PGGSSENCMODE: "disable", KRB5_CONFIG: "/dev/null",
    KRB5CCNAME: "FILE:/dev/null", PGAPPNAME: "gp_account_custody_readonly",
    PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=3500 -c lock_timeout=1000 -c search_path=pg_catalog"
  };
}
function readSql(client, env, sql, execute = spawnSync) {
  const result = execute(client, ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"], {
    env, input: `BEGIN READ ONLY;\n${sql}\nROLLBACK;\n`, encoding: "utf8",
    timeout: 7000, killSignal: "SIGKILL", maxBuffer: 65536
  });
  // Never echo client errors: stderr may contain private role/database names.
  if (result.error || result.signal || result.status !== 0) stop("LOCAL_SQL_ACCESS_OR_QUERY_UNAVAILABLE");
  try {
    const value = JSON.parse(result.stdout.trim());
    if (!value || typeof value !== "object" || Array.isArray(value)) throw Error();
    return value;
  } catch { stop("SQL_METADATA_FORMAT_UNSUPPORTED"); }
}
function boundDatabase(value) {
  if (value.serverPort !== 5432 || !Array.isArray(value.bindings) ||
      !/^\d{1,10}$/.test(value.serverVersion) ||
      !(value.cluster === null || (typeof value.cluster === "string" && /^-?\d{1,21}$/.test(value.cluster))) ||
      !value.bindings.length || value.bindings.some(v =>
        !v || typeof v.database !== "string" || !Number.isInteger(v.pid) || v.pid <= 0))
    stop("API_DATABASE_BINDING_UNRESOLVED");
  const names = [...new Set(value.bindings.map(v => v.database))];
  if (names.length !== 1) stop("API_DATABASE_BINDING_AMBIGUOUS");
  if (!/^[A-Za-z0-9_.-]{1,63}$/.test(names[0])) stop("DATABASE_NAME_REQUIRES_PRIVATE_REVIEW");
  return names[0];
}
async function collect(deps = {}) {
  const platform = deps.platform ?? process.platform, uid = deps.uid ?? process.getuid?.();
  if (platform !== "darwin" || !Number.isInteger(uid) || uid <= 0)
    stop("NATIVE_MAC_NONROOT_REQUIRED");
  const io = deps.fs || fs, execute = deps.execute || spawnSync;
  const envPath = deps.envPath ?? process.env.PATH;
  const username = deps.username ?? os.userInfo().username;
  const diagnosticEnv = { PATH: envPath, HOME: "/nonexistent", LC_ALL: "C" };
  const metadataOnly = deps.metadataOnly === true;
  if (metadataOnly && (typeof deps.expectedApiWorkingDirectory !== "string" ||
      !path.isAbsolute(deps.expectedApiWorkingDirectory) ||
      path.normalize(deps.expectedApiWorkingDirectory) !== deps.expectedApiWorkingDirectory ||
      /[\x00-\x1f\x7f]/.test(deps.expectedApiWorkingDirectory)))
    stop("API_WORKING_DIRECTORY_BINDING_REQUIRED");
  const run = (exe, args) => {
    const result = execute(exe, args, { env: diagnosticEnv, encoding: "utf8",
      timeout: 3500, maxBuffer: 262144, killSignal: "SIGKILL" });
    if (result.error || result.status !== 0) stop("LOCAL_TOOL_OR_METADATA_UNAVAILABLE");
    return result.stdout;
  };
  const api = processes(run("lsof", ["-nP", "-a", "-u", String(uid),
    "-iTCP:18080", "-sTCP:LISTEN", "-Fpc"]));
  if (api.length !== 1 || !/^node/i.test(api[0].command)) stop("API_LISTENER_NOT_UNIQUE");
  const checkWorkingDirectory = () => {
    if (!metadataOnly) return;
    if (!/^(?:node|nodejs)$/i.test(api[0].command)) stop("API_LISTENER_NOT_UNIQUE");
    const text = run("lsof", ["-nP", "-a", "-p", api[0].pid, "-u", String(uid),
      "-d", "cwd", "-Fpun"]);
    const lines = text.split(/\r?\n/).filter(Boolean);
    const values = prefix => lines.filter(line => line.startsWith(prefix));
    if (values("p").length !== 1 || values("p")[0] !== "p" + api[0].pid ||
        values("u").length !== 1 || values("u")[0] !== "u" + uid ||
        values("n").length !== 1 || values("n")[0] !== "n" + deps.expectedApiWorkingDirectory ||
        lines.some(line => !/^[pufn]/.test(line)))
      stop("API_WORKING_DIRECTORY_MISMATCH");
  };
  checkWorkingDirectory();
  const pg = processes(run("lsof", ["-nP", "-a", "-u", String(uid),
    "-iTCP:5432", "-sTCP:LISTEN", "-Fpc"]));
  if (!pg.length || pg.some(v => !/^postgres$/i.test(v.command)))
    stop("OWNED_POSTGRES_LISTENER_NOT_VERIFIED");
  const socketNames = run("lsof", ["-nP", "-a", "-p", pg.map(v => v.pid).join(","),
    "-U", "-Fn"]).split("\n").filter(s => /^n\/.*\/\.s\.PGSQL\.5432$/.test(s)).map(s => s.slice(1));
  const sockets = [...new Set(socketNames.map(s => path.join(io.realpathSync(path.dirname(s)), path.basename(s))))];
  if (sockets.length !== 1) stop("POSTGRES_SOCKET_NOT_UNIQUE");
  const socket = sockets[0], before = io.lstatSync(socket);
  if (!before.isSocket() || before.uid !== uid) stop("POSTGRES_SOCKET_OWNER_UNVERIFIED");
  const found = deps.clientPath ?? run("/usr/bin/which", ["psql"]).trim();
  if (typeof found !== "string" || !path.isAbsolute(found) || /[\x00-\x1f\x7f]/.test(found))
    stop("EXISTING_PSQL_NOT_IDENTIFIED");
  const client = io.realpathSync(found), stat = io.lstatSync(client);
  if (!stat.isFile() || ![0, uid].includes(stat.uid) || (stat.mode & 0o022) || !(stat.mode & 0o111))
    stop("EXISTING_PSQL_METADATA_UNACCEPTABLE");
  // Snapshot the API connections immediately before asking this exact cluster.
  const peers = apiPeers(run("lsof", ["-nP", "-a", "-p", api[0].pid,
    "-iTCP", "-sTCP:ESTABLISHED", "-Fn"]));
  const env = database => clientEnv(path.dirname(socket), database, username, envPath);
  // postgres is used only for administrative cluster/session binding metadata.
  const first = readSql(client, env("postgres"), bindingSql(peers), execute);
  const database = boundDatabase(first);
  if (metadataOnly && first.cluster === null) stop("CLUSTER_IDENTITY_UNAVAILABLE");
  const tables = readSql(client, env(database), metadataOnly ? IDENTITY_SQL : TABLE_SQL, execute);
  if (tables.database !== database || (!metadataOnly && !Array.isArray(tables.tables)) || !/^\d+$/.test(tables.databaseOid))
    stop("BOUND_DATABASE_METADATA_UNVERIFIED");
  if (metadataOnly && (tables.cluster !== first.cluster || tables.readOnly !== "on"))
    stop("BOUND_IDENTITY_SESSION_MISMATCH");
  let accountCount = null, countStatus = metadataOnly ? "NOT_REQUESTED_IDENTITY_ONLY" : "ACCOUNT_TABLE_NOT_PRESENT";
  if (!metadataOnly && tables.tables.length > 1) stop("ACCOUNT_TABLE_AMBIGUOUS");
  if (!metadataOnly && tables.tables.length === 1) {
    const counted = readSql(client, env(database), countSql(tables.tables[0]), execute);
    if (counted.safe !== true || typeof counted.accountCount !== "string" ||
        !/^\d+$/.test(counted.accountCount) || !Number.isSafeInteger(Number(counted.accountCount)))
      stop("ACCOUNT_COUNT_UNVERIFIED");
    accountCount = Number(counted.accountCount); countStatus = "AGGREGATE_ACCOUNT_COUNT_OBSERVED";
  }
  const again = readSql(client, env("postgres"), bindingSql(peers), execute);
  const currentPeers = apiPeers(run("lsof", ["-nP", "-a", "-p", api[0].pid,
    "-iTCP", "-sTCP:ESTABLISHED", "-Fn"]));
  const peerKey = rows => rows.map(p => `${p.address}:${p.port}`).sort().join("|");
  const after = io.lstatSync(socket);
  const currentApi = processes(run("lsof", ["-nP", "-a", "-u", String(uid),
    "-iTCP:18080", "-sTCP:LISTEN", "-Fpc"]));
  if (boundDatabase(again) !== database || first.cluster !== again.cluster ||
      peerKey(peers) !== peerKey(currentPeers) ||
      before.dev !== after.dev || before.ino !== after.ino || !after.isSocket() || after.uid !== uid ||
      currentApi.length !== 1 || currentApi[0].pid !== api[0].pid ||
      !/^node/i.test(currentApi[0].command))
    stop("BINDING_CHANGED_DURING_OBSERVATION");
  checkWorkingDirectory();
  // Finish/recheck the API binding BEFORE the wider scan: idle API pool sessions
  // may close normally during a scan. Each wider session has its own cluster
  // identity guard. Never describe that wider scan as an atomic snapshot.
  const additional = deps.afterBoundObservation
    ? await deps.afterBoundObservation({
      cluster: first.cluster, database, databaseOid: tables.databaseOid,
      localClient: { path: client, socketDirectory: path.dirname(socket), username, envPath,
        socket, socketIdentity: { dev: after.dev, ino: after.ino, uid: after.uid } },
      read: (targetDatabase, sql) => readSql(client, env(targetDatabase), sql, execute)
    }) : null;
  return {
    schema: metadataOnly ? "gp.mac-api.database-identity-observation.v1" : "gp.mac-api.account-custody-observation.v1",
    status: metadataOnly ? "BOUND_API_DATABASE_IDENTITY_METADATA_OBSERVED" : "BOUND_DATABASE_ACCOUNT_METADATA_OBSERVED",
    serverPort: 5432, serverVersion: /^\d+$/.test(first.serverVersion) ? first.serverVersion : null,
    clusterFingerprint: fingerprint("pg-system-identifier", first.cluster),
    databaseFingerprint: fingerprint("pg-database", `${first.cluster ?? "unattested"}:${tables.databaseOid}:${database}`),
    ...(metadataOnly ? { customerTableQueries: false, apiWorkingDirectoryMatch: true,
      readOnlyIdentitySession: true } : { accountTablePresent: tables.tables.length === 1, accountCount, countStatus }),
    ...(additional ? { additionalDatabases: additional } : {}),
    apiConnectionBinding: "OBSERVED_AND_RECHECKED_METADATA_ONLY",
    intendedAccountStore: "NOT_VERIFIED", loadedRuntimeBinding: "NOT_VERIFIED",
    credentialFilesRead: false, accountContentsReturned: false, databaseWrites: false,
    servicesRestarted: false, telemetryCaptured: false, pcmAcceptance: "NOT_VERIFIED"
  };
}
function failure(error) {
  const reasons = new Set([
    "API_POSTGRES_CONNECTION_NOT_UNIQUELY_BOUNDED", "INVALID_PEER_SET",
    "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW", "DATABASE_NAME_REQUIRES_PRIVATE_REVIEW",
    "LOCAL_SQL_ACCESS_OR_QUERY_UNAVAILABLE", "SQL_METADATA_FORMAT_UNSUPPORTED",
    "API_DATABASE_BINDING_UNRESOLVED", "API_DATABASE_BINDING_AMBIGUOUS",
    "NATIVE_MAC_NONROOT_REQUIRED", "LOCAL_TOOL_OR_METADATA_UNAVAILABLE",
    "API_LISTENER_NOT_UNIQUE", "OWNED_POSTGRES_LISTENER_NOT_VERIFIED",
    "POSTGRES_SOCKET_NOT_UNIQUE", "POSTGRES_SOCKET_OWNER_UNVERIFIED",
    "EXISTING_PSQL_NOT_IDENTIFIED", "EXISTING_PSQL_METADATA_UNACCEPTABLE",
    "BOUND_DATABASE_METADATA_UNVERIFIED", "ACCOUNT_TABLE_AMBIGUOUS",
    "ACCOUNT_COUNT_UNVERIFIED", "BINDING_CHANGED_DURING_OBSERVATION",
    "DISCOVERY_APPROVAL_BINDING_REQUIRED", "APPROVED_CLUSTER_FINGERPRINT_MISMATCH",
    "APPROVED_API_DATABASE_FINGERPRINT_MISMATCH", "CLUSTER_DATABASE_COUNT_EXCEEDS_BOUND",
    "CLUSTER_DATABASE_CATALOG_UNVERIFIED", "DISCOVERY_DATABASE_IDENTITY_CHANGED",
    "DISCOVERY_COUNT_UNVERIFIED", "DISCOVERY_CLUSTER_SESSION_MISMATCH",
    "API_WORKING_DIRECTORY_BINDING_REQUIRED", "API_WORKING_DIRECTORY_MISMATCH",
    "CLUSTER_IDENTITY_UNAVAILABLE", "BOUND_IDENTITY_SESSION_MISMATCH"
  ]);
  return { schema: "gp.mac-api.account-custody-observation.v1", status: "STOPPED",
    reason: reasons.has(error?.code) ? error.code : "CUSTODY_OBSERVATION_UNAVAILABLE",
    credentialFilesRead: false, accountContentsReturned: false, databaseWrites: false,
    servicesRestarted: false, telemetryCaptured: false, pcmAcceptance: "NOT_VERIFIED" };
}
module.exports = { collect, failure, endpoint, apiPeers, processes, bindingSql, countSql,
  TABLE_SQL, IDENTITY_SQL, clientEnv, readSql, boundDatabase, fingerprint };
if (require.main === module) collect().then(v => console.log(JSON.stringify(v)))
  .catch(e => { console.log(JSON.stringify(failure(e))); process.exitCode = 1; });
