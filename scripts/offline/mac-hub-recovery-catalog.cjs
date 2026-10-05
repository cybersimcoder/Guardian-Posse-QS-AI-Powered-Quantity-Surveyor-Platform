"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const dns = require("node:dns/promises");
const core = require("./mac-hub-local-db-preflight.cjs");
const CLIENT = "/opt/homebrew/Cellar/postgresql@16/16.14_1/bin/psql";
// These public identifiers may be reported; membership is NOT restore approval.
const PUBLIC_EXTENSIONS = new Set(["plpgsql", "pgcrypto", "uuid-ossp", "vector", "pg_stat_statements",
  "pg_trgm", "citext", "hstore", "btree_gin", "btree_gist", "pg_cron", "postgres_fdw",
  "file_fdw", "dblink", "http", "plpython3u", "plperl", "plperlu", "plv8", "postgis",
  "postgis_topology", "timescaledb", "pg_partman"]);
const PUBLIC_LANGUAGES = new Set(["sql", "plpgsql", "c", "internal", "plpython3u",
  "plpythonu", "plperl", "plperlu", "plv8", "pltcl", "pltclu"]);
const SQL = `BEGIN READ ONLY;
WITH custom_routines AS (
 SELECT l.lanname FROM pg_catalog.pg_proc p
 JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
 JOIN pg_catalog.pg_language l ON l.oid = p.prolang
 WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%'
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
   WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
)
SELECT pg_catalog.json_build_object(
 'version', pg_catalog.current_setting('server_version_num'),
 'database', pg_catalog.current_database(), 'user', SESSION_USER::text,
 'readOnly', pg_catalog.current_setting('transaction_read_only'),
 'address', pg_catalog.host(pg_catalog.inet_server_addr()), 'port', pg_catalog.inet_server_port(),
 'extensions', (SELECT pg_catalog.json_agg(extname ORDER BY extname) FROM pg_catalog.pg_extension),
 'customRoutineCount', (SELECT count(*) FROM custom_routines),
 'customRoutineLanguages', COALESCE((SELECT pg_catalog.json_agg(
   pg_catalog.json_build_object('language', lanname, 'count', routine_count) ORDER BY lanname)
   FROM (SELECT lanname, count(*) AS routine_count FROM custom_routines GROUP BY lanname) q), '[]'::json));
ROLLBACK;`;
class CatalogStop extends Error {
  constructor(code) { super("Catalog inventory stopped"); this.code = code; }
}
const stop = code => { throw new CatalogStop(code); };
function summarize(v) {
  if (!Array.isArray(v.extensions) || v.extensions.length > 1000 ||
      !v.extensions.every(e => typeof e === "string" && e.length > 0 && e.length <= 63) ||
      new Set(v.extensions).size !== v.extensions.length ||
      !Number.isSafeInteger(v.customRoutineCount) || v.customRoutineCount < 0 ||
      !Array.isArray(v.customRoutineLanguages) || v.customRoutineLanguages.length > 1000 ||
      !v.customRoutineLanguages.every(r => r && typeof r.language === "string" &&
        Number.isSafeInteger(r.count) && r.count > 0) ||
      v.customRoutineLanguages.reduce((sum, r) => sum + r.count, 0) !== v.customRoutineCount ||
      new Set(v.customRoutineLanguages.map(r => r.language)).size !== v.customRoutineLanguages.length)
    stop("CATALOG_METADATA_UNRECOGNIZED");
  return {
    publicExtensionIdentifiers: v.extensions.filter(e => PUBLIC_EXTENSIONS.has(e)).sort(),
    otherExtensionCountRequiringPrivateReview: v.extensions.filter(e => !PUBLIC_EXTENSIONS.has(e)).length,
    customRoutineCount: v.customRoutineCount,
    publicRoutineLanguageCounts: v.customRoutineLanguages.filter(r => PUBLIC_LANGUAGES.has(r.language))
      .map(r => ({ language: r.language, count: r.count })).sort((a, b) => a.language.localeCompare(b.language)),
    otherLanguageRoutineCountRequiringPrivateReview: v.customRoutineLanguages
      .filter(r => !PUBLIC_LANGUAGES.has(r.language)).reduce((sum, r) => sum + r.count, 0)
  };
}
function checked(io, file, uid, kind, privateMode = false) {
  const st = io.lstatSync(file);
  if (st.isSymbolicLink() || !(kind === "directory" ? st.isDirectory() : st.isFile()) ||
      (privateMode || kind === "directory" ? st.uid !== uid : ![0, uid].includes(st.uid)) ||
      (st.mode & (privateMode ? 0o077 : 0o022)))
    stop("UNSAFE_LOCAL_METADATA");
  return st;
}
async function readMetadata(sql, project, deps = {}) {
  const io = deps.fs || fs, uid = deps.uid ?? process.getuid();
  if ((deps.platform || process.platform) !== "darwin" || uid === 0) stop("NATIVE_MAC_USER_REQUIRED");
  const home = io.realpathSync(deps.home || os.homedir());
  checked(io, home, uid, "directory");
  const root = path.join(home, "GuardianPosseHub");
  checked(io, root, uid, "directory");
  const config = path.join(root, ".env.offline"), st = checked(io, config, uid, "file", true);
  if (st.size > 131072) stop("CONFIG_TOO_LARGE");
  const before = io.readFileSync(config);
  if (before.length > 131072) stop("CONFIG_TOO_LARGE");
  const target = core.targetFrom(before.toString("utf8"), deps.macUser || os.userInfo().username);
  const address = target.host === "localhost"
    ? (await (deps.lookup || dns.lookup)("localhost")).address : target.host;
  if (!["127.0.0.1", "::1"].includes(address)) stop("RESOLUTION_NOT_LOOPBACK");
  if (io.realpathSync(CLIENT) !== CLIENT || !(checked(io, CLIENT, uid, "file").mode & 0o111))
    stop("PINNED_CLIENT_REQUIRES_REVIEW");
  const base = { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" };
  if (core.toolVersion(CLIENT, base, deps.execute) !== "16.14") stop("PINNED_CLIENT_VERSION_CHANGED");
  const text = core.execRead(CLIENT, ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"],
    core.connectionEnv(target, address, base), sql, deps.execute);
  if (core.verifyResult(text, target, address) !== 160014) stop("SERVER_VERSION_CHANGED");
  const inventory = project(JSON.parse(text));
  checked(io, config, uid, "file", true);
  if (!before.equals(io.readFileSync(config))) stop("CONFIG_CHANGED_DURING_CHECK");
  return { ...inventory,
    configuredIdentityMatches: true, transactionReadOnly: true, configBytesUnchanged: true,
    binding: "CONFIGURED_ENDPOINT_ONLY_NOT_LIVE_HUB_SESSION",
    applicationTableData: "NOT_READ",
    storageChecks: "NOT_RUN", backupsRestoresWrites: "NOT_RUN", productionReady: false };
}
async function run(deps = {}) {
  return { status: "RESTORE_CATALOG_METADATA_OBSERVED",
    ...await readMetadata(SQL, summarize, deps),
    routineNamesBodiesDefaultsAndOwners: "NOT_SELECTED",
    unknownIdentifiers: "NOT_EMITTED", restoreApproval: "NOT_GRANTED_BY_INVENTORY" };
}
function reportFailure(error) {
  if (!(error instanceof CatalogStop)) return core.reportFailure(error);
  console.error(JSON.stringify({ status: "STOP", reason: error.code,
    rawErrorsAndCredentials: "NOT_EMITTED", backupsRestoresWrites: "NOT_RUN",
    productionReady: false }, null, 2));
  process.exitCode = 1;
}
if (require.main === module || process.argv.length === 1)
  run().then(v => console.log(JSON.stringify(v, null, 2))).catch(reportFailure);
module.exports = { run, summarize, SQL, reportFailure, CLIENT, readMetadata };