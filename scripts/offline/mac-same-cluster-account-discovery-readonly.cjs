"use strict";
const custody = require("./mac-api-account-custody-readonly.cjs");
const MAX_DATABASES = 12;
function stop(code) { throw Object.assign(new Error(code), { code }); }
function validateApprovalBinding(binding) {
  if (!binding || !/^[a-f0-9]{64}$/.test(binding.expectedClusterFingerprint) ||
      !/^[a-f0-9]{64}$/.test(binding.expectedBoundDatabaseFingerprint))
    stop("DISCOVERY_APPROVAL_BINDING_REQUIRED");
  return {
    expectedClusterFingerprint: binding.expectedClusterFingerprint,
    expectedBoundDatabaseFingerprint: binding.expectedBoundDatabaseFingerprint
  };
}
function databaseFingerprint(cluster, oid, database) {
  return custody.fingerprint("pg-database", `${cluster}:${oid}:${database}`);
}
function catalogSql(boundOid) {
  if (!/^\d+$/.test(boundOid)) stop("CLUSTER_DATABASE_CATALOG_UNVERIFIED");
  return `SELECT pg_catalog.json_build_object('otherDatabases',
    COALESCE((SELECT pg_catalog.json_agg(x) FROM (
      SELECT oid::text AS oid, datname AS database, datallowconn AS connectable
      FROM pg_catalog.pg_database WHERE NOT datistemplate
        AND oid <> ${boundOid}::pg_catalog.oid
      ORDER BY oid LIMIT ${MAX_DATABASES + 1}
    ) x), '[]'::pg_catalog.json));`;
}
function guardedSql(cluster, sql) {
  if (typeof cluster !== "string" || !/^-?\d{1,21}$/.test(cluster))
    stop("APPROVED_CLUSTER_FINGERPRINT_MISMATCH");
  // Check the cluster identity inside EACH new psql session, before its table
  // metadata/count query. A replaced socket cannot widen inspection silently.
  return `SELECT (SELECT system_identifier::text = '${cluster}'
    FROM pg_catalog.pg_control_system()) AS same_cluster
\\gset
\\if :same_cluster
${sql}
\\else
SELECT pg_catalog.json_build_object('guard', 'CLUSTER_SESSION_MISMATCH');
\\endif`;
}
async function discover(context, approval) {
  if (custody.fingerprint("pg-system-identifier", context.cluster) !== approval.expectedClusterFingerprint)
    stop("APPROVED_CLUSTER_FINGERPRINT_MISMATCH");
  if (databaseFingerprint(context.cluster, context.databaseOid, context.database) !==
      approval.expectedBoundDatabaseFingerprint)
    stop("APPROVED_API_DATABASE_FINGERPRINT_MISMATCH");
  const read = (database, sql) => {
    const result = context.read(database, guardedSql(context.cluster, sql));
    if (result.guard) stop("DISCOVERY_CLUSTER_SESSION_MISMATCH");
    return result;
  };
  const catalog = read("postgres", catalogSql(context.databaseOid));
  const rows = catalog.otherDatabases;
  if (!Array.isArray(rows) || rows.some(r => !r || typeof r.database !== "string" ||
      !/^\d+$/.test(r.oid) || typeof r.connectable !== "boolean") ||
      new Set(rows.map(r => r.oid)).size !== rows.length ||
      rows.some(r => r.oid === context.databaseOid || r.database === context.database))
    stop("CLUSTER_DATABASE_CATALOG_UNVERIFIED");
  if (rows.length > MAX_DATABASES) stop("CLUSTER_DATABASE_COUNT_EXCEEDS_BOUND");
  const results = [];
  for (const row of rows) {
    const item = { databaseFingerprint: databaseFingerprint(context.cluster, row.oid, row.database),
      accountTablePresent: null, accountCount: null, countStatus: "DATABASE_NOT_CONNECTABLE" };
    if (!row.connectable) { results.push(item); continue; }
    // Never interpret a catalog name as a libpq connection string.
    if (!/^[A-Za-z0-9_.-]{1,63}$/.test(row.database)) {
      item.countStatus = "DATABASE_NAME_REQUIRES_PRIVATE_REVIEW"; results.push(item); continue;
    }
    const metadata = read(row.database, custody.TABLE_SQL);
    if (metadata.database !== row.database || metadata.databaseOid !== row.oid ||
        !Array.isArray(metadata.tables))
      stop("DISCOVERY_DATABASE_IDENTITY_CHANGED");
    item.accountTablePresent = metadata.tables.length > 0;
    if (!metadata.tables.length) {
      item.countStatus = "ACCOUNT_TABLE_NOT_PRESENT"; results.push(item); continue;
    }
    if (metadata.tables.length > 1) {
      item.countStatus = "ACCOUNT_TABLE_AMBIGUOUS"; results.push(item); continue;
    }
    let sql;
    try { sql = custody.countSql(metadata.tables[0]); }
    catch (error) {
      if (error.code !== "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW") throw error;
      item.countStatus = "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW"; results.push(item); continue;
    }
    const counted = read(row.database, sql);
    if (counted.safe !== true || typeof counted.accountCount !== "string" ||
        !/^\d+$/.test(counted.accountCount) || !Number.isSafeInteger(Number(counted.accountCount)))
      stop("DISCOVERY_COUNT_UNVERIFIED");
    item.accountCount = Number(counted.accountCount);
    item.countStatus = "AGGREGATE_ACCOUNT_COUNT_OBSERVED"; results.push(item);
  }
  return results;
}
async function collect({ approvalBinding, ...deps } = {}) {
  const approval = validateApprovalBinding(approvalBinding);
  const result = await custody.collect({ ...deps,
    afterBoundObservation: context => discover(context, approval) });
  const additional = result.additionalDatabases || [];
  const incomplete = additional.some(r => !["ACCOUNT_TABLE_NOT_PRESENT",
    "AGGREGATE_ACCOUNT_COUNT_OBSERVED"].includes(r.countStatus));
  return { ...result, schema: "gp.mac-api.same-cluster-account-discovery.v1",
    status: incomplete ? "SAME_CLUSTER_ACCOUNT_METADATA_PARTIAL" : "SAME_CLUSTER_ACCOUNT_METADATA_OBSERVED",
    scope: "SAME_APPROVED_CLUSTER_NON_TEMPLATE_DATABASES_ONLY",
    apiConnectionBinding: "OBSERVED_AND_RECHECKED_AT_PREFLIGHT_METADATA_ONLY",
    coverage: incomplete ? "SOME_DATABASES_REQUIRE_PRIVATE_REVIEW" : "ALL_OTHER_NON_TEMPLATE_DATABASES_OBSERVED",
    otherDatabaseLimit: MAX_DATABASES,
    otherDatabasesWithNonzeroCounts: additional.filter(r => r.accountCount > 0).length,
    historicalAccountStore: "NOT_VERIFIED" };
}
function failure(error) {
  return { ...custody.failure(error), schema: "gp.mac-api.same-cluster-account-discovery.v1",
    scope: "SAME_APPROVED_CLUSTER_NON_TEMPLATE_DATABASES_ONLY",
    coverage: "NOT_VERIFIED", historicalAccountStore: "NOT_VERIFIED" };
}
module.exports = { collect, failure, discover, validateApprovalBinding, databaseFingerprint, guardedSql, catalogSql, MAX_DATABASES };
