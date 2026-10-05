"use strict";
const catalog = require("./mac-hub-recovery-catalog.cjs");
const references = require("./build-mac-hub-routine-references.cjs");
const SQL = `BEGIN READ ONLY;
SELECT pg_catalog.json_build_object(
 'version', pg_catalog.current_setting('server_version_num'),
 'database', pg_catalog.current_database(), 'user', SESSION_USER::text,
 'readOnly', pg_catalog.current_setting('transaction_read_only'),
 'address', pg_catalog.host(pg_catalog.inet_server_addr()), 'port', pg_catalog.inet_server_port(),
 'routines', COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object(
  'name', p.proname, 'language', l.lanname, 'kind', p.prokind,
  'argumentCount', p.pronargs, 'returnType', p.prorettype::bigint,
  'securityDefiner', p.prosecdef, 'hasConfig', p.proconfig IS NOT NULL,
  'hasArgumentDefaults', p.pronargdefaults > 0,
  'hasArgumentModes', p.proargmodes IS NOT NULL, 'returnsSet', p.proretset,
  'hasSupport', p.prosupport <> 0, 'hasTransforms', COALESCE(array_length(p.protrftypes, 1),0) <> 0,
  'hasSqlBody', p.prosqlbody IS NOT NULL,
  'ownerMatchesSession', p.proowner = (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = SESSION_USER)
 ) ORDER BY p.oid) FROM pg_catalog.pg_proc p
 JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
 JOIN pg_catalog.pg_language l ON l.oid = p.prolang
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
   WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')), '[]'::json));
ROLLBACK;`;
const FLAGS = ["securityDefiner","hasConfig","hasArgumentDefaults","hasArgumentModes","returnsSet",
  "hasSupport","hasTransforms","hasSqlBody","ownerMatchesSession"];
class ReviewStop extends Error {
  constructor() { super("Routine metadata review stopped"); this.code = "ROUTINE_REVIEW_METADATA_UNRECOGNIZED"; }
}
function summarize(v, refs) {
  if (!Array.isArray(v.routines) || v.routines.length > 1000 ||
      !Array.isArray(refs) || !refs.every(r => typeof r.label === "string") ||
      !v.routines.every(r => r && ["name","language","kind"].every(k => typeof r[k] === "string") &&
        Number.isSafeInteger(r.argumentCount) && r.argumentCount >= 0 &&
        Number.isSafeInteger(r.returnType) && r.returnType > 0 &&
        FLAGS.every(k => typeof r[k] === "boolean"))) throw new ReviewStop();
  return {
    customRoutineCount: v.routines.length,
    results: v.routines.map((r, i) => ({
      ordinal: i + 1,
      repositoryReferenceRecognized: refs.some(ref => ref.label === r.name),
      languageClass: ["plpgsql","sql","c","internal"].includes(r.language) ? r.language : "OTHER_PRIVATE_LANGUAGE",
      routineKind: ["f","p","a","w"].includes(r.kind) ? r.kind : "OTHER",
      argumentCount: r.argumentCount,
      returnClass: r.returnType === 2279 ? "TRIGGER" : r.returnType === 2278 ? "VOID" : "OTHER",
      metadataFlags: Object.fromEntries(FLAGS.map(k => [k, r[k]])),
      requiresPrivateReview: true,
    })),
    ordinalBinding: "QUERY_LOCAL_ORDER_ONLY_NOT_DURABLE_ROUTINE_IDENTITY",
    definitionsDefaultsConfigValuesAndACLs: "NOT_SELECTED",
    namesSchemasOwnersAndNativeDigests: "NOT_EMITTED",
    routineExecution: "NOT_RUN",
    restoreApproval: "NOT_GRANTED_BY_METADATA_REVIEW",
  };
}
async function run(deps = {}) {
  const refs = deps.references || references.buildReferences();
  return { status: "LOCAL_ROUTINE_PRIVATE_REVIEW_METADATA_OBSERVED",
    ...await catalog.readMetadata(SQL, v => summarize(v, refs), deps) };
}
function reportFailure(error) {
  if (!(error instanceof ReviewStop)) return catalog.reportFailure(error);
  console.error(JSON.stringify({ status: "STOP", reason: error.code,
    rawErrorsAndCredentials: "NOT_EMITTED", backupsRestoresWrites: "NOT_RUN", productionReady: false }, null, 2));
  process.exitCode = 1;
}
module.exports = { SQL, summarize, run, reportFailure };