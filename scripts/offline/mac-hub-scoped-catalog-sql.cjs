"use strict";
const crypto=require("node:crypto");
const SPELLINGS=["set_config","now","gen_random_uuid","md5","length","trim","timezone","nextval","to_tsvector","lower","substr","random"];
const IDENTITY_SQL=`BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY;
SELECT pg_catalog.json_build_object(
 'phase','identity','version',pg_catalog.current_setting('server_version_num'),
 'database',pg_catalog.current_database(),'user',SESSION_USER::pg_catalog.text,
 'currentUser',CURRENT_USER::pg_catalog.text,'readOnly',pg_catalog.current_setting('transaction_read_only'),
 'isolation',pg_catalog.current_setting('transaction_isolation'),
 'address',pg_catalog.host(pg_catalog.inet_server_addr()),'port',pg_catalog.inet_server_port(),
 'databaseOid',(SELECT oid::pg_catalog.text FROM pg_catalog.pg_database
   WHERE datname OPERATOR(pg_catalog.=) pg_catalog.current_database()),
 'cluster',(SELECT system_identifier::pg_catalog.text FROM pg_catalog.pg_control_system()),
 'originalSchemas',pg_catalog.current_schemas(true));\n`;
// Only __LOCAL_BINDING_HEX__ is replaced, with lowercase hex of private JSON.
// No archived SQL, identifier interpolation or credential enters this template.
const CATALOG_TEMPLATE=`SET LOCAL search_path=pg_catalog;
WITH RECURSIVE input AS (
 SELECT pg_catalog.convert_from(pg_catalog.decode('__LOCAL_BINDING_HEX__','hex'),'UTF8')::pg_catalog.jsonb AS data
), wanted AS (
 SELECT x.* FROM input,pg_catalog.jsonb_to_recordset(data->'targets')
 AS x(ordinal pg_catalog.int4,kind pg_catalog.text,schema pg_catalog.text,name pg_catalog.text,parent pg_catalog.text,
 "routineSchema" pg_catalog.text,"routineName" pg_catalog.text)
 LIMIT 10001
), namespaces AS (
 SELECT w.*,n.oid AS ns FROM wanted w LEFT JOIN pg_catalog.pg_namespace n ON n.nspname=w.schema
), matched AS (
 SELECT w.ordinal,w.kind,'pg_catalog.pg_class'::pg_catalog.regclass AS classid,c.oid AS objid,
   0::pg_catalog.int4 AS subid,c.relowner AS owner,w.ns
 FROM namespaces w JOIN pg_catalog.pg_class c ON c.relnamespace=w.ns AND c.relname=w.name
 WHERE (w.kind='TABLE' AND c.relkind IN ('r','p')) OR (w.kind='SEQUENCE' AND c.relkind='S')
 OR (w.kind='INDEX' AND c.relkind IN ('i','I') AND EXISTS(
   SELECT 1 FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class p ON p.oid=i.indrelid
   WHERE i.indexrelid=c.oid AND p.relnamespace=w.ns AND p.relname=w.parent))
 UNION ALL
 SELECT w.ordinal,w.kind,'pg_catalog.pg_type'::pg_catalog.regclass,t.oid,0,t.typowner,w.ns
 FROM namespaces w JOIN pg_catalog.pg_type t ON t.typnamespace=w.ns AND t.typname=w.name WHERE w.kind='TYPE'
 UNION ALL
 SELECT w.ordinal,w.kind,'pg_catalog.pg_proc'::pg_catalog.regclass,p.oid,0,p.proowner,w.ns
 FROM namespaces w JOIN pg_catalog.pg_proc p ON p.pronamespace=w.ns AND p.proname=w.name
 WHERE w.kind='ROUTINE' AND p.pronargs=0 AND p.prokind='f'
 UNION ALL
 SELECT w.ordinal,w.kind,'pg_catalog.pg_trigger'::pg_catalog.regclass,t.oid,0,c.relowner,w.ns
 FROM namespaces w JOIN pg_catalog.pg_class c ON c.relnamespace=w.ns AND c.relname=w.parent
 JOIN pg_catalog.pg_trigger t ON t.tgrelid=c.oid AND t.tgname=w.name AND NOT t.tgisinternal WHERE w.kind='TRIGGER'
 UNION ALL
 SELECT w.ordinal,w.kind,'pg_catalog.pg_constraint'::pg_catalog.regclass,k.oid,0,c.relowner,w.ns
 FROM namespaces w JOIN pg_catalog.pg_class c ON c.relnamespace=w.ns AND c.relname=w.parent
 JOIN pg_catalog.pg_constraint k ON k.conrelid=c.oid AND k.conname=w.name WHERE w.kind='CONSTRAINT'
 UNION ALL
 SELECT w.ordinal,w.kind,'pg_catalog.pg_attrdef'::pg_catalog.regclass,d.oid,0,c.relowner,w.ns
 FROM namespaces w JOIN pg_catalog.pg_class c ON c.relnamespace=w.ns AND c.relname=w.parent
 JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname=w.name AND NOT a.attisdropped
 JOIN pg_catalog.pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE w.kind='ATTRIBUTE'
), mapping AS (
 SELECT w.ordinal,w.kind,pg_catalog.count(m.objid) AS matches FROM wanted w LEFT JOIN matched m USING(ordinal,kind)
 GROUP BY w.ordinal,w.kind
), direct_edges AS (
 SELECT m.kind,d.refclassid,d.refobjid,d.deptype FROM matched m JOIN pg_catalog.pg_depend d
 ON d.classid=m.classid AND d.objid=m.objid AND d.objsubid=m.subid LIMIT 50001
), candidate_names(name) AS (VALUES ${SPELLINGS.map(s=>`('${s}')`).join(",")}),
candidate_rows AS (
 SELECT cn.name,q.* FROM candidate_names cn CROSS JOIN LATERAL (
   SELECT p.oid,p.proowner,p.pronamespace,p.proargtypes::pg_catalog.oid[] AS args,p.prorettype,
    p.provolatile,p.prosecdef,p.proconfig IS NOT NULL AS configured,l.lanname,
    n.nspname='pg_catalog' AS catalog_namespace,
    EXISTS(SELECT 1 FROM input,pg_catalog.jsonb_array_elements_text(data->'originalSchemas') s(name)
      WHERE s.name=n.nspname) AS original_path,
    pg_catalog.has_function_privilege(p.oid,'EXECUTE') AS executable,
    EXISTS(SELECT 1 FROM pg_catalog.pg_depend d WHERE d.classid='pg_catalog.pg_proc'::pg_catalog.regclass
      AND d.objid=p.oid AND d.refclassid='pg_catalog.pg_extension'::pg_catalog.regclass AND d.deptype='e') AS extension_member
   FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
   JOIN pg_catalog.pg_language l ON l.oid=p.prolang WHERE p.proname=cn.name ORDER BY p.oid LIMIT 257
 ) q
), indexes AS (
 SELECT i.indexrelid,i.indrelid,i.indclass,i.indcollation,i.indisvalid,i.indisready,
 i.indexprs IS NOT NULL AS has_expression,i.indpred IS NOT NULL AS has_predicate
 FROM matched m JOIN pg_catalog.pg_index i ON i.indexrelid=m.objid WHERE m.kind='INDEX'
), classes AS (
 SELECT DISTINCT c.oid,c.opcfamily,c.opcintype FROM indexes i CROSS JOIN LATERAL pg_catalog.unnest(i.indclass::pg_catalog.oid[]) x(oid)
 JOIN pg_catalog.pg_opclass c ON c.oid=x.oid
), methods AS (
 SELECT DISTINCT a.oid,a.amhandler FROM indexes i JOIN pg_catalog.pg_class c ON c.oid=i.indexrelid
 JOIN pg_catalog.pg_am a ON a.oid=c.relam
), families AS (SELECT DISTINCT opcfamily AS oid FROM classes),
family_operators AS (
 SELECT a.amopopr AS oid FROM families f JOIN pg_catalog.pg_amop a ON a.amopfamily=f.oid LIMIT 50001
), family_procedures AS (
 SELECT a.amproc AS oid FROM families f JOIN pg_catalog.pg_amproc a ON a.amprocfamily=f.oid LIMIT 50001
), type_ids AS (
 SELECT refobjid AS oid FROM direct_edges WHERE refclassid='pg_catalog.pg_type'::pg_catalog.regclass
 UNION SELECT prorettype FROM candidate_rows UNION SELECT pg_catalog.unnest(args) FROM candidate_rows
 UNION SELECT opcintype FROM classes
), casts AS (
 SELECT c.* FROM pg_catalog.pg_cast c WHERE c.castsource IN (SELECT oid FROM type_ids)
 AND c.casttarget IN (SELECT oid FROM type_ids) LIMIT 50001
), relevant_roles(oid) AS (
 SELECT owner FROM matched UNION SELECT proowner FROM candidate_rows
 UNION SELECT oid FROM pg_catalog.pg_roles WHERE rolname=SESSION_USER
 UNION SELECT a.roleid FROM relevant_roles r JOIN pg_catalog.pg_auth_members a ON a.member=r.oid
), bounded_roles AS (SELECT DISTINCT oid FROM relevant_roles LIMIT 257),
relevant_schemas AS (
 SELECT ns AS oid FROM matched UNION SELECT pronamespace FROM candidate_rows
 UNION SELECT n.oid FROM input,pg_catalog.jsonb_array_elements_text(data->'originalSchemas') s(name)
 JOIN pg_catalog.pg_namespace n ON n.nspname=s.name
), bounded_schemas AS (SELECT DISTINCT oid FROM relevant_schemas LIMIT 65),
extension_ids AS (
 SELECT refobjid AS oid FROM direct_edges WHERE refclassid='pg_catalog.pg_extension'::pg_catalog.regclass
 UNION SELECT d.refobjid FROM pg_catalog.pg_depend d WHERE d.refclassid='pg_catalog.pg_extension'::pg_catalog.regclass
 AND ((d.classid='pg_catalog.pg_proc'::pg_catalog.regclass AND d.objid IN (SELECT oid FROM candidate_rows))
 OR (d.classid='pg_catalog.pg_opclass'::pg_catalog.regclass AND d.objid IN (SELECT oid FROM classes)))
), role_paths AS (
 SELECT s.setrole,s.setdatabase,x.setting FROM pg_catalog.pg_db_role_setting s
 CROSS JOIN LATERAL pg_catalog.unnest(s.setconfig) x(setting)
 WHERE (s.setrole=0 OR s.setrole IN (SELECT oid FROM bounded_roles))
 AND (s.setdatabase=0 OR s.setdatabase=(SELECT oid FROM pg_catalog.pg_database WHERE datname=pg_catalog.current_database()))
 AND pg_catalog.left(x.setting,12)='search_path=' LIMIT 257
), routine_paths AS (
 SELECT x.setting FROM matched m JOIN pg_catalog.pg_proc p ON p.oid=m.objid AND m.kind='ROUTINE'
 CROSS JOIN LATERAL pg_catalog.unnest(p.proconfig) x(setting)
 WHERE pg_catalog.left(x.setting,12)='search_path=' LIMIT 257
)
SELECT pg_catalog.json_build_object(
 'phase','catalog',
 'targetCount',(SELECT pg_catalog.count(*) FROM wanted),
 'mapping',COALESCE((SELECT pg_catalog.json_agg(x) FROM (
   SELECT kind,pg_catalog.count(*) AS targets,pg_catalog.count(*) FILTER(WHERE matches=1) AS matched,
   pg_catalog.count(*) FILTER(WHERE matches=0) AS missing,pg_catalog.count(*) FILTER(WHERE matches>1) AS ambiguous
   FROM mapping GROUP BY kind ORDER BY kind) x),'[]'::pg_catalog.json),
 'unboundOrdinals',COALESCE((SELECT pg_catalog.json_agg(x.ordinal) FROM (
   SELECT ordinal FROM mapping WHERE matches<>1 ORDER BY ordinal LIMIT 13) x),'[]'::pg_catalog.json),
 'candidates',COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object(
   'name',name,'catalog',catalog_namespace,'originalPath',original_path,'executable',executable,
   'volatility',provolatile,'definer',prosecdef,'configured',configured,'extensionMember',extension_member,
    'argumentTypes',args::pg_catalog.int8[],'returnType',prorettype::pg_catalog.int8,'language',lanname)) FROM candidate_rows),'[]'::pg_catalog.json),
 'edges',COALESCE((SELECT pg_catalog.json_agg(x) FROM (
   SELECT kind,CASE refclassid WHEN 'pg_catalog.pg_proc'::pg_catalog.regclass THEN 'ROUTINE'
   WHEN 'pg_catalog.pg_operator'::pg_catalog.regclass THEN 'OPERATOR'
   WHEN 'pg_catalog.pg_type'::pg_catalog.regclass THEN 'TYPE'
   WHEN 'pg_catalog.pg_extension'::pg_catalog.regclass THEN 'EXTENSION' ELSE 'OTHER_METADATA' END AS category,
   pg_catalog.count(*) AS count FROM direct_edges GROUP BY kind,category ORDER BY kind,category) x),'[]'::pg_catalog.json),
 'limits',pg_catalog.json_build_object('edges',(SELECT pg_catalog.count(*) FROM direct_edges),
   'roles',(SELECT pg_catalog.count(*) FROM bounded_roles),'schemas',(SELECT pg_catalog.count(*) FROM bounded_schemas),
   'familyOperators',(SELECT pg_catalog.count(*) FROM family_operators),
   'familyProcedures',(SELECT pg_catalog.count(*) FROM family_procedures),'casts',(SELECT pg_catalog.count(*) FROM casts),
   'rolePaths',(SELECT pg_catalog.count(*) FROM role_paths),'routinePaths',(SELECT pg_catalog.count(*) FROM routine_paths)),
 'machinery',pg_catalog.json_build_object('operatorClasses',(SELECT pg_catalog.count(*) FROM classes),
   'operatorFamilies',(SELECT pg_catalog.count(*) FROM families),
   'accessMethods',(SELECT pg_catalog.count(*) FROM methods),
   'nonCatalogAccessMethodHandlers',(SELECT pg_catalog.count(*) FROM methods m
     JOIN pg_catalog.pg_proc p ON p.oid=m.amhandler JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname<>'pg_catalog'),
   'invalidIndexes',(SELECT pg_catalog.count(*) FROM indexes WHERE NOT indisvalid),
   'unreadyIndexes',(SELECT pg_catalog.count(*) FROM indexes WHERE NOT indisready),
   'expressionIndexes',(SELECT pg_catalog.count(*) FROM indexes WHERE has_expression),
   'partialIndexes',(SELECT pg_catalog.count(*) FROM indexes WHERE has_predicate),
   'nonCatalogSupportRoutines',(SELECT pg_catalog.count(*) FROM family_procedures f
     JOIN pg_catalog.pg_proc p ON p.oid=f.oid JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname<>'pg_catalog'),
   'nonCatalogOperatorRoutines',(SELECT pg_catalog.count(*) FROM family_operators f
     JOIN pg_catalog.pg_operator o ON o.oid=f.oid JOIN pg_catalog.pg_proc p ON p.oid=o.oprcode
     JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname<>'pg_catalog'),
   'collations',(SELECT pg_catalog.count(DISTINCT x.oid) FROM indexes i,
     LATERAL pg_catalog.unnest(i.indcollation::pg_catalog.oid[]) x(oid) JOIN pg_catalog.pg_collation c ON c.oid=x.oid),
   'castsWithFunctions',(SELECT pg_catalog.count(*) FROM casts WHERE castfunc<>0),
   'nonCatalogCastFunctions',(SELECT pg_catalog.count(*) FROM casts c JOIN pg_catalog.pg_proc p ON p.oid=c.castfunc
     JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname<>'pg_catalog'),
   'nonCatalogTypeInputRoutines',(SELECT pg_catalog.count(*) FROM type_ids i JOIN pg_catalog.pg_type t ON t.oid=i.oid
     JOIN pg_catalog.pg_proc p ON p.oid=t.typinput JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname<>'pg_catalog'),
   'nonCatalogTypeOutputRoutines',(SELECT pg_catalog.count(*) FROM type_ids i JOIN pg_catalog.pg_type t ON t.oid=i.oid
     JOIN pg_catalog.pg_proc p ON p.oid=t.typoutput JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname<>'pg_catalog')),
 'extensions',COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object('name',e.extname,'version',e.extversion))
   FROM pg_catalog.pg_extension e WHERE e.oid IN (SELECT oid FROM extension_ids)),'[]'::pg_catalog.json),
 'context',pg_catalog.json_build_object(
   'schemasCreatableBySession',(SELECT pg_catalog.count(*) FROM bounded_schemas s WHERE pg_catalog.has_schema_privilege(s.oid,'CREATE')),
   'schemasWithPublicCreate',(SELECT pg_catalog.count(*) FROM bounded_schemas s JOIN pg_catalog.pg_namespace n ON n.oid=s.oid
     WHERE EXISTS(SELECT 1 FROM pg_catalog.aclexplode(COALESCE(n.nspacl,pg_catalog.acldefault('n',n.nspowner))) a
       WHERE a.grantee=0 AND a.privilege_type='CREATE')),
   'relevantSuperusers',(SELECT pg_catalog.count(*) FROM bounded_roles r JOIN pg_catalog.pg_roles p ON p.oid=r.oid WHERE p.rolsuper),
   'roleSearchPathEntries',(SELECT pg_catalog.count(*) FROM role_paths),
   'routineSearchPathEntries',(SELECT pg_catalog.count(*) FROM routine_paths)),
 'routineFlags',COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object('ordinal',m.ordinal,
   'definer',p.prosecdef,'configured',p.proconfig IS NOT NULL,'hasDefaults',p.pronargdefaults>0,
   'returnsSet',p.proretset,'hasSupport',p.prosupport<>0,'hasTransforms',p.protrftypes IS NOT NULL,
   'hasSqlBody',p.prosqlbody IS NOT NULL,'argumentCount',p.pronargs,'language',l.lanname))
   FROM matched m JOIN pg_catalog.pg_proc p ON p.oid=m.objid AND m.kind='ROUTINE'
   JOIN pg_catalog.pg_language l ON l.oid=p.prolang),'[]'::pg_catalog.json),
 'triggerFlags',COALESCE((SELECT pg_catalog.json_agg(pg_catalog.json_build_object('ordinal',m.ordinal,
   'type',t.tgtype,'enabled',t.tgenabled,'hasWhen',t.tgqual IS NOT NULL,
    'targetMatchesArchiveRoutine',EXISTS(SELECT 1 FROM wanted w JOIN pg_catalog.pg_namespace n ON n.nspname=w."routineSchema"
      JOIN pg_catalog.pg_proc p ON p.pronamespace=n.oid AND p.proname=w."routineName" AND p.pronargs=0 AND p.prokind='f'
     WHERE w.ordinal=m.ordinal AND p.oid=t.tgfoid)))
   FROM matched m JOIN pg_catalog.pg_trigger t ON t.oid=m.objid AND m.kind='TRIGGER'),'[]'::pg_catalog.json)
 )::pg_catalog.jsonb;
ROLLBACK;\n`;
const manifestSha256=()=>crypto.createHash("sha256").update(IDENTITY_SQL+"\n"+CATALOG_TEMPLATE).digest("hex");
function bind(targets,originalSchemas){
  if(!Array.isArray(targets)||targets.length>10000||!Array.isArray(originalSchemas)||originalSchemas.length>64)
    throw Object.assign(Error("Catalog input exceeds bounds"),{code:"SCOPED_CATALOG_INPUT_LIMIT"});
  const bytes=Buffer.from(JSON.stringify({targets,originalSchemas}));
  if(bytes.length>1024*1024)throw Object.assign(Error("Catalog input exceeds bounds"),{code:"SCOPED_CATALOG_INPUT_LIMIT"});
  const sql=CATALOG_TEMPLATE.replace("__LOCAL_BINDING_HEX__",bytes.toString("hex"));
  bytes.fill(0);return sql;
}
module.exports={IDENTITY_SQL,CATALOG_TEMPLATE,SPELLINGS,manifestSha256,bind};
