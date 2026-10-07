"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const dns = require("node:dns/promises");
const custody = require("./mac-api-account-custody-readonly.cjs");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const MAX_BYTES = 131072;
function stop(code) { throw Object.assign(new Error(code), { code }); }
function parseTarget(text) {
  if (/^\s*(?:export\s+)?PG[A-Z_]*\s*=/m.test(text)) stop("CONFIGURED_PG_OVERRIDES_REQUIRE_REVIEW");
  const rows = text.split(/\r?\n/).filter(s => /^\s*(?:export\s+)?DATABASE_URL\s*=/.test(s));
  if (rows.length !== 1) stop("CONFIGURED_TARGET_MISSING_OR_DUPLICATED");
  let literal = rows[0].replace(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*/, "").trim();
  if (/^(['"])[\s\S]*\1$/.test(literal)) literal = literal.slice(1, -1);
  if (/[\s$`\\'"]/.test(literal)) stop("CONFIGURED_TARGET_REQUIRES_LITERAL_REVIEW");
  let url;
  try { url = new URL(literal); } catch { stop("CONFIGURED_TARGET_REQUIRES_LITERAL_REVIEW"); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || url.hash ||
      [...url.searchParams.keys()].some(k => k !== "sslmode") ||
      url.searchParams.getAll("sslmode").length > 1)
    stop("CONFIGURED_TARGET_OPTIONS_REQUIRE_REVIEW");
  const port = Number(url.port);
  if (!url.port || !Number.isInteger(port) || port < 1 || port > 65535)
    stop("CONFIGURED_TARGET_EXPLICIT_PORT_REQUIRED");
  let database;
  try { database = decodeURIComponent(url.pathname.slice(1)); }
  catch { stop("CONFIGURED_TARGET_REQUIRES_LITERAL_REVIEW"); }
  if (!database || /[\0\r\n]/.test(database) || Buffer.byteLength(database, "utf8") > 63)
    stop("CONFIGURED_TARGET_REQUIRES_LITERAL_REVIEW");
  // Do not extract, return, log or use the URL's username or password.
  return { host: url.hostname.replace(/^\[|\]$/g, ""), port, database };
}
function sameFile(a, b) {
  return a.dev === b.dev && a.ino === b.ino && a.uid === b.uid && a.mode === b.mode &&
    a.nlink === b.nlink && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
}
function privateFile(st, uid) {
  return st.isFile() && st.uid === uid && !(st.mode & 0o077) && st.nlink === 1 &&
    st.size > 0 && st.size <= MAX_BYTES;
}
function readBytes(io, fd, length, state) {
  const bytes = Buffer.alloc(length);
  try {
    let offset = 0;
    state.configReadAttempted = true;
    while (offset < length) {
      const n = io.readSync(fd, bytes, offset, Math.min(16384, length - offset), offset);
      if (!Number.isInteger(n) || n <= 0) stop("PROTECTED_CONFIG_CHANGED_DURING_READ");
      state.configRead = true; offset += n;
    }
    return bytes;
  } catch (error) { bytes.fill(0); throw error; }
}
function readProtectedConfiguration({ io = fs, uid, home, state }, inspect) {
  const root = path.join(io.realpathSync(home), "GuardianPosseHub");
  const rootBefore = io.lstatSync(root);
  if (!rootBefore.isDirectory() || rootBefore.isSymbolicLink() ||
      rootBefore.uid !== uid || (rootBefore.mode & 0o022))
    stop("PROTECTED_HUB_ROOT_METADATA_UNSAFE");
  const file = path.join(root, ".env.offline"), before = io.lstatSync(file);
  if (!privateFile(before, uid) || before.isSymbolicLink()) stop("PROTECTED_CONFIG_METADATA_UNSAFE");
  let fd, bytes, second;
  try {
    fd = io.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const opened = io.fstatSync(fd);
    if (!privateFile(opened, uid) || !sameFile(before, opened)) stop("PROTECTED_CONFIG_CHANGED_DURING_READ");
    bytes = readBytes(io, fd, opened.size, state);
    const target = inspect(bytes.toString("utf8"));
    second = readBytes(io, fd, opened.size, state);
    const after = io.fstatSync(fd), pathname = io.lstatSync(file), rootAfter = io.lstatSync(root);
    if (!bytes.equals(second) || !sameFile(opened, after) || !sameFile(opened, pathname) ||
        pathname.isSymbolicLink() || !rootAfter.isDirectory() || rootAfter.isSymbolicLink() ||
        rootBefore.dev !== rootAfter.dev || rootBefore.ino !== rootAfter.ino ||
        rootAfter.uid !== uid || (rootAfter.mode & 0o022))
      stop("PROTECTED_CONFIG_CHANGED_DURING_READ");
    return target;
  } finally {
    bytes?.fill(0); second?.fill(0);
    if (fd !== undefined) io.closeSync(fd);
  }
}
function readProtectedTarget(options) {
  return readProtectedConfiguration(options, parseTarget);
}
const CATALOG_SQL = `SELECT pg_catalog.json_build_object('databases',
  COALESCE((SELECT pg_catalog.json_agg(x) FROM (
    SELECT oid::text AS oid, datname AS database
    FROM pg_catalog.pg_database WHERE NOT datistemplate ORDER BY oid LIMIT 14
  ) x), '[]'::pg_catalog.json));`;
async function compare(context, approval, options) {
  if (custody.fingerprint("pg-system-identifier", context.cluster) !== approval.expectedClusterFingerprint)
    stop("APPROVED_CLUSTER_FINGERPRINT_MISMATCH");
  if (shared.databaseFingerprint(context.cluster, context.databaseOid, context.database) !==
      approval.expectedBoundDatabaseFingerprint)
    stop("APPROVED_API_DATABASE_FINGERPRINT_MISMATCH");
  const target = readProtectedTarget(options);
  const local = address => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address);
  let endpointMatches = target.port === 5432 && local(target.host);
  if (target.port === 5432 && target.host === "localhost") {
    const resolved = await (options.lookup || dns.lookup)("localhost", { all: true });
    endpointMatches = Array.isArray(resolved) && resolved.length > 0 && resolved.every(r => local(r.address));
  }
  const output = { protectedConfigBytesUnchanged: true,
    configuredEndpointMatchesObserved: endpointMatches,
    configuredDatabaseFoundInPinnedCluster: null, configuredDatabaseFingerprint: null,
    configuredDatabaseMatchesApiDatabase: null,
    targetComparison: "CONFIGURED_ENDPOINT_DIFFERS_NOT_QUERIED",
    differentConfiguredEndpointQueried: false, connectionsDerivedFromConfiguration: false };
  // Never resolve remote configured hosts or connect to ANY configured target.
  if (!endpointMatches) return output;
  const catalog = context.read("postgres", shared.guardedSql(context.cluster, CATALOG_SQL));
  if (catalog.guard) stop("DISCOVERY_CLUSTER_SESSION_MISMATCH");
  if (!Array.isArray(catalog.databases) || catalog.databases.some(r =>
    !r || typeof r.database !== "string" || !/^\d+$/.test(r.oid)) ||
    new Set(catalog.databases.map(r => r.oid)).size !== catalog.databases.length)
    stop("CONFIG_COMPARISON_CATALOG_UNVERIFIED");
  if (catalog.databases.length > 13) stop("CONFIG_COMPARISON_CATALOG_EXCEEDS_BOUND");
  const matches = catalog.databases.filter(r => r.database === target.database);
  if (matches.length > 1) stop("CONFIG_COMPARISON_CATALOG_UNVERIFIED");
  output.configuredDatabaseFoundInPinnedCluster = matches.length === 1;
  output.configuredDatabaseMatchesApiDatabase = matches.length === 1 &&
    matches[0].oid === context.databaseOid && target.database === context.database;
  output.configuredDatabaseFingerprint = matches.length === 1
    ? shared.databaseFingerprint(context.cluster, matches[0].oid, target.database) : null;
  output.targetComparison = output.configuredDatabaseMatchesApiDatabase
    ? "CONFIGURED_TARGET_MATCHES_API_DATABASE" : matches.length
      ? "CONFIGURED_OTHER_DATABASE_ON_PINNED_CLUSTER" : "CONFIGURED_DATABASE_NOT_FOUND_ON_PINNED_CLUSTER";
  return output;
}
async function collect({ approvalBinding, ...deps } = {}) {
  const state = { configRead: false, configReadAttempted: false };
  try {
    const approval = shared.validateApprovalBinding(approvalBinding);
    if ((deps.platform ?? process.platform) !== "darwin" ||
        !Number.isInteger(deps.uid ?? process.getuid?.()) || (deps.uid ?? process.getuid?.()) <= 0)
      stop("NATIVE_MAC_NONROOT_REQUIRED");
    const accountHome = deps.home ?? os.userInfo().homedir;
    if (!deps.home && path.resolve(os.homedir()) !== path.resolve(accountHome))
      stop("PROTECTED_HUB_HOME_IDENTITY_MISMATCH");
    const base = await custody.collect({ ...deps, afterBoundObservation: context =>
      compare(context, approval, { io: deps.fs || fs, uid: deps.uid ?? process.getuid?.(),
        home: accountHome, state, lookup: deps.lookup }) });
    const { additionalDatabases: comparison, ...rest } = base;
    return { ...rest, ...comparison, schema: "gp.mac-api.protected-hub-config-target-comparison.v1",
      status: "PROTECTED_HUB_CONFIG_TARGET_COMPARED",
      apiConnectionBinding: "OBSERVED_AND_RECHECKED_AT_PREFLIGHT_METADATA_ONLY",
      credentialFilesRead: state.configRead, credentialFileReadAttempted: state.configReadAttempted,
      credentialValuesReturned: false, configuredCredentialsUsed: false,
      configFilesWritten: false, historicalAccountStore: "NOT_VERIFIED" };
  } catch (error) {
    error.configRead = state.configRead; error.configReadAttempted = state.configReadAttempted; throw error;
  }
}
function failure(error) {
  const known = new Set(["CONFIGURED_PG_OVERRIDES_REQUIRE_REVIEW", "CONFIGURED_TARGET_MISSING_OR_DUPLICATED",
    "CONFIGURED_TARGET_REQUIRES_LITERAL_REVIEW", "CONFIGURED_TARGET_OPTIONS_REQUIRE_REVIEW",
    "CONFIGURED_TARGET_EXPLICIT_PORT_REQUIRED", "PROTECTED_CONFIG_CHANGED_DURING_READ",
    "PROTECTED_HUB_ROOT_METADATA_UNSAFE", "PROTECTED_CONFIG_METADATA_UNSAFE",
    "CONFIG_COMPARISON_CATALOG_UNVERIFIED", "CONFIG_COMPARISON_CATALOG_EXCEEDS_BOUND",
    "PROTECTED_HUB_HOME_IDENTITY_MISMATCH"]);
  return { ...custody.failure(error), schema: "gp.mac-api.protected-hub-config-target-comparison.v1",
    reason: known.has(error?.code) ? error.code : custody.failure(error).reason,
    credentialFilesRead: error?.configRead === true, credentialFileReadAttempted: error?.configReadAttempted === true,
    credentialValuesReturned: false, configuredCredentialsUsed: false, configFilesWritten: false,
    historicalAccountStore: "NOT_VERIFIED" };
}
module.exports = { parseTarget, readProtectedTarget, readProtectedConfiguration, compare, collect, failure, CATALOG_SQL };
