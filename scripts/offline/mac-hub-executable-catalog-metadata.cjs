"use strict";

// Read catalog rows only. In particular, do not deparse expressions: rendering
// constants of user-defined types can call their output routines.
// Run after narrowing the diagnostic session's search_path to pg_catalog.
const SQL_SELECT = `WITH relations AS (
 SELECT c.oid FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
 AND n.nspname NOT LIKE 'pg_temp_%' AND c.relkind IN ('r','p','f','v','m')
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
   WHERE d.classid='pg_catalog.pg_class'::pg_catalog.regclass AND d.objid=c.oid AND d.deptype='e')
), types AS (
 SELECT t.oid,t.typtype FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace
 LEFT JOIN pg_catalog.pg_class c ON c.oid=t.typrelid
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
 AND n.nspname NOT LIKE 'pg_temp_%' AND ((t.typrelid=0 AND t.typelem=0) OR c.relkind='c')
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
   WHERE d.classid='pg_catalog.pg_type'::pg_catalog.regclass AND d.objid=t.oid AND d.deptype='e')
), targets AS (
 SELECT CASE WHEN a.attgenerated='' THEN 'DEFAULT' ELSE 'GENERATED_COLUMN' END AS kind,
   'pg_catalog.pg_attrdef'::pg_catalog.regclass AS classid,d.oid
 FROM pg_catalog.pg_attrdef d JOIN pg_catalog.pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum
 WHERE d.adrelid IN (SELECT oid FROM relations)
 UNION ALL SELECT 'INDEX_EXPRESSION_OR_PREDICATE','pg_catalog.pg_class'::pg_catalog.regclass,i.indexrelid
 FROM pg_catalog.pg_index i WHERE i.indrelid IN (SELECT oid FROM relations) AND (i.indexprs IS NOT NULL OR i.indpred IS NOT NULL)
 UNION ALL SELECT 'CHECK_CONSTRAINT','pg_catalog.pg_constraint'::pg_catalog.regclass,c.oid
 FROM pg_catalog.pg_constraint c WHERE c.contype='c' AND (c.conrelid IN (SELECT oid FROM relations) OR c.contypid IN (SELECT oid FROM types))
 UNION ALL SELECT 'TRIGGER_WHEN','pg_catalog.pg_trigger'::pg_catalog.regclass,t.oid
 FROM pg_catalog.pg_trigger t WHERE NOT t.tgisinternal AND t.tgqual IS NOT NULL AND t.tgrelid IN (SELECT oid FROM relations)
 UNION ALL SELECT 'VIEW_OR_RULE','pg_catalog.pg_rewrite'::pg_catalog.regclass,r.oid
 FROM pg_catalog.pg_rewrite r WHERE r.ev_class IN (SELECT oid FROM relations)
 UNION ALL SELECT 'ROW_SECURITY_POLICY','pg_catalog.pg_policy'::pg_catalog.regclass,p.oid
 FROM pg_catalog.pg_policy p WHERE p.polrelid IN (SELECT oid FROM relations)
), stats AS (
 SELECT t.kind,count(DISTINCT t.oid) AS objects,count(p.oid) AS routine_edges,
   count(p.oid) FILTER(WHERE pn.nspname<>'pg_catalog') AS non_catalog_routine_edges,
   count(o.oid) AS operator_edges,count(op.oid) FILTER(WHERE opn.nspname<>'pg_catalog') AS non_catalog_operator_edges
 FROM targets t LEFT JOIN pg_catalog.pg_depend d ON d.classid=t.classid AND d.objid=t.oid
 LEFT JOIN pg_catalog.pg_proc p ON d.refclassid='pg_catalog.pg_proc'::pg_catalog.regclass AND p.oid=d.refobjid
 LEFT JOIN pg_catalog.pg_namespace pn ON pn.oid=p.pronamespace
 LEFT JOIN pg_catalog.pg_operator o ON d.refclassid='pg_catalog.pg_operator'::pg_catalog.regclass AND o.oid=d.refobjid
 LEFT JOIN pg_catalog.pg_proc op ON op.oid=o.oprcode
 LEFT JOIN pg_catalog.pg_namespace opn ON opn.oid=op.pronamespace GROUP BY t.kind
), routines AS (
 SELECT p.prosecdef,p.proconfig,l.lanname FROM pg_catalog.pg_proc p
 JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace JOIN pg_catalog.pg_language l ON l.oid=p.prolang
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%'
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_depend d
   WHERE d.classid='pg_catalog.pg_proc'::pg_catalog.regclass AND d.objid=p.oid AND d.deptype='e')
)
SELECT pg_catalog.json_build_object(
 'extensions',COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object(
   'name',e.extname,'version',e.extversion,'available',EXISTS(
     SELECT 1 FROM pg_catalog.pg_available_extension_versions a WHERE a.name=e.extname AND a.version=e.extversion))
   ORDER BY e.extname) FROM pg_catalog.pg_extension e),'[]'::json),
 'types',COALESCE((SELECT pg_catalog.json_agg(q) FROM (
   SELECT CASE typtype WHEN 'e' THEN 'ENUM' WHEN 'd' THEN 'DOMAIN' WHEN 'r' THEN 'RANGE'
     WHEN 'm' THEN 'MULTIRANGE' WHEN 'c' THEN 'COMPOSITE' WHEN 'b' THEN 'BASE' ELSE 'OTHER' END AS kind,
     count(*) AS count FROM types GROUP BY typtype) q),'[]'::json),
 'expressions',(SELECT pg_catalog.json_agg(pg_catalog.json_build_object(
   'kind',k.kind,'objects',COALESCE(s.objects,0),'routineEdges',COALESCE(s.routine_edges,0),
   'nonCatalogRoutineEdges',COALESCE(s.non_catalog_routine_edges,0),
   'operatorEdges',COALESCE(s.operator_edges,0),'nonCatalogOperatorEdges',COALESCE(s.non_catalog_operator_edges,0))
   ORDER BY k.kind) FROM (VALUES ('DEFAULT'),('GENERATED_COLUMN'),('INDEX_EXPRESSION_OR_PREDICATE'),
   ('CHECK_CONSTRAINT'),('TRIGGER_WHEN'),('VIEW_OR_RULE'),('ROW_SECURITY_POLICY')) k(kind) LEFT JOIN stats s USING(kind)),
 'customRoutines',(SELECT count(*) FROM routines),'definerRoutines',(SELECT count(*) FROM routines WHERE prosecdef),
 'configuredRoutines',(SELECT count(*) FROM routines WHERE proconfig IS NOT NULL),
 'nonPlpgsqlRoutines',(SELECT count(*) FROM routines WHERE lanname<>'plpgsql'),
 'eventTriggers',(SELECT count(*) FROM pg_catalog.pg_event_trigger),
 'foreignServers',(SELECT count(*) FROM pg_catalog.pg_foreign_server),
 'untrustedProceduralLanguages',(SELECT count(*) FROM pg_catalog.pg_language WHERE lanispl AND NOT lanpltrusted)
) AS value`;

