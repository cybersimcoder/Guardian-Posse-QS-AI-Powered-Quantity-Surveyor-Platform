"use strict";
const {classifyHubStartupTail}=require("./mac-hub-startup-logs-readonly.cjs");
const {createPrivateApiOutput}=require("./mac-hub-api-private-output.cjs");

function parseDiagnosticEnv(text) {
  const out=Object.create(null),stop=()=>{throw Object.assign(Error("STOP"),{safeCode:"NON_LITERAL_OR_AMBIGUOUS_ENV_FILE"});};
  for(const line of text.split(/\r?\n/)){
    if(/^\s*(?:#.*)?$/.test(line))continue;
    const m=/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if(!m||Object.hasOwn(out,m[1]))stop();
    const v=m[2].trim();let literal;
    if(/^\s+#/.test(m[2]))literal="";
    else if(/^\s+\S/.test(m[2]))stop();
    else if(v.startsWith("'"))literal=/^'([^']*)'(?:[ \t]+#.*)?[ \t]*$/.exec(v)?.[1];
    else if(v.startsWith('"'))literal=/^"([^"\\$`]*)"(?:[ \t]+#.*)?[ \t]*$/.exec(v)?.[1];
    else literal=/^([^\s"'\\$`;&|<>(){}\[\]*?~]*)(?:\s+#.*)?$/.exec(v)?.[1];
    if(literal===undefined||literal.includes("\0")||["BASH_ENV","ENV","SHELLOPTS","BASHOPTS"].includes(m[1]))stop();
    out[m[1]]=literal;
  }
  return out;
}

