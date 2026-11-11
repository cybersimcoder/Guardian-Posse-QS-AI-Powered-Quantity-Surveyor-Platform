"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const path=require("node:path"),os=require("node:os"),vm=require("node:vm");
const {inspectApiComponentLog,nativeCommand}=require("./mac-hub-api-component-log-readonly.cjs");
function fixture(t,options={}){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-api-component-")),root=path.join(home,"GuardianPosseHub");
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  fs.mkdirSync(root,{mode:0o700});
  for(const relative of ["scripts/offline",".nucleus/logs","custom-logs"])
    fs.mkdirSync(path.join(root,relative),{mode:0o700,recursive:true});
  const source=path.join(root,"scripts/offline/start.sh"),config=path.join(root,".env.offline");
  fs.writeFileSync(source,options.source||'LOG_DIR="${GP_LOG_DIR:-$REPO_ROOT/.nucleus/logs}"\n'+
    'node "$LOG_STREAM" "$LOG_DIR/$name.log" -- "$@" &\nstart_logged api-server PRIVATE_COMMAND\n');
  const override=options.override==="within"?path.join(root,"custom-logs"):options.override;
  fs.writeFileSync(config,"OTHER_SECRET=PRIVATE_CONFIG\n"+(override!==undefined?"GP_LOG_DIR="+override+"\n":""),{mode:0o600});
  const log=path.join(root,options.override==="within"?"custom-logs":".nucleus/logs","api-server.log");
  if(!options.missing)fs.writeFileSync(log,options.log??("private-padding".repeat(4000)+
    "\nError: Cannot find package 'PRIVATE_PACKAGE' imported from PRIVATE_RECORD\nENOENT"),{mode:0o600});
  const opened=[],reads=[],io=Object.create(fs);
  io.openSync=(p,flags)=>{opened.push(p);return fs.openSync(p,flags);};
  const descriptors=new Map();
  io.openSync=(p,flags)=>{opened.push(p);const fd=fs.openSync(p,flags);descriptors.set(fd,p);return fd;};
  io.readSync=(fd,b,offset,length,position)=>{
    if(descriptors.get(fd)===log)reads.push({length,position});
    const n=fs.readSync(fd,b,offset,length,position);
    if(descriptors.get(fd)===log)options.onLogRead?.({source,config,log});
    return n;
  };
  const execute=(tool,args,opts)=>{
    assert.equal(tool,"/bin/launchctl");assert.deepEqual(args,["print","gui/"+process.getuid()+"/com.guardianposse.hub"]);
    assert.equal(opts.timeout,3000);
    return {status:0,stdout:"\tworking directory = "+root+"\n\targuments = {\n\t\t/bin/bash\n\t\t"+
      root+"/scripts/offline/start.sh\n\t}\n\tenvironment = {\n"+
      (options.envLines||"")+"\t\tPRIVATE_KEY => PRIVATE_VALUE\n\t}\n"};
  };
  return {home,root,source,config,log,opened,reads,run:()=>inspectApiComponentLog({
    platform:"darwin",uid:process.getuid(),home,fs:io,execute})};
}
test("classifies only bounded complete API log lines and never returns private text",t=>{
  const f=fixture(t),r=f.run();
  assert.equal(r.status,"API_COMPONENT_LOG_CLASSIFIED");
  assert.equal(r.logBytesRead,32768);
  assert.equal(r.recognizedErrors.some(r=>r.category==="NODE_PACKAGE_NOT_FOUND"),true);
  assert.equal(r.recognizedErrors.some(r=>r.category==="FILE_OR_PATH_MISSING"),false);
  assert.equal(r.trailingPartialLineDiscarded,true);
  assert.equal(r.interpretation,"HISTORICAL_LOG_TEXT_NOT_CURRENT_RUNTIME_PROOF");
  assert.ok(f.reads.every(row=>row.length<=32768&&row.position>0));
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|gp-api-component-|Cannot find package/);
  assert.equal(f.opened.some(p=>p.includes("guardianposse-hub.log")),false);
  for(const key of ["filesWritten","servicesChanged","databaseConnected","applicationCodeExecuted",
    "rawConfigurationReturned","rawLogTextReturned","missingSupervisorLogsRetried"])assert.equal(r[key],false);
});
test("a missing component log stops at its sole selected path without alternates",t=>{
  const f=fixture(t,{missing:true}),r=f.run();
  assert.equal(r.stage,"BOUNDED_API_LOG_TAIL");
  assert.equal(r.reason,"ENOENT");
  assert.equal(r.logBytesRead,0);
  assert.equal(f.opened.filter(p=>p.endsWith("api-server.log")).length,1);
});
test("safe declared override is supported but dynamic and outside-Hub overrides are refused",t=>{
  const f=fixture(t,{override:"within"}),r=f.run();
  assert.equal(r.status,"API_COMPONENT_LOG_CLASSIFIED");
  assert.equal(r.selection,"DECLARED_OVERRIDE_WITHIN_HUB");
  for(const override of ["/private/tmp","$HOME/private-logs"]){
    const g=fixture(t,{override}),s=g.run();
    assert.equal(s.status,"API_COMPONENT_LOG_CHECK_STOPPED");
    assert.equal(s.logBytesRead,0);
    assert.equal(g.opened.some(p=>p.endsWith("api-server.log")),false);
  }
});
test("unsafe, hard-linked and symlinked logs are not classified",t=>{
  const a=fixture(t);fs.chmodSync(a.log,0o666);
  assert.equal(a.run().reason,"FILE_METADATA_REQUIRES_REVIEW");
  const b=fixture(t);fs.linkSync(b.log,b.log+"-preserved");
  assert.equal(b.run().reason,"FILE_METADATA_REQUIRES_REVIEW");
  const c=fixture(t);fs.renameSync(c.log,c.log+"-preserved");fs.symlinkSync(c.log+"-preserved",c.log);
  assert.equal(c.run().reason,"ELOOP");
});
test("empty logs are valid observations but never evidence of health",t=>{
  const r=fixture(t,{log:""}).run();
  assert.equal(r.status,"API_COMPONENT_LOG_CLASSIFIED");
  assert.equal(r.logBytesRead,0);
  assert.equal(r.absenceOfMatchesDoesNotEstablishHealth,true);
});
test("an empty private Hub configuration is refused before reading any log",t=>{
  const f=fixture(t);fs.writeFileSync(f.config,"");
  const r=f.run();
  assert.equal(r.reason,"FILE_METADATA_REQUIRES_REVIEW");
  assert.equal(r.logBytesRead,0);
  assert.equal(f.opened.some(p=>p.endsWith("api-server.log")),false);
});
test("source/config drift withholds all classifications after bounded log read",t=>{
  const f=fixture(t,{onLogRead:({config})=>fs.appendFileSync(config,"ANOTHER=PRIVATE_CHANGED\n")}),r=f.run();
  assert.equal(r.reason,"SOURCE_OR_CONFIGURATION_CHANGED");
  assert.equal(r.classificationsWithheld,true);
  assert.equal(r.recognizedErrors,undefined);
  assert.equal(r.logBytesRead,32768);
});
test("unknown installed logging layout is never replaced with an assumed path",t=>{
  const f=fixture(t,{source:"PRIVATE_UNRECOGNIZED_LAUNCHER\n"}),r=f.run();
  assert.equal(r.reason,"INSTALLED_LOGGING_LAYOUT_REQUIRES_REVIEW");
  assert.equal(f.opened.some(p=>p.endsWith("api-server.log")),false);
});
test("legacy direct API launch is recognized without invented component log or private config reads",t=>{
  const source='if [ -n "${SOVEREIGN_RUNTIME_ENTRYPOINT:-}" ]; then\n'+
    '  SPIDERCLAW_LOCAL_COMMANDS=1 node "$SOVEREIGN_RUNTIME_ENTRYPOINT" &\nelse\n'+
    '  SPIDERCLAW_LOCAL_COMMANDS=1 pnpm --filter @workspace/api-server run dev &\nfi\n';
  const f=fixture(t,{source}),r=f.run();
  assert.equal(r.status,"LEGACY_DIRECT_API_LAUNCH_OBSERVED");
  assert.equal(r.logBytesRead,0);
  assert.equal(r.componentLogPathNotInferred,true);
  assert.equal(f.opened.includes(f.config),false);
  assert.equal(f.opened.some(p=>p.endsWith("api-server.log")),false);
  assert.equal(r.recognizedErrors,undefined);
  fs.writeFileSync(f.source,source.replace('ENTRYPOINT" &','ENTRYPOINT" > PRIVATE_LOG &'));
  assert.equal(f.run().reason,"INSTALLED_LOGGING_LAYOUT_REQUIRES_REVIEW");
});
test("alternative selected env file stops before private configuration read",t=>{
  const f=fixture(t,{envLines:"\t\tOFFLINE_ENV_FILE => /private/another.env\n"}),r=f.run();
  assert.equal(r.reason,"ALTERNATIVE_ENV_FILE_REQUIRES_REVIEW");
  assert.equal(f.opened.includes(f.config),false);
});
test("exact delivered command contains the maintained classifier and refuses non-Mac",()=>{
  const command=nativeCommand(),logs=[],script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_API_COMPONENT_LOG"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,Buffer,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/base64|gunzip|eval\(/);
});
