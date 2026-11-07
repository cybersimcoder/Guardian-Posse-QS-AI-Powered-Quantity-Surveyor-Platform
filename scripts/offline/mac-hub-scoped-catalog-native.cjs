"use strict";
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {spawnSync}=require("node:child_process");
const archive=require("./mac-hub-archive-review.cjs");
const targetParser=require("./mac-hub-scoped-catalog-target.cjs");
const mapping=require("./mac-hub-scoped-catalog-binding.cjs");
const sql=require("./mac-hub-scoped-catalog-sql.cjs");
const summary=require("./mac-hub-scoped-catalog-summary.cjs");
const processRunner=require("./mac-hub-scoped-catalog-process.cjs");
const stop=code=>{throw Object.assign(Error("Scoped catalog stopped"),{code});};
const fp=s=>crypto.createHash("sha256").update(s).digest("hex");
const same=(a,b)=>["dev","ino","uid","mode","size","nlink","mtimeMs","ctimeMs"].every(k=>a[k]===b[k]);
const REFERENCES=[{label:"log_agg_compliance_archive_worm",bodyDigest:"57b4cb782200a9a1450eba8da806ba57c4842f308cb4ce7b5873e60fe9d68dc5"}];
function relative(v){
  if(typeof v!=="string"||!/^[A-Za-z0-9_./-]+$/.test(v)||v.startsWith("/")||
    v.split("/").some(s=>!s||s==="."||s===".."))stop("SCOPED_EXACT_PRIVATE_FILE_PATH_REQUIRED");
  return v;
}
function boundPath(io,home,rel,uid,directory){
  relative(rel);
  const h=io.lstatSync(home);
  if(!h.isDirectory()||h.isSymbolicLink()||h.uid!==uid||(h.mode&0o022))stop("SCOPED_HOME_UNSAFE");
  let p=home;
  const parts=rel.split("/");
  for(let i=0;i<parts.length;i++){
    p=path.join(p,parts[i]);const s=io.lstatSync(p),isDir=i<parts.length-1||directory;
    if(s.isSymbolicLink()||s.uid!==uid||(s.mode&(isDir?0o022:0o077))||
      (isDir?!s.isDirectory():!s.isFile()))stop("SCOPED_PATH_ACCESS_UNSAFE");
  }
  return p;
}
function readConfig(io,file,uid){
  const a=io.lstatSync(file);
  if(!a.isFile()||a.isSymbolicLink()||a.uid!==uid||a.nlink!==1||(a.mode&0o077)||a.size<1||a.size>131072)
    stop("SCOPED_CONFIG_ACCESS_UNSAFE");
  const fd=io.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{
    if(!same(a,io.fstatSync(fd)))stop("SCOPED_CONFIG_CHANGED");
    const bytes=io.readFileSync(fd);
    if(bytes.length!==a.size||!same(a,io.fstatSync(fd))||!same(a,io.lstatSync(file)))stop("SCOPED_CONFIG_CHANGED");
    return {bytes,stat:a};
  }finally{io.closeSync(fd);}
}
function metadata(execute,tool,args){
  const r=execute(tool,args,{env:{HOME:"/nonexistent",PATH:"/usr/bin:/bin",LC_ALL:"C"},
    timeout:3500,maxBuffer:65536,encoding:"utf8",killSignal:"SIGKILL",stdio:["ignore","pipe","pipe"]});
  if(r.error||r.status!==0)stop("SCOPED_CLIENT_METADATA_UNVERIFIED");
  return String(r.stdout);
}
function client(io,execute,uid){
  const file=io.realpathSync("/opt/homebrew/opt/postgresql@15/bin/psql");
  if(!/^\/opt\/homebrew\/Cellar\/postgresql@15\/15\.18(?:_\d+)?\/bin\/psql$/.test(file))
    stop("SCOPED_CLIENT_PATH_UNVERIFIED");
  for(let p=path.dirname(file);p!=="/";p=path.dirname(p)){
    const s=io.lstatSync(p);
    if(!s.isDirectory()||s.isSymbolicLink()||![0,uid].includes(s.uid)||(s.mode&0o022))stop("SCOPED_CLIENT_PATH_UNSAFE");
  }
  const stat=io.lstatSync(file);
  if(!stat.isFile()||stat.isSymbolicLink()||![0,uid].includes(stat.uid)||(stat.mode&0o022)||!(stat.mode&0o111))
    stop("SCOPED_CLIENT_PATH_UNSAFE");
  if(!/^psql \(PostgreSQL\) 15\.18(?:\s|$)/.test(metadata(execute,file,["--version"]))||
    !/\barm64\b/.test(metadata(execute,"/usr/bin/file",["-b",file])))stop("SCOPED_CLIENT_VERSION_OR_ARCHITECTURE");
  return {file,stat};
}
function verifyIdentity(v,target,address,binding){
  if(v?.phase!=="identity"||v.version!=="150018"||v.readOnly!=="on"||v.isolation!=="repeatable read"||
    v.database!==target.database||v.user!==target.user||v.currentUser!==target.user||v.address!==address||
    v.port!==5432||!/^\d{1,20}$/.test(v.cluster)||!/^\d+$/.test(v.databaseOid)||
    !Array.isArray(v.originalSchemas)||v.originalSchemas.length>64||
    v.originalSchemas.some(s=>typeof s!=="string"||Buffer.byteLength(s)>63||s.includes("\0"))||
    fp("pg-system-identifier:"+v.cluster)!==binding.clusterFingerprint||
    fp("pg-database:"+v.cluster+":"+v.databaseOid+":"+v.database)!==binding.databaseFingerprint)
    stop("SCOPED_CONNECTION_IDENTITY_MISMATCH");
}
async function collect(options={},deps={}){
  let phase="EXECUTION_APPROVAL",connectionAttempted=false,config;
  try{
    if(options.authorizeCatalogSession!==true)stop("SCOPED_CATALOG_EXECUTION_NOT_AUTHORIZED");
    const uid=deps.uid??process.getuid?.();
    if((deps.platform||process.platform)!=="darwin"||(deps.arch||process.arch)!=="arm64"||
      !Number.isInteger(uid)||uid<=0||(deps.node??Number(process.versions.node.split(".")[0]))<22)
      stop("SCOPED_NATIVE_APPLE_SILICON_NODE22_REQUIRED");
    archive.validateBinding(options.binding);
    // Missing exact inputs stop before filesystem or credential access.
    relative(options.runtimeRelativePath);relative(options.configRelativePath);
    if(!["127.0.0.1","::1"].includes(options.approvedAddress))stop("SCOPED_LOOPBACK_ADDRESS_APPROVAL_REQUIRED");
    const io=deps.fs||fs,execute=deps.execute||spawnSync;
    const home=io.realpathSync(deps.home||os.userInfo().homedir);
    phase="PRIVATE_PATHS";
    const runtime=boundPath(io,home,options.runtimeRelativePath,uid,true),runtimeStat=io.lstatSync(runtime);
    const cfg=boundPath(io,home,options.configRelativePath,uid,false);
    // Same native ACL guard as the archive reader, without exporting secrets.
    const acl=metadata(execute,"/bin/ls",["-lde",cfg]).trimEnd().split(/\r?\n/);
    if(!/^[d-][rwxStTs-]{9}(?:[+@])?\s/.test(acl[0])||
      acl.slice(1).some(s=>s.trim()&&(!/^\s*\d+:\s/.test(s)||/\ballow\b/.test(s))))stop("SCOPED_CONFIG_ACL_UNVERIFIED");
    config=readConfig(io,cfg,uid);
    const target=targetParser.parse(config.bytes.toString("utf8"),deps.macUser||os.userInfo().username);
    if(target.port!==5432||target.host!=="localhost"&&target.host!==options.approvedAddress)stop("SCOPED_CONFIG_ENDPOINT_MISMATCH");
    phase="CLIENT_METADATA";const tool=client(io,execute,uid);
    // libpq warns for /dev/null as a password file. Use a verified absent,
    // root-level parent instead; never permit a real passfile or HOME fallback.
    try{
      io.lstatSync("/nonexistent");
      stop("SCOPED_CLIENT_ISOLATION_PATH_UNVERIFIED");
    }catch(e){
      if(e.code!=="ENOENT")stop("SCOPED_CLIENT_ISOLATION_PATH_UNVERIFIED");
    }
    phase="RETAINED_ARCHIVE_BINDING";let bound;
    const read=deps.readArchive||archive.collect;
    const readOptions={binding:options.binding,references:REFERENCES,home,fs:io,execute,
      uid,platform:"darwin",arch:"arm64",node:22};
    const initial=read({...readOptions,schemaPolicy:text=>{bound=mapping.build(text);return {targetCount:bound.targets.length};}});
    if(!bound||initial?.reportedArtifactHashesMatch!==true)stop("SCOPED_ARCHIVE_MAPPING_UNSUPPORTED");
    const env={HOME:"/nonexistent",PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C",
      PGHOST:target.host,PGHOSTADDR:options.approvedAddress,PGPORT:"5432",PGDATABASE:target.database,PGUSER:target.user,
      ...(target.password?{PGPASSWORD:target.password}:{}),PGSSLMODE:target.sslmode,PGGSSENCMODE:"disable",
      PGPASSFILE:"/nonexistent/gp-catalog-disabled",PGSERVICEFILE:"/nonexistent/gp-catalog-disabled",
      PGSYSCONFDIR:"/nonexistent",PGCONNECT_TIMEOUT:"5",
      PGAPPNAME:"gp-scoped-catalog-review",
      PGOPTIONS:"-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000"};
    phase="APPROVED_CATALOG_SESSION";connectionAttempted=true;
    const result=await (deps.runSession||processRunner.run)({tool:tool.file,env,identitySql:sql.IDENTITY_SQL,
      acceptIdentity:v=>verifyIdentity(v,target,options.approvedAddress,options.binding),
      querySql:v=>sql.bind(bound.targets,v.originalSchemas)});
    verifyIdentity(result.identity,target,options.approvedAddress,options.binding);
    phase="PRIVATE_RESULT_VALIDATION";
    const report=summary.summarize(result.catalog,bound);
    phase="FINAL_BINDING";
    if(read(readOptions)?.reportedArtifactHashesMatch!==true)stop("SCOPED_ARCHIVE_FINAL_BINDING_FAILED");
    const finalConfig=readConfig(io,cfg,uid);
    try{if(!config.bytes.equals(finalConfig.bytes)||!same(config.stat,finalConfig.stat))stop("SCOPED_CONFIG_CHANGED");}
    finally{finalConfig.bytes.fill(0);}
    if(!same(tool.stat,io.lstatSync(tool.file))||!same(runtimeStat,io.lstatSync(runtime)))stop("SCOPED_NATIVE_BINDING_CHANGED");
    const output={status:"SCOPED_CATALOG_METADATA_OBSERVED",sqlManifestSha256:sql.manifestSha256(),
      targetFingerprintsMatch:true,reportedArtifactHashesMatch:true,serverVersion:"15.18",
      transactionReadOnly:true,transactionIsolation:"REPEATABLE_READ",databaseConnections:1,
      catalogReview:report,databaseAccess:"APPROVED_LOCAL_CATALOG_ONLY",sqlExecuted:"REVIEWED_METADATA_AND_TRANSACTION_GUARDS_ONLY",
      applicationRecordsRead:false,archiveSqlExecuted:false,localFilesWritten:false,
      servicesChanged:false,restoreExecuted:false,semanticApproval:"NOT_ESTABLISHED",
      restoreApproval:"NOT_GRANTED",acceptedRecovery:"NOT_VERIFIED"};
    if(Buffer.byteLength(JSON.stringify(output))>32768)stop("SCOPED_SANITIZED_OUTPUT_LIMIT");
    return output;
  }catch(e){
    return {status:"STOPPED",phase,reason:typeof e.code==="string"&&/^SCOPED_[A-Z_]{1,70}$/.test(e.code)?
      e.code:"SCOPED_PREPARATION_OR_QUERY_FAILED",databaseConnectionAttempted:connectionAttempted,
      databaseAccess:connectionAttempted?"APPROVED_LOCAL_CONNECTION_MAY_HAVE_OPENED":"NONE",
      rawErrorsCredentialsAndPrivateValuesReturned:false,applicationRecordsRead:false,archiveSqlExecuted:false,
      localFilesWritten:false,servicesChanged:false,restoreExecuted:false,
      restoreApproval:"NOT_GRANTED",acceptedRecovery:"NOT_VERIFIED"};
  }finally{config?.bytes.fill(0);}
}
module.exports={collect,verifyIdentity,readConfig,relative,client};