function prepareApiDiagnostic(deps={}) {
  const fs=deps.fs||require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
  const home=deps.home||require("node:os").homedir(),uid=deps.uid??process.getuid?.(),root=path.join(home,"GuardianPosseHub");
  const execute=deps.execute||require("node:child_process").spawnSync;
  const check=(ok,code)=>{if(!ok)throw Object.assign(Error("STOP"),{safeCode:code});};
  const same=(a,b)=>["dev","ino","uid","mode","size","mtimeMs","ctimeMs","nlink"].every(k=>a[k]===b[k]);
  check((deps.platform||process.platform)==="darwin"&&Number.isInteger(uid)&&uid>0&&
    path.isAbsolute(home)&&home!=="/"&&!/[\x00-\x1f\x7f]/.test(home),"NATIVE_MAC_USER_REQUIRED");
  const homeStat=fs.lstatSync(home);
  check(homeStat.isDirectory()&&!homeStat.isSymbolicLink()&&homeStat.uid===uid&&!(homeStat.mode&0o022)&&
    fs.realpathSync(home)===home,"HOME_METADATA_REQUIRES_REVIEW");
  const read=(relative,privateFile=false)=>{
    let parent=root;
    for(const part of ["",...relative.split("/").slice(0,-1)]){
      if(part)parent=path.join(parent,part);const d=fs.lstatSync(parent);
      if(!d.isDirectory()||d.isSymbolicLink()||d.uid!==uid||(d.mode&0o022))
        throw Object.assign(Error("STOP"),{safeCode:"INPUT_DIRECTORY_REQUIRES_REVIEW",safeFacts:{
          input:privateFile?"PRIVATE_ENV":relative==="scripts/offline/start.sh"?"STARTER":"API_PACKAGE",
          directory:parent===root?"HUB_ROOT":path.relative(root,parent),isDirectory:d.isDirectory(),
          symlink:d.isSymbolicLink(),ownerMatches:d.uid===uid,groupOrOtherWritable:!!(d.mode&0o022)}});
    }
    const target=path.join(root,relative);let fd,b;
    try{
      fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
      const s=fs.fstatSync(fd);
      const gates={regularFile:s.isFile(),ownerMatches:s.uid===uid,singleLink:s.nlink===1,
        acceptedPermissions:!(s.mode&(privateFile?0o077:0o022)),
        nonemptyBoundedSize:Number.isSafeInteger(s.size)&&s.size>0&&s.size<=131072};
      if(!Object.values(gates).every(Boolean))throw Object.assign(Error("STOP"),{
        safeCode:"INPUT_FILE_REQUIRES_REVIEW",safeFacts:{input:privateFile?"PRIVATE_ENV":
          relative==="scripts/offline/start.sh"?"STARTER":relative.endsWith("src/index.ts")?"API_SOURCE":"API_PACKAGE",
          failedPredicates:Object.keys(gates).filter(k=>!gates[k])}});
      b=Buffer.alloc(s.size);let p=0;
      while(p<b.length){const n=fs.readSync(fd,b,p,b.length-p,p);check(n>0,"INPUT_CHANGED");p+=n;}
      check(same(s,fs.fstatSync(fd))&&same(s,fs.lstatSync(target)),"INPUT_CHANGED");
      return b.toString("utf8");
    }finally{b?.fill(0);if(fd!==undefined)fs.closeSync(fd);}
  };
  const run=(binary,args)=>execute(binary,args,{env:{HOME:home,PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C"},
    encoding:"utf8",timeout:3000,maxBuffer:524288,stdio:["ignore","pipe","pipe"]});
  const job=run("/bin/launchctl",["print","gui/"+uid+"/com.guardianposse.hub"]);
  check(!job.error&&!job.signal&&job.status===0&&typeof job.stdout==="string","HUB_JOB_UNAVAILABLE");
  const jobText=job.stdout,pid=Number(/^\tpid = (\d+)$/m.exec(jobText)?.[1]);
  check(Number.isSafeInteger(pid)&&pid>0&&/^\tworking directory = (.*)$/m.exec(jobText)?.[1]===root&&
    /^\targuments = \{\r?\n([\s\S]*?)^\t\}/m.exec(jobText)?.[1].split(/\r?\n/).some(s=>s.trim()===root+"/scripts/offline/start.sh"),
    "HUB_JOB_BINDING_REQUIRES_REVIEW");
  const blocks=[...jobText.matchAll(/^\t(?:inherited )?environment = \{\r?\n([\s\S]*?)^\t\}/gm)].map(m=>m[1]);
  const caller=Object.create(null);
  for(const block of blocks)for(const line of block.split(/\r?\n/)){
    if(!line.trim())continue;
    const m=/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=>\s*(.*?)\s*$/.exec(line);
    check(m&&!Object.hasOwn(caller,m[1])&&!/[\x00-\x1f\x7f]/.test(m[2]),"HUB_ENVIRONMENT_REQUIRES_REVIEW");
    caller[m[1]]=m[2];
  }
  check(!caller.OFFLINE_ENV_FILE||caller.OFFLINE_ENV_FILE===root+"/.env.offline","ALTERNATIVE_ENV_FILE_REQUIRES_REVIEW");
  const source=read("scripts/offline/start.sh"),config=read(".env.offline",true);
  check(crypto.createHash("sha256").update(source).digest("hex")===
    (deps.expectedStarterHash||"5ec9cd0c0d43b4bd18c725c3ff6e41860f44cd2421abb91ed42c59436d30019b"),
    "INSTALLED_STARTER_CHANGED");
  check(/^  SPIDERCLAW_LOCAL_COMMANDS=1 node "\$SOVEREIGN_RUNTIME_ENTRYPOINT" &$/m.test(source)&&
    /^  SPIDERCLAW_LOCAL_COMMANDS=1 pnpm --filter @workspace\/api-server run dev &$/m.test(source),
    "API_LAUNCH_LAYOUT_REQUIRES_REVIEW");
  const literal=parseDiagnosticEnv(config),env={HOME:home,...caller,...literal,SPIDERCLAW_LOCAL_COMMANDS:"1"};
  if(caller.PORT)env.PORT=caller.PORT;
  check(env.HOME===home,"CONFIGURED_HOME_DIFFERS");
  check(env.PORT==="18080","EXPECTED_API_PORT_CHANGED");
  check(typeof env.PATH==="string"&&env.PATH.split(":").every(p=>path.isAbsolute(p)&&!/[${}`\x00-\x20]/.test(p)),
    "LOADED_OR_CONFIGURED_PATH_REQUIRED");
  check(Object.hasOwn(literal,"DATABASE_URL")&&!!literal.DATABASE_URL,"PRIVATE_DATABASE_URL_REQUIRED");
  let db;
  try{db=new URL(env.DATABASE_URL);}catch{check(false,"DATABASE_URL_INVALID");}
  check(["postgres:","postgresql:"].includes(db.protocol)&&["localhost","127.0.0.1","[::1]"].includes(db.hostname),
    "DATABASE_NOT_EXPLICIT_LOCAL_POSTGRESQL");
  const databaseIdentityAdjustment={requested:deps.useVerifiedOsUserFallback===true,applied:false,
    source:"NONE",scope:"DIAGNOSTIC_CHILD_ENVIRONMENT_ONLY"};
  const verifiedOsUser=()=>{
    let account;
    try{account=(deps.userInfo||require("node:os").userInfo)();}catch{check(false,"VERIFIED_OS_USER_UNAVAILABLE");}
    check(account&&account.uid===uid&&typeof account.username==="string"&&
      account.username.length>0&&account.username.length<=256&&!/[\x00-\x1f\x7f]/.test(account.username),
      "VERIFIED_OS_USER_REQUIRES_REVIEW");
    return account.username;
  };
  if(databaseIdentityAdjustment.requested&&!db.username&&
    !(db.searchParams.getAll("user").at(-1)||"")&&!env.PGUSER&&!env.USER){
    env.USER=verifiedOsUser();databaseIdentityAdjustment.applied=true;
    databaseIdentityAdjustment.source="CURRENT_OS_ACCOUNT_VERIFIED_UID";
  }
  check(!env.BASH_ENV&&!env.ENV,"IMPLICIT_SHELL_HOOK_REQUIRES_REVIEW");
  const binary=name=>{
    for(const dir of env.PATH.split(":")){
      const target=path.join(dir,name);let real,s;
      try{real=fs.realpathSync(target);s=fs.statSync(real);}catch(e){if(e.code==="ENOENT")continue;throw e;}
      const predicates={locationAccepted:/^\/opt\/homebrew\/(?:Cellar|bin|opt)\//.test(real)||
          (name==="node"&&real===path.join(home,".hermes/node/bin/node")),
        regularFile:s.isFile(),ownerAccepted:[0,uid].includes(s.uid),
        notGroupOrOtherWritable:!(s.mode&0o022),anyExecutableBit:!!(s.mode&0o111)};
      if(!Object.values(predicates).every(Boolean))throw Object.assign(Error("STOP"),{
        safeCode:"EXECUTABLE_LOCATION_REQUIRES_REVIEW",safeFacts:{executable:name,
          failedPredicates:Object.keys(predicates).filter(k=>!predicates[k])}});
      return real;
    }
    throw Object.assign(Error("STOP"),{safeCode:"REQUIRED_EXISTING_EXECUTABLE_MISSING"});
  };
  const command=binary("node");
  const nodeBefore=fs.statSync(command);
  const protectedParents=(target,boundary,component)=>{
    let parent=boundary;
    for(const part of ["",...path.relative(boundary,path.dirname(target)).split("/").filter(Boolean)]){
      if(part)parent=path.join(parent,part);const s=fs.lstatSync(parent);
      if(!s.isDirectory()||s.isSymbolicLink()||![0,uid].includes(s.uid)||(s.mode&0o022))
        throw Object.assign(Error("STOP"),{safeCode:"EXECUTABLE_PARENT_REQUIRES_REVIEW",safeFacts:{
          component,directory:parent===boundary?"BOUNDARY":path.relative(boundary,parent),
          isDirectory:s.isDirectory(),symlink:s.isSymbolicLink(),ownerAccepted:[0,uid].includes(s.uid),
          groupOrOtherWritable:!!(s.mode&0o022)}});
    }
  };
  if(command===path.join(home,".hermes/node/bin/node"))protectedParents(command,home,"CONFIGURED_NODE");
  let args,branch,packageText,sourceEntry,cli,cliBefore,runtimeBefore,cwd=root;
  if(env.SOVEREIGN_RUNTIME_ENTRYPOINT){
    check(env.SOVEREIGN_RUNTIME_ENTRYPOINT===root+"/artifacts/api-server/dist/index.mjs",
      "RUNTIME_ENTRYPOINT_OVERRIDE_REQUIRES_REVIEW");
    protectedParents(env.SOVEREIGN_RUNTIME_ENTRYPOINT,root,"COMPILED_ENTRY");
    const s=fs.lstatSync(env.SOVEREIGN_RUNTIME_ENTRYPOINT);runtimeBefore=s;
    check(s.isFile()&&!s.isSymbolicLink()&&s.uid===uid&&s.size>0&&!(s.mode&0o022),"RUNTIME_ENTRYPOINT_REQUIRES_REVIEW");
    args=[env.SOVEREIGN_RUNTIME_ENTRYPOINT];branch="EXISTING_COMPILED_ENTRY";
  }else{
    packageText=read("artifacts/api-server/package.json");
    const pkg=JSON.parse(packageText);
    check(pkg.name==="@workspace/api-server"&&pkg.scripts?.dev==="NODE_ENV=development tsx ./src/index.ts"&&
      !pkg.scripts.predev&&!pkg.scripts.postdev,"API_DEV_SCRIPT_REQUIRES_REVIEW");
    sourceEntry=read("artifacts/api-server/src/index.ts");
    cli=fs.realpathSync(path.join(root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs"));
    check(cli.startsWith(root+"/")&&cli.endsWith("/tsx/dist/cli.mjs"),"LOCAL_TSX_CLI_OUTSIDE_HUB");
    protectedParents(cli,root,"LOCAL_TSX_CLI");
    cliBefore=fs.lstatSync(cli);
    check(cliBefore.isFile()&&!cliBefore.isSymbolicLink()&&[0,uid].includes(cliBefore.uid)&&
      cliBefore.size>0&&!(cliBefore.mode&0o022),"LOCAL_TSX_CLI_METADATA_REQUIRES_REVIEW");
    args=[cli,"./src/index.ts"];cwd=path.join(root,"artifacts/api-server");
    env.NODE_ENV="development";branch="EXISTING_API_DEV_LEAF_WITHOUT_PNPM_OR_SHELL_WRAPPER";
  }
  const prior=run("/bin/launchctl",["print","gui/"+uid+"/com.guardianposse.api-server"]);
  check(!prior.error&&!prior.signal&&prior.status!==0,"LEGACY_API_JOB_MUST_REMAIN_UNLOADED");
  const table=run("/bin/ps",["-axo","pid=,ppid=,uid=,comm="]);
  check(!table.error&&!table.signal&&table.status===0&&typeof table.stdout==="string","PROCESS_METADATA_UNAVAILABLE");
  const rows=table.stdout.trim().split(/\r?\n/);
  check(rows.length<=8192,"PROCESS_BOUND_EXCEEDED");
  const own=rows.map(s=>/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(s)).filter(m=>m&&Number(m[3])===uid);
  const selected=new Set([pid]);
  for(let d=0;d<8;d++)for(const m of own)if(selected.has(Number(m[2])))selected.add(Number(m[1]));
  check(selected.size<=48&&!own.some(m=>selected.has(Number(m[2]))&&!selected.has(Number(m[1]))),"HUB_PROCESS_BOUND_EXCEEDED");
  for(const m of own.filter(m=>selected.has(Number(m[1]))&&/^(node|pnpm|sh|bash)$/.test(path.basename(m[4])))){
    if(Number(m[1])===pid)continue;
    const cwd=run("/usr/sbin/lsof",["-a","-p",m[1],"-d","cwd","-Fn"]);
    check(!cwd.error&&!cwd.signal&&cwd.status===0&&typeof cwd.stdout==="string","CHILD_CWD_UNAVAILABLE");
    const paths=cwd.stdout.split(/\r?\n/).filter(s=>s.startsWith("n")).map(s=>s.slice(1));
    check(paths.length===1&&paths[0]!==root+"/artifacts/api-server","EXISTING_API_DIRECTORY_PROCESS");
    const cmd=run("/bin/ps",["-p",m[1],"-o","command="]);
    check(!cmd.error&&!cmd.signal&&cmd.status===0&&typeof cmd.stdout==="string","CHILD_COMMAND_UNAVAILABLE");
    check(!cmd.stdout.includes("@workspace/api-server")&&!cmd.stdout.includes("/artifacts/api-server/"),
      "EXISTING_API_COMMAND_PROCESS");
  }
  const listeners=run("/usr/sbin/lsof",["-nP","-iTCP:18080","-sTCP:LISTEN","-Fp"]);
  check(!listeners.error&&!listeners.signal&&listeners.status===1&&!listeners.stdout?.trim()&&!listeners.stderr?.trim(),
    "API_LISTENER_PRESENT_OR_CHECK_UNAVAILABLE");
  const recheck=()=>{
    check(source===read("scripts/offline/start.sh")&&config===read(".env.offline",true)&&
      (!packageText||packageText===read("artifacts/api-server/package.json"))&&
      (!sourceEntry||sourceEntry===read("artifacts/api-server/src/index.ts")),"INPUTS_CHANGED");
    if(databaseIdentityAdjustment.applied)check(verifiedOsUser()===env.USER,"OS_IDENTITY_CHANGED");
    check(binary("node")===command&&same(nodeBefore,fs.statSync(command)),"CONFIGURED_NODE_CHANGED");
    if(command===path.join(home,".hermes/node/bin/node"))protectedParents(command,home,"CONFIGURED_NODE");
    if(cli){protectedParents(cli,root,"LOCAL_TSX_CLI");
      check(cli===fs.realpathSync(path.join(root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs"))&&
        same(cliBefore,fs.lstatSync(cli)),"LOCAL_TSX_CLI_CHANGED");}
    if(runtimeBefore){protectedParents(env.SOVEREIGN_RUNTIME_ENTRYPOINT,root,"COMPILED_ENTRY");
      check(same(runtimeBefore,fs.lstatSync(env.SOVEREIGN_RUNTIME_ENTRYPOINT)),"COMPILED_ENTRY_CHANGED");}
    const current=run("/bin/launchctl",["print","gui/"+uid+"/com.guardianposse.hub"]);
    check(!current.error&&!current.signal&&current.status===0&&typeof current.stdout==="string"&&
      Number(/^\tpid = (\d+)$/m.exec(current.stdout)?.[1])===pid&&
      /^\tworking directory = (.*)$/m.exec(current.stdout)?.[1]===root&&
      [...current.stdout.matchAll(/^\t(?:inherited )?environment = \{\r?\n([\s\S]*?)^\t\}/gm)]
        .map(m=>m[1]).join("\0")===blocks.join("\0"),"HUB_JOB_CHANGED");
  };
  recheck();
  return {home,uid,cwd,command,args,env,branch,recheck,databaseIdentityAdjustment};
}

function inspectDeclaredApiExecutables(deps={}) {
  const fs=deps.fs||require("node:fs"),path=require("node:path");
  const home=deps.home||require("node:os").homedir(),uid=deps.uid??process.getuid?.();
  const root=path.join(home,"GuardianPosseHub"),out={status:"READ_ONLY_EXECUTABLE_METADATA",
    apiLaunchAttempted:false,selectedToolsInvokedAsSubprocesses:false,attemptMarkerCreated:false,
    filesystemChanges:false,servicesChanged:false,configurationValuesReturned:false};
  const check=(ok,code)=>{if(!ok)throw Object.assign(Error("STOP"),{safeCode:code});};
  const safe=e=>e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE");
  const location=p=>{
    const v=p.startsWith(home+"/")?"$HOME"+p.slice(home.length):
      /^\/(?:opt\/homebrew|usr\/local|usr\/bin|bin)\//.test(p)?p:"PATH_WITHHELD";
    return v.length<=512&&/^(?:\$HOME|\/)[A-Za-z0-9_./@+ -]*$/.test(v)?v:"PATH_WITHHELD";
  };
  let fd,b;
  try{
    check((deps.platform||process.platform)==="darwin"&&Number.isInteger(uid)&&uid>0&&
      path.isAbsolute(home)&&home!=="/"&&!/[\x00-\x1f\x7f]/.test(home),"NATIVE_MAC_USER_REQUIRED");
    for(const p of [home,root]){const s=fs.lstatSync(p);
      check(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===uid&&!(s.mode&0o022),"DIRECTORY_REQUIRES_REVIEW");}
    const r=(deps.execute||require("node:child_process").spawnSync)("/bin/launchctl",
      ["print","gui/"+uid+"/com.guardianposse.hub"],{env:{HOME:home,PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C"},
        encoding:"utf8",timeout:3000,maxBuffer:131072,stdio:["ignore","pipe","pipe"]});
    check(!r.error&&!r.signal&&r.status===0&&typeof r.stdout==="string"&&
      /^\tworking directory = (.*)$/m.exec(r.stdout)?.[1]===root,"HUB_JOB_BINDING_UNAVAILABLE");
    const blocks=[...r.stdout.matchAll(/^\t(?:inherited )?environment = \{\r?\n([\s\S]*?)^\t\}/gm)].map(m=>m[1]);
    const values=key=>blocks.flatMap(block=>block.split(/\r?\n/).map(s=>
      new RegExp("^\\s*"+key+"\\s*=>\\s*(.*?)\\s*$").exec(s)?.[1]).filter(s=>s!==undefined));
    const paths=values("PATH"),alternate=values("OFFLINE_ENV_FILE");
    check(alternate.length<=1&&alternate.every(p=>!p||p===root+"/.env.offline"),"ALTERNATIVE_ENV_FILE_REQUIRES_REVIEW");
    check(paths.length<=1,"AMBIGUOUS_CALLER_PATH");
    const target=path.join(root,".env.offline");
    fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    const before=fs.fstatSync(fd),same=(a,z)=>["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k=>a[k]===z[k]);
    check(before.isFile()&&before.uid===uid&&before.nlink===1&&!(before.mode&0o077)&&
      Number.isSafeInteger(before.size)&&before.size>0&&before.size<=131072,"PRIVATE_CONFIG_REQUIRES_REVIEW");
    b=Buffer.alloc(before.size);let pos=0;
    while(pos<b.length){const n=fs.readSync(fd,b,pos,b.length-pos,pos);check(n>0,"CONFIG_CHANGED");pos+=n;}
    check(same(before,fs.fstatSync(fd))&&same(before,fs.lstatSync(target)),"CONFIG_CHANGED");
    const env=parseDiagnosticEnv(b.toString("utf8")),selected=Object.hasOwn(env,"PATH")?env.PATH:paths[0];
    check(typeof selected==="string"&&selected.length<=8192&&selected.split(":").length<=32&&
      selected.split(":").every(p=>path.isAbsolute(p)&&!/[${}`\x00-\x20]/.test(p)),"DECLARED_PATH_REQUIRES_REVIEW");
    const interpreter=fs.realpathSync(deps.nodePath||process.execPath);
    out.readerInterpreter=location(interpreter);out.selection="FIRST_EXISTING_CANDIDATE_AS_IN_STOPPED_RUNNER";
    out.executables=["node","pnpm"].map(role=>{
      for(const dir of selected.split(":")){
        const candidate=path.join(dir,role);let real,s;
        try{real=fs.realpathSync(candidate);s=fs.statSync(real);}catch(e){if(e.code==="ENOENT")continue;
          return {role,status:"METADATA_UNAVAILABLE",reason:safe(e)};}
        let executableByCurrentUser=false;
        try{fs.accessSync(real,fs.constants.X_OK);executableByCurrentUser=true;}catch{}
        const gates={locationAccepted:/^\/opt\/homebrew\/(?:Cellar|bin|opt)\//.test(real),
          regularFile:s.isFile(),ownerAccepted:[0,uid].includes(s.uid),
          notGroupOrOtherWritable:!(s.mode&0o022),anyExecutableBit:!!(s.mode&0o111)};
        return {role,status:"METADATA_OBSERVED",candidate:location(candidate),resolved:location(real),
          mode:(s.mode&0o7777).toString(8),ownerUID:s.uid,linkCount:s.nlink,bytes:s.size,
          executableByCurrentUser,matchesReaderInterpreter:real===interpreter,
          corepackPathObserved:/(?:^|\/)corepack(?:\/|$)/.test(real),
          failedOriginalPredicates:Object.keys(gates).filter(k=>!gates[k])};
      }
      return {role,status:"NO_EXISTING_CANDIDATE"};
    });
    check(same(before,fs.fstatSync(fd))&&same(before,fs.lstatSync(target)),"CONFIG_CHANGED");
    out.metadataIsNotRuntimeQualification=true;return out;
  }catch(e){return {...out,status:"EXECUTABLE_METADATA_STOPPED",reason:safe(e),rawErrorsReturned:false};}
  finally{b?.fill(0);if(fd!==undefined)try{fs.closeSync(fd);}catch{}}
}

