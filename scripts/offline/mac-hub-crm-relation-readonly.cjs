"use strict";
const fs=require("node:fs"),crypto=require("node:crypto");
const baselineHash="a6fd4ddc4c644ac8380367b2b6d39d19f8ab6b1220483c05a4f8c41265f241e7";
const CRM_SQL=`
SELECT pg_catalog.json_build_object(
 'bound',true,
 'unqualifiedResolves',pg_catalog.to_regclass('crm_contacts') IS NOT NULL,
 'publicSchemaInEffectivePath','public'::pg_catalog.name OPERATOR(pg_catalog.=) ANY(pg_catalog.current_schemas(true)),
 'matches',COALESCE((
 SELECT pg_catalog.json_agg(pg_catalog.json_build_object(
  'kind',c.relkind::pg_catalog.text,
  'exactName',c.relname OPERATOR(pg_catalog.=) 'crm_contacts',
  'publicSchema',n.nspname OPERATOR(pg_catalog.=) 'public',
  'schemaInEffectivePath',n.nspname OPERATOR(pg_catalog.=) ANY(pg_catalog.current_schemas(true)),
  'schemaUsage',pg_catalog.has_schema_privilege(n.oid,'USAGE'),
  'unqualifiedVisible',pg_catalog.pg_table_is_visible(c.oid),
  'selectPrivilege',CASE WHEN c.relkind OPERATOR(pg_catalog.=) ANY(ARRAY['r','p','v','m','f']::pg_catalog."char"[])
   THEN pg_catalog.has_table_privilege(c.oid,'SELECT') ELSE false END,
  'rowSecurityEnabled',c.relrowsecurity
 ))
 FROM (SELECT oid,relname,relnamespace,relkind,relrowsecurity FROM pg_catalog.pg_class
  WHERE pg_catalog.lower(relname::pg_catalog.text) OPERATOR(pg_catalog.=) 'crm_contacts' LIMIT 33) c
 JOIN pg_catalog.pg_namespace n ON n.oid OPERATOR(pg_catalog.=) c.relnamespace
 ),'[]'::pg_catalog.json)
);`;

function summarizeCrmRelation(m){
  const check=ok=>{if(!ok)throw Error("CRM_METADATA_SHAPE_UNRECOGNIZED");};
  const fields=["exactName","publicSchema","schemaInEffectivePath","schemaUsage",
    "unqualifiedVisible","selectPrivilege","rowSecurityEnabled"];
  check(m&&m.bound===true&&typeof m.unqualifiedResolves==="boolean"&&
    typeof m.publicSchemaInEffectivePath==="boolean"&&Array.isArray(m.matches)&&m.matches.length<=32);
  check(m.matches.every(r=>r&&["r","p","v","m","f","S","i","I","c","t"].includes(r.kind)&&
    fields.every(k=>typeof r[k]==="boolean")));
  return {
    relation:"crm_contacts",unqualifiedResolves:m.unqualifiedResolves,
    publicSchemaInEffectivePath:m.publicSchemaInEffectivePath,
    exactNameMatchCount:m.matches.filter(r=>r.exactName).length,
    caseVariantMatchCount:m.matches.filter(r=>!r.exactName).length,
    matches:m.matches.map(r=>({kind:r.kind,...Object.fromEntries(fields.map(k=>[k,r[k]]))})),
    applicationRecordsRead:false,privateDatabaseRoleAndSchemaNamesReturned:false,
    schemaChangesMade:false,repairAuthorized:false,
  };
}
function buildNativeSource(source=fs.readFileSync(require.resolve("./mac-hub-executable-catalog-native.cjs"),"utf8")){
  if(crypto.createHash("sha256").update(source).digest("hex")!==baselineHash)
    throw Error("CRM_PROBE_BASELINE_CHANGED_REVIEW_REQUIRED");
  const queryStart=source.indexOf("  const sql = ["),resultStart=source.indexOf("  const result = spawnSync(tool,");
  const summaryStart=source.indexOf('  stage = "CATALOG_SHAPES";');
  const catchStart=source.indexOf("})().catch(");
  const match=/const sql = \[([\s\S]+?)\n  \]\.join\("\\n"\);/.exec(source);
  if(!match||!(queryStart<resultStart&&resultStart<summaryStart&&summaryStart<catchStart))
    throw Error("CRM_PROBE_LAYOUT_CHANGED");
  const statements=JSON.parse("["+match[1].replace(/,\s*$/,"")+"]");
  const stop=statements.indexOf("SET LOCAL search_path=pg_catalog;");
  if(stop<1)throw Error("CRM_PROBE_IDENTITY_QUERY_CHANGED");
  // Preserve the original effective path for visibility checks. All catalog
  // functions, casts and operators in the added query are explicitly qualified.
  const sql=statements.slice(0,stop).join("\n")+"\n"+CRM_SQL+"\nROLLBACK;";
  return source.slice(0,queryStart)+
    '  const osAccount=os.userInfo();check(osAccount.uid===process.getuid()&&(u.username||user===osAccount.username));\n'+
    "  const sql = "+JSON.stringify(sql)+";\n"+
    source.slice(resultStart,summaryStart)+summarizeCrmRelation.toString()+
    '\n  const review=summarizeCrmRelation(m);\n'+
    '  console.log(JSON.stringify({status:"BOUND_CRM_RELATION_METADATA_OBSERVED",'+
    'sourceFingerprintsMatch:true,transactionReadOnly:true,configBytesUnchanged:true,'+
    'binding:"PINNED_CONFIGURED_DATABASE_NOT_LIVE_HUB_SESSION",apiLaunchAttempted:false,'+
    'searchPathScope:"NEW_READ_ONLY_CONNECTION_DEFAULTS_NOT_DIAGNOSTIC_OVERRIDES",'+
    'diagnosticEnvironmentParity:"NOT_ATTESTED",'+
    'filesWritten:false,servicesChanged:false,persistentSettingsChanged:false,...review}));\n'+
    source.slice(catchStart).replace("READ_ONLY_EXECUTABLE_CATALOG_STOPPED","READ_ONLY_CRM_RELATION_STOPPED");
}
function nativeCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_CRM_RELATION_READONLY\'\n'+
    buildNativeSource()+"\nGP_CRM_RELATION_READONLY\n";
}
module.exports={CRM_SQL,summarizeCrmRelation,buildNativeSource,nativeCommand};
