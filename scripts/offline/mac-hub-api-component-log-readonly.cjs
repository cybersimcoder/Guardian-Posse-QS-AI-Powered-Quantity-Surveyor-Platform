"use strict";
const { classifyHubStartupTail } = require("./mac-hub-startup-logs-readonly.cjs");

function inspectApiComponentLog(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const classify = deps.classify || classifyHubStartupTail;
  const root = path.join(home, "GuardianPosseHub");
  const out = { status: "READ_ONLY_API_COMPONENT_LOG", stage: "HOST", maximumLogBytes: 32768,
    logBytesRead: 0, filesWritten: false, servicesChanged: false, databaseConnected: false,
    applicationCodeExecuted: false, rawConfigurationReturned: false, rawLogTextReturned: false,
    missingSupervisorLogsRetried: false };
  const check = (ok, code) => { if (!ok) throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const same = (a,b) => ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k=>a[k]===b[k]);
  const directory = target => {
    check(target===root||target.startsWith(root+"/"), "DIRECTORY_OUTSIDE_HUB_SCOPE");
    let current=root;
    for(const part of ["",...path.relative(root,target).split("/").filter(Boolean)]){
      if(part)current=path.join(current,part);const s=fs.lstatSync(current);
      check(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===uid&&!(s.mode&0o022),"DIRECTORY_METADATA_REQUIRES_REVIEW");
    }
  };
  const read = (target, maximum, privateFile=false, tail=false) => {
    directory(path.dirname(target));let fd,b;
    try{
      fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
      const s=fs.fstatSync(fd);
      check(s.isFile()&&s.uid===uid&&s.nlink===1&&!(s.mode&(privateFile?0o077:0o022))&&
        Number.isSafeInteger(s.size)&&s.size>=0&&(!privateFile||s.size>0)&&
        (tail||s.size<=maximum),"FILE_METADATA_REQUIRES_REVIEW");
      const count=Math.min(s.size,maximum),offset=tail?s.size-count:0;b=Buffer.alloc(count);let p=0;
      while(p<count){const n=fs.readSync(fd,b,p,count-p,offset+p);check(Number.isInteger(n)&&n>0,"FILE_CHANGED");
        p+=n;if(tail)out.logBytesRead+=n;}
      check(same(s,fs.fstatSync(fd))&&same(s,fs.lstatSync(target)),"FILE_CHANGED");
      return tail?{...classify(b,offset>0),observedLogBytes:s.size,
        logLastModifiedAt:new Date(s.mtimeMs).toISOString(),wholeLogRead:offset===0}:b.toString("utf8");
    }finally{b?.fill(0);if(fd!==undefined)fs.closeSync(fd);}
  };
  try{
    check((deps.platform||process.platform)==="darwin"&&Number.isInteger(uid)&&uid>0&&
      path.isAbsolute(home)&&home!=="/"&&!/[\x00-\x1f\x7f]/.test(home),"NATIVE_MAC_USER_REQUIRED");
    out.stage="LOADED_HUB_DEFINITION";
    const r=(deps.execute||require("node:child_process").spawnSync)("/bin/launchctl",
      ["print","gui/"+uid+"/com.guardianposse.hub"],{env:{HOME:home,PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C"},
        encoding:"utf8",timeout:3000,maxBuffer:131072,stdio:["ignore","pipe","pipe"]});
    check(!r.error&&!r.signal&&r.status===0&&typeof r.stdout==="string","LOADED_HUB_DEFINITION_UNAVAILABLE");
    const args=/^\targuments = \{\r?\n([\s\S]*?)^\t\}/m.exec(r.stdout)?.[1].split(/\r?\n/).map(s=>s.trim())||[];
    check(/^\tworking directory = (.*)$/m.exec(r.stdout)?.[1]===root&&
      args.includes(path.join(root,"scripts/offline/start.sh"))&&!args.includes("-c"),"LOADED_HUB_SELECTION_REQUIRES_REVIEW");
    out.stage="INSTALLED_LOGGING_DECLARATIONS";
    const source=read(path.join(root,"scripts/offline/start.sh"),131072);
    const active=source.split(/\r?\n/).filter(s=>!/^\s*#/.test(s)).join("\n");
    const componentLogger=/^LOG_DIR="\$\{GP_LOG_DIR:-\$REPO_ROOT\/\.nucleus\/logs\}"$/m.test(active)&&
      (active.match(/^LOG_DIR=/gm)||[]).length===1&&
      active.includes('node "$LOG_STREAM" "$LOG_DIR/$name.log" -- "$@" &')&&
      /\bstart_logged api-server\b/.test(active);
    const directApiLaunch=/^if \[ -n "\$\{SOVEREIGN_RUNTIME_ENTRYPOINT:-\}" \]; then\r?\n  SPIDERCLAW_LOCAL_COMMANDS=1 node "\$SOVEREIGN_RUNTIME_ENTRYPOINT" &\r?\nelse\r?\n  SPIDERCLAW_LOCAL_COMMANDS=1 pnpm --filter @workspace\/api-server run dev &\r?\nfi$/m.test(active);
    if(directApiLaunch&&!componentLogger){
      check(source===read(path.join(root,"scripts/offline/start.sh"),131072),"SOURCE_OR_CONFIGURATION_CHANGED");
      return {...out,status:"LEGACY_DIRECT_API_LAUNCH_OBSERVED",componentLogReadAttempted:false,
        matchedBlockHasOutputRedirection:false,
        outputBinding:"CHILD_INHERITS_STDIO_UNLESS_REDIRECTED_ELSEWHERE",
        interpretation:"ON_DISK_LAUNCH_BLOCK_NOT_CURRENT_PROCESS_OR_COMPLETE_LOG_ROUTING_PROOF",
        componentLogPathNotInferred:true};
    }
    check(componentLogger&&!directApiLaunch,"INSTALLED_LOGGING_LAYOUT_REQUIRES_REVIEW");
    out.stage="DECLARED_LOG_DIRECTORY";
    const blocks=[...r.stdout.matchAll(/^\t(?:inherited )?environment = \{\r?\n([\s\S]*?)^\t\}/gm)].map(m=>m[1]);
    const values=key=>blocks.flatMap(b=>b.split(/\r?\n/).map(s=>
      new RegExp("^\\s*"+key+"\\s*(?:=>|=)\\s*(.*?)\\s*$").exec(s)?.[1]).filter(v=>v!==undefined));
    check(values("OFFLINE_ENV_FILE").every(v=>v===path.join(root,".env.offline")),"ALTERNATIVE_ENV_FILE_REQUIRES_REVIEW");
    const config=read(path.join(root,".env.offline"),131072,true);
    const rows=config.split(/\r?\n/).filter(s=>/^\s*(?:export\s+)?GP_LOG_DIR\s*=/.test(s));
    const caller=values("GP_LOG_DIR");
    check(rows.length<=1&&caller.length<=1,"AMBIGUOUS_LOG_DIRECTORY_DECLARATION");
    let declared=rows.length?rows[0].replace(/^\s*(?:export\s+)?GP_LOG_DIR\s*=\s*/,"").trim():caller[0]||"";
    if(/^(['"])[\s\S]*\1$/.test(declared))declared=declared.slice(1,-1);
    check(!/[\x00-\x1f\x7f$`\\'"]/.test(declared),"DYNAMIC_LOG_DIRECTORY_REQUIRES_REVIEW");
    const selected=declared||path.join(root,".nucleus/logs");
    check(path.isAbsolute(selected)&&path.normalize(selected)===selected&&selected.startsWith(root+"/"),
      "LOG_DIRECTORY_OUTSIDE_APPROVED_HUB_SCOPE");
    out.selection=declared?"DECLARED_OVERRIDE_WITHIN_HUB":"DEFAULT_API_COMPONENT_LOG";
    out.selectionBinding="ON_DISK_DECLARATIONS_NOT_EXECUTED_SHELL_OR_PROCESS_ENVIRONMENT_ATTESTATION";
    out.stage="BOUNDED_API_LOG_TAIL";
    const classification=read(path.join(selected,"api-server.log"),32768,false,true);
    out.stage="SOURCE_AND_CONFIGURATION_RECHECK";
    check(source===read(path.join(root,"scripts/offline/start.sh"),131072)&&
      config===read(path.join(root,".env.offline"),131072,true),"SOURCE_OR_CONFIGURATION_CHANGED");
    return {...out,status:"API_COMPONENT_LOG_CLASSIFIED",stage:"COMPLETE",...classification};
  }catch(e){return {...out,status:"API_COMPONENT_LOG_CHECK_STOPPED",
    reason:e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR","EMFILE","ENFILE"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE"),
    classificationsWithheld:true,rawErrorsReturned:false};}
}
function nativeCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_API_COMPONENT_LOG\'\n'+
    classifyHubStartupTail.toString()+"\n"+inspectApiComponentLog.toString()+
    '\nconsole.log(JSON.stringify(inspectApiComponentLog(),null,2));\nGP_API_COMPONENT_LOG\n';
}
module.exports={inspectApiComponentLog,nativeCommand};
