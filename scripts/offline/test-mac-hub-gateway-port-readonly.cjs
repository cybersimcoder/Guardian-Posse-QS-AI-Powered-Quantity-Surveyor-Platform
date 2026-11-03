"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const {inspectGatewayPorts,nativeCommand,inspectGatewayFileMetadata,metadataCommand}=require("./mac-hub-gateway-port-readonly.cjs");
function fixture(t,options={}){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-gateway-port-")),root=path.join(home,"GuardianPosseHub");
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const nginx=path.join(home,"nginx"),calls=[],uid=process.getuid();
  for(const p of [root,nginx,path.join(nginx,"servers")])fs.mkdirSync(p,{mode:0o700});
  fs.writeFileSync(path.join(root,".env.offline"),options.env||"PORT=18080\nDATABASE_URL=PRIVATE_DATABASE_CREDENTIALS\n",{mode:0o600});
  fs.writeFileSync(path.join(nginx,"nginx.conf"),options.main||'http { include servers/*; }\n');
  fs.writeFileSync(path.join(nginx,"servers/api"),options.api||
    'server { listen 8080; location /PRIVATE_ROUTE { proxy_pass http://127.0.0.1:18080; } add_header Private "proxy_pass http://127.0.0.1:65535;"; }\n');
  const io=Object.create(fs),map=p=>p.startsWith("/opt/homebrew/etc/nginx")?nginx+p.slice("/opt/homebrew/etc/nginx".length):p;
  for(const name of ["lstatSync","openSync","readdirSync"])io[name]=function(p,...args){return fs[name](map(p),...args);};
  const execute=(tool,args)=>{
    calls.push([tool,args]);assert.equal(tool,"/bin/launchctl");
    if(args[1].endsWith("/com.guardianposse.hub"))return {status:0,stdout:
      "\tworking directory = "+root+"\n\tenvironment = {\n"+(options.hubEntries||"")+"\t}\n"};
    if(options.noNginxJob)return {status:1,stdout:"",stderr:"PRIVATE_ERROR"};
    return {status:0,stdout:"\targuments = {\n\t\t/opt/homebrew/opt/nginx/bin/nginx\n"+
      (options.nginxArgs||"\t\t-g\n\t\tdaemon off;\n")+"\t}\n"};
  };
  return {root,nginx,calls,deps:{fs:io,home,uid,platform:"darwin",execute},
    run:()=>inspectGatewayPorts({fs:io,home,uid,platform:"darwin",execute})};
}
test("projects only loopback endpoint candidates and literal Hub port",t=>{
  const f=fixture(t),r=f.run();
  assert.equal(r.hubPort.candidatePort,18080);
  assert.equal(r.nginx.filesRead,2);
  assert.equal(r.nginx.loopbackCandidates.length,1);
  assert.deepEqual(r.nginx.loopbackCandidates[0],{kind:"DIRECT_PROXY_CANDIDATE",host:"127.0.0.1",
    port:18080,matchesHubCandidatePort:true});
  assert.deepEqual(r.nginx.incompleteReasons,[]);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|gp-gateway-port-/);
  for(const key of ["filesWritten","servicesChanged","nginxExecuted","databaseConnected",
    "applicationRequestsMade","rawConfigurationReturned","configuredCredentialsReturned"])assert.equal(r[key],false);
});
test("literal caller override is only a candidate, never claimed effective",t=>{
  const r=fixture(t,{hubEntries:"\t\tPORT => 19080\n"}).run();
  assert.equal(r.hubPort.candidatePort,19080);
  assert.equal(r.nginx.loopbackCandidates[0].matchesHubCandidatePort,false);
  assert.match(r.hubPort.precedence,/REQUIRES_INSTALLED_LAUNCHER_REVIEW/);
});
test("missing or shell-expanded PORT never receives an invented default",t=>{
  const a=fixture(t,{env:"OTHER=PRIVATE\n"}).run();
  assert.equal(a.hubPort.candidatePort,null);
  assert.equal(a.nginx.loopbackCandidates[0].matchesHubCandidatePort,null);
  const b=fixture(t,{env:'PORT="${PORT:-18080}"\n'}).run();
  assert.equal(b.hubPort.reason,"NON_LITERAL_API_PORT_REQUIRES_REVIEW");
});
test("aliases, variables, credential URLs and external includes remain incomplete and private",t=>{
  const r=fixture(t,{main:'include /private/outside.conf; http { proxy_pass http://PRIVATE_ALIAS; proxy_pass http://user:PRIVATE_SECRET@127.0.0.1:18080; }\n'}).run();
  assert.ok(r.nginx.incompleteReasons.includes("OUTSIDE_SCOPE_INCLUDE"));
  assert.ok(r.nginx.incompleteReasons.includes("NON_LITERAL_OR_NON_LOOPBACK_PROXY_NOT_PROJECTED"));
  assert.equal(r.nginx.loopbackCandidates.length,0);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|outside.conf|user:/);
});
test("custom nginx selection and alternative env file stop instead of guessing",t=>{
  const r=fixture(t,{nginxArgs:"\t\t-c\n\t\t/private/custom.conf\n",
    hubEntries:"\t\tOFFLINE_ENV_FILE => /private/alternate.env\n"}).run();
  assert.equal(r.nginx.reason,"CUSTOM_NGINX_SELECTION_REQUIRES_REVIEW");
  assert.equal(r.hubPort.reason,"ALTERNATIVE_ENV_FILE_REQUIRES_REVIEW");
});
test("default configuration remains a candidate when no loaded nginx job is observed",t=>{
  const r=fixture(t,{noNginxJob:true}).run();
  assert.equal(r.nginx.jobDefinitionObserved,false);
  assert.equal(r.nginx.selection,"HOMEBREW_DEFAULT_CONFIG_CANDIDATE");
  assert.equal(r.nginx.onDiskConfigurationNotProofOfLoadedConfiguration,true);
});
test("symlinked includes and broad globs do not bypass metadata or hide included backups",t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.nginx,"servers/api.backup"),'proxy_pass http://localhost:19080;\n');
  assert.equal(f.run().nginx.loopbackCandidates.length,2);
  fs.symlinkSync("/private/not-read",path.join(f.nginx,"servers/linked"));
  assert.ok(f.run().nginx.incompleteReasons.length>0);
});
test("custom global nginx directives and malformed private syntax are not interpreted",t=>{
  assert.equal(fixture(t,{nginxArgs:"\t\t-g\n\t\tinclude /private/custom;\n"}).run().nginx.reason,
    "CUSTOM_NGINX_GLOBAL_DIRECTIVES_REQUIRE_REVIEW");
  assert.equal(fixture(t,{main:'proxy_pass "PRIVATE_UNCLOSED;\n'}).run().nginx.reason,
    "NGINX_SYNTAX_REQUIRES_PRIVATE_REVIEW");
});
test("delivered command is self-contained, Node-compatible source and refuses non-Mac",()=>{
  const command=nativeCommand(),logs=[],script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_GATEWAY_PORT_REVIEW"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,Buffer,console:{log:v=>logs.push(v)}});
  const r=JSON.parse(logs[0]);assert.equal(r.hubPort.reason,"NATIVE_MAC_USER_REQUIRED");
  assert.equal(r.nginx.reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/nginx\s+-[tTs]|base64|gunzip/);
});
test("metadata inventory accepts empty files but flags unsafe modes without reading bytes",t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.nginx,"servers/empty-private-name"),"");
  fs.writeFileSync(path.join(f.nginx,"servers/writable-private-name"),"not-read",{mode:0o666});
  fs.chmodSync(path.join(f.nginx,"servers/writable-private-name"),0o666);
  f.deps.fs.openSync=()=>{throw Error("FILE_OPEN_NOT_AUTHORIZED");};
  const r=inspectGatewayFileMetadata(f.deps),rows=r.directories.find(r=>r.directory==="servers").entriesThatWouldFailReaderGate;
  assert.equal(r.directories.find(r=>r.directory==="servers").emptyRegularFiles,1);
  assert.equal(rows.length,1);
  assert.ok(rows.some(r=>r.failedGates.includes("notGroupOrOtherWritable")));
  assert.equal(r.fileContentsRead,false);
  assert.doesNotMatch(JSON.stringify(r),/empty-private-name|writable-private-name|not-read/);
});
test("empty nginx include is accepted without skipping the following nonempty include",t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.nginx,"servers/00-empty"),"");
  const r=f.run();
  assert.equal(r.nginx.filesRead,3);
  assert.equal(r.nginx.emptyConfigurationFiles,1);
  assert.equal(r.nginx.loopbackCandidates[0].port,18080);
  assert.deepEqual(r.nginx.incompleteReasons,[]);
});
test("allowing empty nginx files never allows an empty private Hub configuration",t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.root,".env.offline"),"");
  const r=f.run();
  assert.equal(r.hubPort.reason,"CONFIG_FILE_REQUIRES_REVIEW");
  assert.equal(r.nginx.loopbackCandidates[0].matchesHubCandidatePort,null);
});
test("empty nginx files still require safe ownership, permissions and links",t=>{
  const f=fixture(t),empty=path.join(f.nginx,"servers/00-empty");
  fs.writeFileSync(empty,"");fs.chmodSync(empty,0o666);
  assert.ok(f.run().nginx.incompleteReasons.includes("CONFIG_FILE_REQUIRES_REVIEW"));
  fs.chmodSync(empty,0o644);fs.linkSync(empty,path.join(f.nginx,"linked-outside-include"));
  assert.ok(f.run().nginx.incompleteReasons.includes("CONFIG_FILE_REQUIRES_REVIEW"));
});
test("system-domain job observation is distinct from an unavailable GUI definition",t=>{
  const f=fixture(t);f.deps.execute=(_tool,args)=>args[1].startsWith("system/")?
    {status:0,stdout:"\tpid = 789\n\tenvironment = {\nPRIVATE_SECRET\n}\n"}:{status:1,stdout:"",stderr:"PRIVATE_ERROR"};
  const r=inspectGatewayFileMetadata(f.deps);
  assert.equal(r.jobs[0].status,"NOT_OBSERVED");
  assert.equal(r.jobs[1].pid,789);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_/);
});
test("metadata command has no application execution and refuses unsupported hosts",()=>{
  const command=metadataCommand(),logs=[],script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_GATEWAY_METADATA"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
});
