"use strict";

function inspectGatewayPorts(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const execute = deps.execute || require("node:child_process").spawnSync;
  const base = "/opt/homebrew/etc/nginx", hub = path.join(home, "GuardianPosseHub");
  const out = { status: "READ_ONLY_GATEWAY_PORT_REVIEW", filesWritten: false, servicesChanged: false,
    nginxExecuted: false, databaseConnected: false, applicationRequestsMade: false,
    rawConfigurationReturned: false, configuredCredentialsReturned: false,
    evidenceScope: "CONFIGURATION_ON_DISK_NOT_LOADED_NGINX_OR_API_SESSION_ATTESTATION" };
  const stop = code => { throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const check = (ok, code) => { if (!ok) stop(code); };
  const same = (a,b) => ["dev","ino","uid","mode","size","mtimeMs","ctimeMs","nlink"].every(k => a[k] === b[k]);
  const safe = e => e?.safeCode || (["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code) ? e.code : "CHECK_UNAVAILABLE");
  const read = (target, boundary, privateFile = false) => {
    check(target.startsWith(boundary + "/"), "PATH_OUTSIDE_APPROVED_CONFIGURATION_SCOPE");
    let parent = boundary;
    for (const part of ["", ...path.relative(boundary,path.dirname(target)).split("/").filter(Boolean)]) {
      if (part) parent = path.join(parent,part);
      const d = fs.lstatSync(parent);
      check(d.isDirectory() && !d.isSymbolicLink() && [0,uid].includes(d.uid) && !(d.mode & 0o022), "CONFIG_DIRECTORY_REQUIRES_REVIEW");
    }
    let fd;
    try {
      fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const s = fs.fstatSync(fd);
      check(s.isFile() && [0,uid].includes(s.uid) && s.nlink === 1 && Number.isSafeInteger(s.size) &&
        s.size >= 0 && (!privateFile || s.size > 0) &&
        s.size <= 131072 && !(s.mode & (privateFile ? 0o077 : 0o022)) &&
        (!privateFile || s.uid === uid), "CONFIG_FILE_REQUIRES_REVIEW");
      const b = Buffer.alloc(s.size); let p = 0;
      while (p < b.length) { const n = fs.readSync(fd,b,p,b.length-p,p); check(n > 0,"CONFIG_CHANGED"); p += n; }
      check(same(s,fs.fstatSync(fd)) && same(s,fs.lstatSync(target)), "CONFIG_CHANGED");
      return b.toString("utf8");
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  };
  const loaded = label => {
    try {
      const r = execute("/bin/launchctl",["print","gui/"+uid+"/"+label],{
        env:{HOME:home,PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C"},encoding:"utf8",
        timeout:3000,maxBuffer:131072,stdio:["ignore","pipe","pipe"]});
      return !r.error && !r.signal && r.status === 0 && typeof r.stdout === "string" ? r.stdout : null;
    } catch { return null; }
  };
  const port = s => /^\d{1,5}$/.test(s) && Number(s)>0 && Number(s)<=65535 ? Number(s) : null;
  let hubPort = null;
  try {
    check((deps.platform || process.platform)==="darwin" && Number.isInteger(uid) && uid>0 &&
      path.isAbsolute(home) && home!=="/" && !/[\x00-\x1f\x7f]/.test(home), "NATIVE_MAC_USER_REQUIRED");
    const text = loaded("com.guardianposse.hub");
    check(text !== null, "LOADED_HUB_DEFINITION_UNAVAILABLE");
    check(/^\tworking directory = (.*)$/m.exec(text)?.[1] === hub, "HUB_ROOT_BINDING_REQUIRES_REVIEW");
    const blocks = [...text.matchAll(/^\t(?:inherited )?environment = \{\r?\n([\s\S]*?)^\t\}/gm)].map(m=>m[1]);
    const values = key => blocks.flatMap(b => b.split(/\r?\n/).map(s =>
      new RegExp("^\\s*"+key+"\\s*(?:=>|=)\\s*(.*?)\\s*$").exec(s)?.[1]).filter(v=>v!==undefined));
    const overrides = values("OFFLINE_ENV_FILE");
    check(overrides.every(v=>v===path.join(hub,".env.offline")), "ALTERNATIVE_ENV_FILE_REQUIRES_REVIEW");
    const config = read(path.join(hub,".env.offline"),hub,true);
    const rows = config.split(/\r?\n/).filter(s=>/^\s*(?:export\s+)?PORT\s*=/.test(s));
    check(rows.length<=1, "DUPLICATED_API_PORT_SETTING");
    const literal = rows.length ? rows[0].replace(/^\s*(?:export\s+)?PORT\s*=\s*/,"").trim().replace(/^(['"])(\d+)\1$/,"$2") : null;
    const declared = literal===null ? null : port(literal), callerValues=values("PORT");
    check((literal===null || declared!==null) && callerValues.length<=1 &&
      callerValues.every(v=>port(v)!==null), "NON_LITERAL_API_PORT_REQUIRES_REVIEW");
    hubPort = callerValues.length ? port(callerValues[0]) : declared;
    out.hubPort = { envFilePort:declared, loadedJobPort:callerValues.length?port(callerValues[0]):null,
      candidatePort:hubPort, defaultNotInferred:true,
      precedence:"CALLER_PORT_PRECEDENCE_REQUIRES_INSTALLED_LAUNCHER_REVIEW" };
  } catch(e) { out.hubPort={status:"STOPPED",reason:safe(e)}; }
  const endpoints=[], seen=new Set(), incomplete=[], snapshots=[];
  let total=0;
  // Parse directive boundaries without returning headers, route names, tokens or unknown text.
  const directives = text => {
    const rows=[]; let words=[], word="", quote="", escaped=false, comment=false, started=false;
    const flush=()=>{if(started){words.push(word);word="";started=false;}};
    for(const c of text){
      if(comment){if(c==="\n")comment=false;else continue;}
      if(escaped){word+=c;started=true;escaped=false;continue;}
      if(c==="\\"){escaped=true;continue;}
      if(quote){if(c===quote)quote="";else word+=c;continue;}
      if(c==='"'||c==="'"){quote=c;started=true;continue;}
      if(c==="#"){flush();comment=true;continue;}
      if(/\s/.test(c)){flush();continue;}
      if(";{}".includes(c)){flush();if(words.length)rows.push(words);words=[];continue;}
      word+=c;started=true;
    }
    check(!quote&&!escaped&&!word&&!words.length,"NGINX_SYNTAX_REQUIRES_PRIVATE_REVIEW");
    return rows;
  };
  const visit = (target,depth=0) => {
    check(depth<=8 && seen.size<32, "INCLUDE_BOUND_EXCEEDED");
    check(target.startsWith(base+"/"), "INCLUDE_OUTSIDE_APPROVED_SCOPE");
    check(!seen.has(target),"REPEATED_INCLUDE_REQUIRES_REVIEW"); seen.add(target);
    const text=read(target,base); total+=Buffer.byteLength(text); check(total<=524288,"CONFIG_BYTE_BOUND_EXCEEDED");
    snapshots.push([target,text]);
    for(const words of directives(text)){
      const [name,...args]=words;
      if(name==="include"){
        if(args.length!==1||/[$?[\]]/.test(args[0])){incomplete.push("UNSUPPORTED_INCLUDE");continue;}
        const selected=path.resolve(base,args[0]), dir=path.dirname(selected), pattern=path.basename(selected);
        if(!selected.startsWith(base+"/")){incomplete.push("OUTSIDE_SCOPE_INCLUDE");continue;}
        if(dir.includes("*")){incomplete.push("UNSUPPORTED_INCLUDE");continue;}
        try {
          if(!pattern.includes("*"))visit(selected,depth+1);
          else {
            // Verify every included-directory component before listing.
            let cursor=base;
            for(const part of ["",...path.relative(base,dir).split("/").filter(Boolean)]){
              if(part)cursor=path.join(cursor,part);const s=fs.lstatSync(cursor);
              check(s.isDirectory()&&!s.isSymbolicLink()&&[0,uid].includes(s.uid)&&!(s.mode&0o022),"INCLUDE_DIRECTORY_REQUIRES_REVIEW");
            }
            const names=fs.readdirSync(dir);check(names.length<=128,"INCLUDE_DIRECTORY_BOUND_EXCEEDED");
            const re=new RegExp("^"+pattern.split("*").map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join(".*")+"$");
            for(const n of names.filter(n=>re.test(n)).sort())visit(path.join(dir,n),depth+1);
          }
        }catch(e){incomplete.push(safe(e));}
      }
      if(name==="proxy_pass"||name==="server"){
        const raw=args[0]||"", direct=name==="proxy_pass";
        const m=(direct?/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]):(\d{1,5})(?:\/[^?#\s]*)?$/:/^(localhost|127\.0\.0\.1|\[::1\]):(\d{1,5})$/).exec(raw);
        if(m&&port(m[2])){
          check(endpoints.length<64,"ENDPOINT_BOUND_EXCEEDED");
          endpoints.push({kind:direct?"DIRECT_PROXY_CANDIDATE":"SERVER_DIRECTIVE_CANDIDATE",
            host:m[1],port:port(m[2]),matchesHubCandidatePort:hubPort===null?null:port(m[2])===hubPort});
        }
        else if(direct)incomplete.push("NON_LITERAL_OR_NON_LOOPBACK_PROXY_NOT_PROJECTED");
      }
    }
  };
  try {
    check((deps.platform||process.platform)==="darwin"&&Number.isInteger(uid)&&uid>0,"NATIVE_MAC_USER_REQUIRED");
    const job=loaded("homebrew.mxcl.nginx");
    const args=/^\targuments = \{\r?\n([\s\S]*?)^\t\}/m.exec(job||"")?.[1].split(/\r?\n/).map(s=>s.trim()).filter(Boolean)||[];
    check(!args.includes("-p")&&!args.some(s=>s.startsWith("-c")&&s!=="-c"),"CUSTOM_NGINX_SELECTION_REQUIRES_REVIEW");
    const global=args.indexOf("-g");
    check((global<0||args[global+1]==="daemon off;")&&!args.some(s=>s.startsWith("-g")&&s!=="-g"),
      "CUSTOM_NGINX_GLOBAL_DIRECTIVES_REQUIRE_REVIEW");
    const i=args.indexOf("-c"), selected=i<0?path.join(base,"nginx.conf"):args[i+1];
    check(selected===path.join(base,"nginx.conf"),"CUSTOM_NGINX_SELECTION_REQUIRES_REVIEW");
    visit(selected);
    for(const [target,text] of snapshots)check(read(target,base)===text,"CONFIG_CHANGED");
    out.nginx={jobDefinitionObserved:job!==null,selection:i<0?"HOMEBREW_DEFAULT_CONFIG_CANDIDATE":"JOB_EXPLICIT_CONFIG",
      filesRead:snapshots.length,emptyConfigurationFiles:snapshots.filter(([,text])=>text.length===0).length,
      configurationBytesRead:total,loopbackCandidates:endpoints,
      incompleteReasons:[...new Set(incomplete)],routeAssociation:"NOT_EVALUATED",
      aliasesAndVariables:"NOT_RESOLVED",onDiskConfigurationNotProofOfLoadedConfiguration:true,
      observations:"SEPARATE_NON_ATOMIC_FILE_READS_NOT_A_CONFIGURATION_SNAPSHOT"};
  }catch(e){out.nginx={status:"STOPPED",reason:safe(e)};}
  return out;
}
function nativeCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_GATEWAY_PORT_REVIEW\'\n'+
    inspectGatewayPorts.toString()+'\nconsole.log(JSON.stringify(inspectGatewayPorts(),null,2));\nGP_GATEWAY_PORT_REVIEW\n';
}
function inspectGatewayFileMetadata(deps = {}) {
  const fs=deps.fs||require("node:fs"),path=require("node:path"),uid=deps.uid??process.getuid?.();
  const execute=deps.execute||require("node:child_process").spawnSync;
  const out={status:"READ_ONLY_GATEWAY_METADATA",fileContentsRead:false,filesWritten:false,
    servicesChanged:false,nginxExecuted:false,configurationValuesReturned:false,
    scope:"FIXED_DIRECTORY_INVENTORY_NOT_INCLUDE_GRAPH_OR_RUNNING_CONFIGURATION_PROOF"};
  if((deps.platform||process.platform)!=="darwin"||!Number.isInteger(uid)||uid<=0)
    return {...out,status:"STOPPED",reason:"NATIVE_MAC_USER_REQUIRED"};
  const safe=e=>["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE";
  out.jobs=[["USER_GUI","gui/"+uid],["SYSTEM","system"]].map(([domain,target])=>{
    try{
      const r=execute("/bin/launchctl",["print",target+"/homebrew.mxcl.nginx"],{
        env:{PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C"},encoding:"utf8",timeout:3000,
        maxBuffer:131072,stdio:["ignore","pipe","pipe"]});
      if(r.error||r.signal||r.status!==0||typeof r.stdout!=="string")return {domain,status:"NOT_OBSERVED"};
      const pid=/^\tpid = ([1-9]\d*)$/m.exec(r.stdout)?.[1];
      return {domain,status:"JOB_DEFINITION_OBSERVED",pid:pid?Number(pid):null,
        definitionIsNotLoadedConfigProof:true};
    }catch{return {domain,status:"QUERY_UNAVAILABLE"};}
  });
  const base="/opt/homebrew/etc/nginx";let returned=0;
  out.directories=["","servers","conf.d"].map(relative=>{
    const target=path.join(base,relative),row={directory:relative||"NGINX_ROOT"};
    try{
      for(const dir of relative?[base,target]:[base]){
        const d=fs.lstatSync(dir);
        if(!d.isDirectory()||d.isSymbolicLink()||![0,uid].includes(d.uid)||(d.mode&0o022))
          return {...row,status:"DIRECTORY_METADATA_REQUIRES_REVIEW",symlink:d.isSymbolicLink(),
            ownerAccepted:[0,uid].includes(d.uid),groupOrOtherWritable:!!(d.mode&0o022)};
      }
      const names=fs.readdirSync(target).sort();
      if(names.length>128)return {...row,status:"DIRECTORY_ENTRY_BOUND_EXCEEDED"};
      let compliant=0,directories=0,emptyFiles=0;const candidates=[];
      for(let index=0;index<names.length;index++){
        const name=names[index],s=fs.lstatSync(path.join(target,name));
        if(s.isDirectory()&&!s.isSymbolicLink()){directories++;continue;}
        if(s.isFile()&&!s.isSymbolicLink()&&s.size===0)emptyFiles++;
        const gates={regularFile:s.isFile()&&!s.isSymbolicLink(),ownerAccepted:[0,uid].includes(s.uid),
          singleLink:s.nlink===1,validSize:Number.isSafeInteger(s.size)&&s.size>=0,withinByteBound:s.size<=131072,
          notGroupOrOtherWritable:!(s.mode&0o022)};
        if(Object.values(gates).every(Boolean)){compliant++;continue;}
        if(returned++>=48)return {...row,status:"RESULT_BOUND_REACHED",candidateDetailsTruncated:true};
        candidates.push({entryIndex:index,knownFile:relative===""&&["nginx.conf","mime.types"].includes(name)?name:"NAME_WITHHELD",
          bytes:s.size,linkCount:s.nlink,symlink:s.isSymbolicLink(),failedGates:Object.keys(gates).filter(k=>!gates[k])});
      }
      return {...row,status:"METADATA_OBSERVED",entries:names.length,compliantFiles:compliant,emptyRegularFiles:emptyFiles,
        subdirectoriesNotTraversed:directories,entriesThatWouldFailReaderGate:candidates,
        inventoryDoesNotEstablishThatAnEntryIsIncluded:true};
    }catch(e){return {...row,status:"METADATA_UNAVAILABLE",reason:safe(e)};}
  });
  return out;
}
function metadataCommand(){
  return '/usr/bin/env -i PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_GATEWAY_METADATA\'\n'+
    inspectGatewayFileMetadata.toString()+'\nconsole.log(JSON.stringify(inspectGatewayFileMetadata(),null,2));\nGP_GATEWAY_METADATA\n';
}
module.exports={inspectGatewayPorts,nativeCommand,inspectGatewayFileMetadata,metadataCommand};
