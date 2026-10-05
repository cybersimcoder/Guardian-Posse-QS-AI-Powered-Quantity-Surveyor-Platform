"use strict";
const crypto = require("node:crypto");
const catalog = require("./mac-hub-recovery-catalog.cjs");
const SQL = `BEGIN READ ONLY;
SELECT pg_catalog.json_build_object(
 'version', pg_catalog.current_setting('server_version_num'),
 'database', pg_catalog.current_database(), 'user', SESSION_USER::text,
 'readOnly', pg_catalog.current_setting('transaction_read_only'),
 'address', pg_catalog.host(pg_catalog.inet_server_addr()), 'port', pg_catalog.inet_server_port(),
 'routines', COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object(
  'name', p.proname, 'schema', n.nspname, 'language', l.lanname, 'body', p.prosrc,
  'kind', p.prokind, 'argumentNames', p.proargnames, 'argumentTypes', p.proargtypes::text,
  'returnType', p.prorettype::bigint, 'argumentDefaultsCount', p.pronargdefaults,
  'hasArgumentModes', p.proargmodes IS NOT NULL, 'hasVariadic', p.provariadic <> 0,
  'securityDefiner', p.prosecdef, 'strict', p.proisstrict, 'leakproof', p.proleakproof,
  'returnsSet', p.proretset, 'volatility', p.provolatile, 'parallel', p.proparallel,
  'hasConfig', p.proconfig IS NOT NULL, 'hasSupport', p.prosupport <> 0,
  'hasTransforms', COALESCE(array_length(p.protrftypes, 1), 0) <> 0,
  'hasSqlBody', p.prosqlbody IS NOT NULL, 'cost', p.procost, 'rows', p.prorows,
  'ownerMatchesSession', p.proowner = (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = SESSION_USER)
 ) ORDER BY p.oid) FROM pg_catalog.pg_proc p
 JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
 JOIN pg_catalog.pg_language l ON l.oid = p.prolang
 WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%'
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
  WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')), '[]'::json));
ROLLBACK;`;
class RoutineStop extends Error {
  constructor() { super("Routine comparison stopped"); this.code = "ROUTINE_METADATA_UNRECOGNIZED"; }
}
const stop = () => { throw new RoutineStop(); };
const BOOLEAN_FIELDS = ["hasArgumentModes", "hasVariadic", "securityDefiner", "strict",
  "leakproof", "returnsSet", "hasConfig", "hasSupport", "hasTransforms", "hasSqlBody", "ownerMatchesSession"];
const normalize = text => text.trim();
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function compare(v, refs) {
  if (!Array.isArray(refs) || !refs.length ||
      new Set(refs.map(r => r.label)).size !== refs.length ||
      !refs.every(r => /^[a-z_]+$/.test(r.label) && r.schema === "public" && r.language === "plpgsql" &&
        r.kind === "f" && /^[0-9a-f]{64}$/.test(r.bodyDigest) &&
        Array.isArray(r.argumentNames) && Array.isArray(r.argumentTypes) &&
        r.argumentNames.length === r.argumentTypes.length && [2278, 2279].includes(r.returnType)))
    stop();
  if (!Array.isArray(v.routines) || v.routines.length > 1000 ||
      !v.routines.every(r => r && ["name", "schema", "language", "body", "kind",
        "argumentTypes", "volatility", "parallel"].every(k => typeof r[k] === "string") &&
        BOOLEAN_FIELDS.every(k => typeof r[k] === "boolean") &&
        (r.argumentNames === null || Array.isArray(r.argumentNames) &&
          r.argumentNames.every(n => typeof n === "string")) &&
        Number.isSafeInteger(r.returnType) && Number.isSafeInteger(r.argumentDefaultsCount) &&
        r.argumentDefaultsCount >= 0 && Number.isFinite(r.cost) && Number.isFinite(r.rows)))
    stop();
  const results = v.routines.map((r, i) => {
    const ref = refs.find(f => f.label === r.name);
    if (!ref) return { ordinal: i + 1, repositoryReferenceRecognized: false,
      requiresPrivateReview: true };
    const bodyMatches = crypto.createHash("sha256").update(normalize(r.body)).digest("hex") === ref.bodyDigest;
    const checks = {
      schemaAndLanguageMatch: r.schema === ref.schema && r.language === ref.language,
      signatureMatches: r.kind === ref.kind && r.argumentTypes === ref.argumentTypes.join(" ") &&
        equal(r.argumentNames || [], ref.argumentNames) && r.returnType === ref.returnType &&
        r.argumentDefaultsCount === 0 && !r.hasArgumentModes && !r.hasVariadic && !r.returnsSet,
      bodyMatchesRepositoryReference: bodyMatches,
      executionAttributesMatch: !r.securityDefiner && !r.strict && !r.leakproof && !r.hasConfig &&
        !r.hasSupport && !r.hasTransforms && !r.hasSqlBody && r.volatility === "v" &&
        r.parallel === "u" && r.cost === 100 && r.rows === 0,
      ownerMatchesAuthenticatedSession: r.ownerMatchesSession
    };
    return { ordinal: i + 1, repositoryReferenceRecognized: true, publicReferenceLabel: ref.label,
      checks, requiresPrivateReview: Object.values(checks).some(x => !x) };
  });
  return { customRoutineCount: results.length, results,
    allObservedRoutinesMatchReferenceAndMetadata: results.length > 0 &&
      results.every(r => !r.requiresPrivateReview) };
}
async function run(deps = {}) {
  const refs = deps.references || require("./build-mac-hub-routine-references.cjs").buildReferences();
  return { status: "LOCAL_ROUTINE_REFERENCE_COMPARISON_OBSERVED",
    ...await catalog.readMetadata(SQL, v => compare(v, refs), deps),
    referenceBasis: "CURRENT_WORKSPACE_SQL_SNAPSHOT_NOT_INSTALLED_RELEASE_ATTESTATION",
    definitionNormalization: "OUTER_WHITESPACE_ONLY_INTERNAL_BYTES_PRESERVED",
    definitions: "READ_IN_LOCAL_PROCESS_MEMORY_NOT_PRINTED_OR_SAVED",
    routineExecution: "NOT_RUN", nativeBodyDigestsAndPrivateIdentifiers: "NOT_EMITTED",
    defaultExpressionsAndOwnerNames: "NOT_SELECTED",
    routineACLsAndAmbientSearchPath: "NOT_REVIEWED",
    triggerBindingsAndReferencedObjectBehavior: "NOT_REVIEWED",
    restoreApproval: "NOT_GRANTED_BY_REFERENCE_COMPARISON" };
}
function reportFailure(error) {
  if (!(error instanceof RoutineStop)) return catalog.reportFailure(error);
  console.error(JSON.stringify({ status: "STOP", reason: error.code,
    rawErrorsAndCredentials: "NOT_EMITTED", backupsRestoresWrites: "NOT_RUN",
    productionReady: false }, null, 2));
  process.exitCode = 1;
}
if (require.main === module || process.argv.length === 1)
  run().then(v => console.log(JSON.stringify(v, null, 2))).catch(reportFailure);
module.exports = { run, compare, SQL, reportFailure };