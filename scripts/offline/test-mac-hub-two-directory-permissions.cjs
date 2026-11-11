"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const {repairTwoHubDirectoryModes,nativeCommand}=require("./mac-hub-two-directory-permissions.cjs");
function fixture(t,options={}){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-two-dirs-")),root=path.join(home,"GuardianPosseHub");
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  for(const p of [root,path.join(root,"scripts"),path.join(root,"scripts/offline")])fs.mkdirSync(p,{mode:0o755});
  const targets=[path.join(root,"scripts"),path.join(root,"scripts/offline")];
  for(const p of targets)fs.chmodSync(p,0o777);
  const privateFile=path.join(root,"scripts/offline/private-field-file");
  fs.writeFileSync(privateFile,"PRIVATE_FIELD_BYTES",{mode:0o600});
  const io=Object.create(fs),changes=[],closed=[];
  io.fchmodSync=(fd,mode)=>{
    if(options.failSecond&&changes.length===1)throw Object.assign(Error("PRIVATE_ERROR"),{code:"EPERM"});
    fs.fchmodSync(fd,mode);changes.push({fd,mode});options.afterChange?.({targets,root,changes});
  };
  io.closeSync=fd=>{closed.push(fd);return fs.closeSync(fd);};
  return {home,root,targets,privateFile,changes,closed,run:()=>repairTwoHubDirectoryModes({
    fs:io,uid:process.getuid(),platform:"darwin",home})};
}
test("clears only approved directory write bits and preserves private file bytes/mode",t=>{
  const f=fixture(t),r=f.run();
  assert.equal(r.status,"TWO_DIRECTORY_PERMISSIONS_VERIFIED");
  assert.deepEqual(r.changes.map(r=>[r.beforeMode,r.verifiedMode]),[["777","755"],["777","755"]]);
  assert.equal(f.changes.length,2);
  assert.equal(fs.readFileSync(f.privateFile,"utf8"),"PRIVATE_FIELD_BYTES");
  assert.equal(fs.statSync(f.privateFile).mode&0o777,0o600);
  assert.equal(fs.statSync(f.root).mode&0o777,0o755);
  assert.equal(f.closed.length,2);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|gp-two-dirs-/);
  for(const key of ["recursive","fileContentsChanged","filePermissionsChanged","ownershipChanged",
    "servicesChanged","databaseConnected","applicationCodeExecuted"])assert.equal(r[key],false);
});
test("repeat invocation verifies 755 without additional writes",t=>{
  const f=fixture(t);f.run();f.changes.length=0;
  const r=f.run();
  assert.equal(r.status,"TWO_DIRECTORY_PERMISSIONS_VERIFIED");
  assert.ok(r.changes.every(r=>r.permissionChangeAttempted===false));
  assert.equal(f.changes.length,0);
});
test("unexpected modes refuse all mutation before first directory is changed",t=>{
  const f=fixture(t);fs.chmodSync(f.targets[1],0o775);
  assert.equal(f.run().reason,"TARGET_DIRECTORY_PREIMAGE_REQUIRES_REVIEW");
  assert.equal(f.changes.length,0);
  assert.equal(fs.statSync(f.targets[0]).mode&0o777,0o777);
  assert.equal(f.closed.length,1);
});
test("symlinked target and unsafe Hub root refuse mutation",t=>{
  const f=fixture(t);
  fs.renameSync(f.targets[1],f.targets[1]+"-retained");fs.symlinkSync(f.targets[1]+"-retained",f.targets[1]);
  assert.equal(f.run().reason,"TARGET_DIRECTORY_PREIMAGE_REQUIRES_REVIEW");
  assert.equal(f.changes.length,0);
  fs.chmodSync(f.root,0o777);
  assert.equal(f.run().reason,"BASE_DIRECTORY_REQUIRES_REVIEW");
});
test("second-change failure preserves and reports only approved partial changes without rollback",t=>{
  const f=fixture(t,{failSecond:true}),r=f.run();
  assert.equal(r.reason,"EPERM");
  assert.equal(r.earlierApprovedChangesMayRemain,true);
  assert.equal(r.automaticRollbackPerformed,false);
  assert.equal(fs.statSync(f.targets[0]).mode&0o777,0o755);
  assert.equal(fs.statSync(f.targets[1]).mode&0o777,0o777);
  assert.equal(f.closed.length,2);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_ERROR/);
});
test("a replaced child directory is never mutated through an old descriptor",t=>{
  const f=fixture(t,{afterChange:({targets,changes})=>{
    if(changes.length!==1)return;
    fs.renameSync(targets[1],targets[1]+"-retained");fs.mkdirSync(targets[1],{mode:0o755});
  }});
  assert.equal(f.run().reason,"TARGET_DIRECTORY_CHANGED");
  assert.equal(f.changes.length,1);
  assert.equal(fs.statSync(f.targets[1]+"-retained").mode&0o777,0o777);
});
test("exact delivered repair command refuses unsupported hosts before opening anything",()=>{
  const command=nativeCommand(),logs=[],script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_TWO_DIRECTORY_PERMISSIONS"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/chmod -R|chown|launchctl|spawnSync|base64|gunzip/);
});