function summarize(v) {
  const check = ok => { if (!ok) throw new Error("EXECUTABLE_CATALOG_SHAPE_UNRECOGNIZED"); };
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const kinds = ["DEFAULT","GENERATED_COLUMN","INDEX_EXPRESSION_OR_PREDICATE",
    "CHECK_CONSTRAINT","TRIGGER_WHEN","VIEW_OR_RULE","ROW_SECURITY_POLICY"];
  const typeKinds = ["ENUM","DOMAIN","RANGE","MULTIRANGE","COMPOSITE","BASE","OTHER"];
  const counts = ["customRoutines","definerRoutines","configuredRoutines","nonPlpgsqlRoutines",
    "eventTriggers","foreignServers","untrustedProceduralLanguages"];
  const edgeCounts = ["objects","routineEdges","nonCatalogRoutineEdges","operatorEdges","nonCatalogOperatorEdges"];
  const publicNames = ["plpgsql","pgcrypto","uuid-ossp","vector","pg_stat_statements","pg_trgm","citext",
    "hstore","btree_gin","btree_gist","pg_cron","postgres_fdw","file_fdw","dblink","http","plpython3u",
    "plperl","plperlu","plv8","postgis","postgis_topology","timescaledb","pg_partman"];
  check(v && counts.every(k => count(v[k])));
  check(["definerRoutines","configuredRoutines","nonPlpgsqlRoutines"].every(k => v[k] <= v.customRoutines));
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
      ["kind",...edgeCounts].map(k => [k,e[k]]))),
    routineAndOtherCounts: Object.fromEntries(counts.map(k => [k,v[k]])),
    dependencyCoverage: "DIRECT_CATALOG_EDGES_ONLY_PINNED_BUILTINS_INDIRECT_AND_TYPE_EFFECTS_NOT_COMPLETE",
    applicationRecordsRead: false, storedExpressionsExecuted: false, expressionsDeparsed: false,
    privateNamesDefinitionsVersionsAndDigestsReturned: false,
    archiveToLiveIdentityComparison: "NOT_PERFORMED",
    executableSchemaReview: "INCOMPLETE_METADATA_ONLY", restoreAuthorized: false, acceptedRecovery: "NOT_VERIFIED",
  };
}

module.exports = { SQL_SELECT, summarize };