async function runBoundedApiDiagnostic(attemptId,deps={}) {
  const fs=deps.fs||require("node:fs"),path=require("node:path");
  const out={status:"API_DIAGNOSTIC_STOPPED",stage:"PREPARE",apiLaunchAttempted:false,
    maximumRunSeconds:60,maximumRetainedOutputBytes:32768,rawOutputReturned:false,
    hubOrNginxRestarted:false,installersOrDatabaseRepairCommandsRun:false,
    databaseAndBackgroundSideEffectsPossible:true,cleanupScope:"OWN_PROCESS_GROUP_ONLY"};
  const check=(ok,code)=>{if(!ok)throw Object.assign(Error("STOP"),{safeCode:code});};
  let marker,child,watch,finish,signalHandler,privateOutput,finished=false;
  let stdout=Buffer.alloc(0),stderr=Buffer.alloc(0),stdoutBytes=0,stderrBytes=0,exitCode=null,exitSignal=null;
  let stdoutEnded=false,stderrEnded=false;
  const kill=deps.kill||process.kill.bind(process),sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const alive=pid=>{try{kill(-pid,0);return true;}catch(e){if(e.code==="ESRCH")return false;throw e;}};
  const signal=(pid,s)=>{try{kill(-pid,s);}catch(e){if(e.code!=="ESRCH")throw e;}};
  try{
    const plan=(deps.prepare||prepareApiDiagnostic)(deps);
    out.branch=plan.branch;out.environmentBinding="DECLARED_JOB_AND_LITERAL_FILE_NOT_LIVE_PROCESS_ENVIRONMENT";
    out.databaseIdentityAdjustment=plan.databaseIdentityAdjustment||{requested:false,applied:false,
      source:"NONE",scope:"DIAGNOSTIC_CHILD_ENVIRONMENT_ONLY"};
    if(out.databaseIdentityAdjustment.applied)
      out.environmentBinding="DECLARED_JOB_AND_LITERAL_FILE_PLUS_VERIFIED_OS_USER_NOT_LIVE_ENVIRONMENT_ATTESTATION";
    out.sourceTrust="KNOWN_STARTER_ONLY_NOT_FULL_DEPENDENCY_ATTESTATION";
    out.packageManagerInvoked=false;out.packageManagerStartupPathTested=false;
    out.stage="EXCLUSIVE_PORT_PROBE";
    await (deps.probe||(()=>new Promise((resolve,reject)=>{
      const server=require("node:net").createServer();
      const t=setTimeout(()=>{try{server.close();}catch{}reject(Object.assign(Error("STOP"),{safeCode:"PORT_PROBE_TIMEOUT"}));},2000);
      server.once("error",()=>{clearTimeout(t);reject(Object.assign(Error("STOP"),{safeCode:"API_PORT_NOT_EXCLUSIVELY_AVAILABLE"}));});
      server.listen({host:"0.0.0.0",port:18080,exclusive:true},()=>server.close(e=>{
        clearTimeout(t);e?reject(e):resolve();
      }));
    })))();
    out.stage="ONE_ATTEMPT_MARKER";
    check(/^[a-f0-9-]{36}$/.test(attemptId),"INVALID_ATTEMPT_ID");
    const name=".gp-api-diagnostic-"+attemptId+".attempt";
    marker=fs.openSync(path.join(plan.home,name),fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
    fs.writeFileSync(marker,JSON.stringify({phase:"CONSUMED",createdAt:new Date().toISOString()})+"\n");
    fs.fsyncSync(marker);out.privateAttemptMarker=name;
    plan.recheck();out.stage="PRIVATE_LOG_SETUP";out.privateLogs={};
    privateOutput=createPrivateApiOutput(plan.home,attemptId,out.privateLogs,{fs,uid:plan.uid??process.getuid?.()});
    plan.recheck();out.stage="BOUNDED_API_START";out.apiLaunchAttempted=true;
    const completed=new Promise(resolve=>{finish=reason=>{if(!finished){finished=true;resolve(reason);}};});
    signalHandler=()=>finish("OPERATOR_INTERRUPTED");
    for(const s of ["SIGINT","SIGTERM","SIGHUP"])process.on(s,signalHandler);
    watch=setTimeout(()=>finish("DIAGNOSTIC_DEADLINE"),deps.durationMs||60000);
    child=(deps.spawn||require("node:child_process").spawn)(plan.command,plan.args,{
      cwd:plan.cwd,env:plan.env,detached:true,shell:false,stdio:["ignore","pipe","pipe"]});
    child.on("error",e=>{
      out.spawnErrorCode=["ENOENT","EACCES","EPERM","EMFILE","ENFILE"].includes(e?.code)?e.code:"SPAWN_UNAVAILABLE";
      finish("SPAWN_ERROR");
    });
    child.on("exit",(code,s)=>{exitCode=code;exitSignal=s;finish("API_PROCESS_EXITED");});
    child.stdout.on("error",()=>finish("OUTPUT_STREAM_ERROR"));
    child.stderr.on("error",()=>finish("OUTPUT_STREAM_ERROR"));
    child.stdout.on("end",()=>{stdoutEnded=true;});
    child.stderr.on("end",()=>{stderrEnded=true;});
    out.processGroupId=child.pid||null;
    if(child.pid){fs.writeFileSync(marker,JSON.stringify({phase:"SPAWNED",processGroupId:child.pid})+"\n");fs.fsyncSync(marker);}
    child.stdout.on("data",b=>{stdoutBytes+=b.length;stdout=Buffer.concat([stdout,b]).subarray(0,16384);
      if(!privateOutput.append("stdout",b))finish("PRIVATE_LOG_WRITE_FAILED");
      if(stdoutBytes+stderrBytes>1048576)finish("OUTPUT_LIMIT");});
    child.stderr.on("data",b=>{stderrBytes+=b.length;stderr=Buffer.concat([stderr,b]).subarray(0,16384);
      if(!privateOutput.append("stderr",b))finish("PRIVATE_LOG_WRITE_FAILED");
      if(stdoutBytes+stderrBytes>1048576)finish("OUTPUT_LIMIT");});
    out.completionReason=await completed;clearTimeout(watch);
    await sleep(100);out.exitCode=exitCode;out.exitSignal=exitSignal;
    out.stage="OWN_GROUP_CLEANUP";
    check(!child.pid||child.pid!==process.pid,"PROCESS_GROUP_BINDING_UNAVAILABLE");
    if(child.pid&&alive(child.pid)){
      signal(child.pid,"SIGTERM");
      for(let i=0;i<15&&alive(child.pid);i++)await sleep(100);
      if(alive(child.pid))signal(child.pid,"SIGKILL");
      for(let i=0;i<20&&alive(child.pid);i++)await sleep(100);
    }
    out.ownProcessGroupGone=!child.pid||!alive(child.pid);
    for(let i=0;i<5&&(!stdoutEnded||!stderrEnded);i++)await sleep(100);
    out.outputStreamsDrained=stdoutEnded&&stderrEnded;
    child.stdout.destroy();child.stderr.destroy();
    check(out.ownProcessGroupGone,"PROCESS_GROUP_TERMINATION_UNVERIFIED");
    check(out.outputStreamsDrained,"OUTPUT_DRAIN_UNVERIFIED");
    privateOutput.close({stdout:stdoutBytes,stderr:stderrBytes,drained:true});
    check(out.privateLogs.verifiedAtClose,"PRIVATE_LOG_RETENTION_UNVERIFIED");
    out.exitCode=exitCode;out.exitSignal=exitSignal;
    const classify=deps.classify||classifyHubStartupTail;
    const interpretation="FRESH_DIAGNOSTIC_OUTPUT_NOT_PERSISTENT_RUNTIME_READY_PROOF";
    out.stdout={...classify(stdout,false),interpretation,bytesObserved:stdoutBytes,bytesRetained:stdout.length,truncated:stdoutBytes>stdout.length};
    out.stderr={...classify(stderr,false),interpretation,bytesObserved:stderrBytes,bytesRetained:stderr.length,truncated:stderrBytes>stderr.length};
    out.runtimeReadyNotEstablished=true;out.status="BOUNDED_API_DIAGNOSTIC_COMPLETE";out.stage="COMPLETE";
    out.doNotRetryWithoutNewApproval=true;
    fs.writeFileSync(marker,JSON.stringify({phase:"GROUP_EXIT_VERIFIED",processGroupId:child.pid||null})+"\n");
    fs.fsyncSync(marker);return out;
  }catch(e){
    if(child?.pid&&!out.ownProcessGroupGone){
      try{signal(child.pid,"SIGKILL");for(let i=0;i<20&&alive(child.pid);i++)await sleep(100);
        out.ownProcessGroupGone=!alive(child.pid);}catch{out.ownProcessGroupGone=false;}
      child.stdout?.destroy();child.stderr?.destroy();
    }
    return {...out,reason:e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR","EEXIST"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE"),
      ...(e?.safeFacts?{inputMetadata:e.safeFacts}:{}),
      rawErrorsReturned:false,doNotRetryWithoutNewApproval:marker!==undefined||out.apiLaunchAttempted||e?.code==="EEXIST"};
  }finally{
    if(watch)clearTimeout(watch);
    if(signalHandler)for(const s of ["SIGINT","SIGTERM","SIGHUP"])process.removeListener(s,signalHandler);
    privateOutput?.close({stdout:stdoutBytes,stderr:stderrBytes,drained:stdoutEnded&&stderrEnded});
    stdout.fill(0);stderr.fill(0);if(marker!==undefined)try{fs.closeSync(marker);}catch{}
  }
}
function nativeCommand(attemptId=require("node:crypto").randomUUID(),options={}){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_BOUNDED_API_DIAGNOSTIC\'\n'+
    [classifyHubStartupTail,parseDiagnosticEnv,prepareApiDiagnostic,createPrivateApiOutput,runBoundedApiDiagnostic].map(f=>f.toString()).join("\n")+
    "\nrunBoundedApiDiagnostic("+JSON.stringify(attemptId)+","+
    JSON.stringify({useVerifiedOsUserFallback:options.useVerifiedOsUserFallback===true})+
    ").then(r=>console.log(JSON.stringify(r,null,2)));\nGP_BOUNDED_API_DIAGNOSTIC\n";
}
function inspectApiDevInputMetadata(deps={}){
  const fs=deps.fs||require("node:fs"),path=require("node:path");
  const home=deps.home||require("node:os").homedir(),uid=deps.uid??process.getuid?.();
  const root=path.join(home,"GuardianPosseHub"),out={status:"READ_ONLY_DEV_INPUT_METADATA",
    apiLaunchAttempted:false,attemptMarkerCreated:false,filesystemChanges:false,
    servicesChanged:false,fileContentsRead:false,rawErrorsReturned:false};
  const safe=e=>["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)?e.code:"METADATA_UNAVAILABLE";
  try{
    if((deps.platform||process.platform)!=="darwin"||!Number.isInteger(uid)||uid<=0||
      !path.isAbsolute(home)||home==="/"||/[\x00-\x1f\x7f]/.test(home))
      return {...out,status:"DEV_INPUT_METADATA_STOPPED",reason:"NATIVE_MAC_USER_REQUIRED"};
    for(const p of [home,root]){
      const s=fs.lstatSync(p);
      if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==uid||(s.mode&0o022))
        return {...out,status:"DEV_INPUT_METADATA_STOPPED",reason:"HOME_OR_HUB_DIRECTORY_REQUIRES_REVIEW"};
    }
    out.inputs=[
      ["API_PACKAGE","artifacts/api-server/package.json",true],
      ["API_SOURCE","artifacts/api-server/src/index.ts",true],
      ["LOCAL_TSX_CLI","artifacts/api-server/node_modules/tsx/dist/cli.mjs",false]
    ].map(([input,relative,strict])=>{
      try{
        const target=path.join(root,relative),alias=fs.lstatSync(target),real=fs.realpathSync(target);
        if(!real.startsWith(root+"/"))return {input,status:"RESOLVED_OUTSIDE_HUB_WITHHELD"};
        const s=fs.lstatSync(real),gates={regularFile:s.isFile(),
          nonSymlinkSource:!strict||!alias.isSymbolicLink(),
          ownerAccepted:strict?s.uid===uid:[0,uid].includes(s.uid),
          acceptedPermissions:!(s.mode&0o022),singleLink:!strict||s.nlink===1,
          nonemptyBoundedSize:Number.isSafeInteger(s.size)&&s.size>0&&(!strict||s.size<=131072),
          expectedCliLocation:strict||real.endsWith("/tsx/dist/cli.mjs")};
        const blockingDirectories=[],seen=new Set();
        for(const entry of strict?[target,real]:[real]){
          const parts=path.relative(root,path.dirname(entry)).split("/").filter(Boolean);
          if(parts.length>16)return {input,status:"PARENT_BOUND_EXCEEDED"};
          let parent=root;
          for(const part of ["",...parts]){
            if(part)parent=path.join(parent,part);
            if(seen.has(parent))continue;seen.add(parent);
            const d=fs.lstatSync(parent),ownerAccepted=strict?d.uid===uid:[0,uid].includes(d.uid);
            if(!d.isDirectory()||d.isSymbolicLink()||!ownerAccepted||(d.mode&0o022))
              blockingDirectories.push({relative:parent===root?"HUB_ROOT":path.relative(root,parent),
                mode:(d.mode&0o7777).toString(8),directory:d.isDirectory(),symlink:d.isSymbolicLink(),
                ownerAccepted,groupWritable:!!(d.mode&0o020),otherWritable:!!(d.mode&0o002)});
          }
        }
        return {input,status:"METADATA_OBSERVED",declaredPathResolvesElsewhere:target!==real,
          mode:(s.mode&0o7777).toString(8),
          ownerAccepted:gates.ownerAccepted,links:s.nlink,bytes:s.size,
          groupWritable:!!(s.mode&0o020),otherWritable:!!(s.mode&0o002),
          blockingFilePredicates:Object.keys(gates).filter(k=>!gates[k]),blockingDirectories};
      }catch(e){return {input,status:"METADATA_UNAVAILABLE",reason:safe(e)};}
    });
    out.metadataIsNotRuntimeQualification=true;return out;
  }catch(e){return {...out,status:"DEV_INPUT_METADATA_STOPPED",reason:safe(e)};}
}
function devInputMetadataCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_DEV_INPUT_METADATA\'\n'+
    inspectApiDevInputMetadata.toString()+
    '\nconsole.log(JSON.stringify(inspectApiDevInputMetadata(),null,2));\nGP_DEV_INPUT_METADATA\n';
}
function executableMetadataCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_API_EXECUTABLE_METADATA\'\n'+
    parseDiagnosticEnv.toString()+"\n"+inspectDeclaredApiExecutables.toString()+
    '\nconsole.log(JSON.stringify(inspectDeclaredApiExecutables(),null,2));\nGP_API_EXECUTABLE_METADATA\n';
}
module.exports={parseDiagnosticEnv,prepareApiDiagnostic,runBoundedApiDiagnostic,nativeCommand,
  inspectDeclaredApiExecutables,executableMetadataCommand,inspectApiDevInputMetadata,devInputMetadataCommand};
