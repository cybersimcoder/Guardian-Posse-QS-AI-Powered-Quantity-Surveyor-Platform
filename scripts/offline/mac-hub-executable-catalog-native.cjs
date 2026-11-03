const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const crypto = require("node:crypto"), dns = require("node:dns/promises");
const { spawnSync } = require("node:child_process");
let stage = "HOST_AND_CONFIG";
function check(ok) { if (!ok) throw new Error("CHECK_STOPPED"); }
function privateRead(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const a = fs.fstatSync(fd);
    check(a.isFile() && a.uid === process.getuid() && a.nlink === 1 &&
      !(a.mode & 0o077) && a.size > 0 && a.size <= 131072);
    const bytes = fs.readFileSync(fd), b = fs.fstatSync(fd), c = fs.lstatSync(file);
    check(bytes.length === a.size && [b, c].every(s =>
      ["dev", "ino", "uid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"].every(k => s[k] === a[k])));
    return bytes;
  } finally { fs.closeSync(fd); }
}
(async () => {
  check(process.platform === "darwin" && process.getuid() > 0);
  const root = path.join(os.homedir(), "GuardianPosseHub"), dir = fs.lstatSync(root);
  check(dir.isDirectory() && !dir.isSymbolicLink() && dir.uid === process.getuid() &&
    !(dir.mode & 0o022) && fs.realpathSync(root) === root);
  const config = path.join(root, ".env.offline"), original = privateRead(config);
  const text = original.toString("utf8");
  check(!/^\s*(?:export\s+)?PG[A-Z_]*\s*=/m.test(text));
  const rows = text.split(/\r?\n/).filter(s => /^\s*(?:export\s+)?DATABASE_URL\s*=/.test(s));
  check(rows.length === 1);
  let value = rows[0].replace(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*/, "").trim();
  if (/^(['"])[\s\S]*\1$/.test(value)) value = value.slice(1, -1);
  check(!/[\s$\x60\\'"]/.test(value));
  const u = new URL(value), host = u.hostname.replace(/^\[|\]$/g, "");
  check(["postgres:", "postgresql:"].includes(u.protocol) && !u.hash &&
    ["localhost", "127.0.0.1", "::1"].includes(host) && /^\d+$/.test(u.port));
  const port = Number(u.port);
  check(port > 0 && port <= 65535 && [...u.searchParams.keys()].every(k => k === "sslmode") &&
    u.searchParams.getAll("sslmode").length <= 1);
  const database = decodeURIComponent(u.pathname.slice(1));
  const user = u.username ? decodeURIComponent(u.username) : os.userInfo().username;
  const password = decodeURIComponent(u.password), sslmode = u.searchParams.get("sslmode") || "prefer";
  check(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/.test(database) && user && !/[\0\r\n]/.test(user + password) &&
    ["disable", "allow", "prefer", "require", "verify-ca", "verify-full"].includes(sslmode));
  const address = host === "localhost" ? (await dns.lookup(host)).address : host;
  check(["127.0.0.1", "::1"].includes(address));
  stage = "CLIENT_VERIFICATION";
  const tool = fs.realpathSync("/opt/homebrew/opt/postgresql@15/bin/psql"), ts = fs.lstatSync(tool);
  check(/^\/opt\/homebrew\/Cellar\/postgresql@15\/[^/]+\/bin\/psql$/.test(tool) &&
    ts.isFile() && !ts.isSymbolicLink() && [0, process.getuid()].includes(ts.uid) &&
    !(ts.mode & 0o022) && (ts.mode & 0o111));
  const base = { HOME: "/nonexistent", PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" };
  const options = { encoding: "utf8", timeout: 20000, killSignal: "SIGKILL", maxBuffer: 1048576, stdio: ["pipe", "pipe", "pipe"] };
  const version = spawnSync(tool, ["--version"], { ...options, env: base });
  check(!version.error && version.status === 0 && /^psql \(PostgreSQL\) 15\.18(?:\s|$)/.test(version.stdout));
  stage = "READ_ONLY_DATABASE_METADATA";
  const sql = [
    "BEGIN READ ONLY;",
    "SELECT pg_catalog.json_build_object(",
    " 'version',pg_catalog.current_setting('server_version_num'),'database',pg_catalog.current_database(),",
    " 'user',SESSION_USER::pg_catalog.text,'readOnly',pg_catalog.current_setting('transaction_read_only'),",
    " 'address',pg_catalog.host(pg_catalog.inet_server_addr()),'port',pg_catalog.inet_server_port(),",
    " 'oid',(SELECT oid::pg_catalog.text FROM pg_catalog.pg_database WHERE datname OPERATOR(pg_catalog.=) pg_catalog.current_database()),",
    " 'cluster',(SELECT system_identifier::pg_catalog.text FROM pg_catalog.pg_control_system()),",
    " 'schemas',pg_catalog.current_schemas(true),'tempSchemaOid',pg_catalog.pg_my_temp_schema()::pg_catalog.int8,",
    " 'resolvedNowOid',pg_catalog.to_regprocedure('now()')::pg_catalog.oid::pg_catalog.int8);",
    "SET LOCAL search_path=pg_catalog;",
    "WITH bound AS (",
    " SELECT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('pg-system-identifier:'||system_identifier::text,'UTF8')),'hex')",
    "   ='4103cce99f7c7d16a45a3127dcf6c15b659c2df716820c7f138275dfe615890c'",
    " AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('pg-database:'||system_identifier::text||':'||",
    "   (SELECT oid::text FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database())||':'||pg_catalog.current_database(),'UTF8')),'hex')",
    "   ='485c2077f9ff3fc26ac3e1dfbb37814eaa2d18d94fe4b7e4b0b741676fad13c8' AS ok",
    " FROM pg_catalog.pg_control_system()",
    ")",
    "SELECT CASE WHEN (SELECT ok FROM bound) THEN pg_catalog.json_build_object('bound',true,'review',(WITH relations AS (",
    " SELECT c.oid FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace",
    " WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'",
    " AND n.nspname NOT LIKE 'pg_temp_%' AND c.relkind IN ('r','p','f','v','m')",
    " AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d",
    "   WHERE d.classid='pg_catalog.pg_class'::pg_catalog.regclass AND d.objid=c.oid AND d.deptype='e')",
    "), types AS (",
    " SELECT t.oid,t.typtype FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace",
    " LEFT JOIN pg_catalog.pg_class c ON c.oid=t.typrelid",
    " WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'",
    " AND n.nspname NOT LIKE 'pg_temp_%' AND ((t.typrelid=0 AND t.typelem=0) OR c.relkind='c')",
    " AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d",
    "   WHERE d.classid='pg_catalog.pg_type'::pg_catalog.regclass AND d.objid=t.oid AND d.deptype='e')",
    "), targets AS (",
    " SELECT CASE WHEN a.attgenerated='' THEN 'DEFAULT' ELSE 'GENERATED_COLUMN' END AS kind,",
    "   'pg_catalog.pg_attrdef'::pg_catalog.regclass AS classid,d.oid",
    " FROM pg_catalog.pg_attrdef d JOIN pg_catalog.pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum",
    " WHERE d.adrelid IN (SELECT oid FROM relations)",
    " UNION ALL SELECT 'INDEX_EXPRESSION_OR_PREDICATE','pg_catalog.pg_class'::pg_catalog.regclass,i.indexrelid",
    " FROM pg_catalog.pg_index i WHERE i.indrelid IN (SELECT oid FROM relations) AND (i.indexprs IS NOT NULL OR i.indpred IS NOT NULL)",
    " UNION ALL SELECT 'CHECK_CONSTRAINT','pg_catalog.pg_constraint'::pg_catalog.regclass,c.oid",
    " FROM pg_catalog.pg_constraint c WHERE c.contype='c' AND (c.conrelid IN (SELECT oid FROM relations) OR c.contypid IN (SELECT oid FROM types))",
    " UNION ALL SELECT 'TRIGGER_WHEN','pg_catalog.pg_trigger'::pg_catalog.regclass,t.oid",
    " FROM pg_catalog.pg_trigger t WHERE NOT t.tgisinternal AND t.tgqual IS NOT NULL AND t.tgrelid IN (SELECT oid FROM relations)",
    " UNION ALL SELECT 'VIEW_OR_RULE','pg_catalog.pg_rewrite'::pg_catalog.regclass,r.oid",
    " FROM pg_catalog.pg_rewrite r WHERE r.ev_class IN (SELECT oid FROM relations)",
    " UNION ALL SELECT 'ROW_SECURITY_POLICY','pg_catalog.pg_policy'::pg_catalog.regclass,p.oid",
    " FROM pg_catalog.pg_policy p WHERE p.polrelid IN (SELECT oid FROM relations)",
    "), stats AS (",
    " SELECT t.kind,count(DISTINCT t.oid) AS objects,count(p.oid) AS routine_edges,",
    "   count(p.oid) FILTER(WHERE pn.nspname<>'pg_catalog') AS non_catalog_routine_edges,",
    "   count(o.oid) AS operator_edges,count(op.oid) FILTER(WHERE opn.nspname<>'pg_catalog') AS non_catalog_operator_edges",
    " FROM targets t LEFT JOIN pg_catalog.pg_depend d ON d.classid=t.classid AND d.objid=t.oid",
    " LEFT JOIN pg_catalog.pg_proc p ON d.refclassid='pg_catalog.pg_proc'::pg_catalog.regclass AND p.oid=d.refobjid",
    " LEFT JOIN pg_catalog.pg_namespace pn ON pn.oid=p.pronamespace",
    " LEFT JOIN pg_catalog.pg_operator o ON d.refclassid='pg_catalog.pg_operator'::pg_catalog.regclass AND o.oid=d.refobjid",
    " LEFT JOIN pg_catalog.pg_proc op ON op.oid=o.oprcode",
    " LEFT JOIN pg_catalog.pg_namespace opn ON opn.oid=op.pronamespace GROUP BY t.kind",
    "), routines AS (",
    " SELECT p.prosecdef,p.proconfig,l.lanname FROM pg_catalog.pg_proc p",
    " JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace JOIN pg_catalog.pg_language l ON l.oid=p.prolang",
    " WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%'",
    " AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d",
    "   WHERE d.classid='pg_catalog.pg_proc'::pg_catalog.regclass AND d.objid=p.oid AND d.deptype='e')",
    ")",
    "SELECT pg_catalog.json_build_object(",
    " 'extensions',COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object(",
    "   'name',e.extname,'version',e.extversion,'available',EXISTS(",
    "     SELECT 1 FROM pg_catalog.pg_available_extension_versions a WHERE a.name=e.extname AND a.version=e.extversion))",
    "   ORDER BY e.extname) FROM pg_catalog.pg_extension e),'[]'::json),",
    " 'types',COALESCE((SELECT pg_catalog.json_agg(q) FROM (",
    "   SELECT CASE typtype WHEN 'e' THEN 'ENUM' WHEN 'd' THEN 'DOMAIN' WHEN 'r' THEN 'RANGE'",
    "     WHEN 'm' THEN 'MULTIRANGE' WHEN 'c' THEN 'COMPOSITE' WHEN 'b' THEN 'BASE' ELSE 'OTHER' END AS kind,",
    "     count(*) AS count FROM types GROUP BY typtype) q),'[]'::json),",
    " 'expressions',(SELECT pg_catalog.json_agg(pg_catalog.json_build_object(",
    "   'kind',k.kind,'objects',COALESCE(s.objects,0),'routineEdges',COALESCE(s.routine_edges,0),",
    "   'nonCatalogRoutineEdges',COALESCE(s.non_catalog_routine_edges,0),",
    "   'operatorEdges',COALESCE(s.operator_edges,0),'nonCatalogOperatorEdges',COALESCE(s.non_catalog_operator_edges,0))",
    "   ORDER BY k.kind) FROM (VALUES ('DEFAULT'),('GENERATED_COLUMN'),('INDEX_EXPRESSION_OR_PREDICATE'),",
    "   ('CHECK_CONSTRAINT'),('TRIGGER_WHEN'),('VIEW_OR_RULE'),('ROW_SECURITY_POLICY')) k(kind) LEFT JOIN stats s USING(kind)),",
    " 'customRoutines',(SELECT count(*) FROM routines),'definerRoutines',(SELECT count(*) FROM routines WHERE prosecdef),",
    " 'configuredRoutines',(SELECT count(*) FROM routines WHERE proconfig IS NOT NULL),",
    " 'nonPlpgsqlRoutines',(SELECT count(*) FROM routines WHERE lanname<>'plpgsql'),",
    " 'eventTriggers',(SELECT count(*) FROM pg_catalog.pg_event_trigger),",
    " 'foreignServers',(SELECT count(*) FROM pg_catalog.pg_foreign_server),",
    " 'untrustedProceduralLanguages',(SELECT count(*) FROM pg_catalog.pg_language WHERE lanispl AND NOT lanpltrusted)",
    ") AS value)) ELSE pg_catalog.json_build_object('bound',false) END;",
    "ROLLBACK;",
  ].join("\n");
  const result = spawnSync(tool, ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"], {
    ...options, input: sql, env: {
      ...base,
      PGHOST: host, PGHOSTADDR: address, PGPORT: String(port), PGDATABASE: database, PGUSER: user, PGPASSWORD: password,
      PGPASSFILE: "/dev/null", PGSERVICEFILE: "/dev/null", PGSYSCONFDIR: "/nonexistent", PGSSLMODE: sslmode,
      PGGSSENCMODE: "disable", PGCONNECT_TIMEOUT: "5", PGAPPNAME: "gp-readonly-now-catalog",
      PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000"
    }
  });
  check(!result.error && result.status === 0);
  stage = "RESULT_AND_CONFIG_VERIFICATION";
  const rowsOut = result.stdout.trim().split(/\r?\n/); check(rowsOut.length === 2);
  const [v, m] = rowsOut.map(s => JSON.parse(s));
  check(v.database === database && v.user === user && v.readOnly === "on" && v.address === address && v.port === port &&
    String(v.version) === "150018" && /^\d{1,20}$/.test(v.cluster) && /^\d+$/.test(v.oid) &&
    original.equals(privateRead(config)));
  stage = "SOURCE_BINDING";
  const fp = (kind, x) => crypto.createHash("sha256").update(kind + ":" + x).digest("hex");
  check(fp("pg-system-identifier", v.cluster) === "4103cce99f7c7d16a45a3127dcf6c15b659c2df716820c7f138275dfe615890c" &&
    fp("pg-database", v.cluster + ":" + v.oid + ":" + database) === "485c2077f9ff3fc26ac3e1dfbb37814eaa2d18d94fe4b7e4b0b741676fad13c8" && m.bound === true);
  stage = "CATALOG_SHAPES";
  function summarize(v) {
    const check = ok => { if (!ok) throw new Error("EXECUTABLE_CATALOG_SHAPE_UNRECOGNIZED"); };
    const count = n => Number.isSafeInteger(n) && n >= 0;
    const kinds = ["DEFAULT", "GENERATED_COLUMN", "INDEX_EXPRESSION_OR_PREDICATE",
      "CHECK_CONSTRAINT", "TRIGGER_WHEN", "VIEW_OR_RULE", "ROW_SECURITY_POLICY"];
    const typeKinds = ["ENUM", "DOMAIN", "RANGE", "MULTIRANGE", "COMPOSITE", "BASE", "OTHER"];
    const counts = ["customRoutines", "definerRoutines", "configuredRoutines", "nonPlpgsqlRoutines",
      "eventTriggers", "foreignServers", "untrustedProceduralLanguages"];
    const edgeCounts = ["objects", "routineEdges", "nonCatalogRoutineEdges", "operatorEdges", "nonCatalogOperatorEdges"];
    const publicNames = ["plpgsql", "pgcrypto", "uuid-ossp", "vector", "pg_stat_statements", "pg_trgm", "citext",
      "hstore", "btree_gin", "btree_gist", "pg_cron", "postgres_fdw", "file_fdw", "dblink", "http", "plpython3u",
      "plperl", "plperlu", "plv8", "postgis", "postgis_topology", "timescaledb", "pg_partman"];
    check(v && counts.every(k => count(v[k])));
    check(["definerRoutines", "configuredRoutines", "nonPlpgsqlRoutines"].every(k => v[k] <= v.customRoutines));
    check(Array.isArray(v.extensions) && v.extensions.length <= 1000 &&
      v.extensions.every(e => e && typeof e.name === "string" && e.name.length > 0 && e.name.length <= 63 &&
        typeof e.version === "string" && e.version.length <= 127 && typeof e.available === "boolean") &&
      new Set(v.extensions.map(e => e.name)).size === v.extensions.length);
    check(Array.isArray(v.types) && v.types.length <= typeKinds.length &&
      v.types.every(t => typeKinds.includes(t.kind) && count(t.count)) &&
      new Set(v.types.map(t => t.kind)).size === v.types.length);
    check(Array.isArray(v.expressions) && v.expressions.length === kinds.length &&
      v.expressions.every(e => kinds.includes(e.kind) && edgeCounts.every(k => count(e[k])) &&
        e.nonCatalogRoutineEdges <= e.routineEdges && e.nonCatalogOperatorEdges <= e.operatorEdges) &&
      new Set(v.expressions.map(e => e.kind)).size === kinds.length);
    return {
      publicExtensions: v.extensions.filter(e => publicNames.includes(e.name)).map(e => ({
        identifier: e.name,
        numericVersion: /^\d+(?:\.\d+){0,3}$/.test(e.version) ? e.version : "OTHER_PRIVATE_VERSION",
        installedVersionListedAsAvailable: e.available,
      })),
      unknownExtensionCount: v.extensions.filter(e => !publicNames.includes(e.name)).length,
      extensionPackageProvenance: "NOT_VERIFIED_BY_CATALOG",
      nonExtensionTypeCounts: v.types.map(t => ({ kind: t.kind, count: t.count })),
      expressionDependencyCounts: v.expressions.map(e => Object.fromEntries(
        ["kind", ...edgeCounts].map(k => [k, e[k]]))),
      routineAndOtherCounts: Object.fromEntries(counts.map(k => [k, v[k]])),
      dependencyCoverage: "DIRECT_CATALOG_EDGES_ONLY_PINNED_BUILTINS_INDIRECT_AND_TYPE_EFFECTS_NOT_COMPLETE",
      applicationRecordsRead: false, storedExpressionsExecuted: false, expressionsDeparsed: false,
      privateNamesDefinitionsVersionsAndDigestsReturned: false,
      archiveToLiveIdentityComparison: "NOT_PERFORMED",
      executableSchemaReview: "INCOMPLETE_METADATA_ONLY", restoreAuthorized: false, acceptedRecovery: "NOT_VERIFIED",
    };
  }
  const review = summarize(m.review);
  console.log(JSON.stringify({
    status: "BOUND_EXECUTABLE_CATALOG_METADATA_OBSERVED", sourceFingerprintsMatch: true,
    serverVersion: "15.18", clientVersion: "15.18", transactionReadOnly: true, configBytesUnchanged: true,
    ...review, binding: "CONFIGURED_DATABASE_CATALOG_NOT_ACTIVE_API_OR_RESTORED_ARCHIVE",
    persistentSettingsChanged: false, filesWritten: false, servicesChanged: false,
    apiStartupCause: "NOT_ESTABLISHED", adminTelemetryAuthorization: "NOT_TESTED"
  }));
})().catch(() => { console.log(JSON.stringify({ status: "READ_ONLY_EXECUTABLE_CATALOG_STOPPED", stage, rawErrors: "WITHHELD", restoreAuthorized: false })); process.exitCode = 1; });
