"use strict";
const {SPELLINGS}=require("./mac-hub-scoped-catalog-sql.cjs");
const KINDS=["TABLE","SEQUENCE","INDEX","TYPE","ROUTINE","TRIGGER","ATTRIBUTE","CONSTRAINT"];
const EDGE_KINDS=["ROUTINE","OPERATOR","TYPE","EXTENSION","OTHER_METADATA"];
const MACHINERY=["operatorClasses","operatorFamilies","accessMethods","nonCatalogAccessMethodHandlers",
  "invalidIndexes","unreadyIndexes","expressionIndexes","partialIndexes","nonCatalogSupportRoutines",
  "nonCatalogOperatorRoutines","collations","castsWithFunctions","nonCatalogCastFunctions",
  "nonCatalogTypeInputRoutines","nonCatalogTypeOutputRoutines"];
const CONTEXT=["schemasCreatableBySession","schemasWithPublicCreate","relevantSuperusers","roleSearchPathEntries","routineSearchPathEntries"];
const FLAGS=["definer","configured","hasDefaults","returnsSet","hasSupport","hasTransforms","hasSqlBody"];
const LIMITS={edges:50000,roles:256,schemas:64,familyOperators:50000,familyProcedures:50000,casts:50000,rolePaths:256,routinePaths:256};
function stop(code="SCOPED_CATALOG_RESULT_UNRECOGNIZED"){throw Object.assign(Error("Scoped catalog result stopped"),{code});}
const count=v=>Number.isSafeInteger(v)&&v>=0;
const check=ok=>{if(!ok)stop();};
const bump=(o,k)=>{o[k]=(o[k]||0)+1;};
function summarize(v,binding){
  const top=["phase","targetCount","mapping","unboundOrdinals","candidates","edges","limits","machinery",
    "extensions","context","routineFlags","triggerFlags"];
  check(v&&Object.keys(v).length===top.length&&Object.keys(v).every(k=>top.includes(k)));
  check(v?.phase==="catalog"&&v.targetCount===binding.targets.length&&v.targetCount<=10000);
  check(Array.isArray(v.mapping)&&v.mapping.length<=KINDS.length&&new Set(v.mapping.map(x=>x.kind)).size===v.mapping.length);
  for(const row of v.mapping){
    check(KINDS.includes(row.kind)&&["targets","matched","missing","ambiguous"].every(k=>count(row[k]))&&
      row.targets===binding.counts[row.kind]&&row.matched+row.missing+row.ambiguous===row.targets);
  }
  check(KINDS.every(k=>!binding.counts[k]||v.mapping.some(x=>x.kind===k)));
  check(v.limits&&Object.entries(LIMITS).every(([k,max])=>count(v.limits[k])&&v.limits[k]<=max));
  if(v.limits.edges+v.limits.familyOperators+v.limits.familyProcedures+v.limits.casts>50000)stop("SCOPED_CATALOG_RELATIONSHIP_LIMIT");
  check(v.machinery&&MACHINERY.every(k=>count(v.machinery[k])));
  check(v.context&&CONTEXT.every(k=>count(v.context[k])));
  check(Array.isArray(v.candidates)&&v.candidates.length<=SPELLINGS.length*256);
  const candidates=Object.fromEntries(SPELLINGS.map(k=>[k,{publicSpelling:k,overloads:0,inCatalog:0,
    inOriginalPath:0,executableBySession:0,definer:0,configured:0,extensionMembers:0,
    volatilityCounts:{},argumentCountCounts:{},languageClasses:{}}]));
  for(const r of v.candidates){
    check(SPELLINGS.includes(r.name)&&["catalog","originalPath","executable","definer","configured","extensionMember"]
      .every(k=>typeof r[k]==="boolean")&&["i","s","v"].includes(r.volatility)&&typeof r.language==="string"&&
      Array.isArray(r.argumentTypes)&&r.argumentTypes.length<=100&&r.argumentTypes.every(n=>count(n))&&count(r.returnType)&&r.returnType>0);
    const out=candidates[r.name];out.overloads++;
    if(out.overloads>256)stop("SCOPED_CATALOG_CANDIDATE_LIMIT");
    for(const [from,to]of [["catalog","inCatalog"],["originalPath","inOriginalPath"],["executable","executableBySession"],
      ["definer","definer"],["configured","configured"],["extensionMember","extensionMembers"]])if(r[from])out[to]++;
    bump(out.volatilityCounts,{i:"IMMUTABLE",s:"STABLE",v:"VOLATILE"}[r.volatility]);
    bump(out.argumentCountCounts,String(r.argumentTypes.length));
    bump(out.languageClasses,["internal","c","sql","plpgsql"].includes(r.language)?r.language:"OTHER_PRIVATE_LANGUAGE");
  }
  check(Array.isArray(v.edges)&&v.edges.length<=KINDS.length*EDGE_KINDS.length);
  check(v.edges.every(x=>KINDS.includes(x.kind)&&EDGE_KINDS.includes(x.category)&&count(x.count)));
  check(new Set(v.edges.map(x=>x.kind+":"+x.category)).size===v.edges.length);
  check(v.edges.reduce((n,x)=>n+x.count,0)===v.limits.edges);
  check(Array.isArray(v.unboundOrdinals)&&v.unboundOrdinals.length<=13&&
    v.unboundOrdinals.every(n=>count(n)&&n>0&&n<=binding.targets.length));
  check(Array.isArray(v.extensions)&&v.extensions.length<=64&&v.extensions.every(x=>
    typeof x.name==="string"&&typeof x.version==="string"&&x.name.length<=63&&x.version.length<=127));
  const routines=binding.targets.filter(t=>t.kind==="ROUTINE"),triggers=binding.targets.filter(t=>t.kind==="TRIGGER");
  check(Array.isArray(v.routineFlags)&&v.routineFlags.length<=routines.length&&v.routineFlags.every(r=>
    routines.some(t=>t.ordinal===r.ordinal)&&FLAGS.every(k=>typeof r[k]==="boolean")&&
    count(r.argumentCount)&&typeof r.language==="string"));
  check(new Set(v.routineFlags.map(r=>r.ordinal)).size===v.routineFlags.length);
  check(Array.isArray(v.triggerFlags)&&v.triggerFlags.length<=triggers.length&&v.triggerFlags.every(r=>
    triggers.some(t=>t.ordinal===r.ordinal)&&count(r.type)&&r.type<=65535&&["O","D","R","A"].includes(r.enabled)&&
    typeof r.hasWhen==="boolean"&&typeof r.targetMatchesArchiveRoutine==="boolean"));
  check(new Set(v.triggerFlags.map(r=>r.ordinal)).size===v.triggerFlags.length);
  const loc=n=>{
    const t=binding.targets[n-1];
    return {targetOrdinal:n,kind:t.kind,statementOrdinal:t.statementOrdinal,startLine:t.startLine,endLine:t.endLine};
  };
  return {status:"SCOPED_CATALOG_METADATA_OBSERVED",mappingCounts:v.mapping.map(r=>
    Object.fromEntries(["kind","targets","matched","missing","ambiguous"].map(k=>[k,r[k]]))),
    unboundTargetSample:v.unboundOrdinals.slice(0,12).map(loc),
    unboundSampleTruncated:v.unboundOrdinals.length>12,candidateOverloads:Object.values(candidates),
    directDependencyCounts:v.edges.map(r=>({kind:r.kind,category:r.category,count:r.count})),
    machineryCounts:Object.fromEntries(MACHINERY.map(k=>[k,v.machinery[k]])),
    contextCounts:Object.fromEntries(CONTEXT.map(k=>[k,v.context[k]])),
    publicExtensions:v.extensions.filter(e=>["pg_trgm","pgcrypto","plpgsql"].includes(e.name)).map(e=>
      ({publicSpelling:e.name,numericVersion:/^\d+(?:\.\d+){0,3}$/.test(e.version)?e.version:"PRIVATE_VERSION_NOT_RETURNED"})),
    unlistedExtensionCount:v.extensions.filter(e=>!["pg_trgm","pgcrypto","plpgsql"].includes(e.name)).length,
    routineFlags:v.routineFlags.map(r=>({...loc(r.ordinal),argumentCount:r.argumentCount,
      languageClass:["internal","c","sql","plpgsql"].includes(r.language)?r.language:"OTHER_PRIVATE_LANGUAGE",
      flags:Object.fromEntries(FLAGS.map(k=>[k,r[k]]))})),
    triggerFlags:v.triggerFlags.map(r=>({...loc(r.ordinal),typeBits:r.type,enabledClass:r.enabled,
      hasWhen:r.hasWhen,targetMatchesArchiveRoutine:r.targetMatchesArchiveRoutine})),
    directEdgesAre:"INCOMPLETE_PINNED_BUILTINS_INDIRECT_AND_TYPE_EFFECTS_REMAIN_UNRESOLVED",
    callResolution:"NOT_ESTABLISHED_BY_NAME_OVERLOAD_OR_DIRECT_EDGE_COUNTS",
    archiveToLiveDefinitionEquality:"NOT_ESTABLISHED",installedCodeProvenance:"NOT_VERIFIED",
    applicationRecordsRead:false,storedExpressionsExecuted:false,expressionsDeparsed:false,
    privateNamesOidsDefinitionsCredentialsAndUnknownDigestsReturned:false,
    semanticApproval:"NOT_ESTABLISHED",restoreApproval:"NOT_GRANTED",acceptedRecovery:"NOT_VERIFIED"};
}
module.exports={summarize,MACHINERY,CONTEXT,FLAGS,LIMITS};
