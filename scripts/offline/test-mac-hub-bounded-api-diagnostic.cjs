"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const os=require("node:os"),path=require("node:path"),crypto=require("node:crypto"),vm=require("node:vm");
const {parseDiagnosticEnv,prepareApiDiagnostic,runBoundedApiDiagnostic,nativeCommand,
  inspectDeclaredApiExecutables,executableMetadataCommand,inspectApiDevInputMetadata,devInputMetadataCommand}=require("./mac-hub-bounded-api-diagnostic.cjs");
const id="367a8674-0132-451a-a05a-3cbbeb9f8c3a";
function temporary(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-bounded-api-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));return home;
}
function fixture(t,options={}){
  const home=temporary(t),root=path.join(home,"GuardianPosseHub"),uid=process.getuid();
  for(const p of [root,"scripts","scripts/offline","artifacts","artifacts/api-server"].map(p=>
    p===root?p:path.join(root,p)))fs.mkdirSync(p,{mode:0o700});
  const source='if [ -n "${SOVEREIGN_RUNTIME_ENTRYPOINT:-}" ]; then\n'+
    '  SPIDERCLAW_LOCAL_COMMANDS=1 node "$SOVEREIGN_RUNTIME_ENTRYPOINT" &\nelse\n'+
    '  SPIDERCLAW_LOCAL_COMMANDS=1 pnpm --filter @workspace/api-server run dev &\nfi\n';
  fs.writeFileSync(path.join(root,"scripts/offline/start.sh"),source,{mode:0o644});
  const config=path.join(root,".env.offline");
  fs.writeFileSync(config,options.config||"PORT=18080\nDATABASE_URL='postgresql://user:PRIVATE_SECRET@localhost:5432/LOCAL_DB'\n",{mode:0o600});
  const pkg=path.join(root,"artifacts/api-server/package.json");
  fs.writeFileSync(pkg,JSON.stringify({name:"@workspace/api-server",scripts:{dev:"NODE_ENV=development tsx ./src/index.ts"}}));
  fs.mkdirSync(path.join(root,"artifacts/api-server/src"),{mode:0o700});
  fs.writeFileSync(path.join(root,"artifacts/api-server/src/index.ts"),"throw Error('TEST_SOURCE_NOT_EXECUTED');\n");
  fs.mkdirSync(path.join(root,"artifacts/api-server/node_modules/tsx/dist"),{recursive:true,mode:0o700});
  fs.writeFileSync(path.join(root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs"),"throw Error('TEST_CLI_NOT_EXECUTED');\n");
  // Metadata-only stand-in: never borrow the reader interpreter's owner or mode.
  // The separate real-child plans below still use the actual Node executable.
  const homebrewNodeMetadata=path.join(home,"fixture-homebrew-node");
  fs.writeFileSync(homebrewNodeMetadata,"NOT_EXECUTED_BY_METADATA_TEST",{mode:0o755});
  fs.chmodSync(homebrewNodeMetadata,0o755);
  const io=Object.create(fs),node=options.hermesNode?path.join(home,".hermes/node/bin/node"):
    options.scopedNode?path.join(home,"qualified-node/bin/node"):
    "/opt/homebrew/Cellar/node/25.0.0/bin/node";
  if(options.scopedNode||options.hermesNode){fs.mkdirSync(path.dirname(node),{recursive:true,mode:0o700});
    fs.writeFileSync(node,"NOT_EXECUTED_BY_METADATA_TEST",{mode:0o755});}
  io.realpathSync=p=>p==="/opt/homebrew/bin/node"?node:p==="/opt/homebrew/bin/pnpm"?
    options.corepack?"/opt/homebrew/Cellar/corepack/1/bin/pnpm.cjs":"/opt/homebrew/Cellar/pnpm/10/libexec/lib/node_modules/pnpm/bin/pnpm.cjs":
    fs.realpathSync(p);
  io.statSync=p=>p.startsWith("/opt/homebrew/Cellar/")?fs.statSync(homebrewNodeMetadata):fs.statSync(p);
  const calls=[];
  const execute=(tool,args)=>{
    calls.push([tool,args]);
    if(tool==="/bin/launchctl")return args[1].endsWith("/com.guardianposse.hub")?
      {status:0,stdout:"\tpid = 111\n\tworking directory = "+root+"\n\targuments = {\n\t\t/bin/bash\n\t\t"+
        root+"/scripts/offline/start.sh\n\t}\n\tenvironment = {\n\t\tPATH => /opt/homebrew/bin:/usr/bin:/bin\n\t}\n"}:
      {status:1,stdout:"",stderr:""};
    if(tool==="/bin/ps"&&args[0]==="-axo")return {status:0,stdout:"111 1 "+uid+" bash\n"+
      (options.existingApi?"222 111 "+uid+" node\n":"")};
    if(tool==="/usr/sbin/lsof"&&args.includes("cwd"))return {status:0,stdout:"p222\nn"+root+"/artifacts/api-server\n"};
    if(tool==="/usr/sbin/lsof")return options.listener?{status:0,stdout:"p333\n",stderr:""}:{status:1,stdout:"",stderr:""};
    throw Error("UNEXPECTED_TOOL");
  };
  const deps={fs:io,home,uid,platform:"darwin",nodePath:"/opt/homebrew/bin/node",execute,
    expectedStarterHash:crypto.createHash("sha256").update(source).digest("hex")};
  return {home,root,config,pkg,calls,deps,node,homebrewNodeMetadata,run:()=>prepareApiDiagnostic(deps)};
}
function plan(t,code){
  const home=temporary(t);
  return {home,cwd:home,command:process.execPath,args:["-e",code],env:{PATH:"/usr/bin:/bin"},branch:"TEST_ONLY",recheck(){}};
}
test("literal env parser supports shell literals without executing expansion or accepting duplicate keys",()=>{
  const r=parseDiagnosticEnv("A='literal$secret'\nexport B=\"with spaces\" # comment\nC=literal#part\nD= # comment\n");
  assert.equal(r.A,"literal$secret");assert.equal(r.B,"with spaces");assert.equal(r.C,"literal#part");assert.equal(r.D,"");
  for(const input of ["A=$(touch PRIVATE)\n","A=\"${PRIVATE}\"\n","A=x; touch PRIVATE\n","A=one\nA=two\n","BASH_ENV=/private/script\n",
    "A= command\n","A='x'#not-a-comment\n"])
    assert.throws(()=>parseDiagnosticEnv(input),e=>e.safeCode==="NON_LITERAL_OR_AMBIGUOUS_ENV_FILE");
});
test("preflight selects verified local API dev leaf without invoking pnpm or changing its configured Node",t=>{
  const f=fixture(t),r=f.run();
  assert.equal(r.branch,"EXISTING_API_DEV_LEAF_WITHOUT_PNPM_OR_SHELL_WRAPPER");
  assert.equal(r.args[0],path.join(f.root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs"));
  assert.equal(r.args[1],"./src/index.ts");
  assert.equal(r.cwd,path.join(f.root,"artifacts/api-server"));assert.equal(r.env.NODE_ENV,"development");
  assert.equal(r.env.SPIDERCLAW_LOCAL_COMMANDS,"1");
  assert.equal(f.calls.some(([tool,args])=>args.includes("install")||tool.includes("psql")),false);
  fs.appendFileSync(f.config,"NEW=private\n");assert.throws(()=>r.recheck(),e=>e.safeCode==="INPUTS_CHANGED");
});
test("Homebrew preflight and recheck never borrow the reader interpreter's metadata",t=>{
  const f=fixture(t),statSync=fs.statSync;
  let readerMetadataReads=0;
  t.mock.method(fs,"statSync",(target,...args)=>{
    if(target===process.execPath){
      readerMetadataReads++;throw Error("READER_EXECUTABLE_METADATA_MUST_NOT_BE_READ");
    }
    return statSync(target,...args);
  });
  try{
    const r=f.run();assert.equal(r.command,f.node);r.recheck();
    assert.equal(readerMetadataReads,0);
  }finally{t.mock.restoreAll();}
});
test("fixture-owned Homebrew metadata still rejects unsafe ownership, write bits, missing executable bits and non-files",t=>{
  for(const [mode,predicate] of [[0o777,"notGroupOrOtherWritable"],[0o644,"anyExecutableBit"]]){
    const f=fixture(t);fs.chmodSync(f.homebrewNodeMetadata,mode);
    assert.throws(()=>f.run(),e=>{
      assert.equal(e.safeCode,"EXECUTABLE_LOCATION_REQUIRES_REVIEW");
      assert.deepEqual(e.safeFacts.failedPredicates,[predicate]);return true;
    });
  }
  const f=fixture(t),statSync=f.deps.fs.statSync;
  f.deps.fs.statSync=target=>{
    const stat=statSync(target);if(target===f.node)stat.uid=f.deps.uid+1;return stat;
  };
  assert.throws(()=>f.run(),e=>{
    assert.equal(e.safeCode,"EXECUTABLE_LOCATION_REQUIRES_REVIEW");
    assert.deepEqual(e.safeFacts.failedPredicates,["ownerAccepted"]);return true;
  });
  const directory=fixture(t);
  fs.unlinkSync(directory.homebrewNodeMetadata);fs.mkdirSync(directory.homebrewNodeMetadata,{mode:0o755});
  assert.throws(()=>directory.run(),e=>{
    assert.equal(e.safeCode,"EXECUTABLE_LOCATION_REQUIRES_REVIEW");
    assert.deepEqual(e.safeFacts.failedPredicates,["regularFile"]);return true;
  });
});
test("changed fixture-owned Homebrew executable is rejected by the final recheck",t=>{
  const f=fixture(t),r=f.run();
  fs.appendFileSync(f.homebrewNodeMetadata,"CHANGED");
  assert.throws(()=>r.recheck(),e=>e.safeCode==="CONFIGURED_NODE_CHANGED");
});
test("verified OS USER fallback is opt-in, child-only, and does not rewrite the database URL or config",t=>{
  const config="PORT=18080\nDATABASE_URL=postgresql://localhost:5432/PRIVATE_DB\n";
  const f=fixture(t,{config});
  f.deps.userInfo=()=>({uid:process.getuid(),username:"PRIVATE_OS_ACCOUNT"});
  assert.equal(f.run().env.USER,undefined);
  f.deps.useVerifiedOsUserFallback=true;
  const r=f.run();
  assert.equal(r.env.USER,"PRIVATE_OS_ACCOUNT");assert.equal(r.env.PGUSER,undefined);
  assert.equal(r.env.DATABASE_URL,"postgresql://localhost:5432/PRIVATE_DB");
  assert.deepEqual(r.databaseIdentityAdjustment,{requested:true,applied:true,
    source:"CURRENT_OS_ACCOUNT_VERIFIED_UID",scope:"DIAGNOSTIC_CHILD_ENVIRONMENT_ONLY"});
  assert.equal(fs.readFileSync(f.config,"utf8"),config);
  assert.doesNotMatch(JSON.stringify(r.databaseIdentityAdjustment),/PRIVATE_/);
});
test("explicit URL, query, PGUSER and USER identities are never replaced by the OS fallback",t=>{
  const profiles=[
    "DATABASE_URL=postgresql://PRIVATE_URI@localhost:5432/PRIVATE_DB\n",
    "DATABASE_URL='postgresql://localhost:5432/PRIVATE_DB?user=PRIVATE_QUERY'\n",
    "DATABASE_URL=postgresql://localhost:5432/PRIVATE_DB\nPGUSER=PRIVATE_PGUSER\n",
    "DATABASE_URL=postgresql://localhost:5432/PRIVATE_DB\nUSER=PRIVATE_USER\n"
  ];
  for(const profile of profiles){
    const f=fixture(t,{config:"PORT=18080\n"+profile});
    f.deps.useVerifiedOsUserFallback=true;
    f.deps.userInfo=()=>{throw Error("OS_LOOKUP_MUST_NOT_RUN");};
    assert.equal(f.run().databaseIdentityAdjustment.applied,false);
    assert.equal(fs.readFileSync(f.config,"utf8"),"PORT=18080\n"+profile);
  }
});
test("missing or mismatched OS account refuses the fallback without borrowing the shell identity",t=>{
  const config="PORT=18080\nDATABASE_URL=postgresql://localhost:5432/PRIVATE_DB\n";
  for(const account of [{uid:process.getuid()+1,username:"PRIVATE_OTHER"},
    {uid:process.getuid(),username:""},{uid:process.getuid(),username:"PRIVATE\nACCOUNT"}]){
    const f=fixture(t,{config});f.deps.useVerifiedOsUserFallback=true;f.deps.userInfo=()=>account;
    assert.throws(()=>f.run(),e=>e.safeCode==="VERIFIED_OS_USER_REQUIRES_REVIEW");
    assert.equal(fs.readFileSync(f.config,"utf8"),config);
  }
  const f=fixture(t,{config});f.deps.useVerifiedOsUserFallback=true;
  f.deps.userInfo=()=>{throw Error("PRIVATE_OS_FAILURE");};
  assert.throws(()=>f.run(),e=>e.safeCode==="VERIFIED_OS_USER_UNAVAILABLE"&&!e.message.includes("PRIVATE_OS_FAILURE"));
});
test("changed verified OS identity is detected by the final pre-launch recheck",t=>{
  const f=fixture(t,{config:"PORT=18080\nDATABASE_URL=postgresql://localhost:5432/PRIVATE_DB\n"});
  let username="PRIVATE_BEFORE";f.deps.useVerifiedOsUserFallback=true;
  f.deps.userInfo=()=>({uid:process.getuid(),username});
  const p=f.run();username="PRIVATE_AFTER";
  assert.throws(()=>p.recheck(),e=>e.safeCode==="OS_IDENTITY_CHANGED");
});
test("preflight refuses changed starter, remote database, existing listener and existing API",t=>{
  const a=fixture(t);fs.appendFileSync(path.join(a.root,"scripts/offline/start.sh"),"# changed\n");
  assert.throws(()=>a.run(),e=>e.safeCode==="INSTALLED_STARTER_CHANGED");
  const b=fixture(t,{config:"PORT=18080\nDATABASE_URL=postgresql://PRIVATE@remote.example:5432/db\n"});
  assert.throws(()=>b.run(),e=>e.safeCode==="DATABASE_NOT_EXPLICIT_LOCAL_POSTGRESQL");
  assert.throws(()=>fixture(t,{listener:true}).run(),e=>e.safeCode==="API_LISTENER_PRESENT_OR_CHECK_UNAVAILABLE");
  assert.throws(()=>fixture(t,{existingApi:true}).run(),e=>e.safeCode==="EXISTING_API_DIRECTORY_PROCESS");
  assert.equal(fixture(t,{corepack:true}).run().branch,"EXISTING_API_DEV_LEAF_WITHOUT_PNPM_OR_SHELL_WRAPPER");
});
test("verified Hermes Node is preserved even when the diagnostic reader uses another interpreter",t=>{
  const f=fixture(t,{hermesNode:true});
  f.deps.nodePath="/different/reader/node";
  const r=f.run();
  assert.equal(r.command,f.node);assert.equal(r.env.PATH,"/opt/homebrew/bin:/usr/bin:/bin");
  assert.equal(r.env.NODE_ENV,"development");
  assert.equal(r.args.some(s=>s.includes("pnpm")),false);
  fs.chmodSync(f.node,0o777);
  assert.throws(()=>f.run(),e=>e.safeFacts?.failedPredicates.includes("notGroupOrOtherWritable"));
});
test("writable Hermes parent, escaping tsx CLI and changed tsx CLI all stop before execution",t=>{
  const a=fixture(t,{hermesNode:true});
  fs.chmodSync(path.join(a.home,".hermes/node"),0o777);
  assert.throws(()=>a.run(),e=>e.safeCode==="EXECUTABLE_PARENT_REQUIRES_REVIEW"&&e.safeFacts.component==="CONFIGURED_NODE");
  const b=fixture(t),entry=path.join(b.root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs");
  fs.unlinkSync(entry);fs.symlinkSync("/private/outside-cli.mjs",entry);
  assert.throws(()=>b.run(),e=>e.code==="ENOENT"||e.safeCode==="LOCAL_TSX_CLI_OUTSIDE_HUB");
  const c=fixture(t),r=c.run();
  fs.appendFileSync(path.join(c.root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs"),"// changed\n");
  assert.throws(()=>r.recheck(),e=>e.safeCode==="LOCAL_TSX_CLI_CHANGED");
});
test("unsafe source directory reports fixed metadata instead of relaxing the gate or revealing private paths",t=>{
  const f=fixture(t);fs.chmodSync(path.join(f.root,"artifacts"),0o777);
  assert.throws(()=>f.run(),e=>{
    assert.equal(e.safeFacts.directory,"artifacts");assert.equal(e.safeFacts.input,"API_PACKAGE");
    assert.equal(e.safeFacts.groupOrOtherWritable,true);
    assert.doesNotMatch(JSON.stringify(e.safeFacts),/PRIVATE_|gp-bounded-api-/);return true;
  });
});
test("executable rejection identifies its role and failed predicates without disclosing paths",t=>{
  const f=fixture(t,{scopedNode:true});
  assert.throws(()=>f.run(),e=>{
    assert.equal(e.safeCode,"EXECUTABLE_LOCATION_REQUIRES_REVIEW");
    assert.deepEqual(e.safeFacts,{executable:"node",failedPredicates:["locationAccepted"]});
    assert.doesNotMatch(JSON.stringify(e.safeFacts),/gp-bounded-api-/);return true;
  });
});
test("read-only executable review separates a scoped path from unsafe file permissions",t=>{
  const f=fixture(t,{scopedNode:true});
  const r=inspectDeclaredApiExecutables(f.deps);
  assert.equal(r.status,"READ_ONLY_EXECUTABLE_METADATA");
  assert.equal(r.apiLaunchAttempted,false);assert.equal(r.attemptMarkerCreated,false);
  assert.equal(r.selectedToolsInvokedAsSubprocesses,false);assert.equal(r.filesystemChanges,false);
  assert.equal(r.executables[0].resolved,"$HOME/qualified-node/bin/node");
  assert.equal(r.executables[0].matchesReaderInterpreter,true);
  assert.deepEqual(r.executables[0].failedOriginalPredicates,["locationAccepted"]);
  assert.ok(f.calls.every(([binary])=>binary==="/bin/launchctl"));
  fs.chmodSync(f.node,0o777);
  const changed=inspectDeclaredApiExecutables(f.deps);
  assert.deepEqual(changed.executables[0].failedOriginalPredicates,["locationAccepted","notGroupOrOtherWritable"]);
  assert.doesNotMatch(JSON.stringify(changed),/PRIVATE_SECRET|LOCAL_DB|gp-bounded-api-/);
});
test("metadata command is self-contained and refuses unsupported hosts before accessing private inputs",()=>{
  const command=executableMetadataCommand(),logs=[],script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_API_EXECUTABLE_METADATA"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,Buffer,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/spawn\(|fchmod|O_CREAT|base64|gunzip/);
});
test("dev metadata checks all three inputs and reports exact write bits without reading contents or invoking tools",t=>{
  const f=fixture(t);
  fs.chmodSync(f.pkg,0o666);
  fs.chmodSync(path.join(f.root,"artifacts/api-server/src/index.ts"),0o646);
  fs.chmodSync(path.join(f.root,"artifacts/api-server/node_modules/tsx/dist"),0o777);
  f.deps.fs.openSync=f.deps.fs.readFileSync=()=>{throw Error("CONTENT_ACCESS_FORBIDDEN");};
  const r=inspectApiDevInputMetadata(f.deps);
  assert.equal(r.status,"READ_ONLY_DEV_INPUT_METADATA");assert.equal(r.inputs.length,3);
  assert.equal(r.fileContentsRead,false);assert.equal(r.apiLaunchAttempted,false);
  assert.equal(r.attemptMarkerCreated,false);assert.deepEqual(f.calls,[]);
  assert.deepEqual(r.inputs[0].blockingFilePredicates,["acceptedPermissions"]);
  assert.equal(r.inputs[0].groupWritable,true);assert.equal(r.inputs[0].otherWritable,true);
  assert.equal(r.inputs[1].groupWritable,false);assert.equal(r.inputs[1].otherWritable,true);
  assert.ok(r.inputs[2].blockingDirectories.some(d=>d.relative.endsWith("/tsx/dist")&&d.mode==="777"));
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|gp-bounded-api-|CONTENT_ACCESS_FORBIDDEN/);
});
test("dev metadata withholds an escaped CLI path instead of inspecting that target",t=>{
  const f=fixture(t),outside=temporary(t),entry=path.join(f.root,"artifacts/api-server/node_modules/tsx/dist/cli.mjs");
  fs.writeFileSync(path.join(outside,"private.mjs"),"PRIVATE_CONTENT");fs.unlinkSync(entry);
  fs.symlinkSync(path.join(outside,"private.mjs"),entry);
  const r=inspectApiDevInputMetadata(f.deps);
  assert.equal(r.inputs[2].status,"RESOLVED_OUTSIDE_HUB_WITHHELD");
  assert.doesNotMatch(JSON.stringify(r),/private\.mjs|PRIVATE_CONTENT|gp-bounded-api-/);
});
test("dev metadata agrees with preflight about a normal in-Hub pnpm tsx directory symlink",t=>{
  const f=fixture(t),alias=path.join(f.root,"artifacts/api-server/node_modules/tsx");
  const physical=path.join(f.root,"node_modules/.pnpm/tsx@4.20.6/node_modules/tsx");
  fs.mkdirSync(path.dirname(physical),{recursive:true,mode:0o700});
  fs.renameSync(alias,physical);
  fs.symlinkSync(path.relative(path.dirname(alias),physical),alias);
  const r=inspectApiDevInputMetadata(f.deps),cli=r.inputs[2];
  assert.equal(cli.status,"METADATA_OBSERVED");
  assert.equal(cli.declaredPathResolvesElsewhere,true);
  assert.deepEqual(cli.blockingDirectories,[]);
  assert.deepEqual(cli.blockingFilePredicates,[]);
  assert.equal(f.run().args[0],path.join(physical,"dist/cli.mjs"));
  fs.chmodSync(path.join(physical,"dist"),0o777);
  assert.ok(inspectApiDevInputMetadata(f.deps).inputs[2].blockingDirectories.some(d=>d.relative.endsWith("/tsx/dist")));
  assert.throws(()=>f.run(),e=>e.safeCode==="EXECUTABLE_PARENT_REQUIRES_REVIEW");
});
test("exact dev metadata handoff has no execution or mutation capability and parses on its own",()=>{
  const command=devInputMetadataCommand(),logs=[];
  const script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_DEV_INPUT_METADATA"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/child_process|spawn|openSync|readFile|chmod|writeFile|O_CREAT|runBoundedApiDiagnostic/);
});
test("real failed child is bounded, classified, reaped and cannot be launched twice with the same marker",async t=>{
  const p=plan(t,'console.error("Error: Cannot find package PRIVATE_PACKAGE imported from PRIVATE_RECORD");process.exit(7)');
  let starts=0;const spawn=require("node:child_process").spawn;
  const deps={prepare:()=>p,probe:async()=>{},durationMs:5000,spawn:(...args)=>{starts++;return spawn(...args);}};
  const r=await runBoundedApiDiagnostic(id,deps);
  assert.equal(r.status,"BOUNDED_API_DIAGNOSTIC_COMPLETE");
  assert.equal(r.exitCode,7);assert.equal(r.ownProcessGroupGone,true);assert.equal(r.outputStreamsDrained,true);
  assert.ok(r.stderr.recognizedErrors.some(r=>r.category==="NODE_PACKAGE_NOT_FOUND"));
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|gp-bounded-api-|Cannot find package/);
  assert.equal(fs.statSync(path.join(p.home,r.privateAttemptMarker)).mode&0o777,0o600);
  const again=await runBoundedApiDiagnostic(id,deps);
  assert.equal(again.reason,"EEXIST");assert.equal(starts,1);assert.equal(again.apiLaunchAttempted,false);
});
test("real long-running child reaches deadline and only its own group is stopped",async t=>{
  const p=plan(t,'process.on("SIGTERM",()=>{});setInterval(()=>{},100)');
  const r=await runBoundedApiDiagnostic(id,{prepare:()=>p,probe:async()=>{},durationMs:250});
  assert.equal(r.completionReason,"DIAGNOSTIC_DEADLINE");
  assert.equal(r.ownProcessGroupGone,true);assert.equal(r.status,"BOUNDED_API_DIAGNOSTIC_COMPLETE");
  assert.throws(()=>process.kill(-r.processGroupId,0),e=>e.code==="ESRCH");
});
test("unrecognized failed startup output survives locally after buffers are discarded",async t=>{
  const text="PRIVATE_UNCLASSIFIED_STARTUP_MESSAGE\n".repeat(125);
  const p=plan(t,"process.stderr.write("+JSON.stringify(text)+");process.exitCode=1;");
  const r=await runBoundedApiDiagnostic(id,{prepare:()=>p,probe:async()=>{},durationMs:5000});
  assert.equal(r.status,"BOUNDED_API_DIAGNOSTIC_COMPLETE");assert.equal(r.exitCode,1);
  assert.equal(r.stderr.classification,"NO_RECOGNIZED_SIGNATURES");
  assert.equal(r.privateLogs.verifiedAtClose,true);assert.equal(r.privateLogs.captureComplete,true);
  const local=path.join(p.home,r.privateLogs.directoryRelative,"stderr.log");
  assert.equal(fs.readFileSync(local,"utf8"),text);assert.equal(fs.statSync(local).mode&0o777,0o600);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_UNCLASSIFIED_STARTUP_MESSAGE|gp-bounded-api-/);
});
test("private-log setup failure stops before spawning and cannot reuse a consumed attempt",async t=>{
  const p=plan(t,"process.exit(99)"),io=Object.create(fs);let starts=0;
  io.mkdirSync=()=>{throw Object.assign(Error("PRIVATE_SETUP_FAILURE"),{code:"ENOSPC"});};
  const deps={fs:io,prepare:()=>p,probe:async()=>{},spawn:()=>{starts++;throw Error("MUST_NOT_SPAWN");}};
  const r=await runBoundedApiDiagnostic(id,deps);
  assert.equal(r.stage,"PRIVATE_LOG_SETUP");assert.equal(r.reason,"ENOSPC");assert.equal(r.apiLaunchAttempted,false);
  assert.equal(r.doNotRetryWithoutNewApproval,true);assert.equal(starts,0);
  assert.equal((await runBoundedApiDiagnostic(id,deps)).reason,"EEXIST");
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_SETUP_FAILURE/);
});
test("private-log write failure stops its own child and reports retention failure",async t=>{
  const p=plan(t,'console.error("PRIVATE_LOG_WRITE_TEST");setInterval(()=>{},100)'),io=Object.create(fs);
  io.writeSync=()=>{throw Object.assign(Error("PRIVATE_WRITE_FAILURE"),{code:"ENOSPC"});};
  const r=await runBoundedApiDiagnostic(id,{fs:io,prepare:()=>p,probe:async()=>{},durationMs:5000});
  assert.equal(r.status,"API_DIAGNOSTIC_STOPPED");assert.equal(r.completionReason,"PRIVATE_LOG_WRITE_FAILED");
  assert.equal(r.ownProcessGroupGone,true);assert.equal(r.privateLogs.failureCode,"ENOSPC");
  assert.equal(r.reason,"PRIVATE_LOG_RETENTION_UNVERIFIED");assert.equal(r.doNotRetryWithoutNewApproval,true);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_WRITE_FAILURE|PRIVATE_LOG_WRITE_TEST/);
});
test("real installed tsx CLI runs an isolated TypeScript fixture without pnpm or a database",async t=>{
  const p=plan(t,""),cli=fs.realpathSync(path.join(__dirname,"../../artifacts/api-server/node_modules/tsx/dist/cli.mjs"));
  fs.writeFileSync(path.join(p.home,"entry.ts"),'const keep: number = 1; console.error("Cannot find package PRIVATE_TSX_FIXTURE"); setInterval(()=>{},keep*100);\n');
  p.args=[cli,"./entry.ts"];
  const r=await runBoundedApiDiagnostic(id,{prepare:()=>p,probe:async()=>{},durationMs:5000});
  assert.equal(r.completionReason,"DIAGNOSTIC_DEADLINE");
  assert.equal(r.status,"BOUNDED_API_DIAGNOSTIC_COMPLETE");
  assert.equal(r.ownProcessGroupGone,true);
  assert.equal(r.packageManagerInvoked,false);
  assert.ok(r.stderr.recognizedErrors.some(row=>row.category==="NODE_PACKAGE_NOT_FOUND"));
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_TSX_FIXTURE/);
});
test("real noisy child retains no more than 32 KB and stops on the output bound",async t=>{
  const p=plan(t,'for(let i=0;i<400;i++)process.stdout.write("PRIVATE_PADDING".repeat(1000));setInterval(()=>{},100)');
  const r=await runBoundedApiDiagnostic(id,{prepare:()=>p,probe:async()=>{},durationMs:5000});
  assert.equal(r.completionReason,"OUTPUT_LIMIT");
  assert.equal(r.ownProcessGroupGone,true);
  assert.ok(r.stdout.bytesRetained+r.stderr.bytesRetained<=32768);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_PADDING/);
});
test("preflight and port-probe failures cannot consume the one attempt or spawn a child",async t=>{
  const p=plan(t,"process.exit(99)"),deps={prepare:()=>p,probe:async()=>{throw Object.assign(Error("PRIVATE_ERROR"),{safeCode:"PORT_BUSY"});},
    spawn:()=>{throw Error("MUST_NOT_SPAWN");}};
  const r=await runBoundedApiDiagnostic(id,deps);
  assert.equal(r.apiLaunchAttempted,false);assert.equal(r.reason,"PORT_BUSY");assert.deepEqual(fs.readdirSync(p.home),[]);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_ERROR/);
});
test("unverified termination is reported rather than called stopped or retried",async t=>{
  const {EventEmitter}=require("node:events"),{PassThrough}=require("node:stream"),p=plan(t,"");
  const child=new EventEmitter();child.pid=500001;child.stdout=new PassThrough();child.stderr=new PassThrough();
  const r=await runBoundedApiDiagnostic(id,{prepare:()=>p,probe:async()=>{},spawn:()=>{
    setImmediate(()=>{child.stdout.end();child.stderr.end();child.emit("exit",0,null);});return child;
  },kill:(pid)=>{
    assert.equal(pid,-500001);throw Object.assign(Error("PRIVATE_KILL_ERROR"),{code:"EPERM"});
  }});
  assert.equal(r.status,"API_DIAGNOSTIC_STOPPED");assert.equal(r.ownProcessGroupGone,false);
  assert.equal(r.doNotRetryWithoutNewApproval,true);assert.equal(r.reason,"EPERM");
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_KILL_ERROR/);
});
test("a gone process group with undrained pipes never becomes verified completion",async t=>{
  const {EventEmitter}=require("node:events"),{PassThrough}=require("node:stream"),p=plan(t,"");
  const child=new EventEmitter();child.pid=500002;child.stdout=new PassThrough();child.stderr=new PassThrough();
  const r=await runBoundedApiDiagnostic(id,{prepare:()=>p,probe:async()=>{},spawn:()=>{
    setImmediate(()=>child.emit("exit",0,null));return child;
  },kill:(pid,sig)=>{
    assert.equal(pid,-500002);assert.equal(sig,0);throw Object.assign(Error("gone"),{code:"ESRCH"});
  }});
  assert.equal(r.reason,"OUTPUT_DRAIN_UNVERIFIED");assert.equal(r.outputStreamsDrained,false);
  assert.equal(r.ownProcessGroupGone,true);assert.equal(r.status,"API_DIAGNOSTIC_STOPPED");
});
test("exact delivered command is parseable and refuses unsupported hosts before mutation",async()=>{
  const command=nativeCommand(id),logs=[],script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_BOUNDED_API_DIAGNOSTIC"));
  new vm.Script(script);
  await vm.runInNewContext(script,{require,process,Buffer,URL,console:{log:v=>logs.push(v)}});
  const r=JSON.parse(logs[0]);assert.equal(r.reason,"NATIVE_MAC_USER_REQUIRED");assert.equal(r.apiLaunchAttempted,false);
  assert.doesNotMatch(command,/base64|gunzip|shell:\s*true|source "\$|spawnSync\([^)]*install/);
});
test("opt-in native fallback command is self-contained and explicitly binds the approved profile",async()=>{
  const command=nativeCommand(id,{useVerifiedOsUserFallback:true}),logs=[];
  assert.match(command,/"useVerifiedOsUserFallback":true/);
  const script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_BOUNDED_API_DIAGNOSTIC"));
  new vm.Script(script);
  await vm.runInNewContext(script,{require,process,Buffer,URL,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.equal(JSON.parse(logs[0]).apiLaunchAttempted,false);
});
