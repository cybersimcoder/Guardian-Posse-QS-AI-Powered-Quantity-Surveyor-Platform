"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const {repairApiPackageMode,nativeCommand}=require("./mac-hub-package-mode-repair.cjs");
function fixture(t,options={}){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-package-mode-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const root=path.join(home,"GuardianPosseHub"),api=path.join(root,"artifacts/api-server");
  fs.mkdirSync(api,{recursive:true,mode:0o700});
  const target=path.join(api,"package.json"),privateFile=path.join(root,".env.offline");
  fs.writeFileSync(target,Buffer.alloc(3788,65));fs.chmodSync(target,0o777);
  fs.writeFileSync(privateFile,"PRIVATE_CREDENTIAL_CONTENT",{mode:0o600});
  const io=Object.create(fs),changes=[],closed=[];
  io.fchmodSync=(fd,mode)=>{
    assert.equal(fs.fstatSync(fd).ino,fs.statSync(target).ino);assert.equal(mode,0o755);
    if(options.failChange)throw Object.assign(Error("PRIVATE_FAILURE"),{code:"EPERM"});
    fs.fchmodSync(fd,mode);changes.push(mode);options.afterChange?.({target,root});
  };
  io.closeSync=fd=>{closed.push(fd);fs.closeSync(fd);};
  return {home,root,api,target,privateFile,io,changes,closed,
    run:()=>repairApiPackageMode({fs:io,home,uid:process.getuid(),platform:"darwin"})};
}
test("only approved package mode changes, with byte and ownership preservation verified",t=>{
  const f=fixture(t),before=fs.readFileSync(f.target),s=fs.statSync(f.target),r=f.run();
  assert.equal(r.status,"API_PACKAGE_MODE_VERIFIED");assert.equal(r.beforeMode,"777");assert.equal(r.verifiedMode,"755");
  assert.equal(r.contentsUnchangedDuringThisOperation,true);assert.equal(r.ownershipUnchanged,true);
  assert.deepEqual(f.changes,[0o755]);assert.deepEqual(fs.readFileSync(f.target),before);
  const a=fs.statSync(f.target);assert.equal(a.uid,s.uid);assert.equal(a.gid,s.gid);assert.equal(a.ino,s.ino);
  assert.equal(a.mode&0o7777,0o755);assert.equal(f.closed.length,1);
  assert.equal(fs.statSync(f.privateFile).mode&0o777,0o600);
  assert.equal(fs.readFileSync(f.privateFile,"utf8"),"PRIVATE_CREDENTIAL_CONTENT");
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|gp-package-mode-/);
  for(const k of ["apiLaunchAttempted","attemptMarkerCreated","recursive","servicesChanged","applicationCodeExecuted"])
    assert.equal(r[k],false);
});
test("already hardened 755 is verified without any permission mutation",t=>{
  const f=fixture(t);fs.chmodSync(f.target,0o755);
  const r=f.run();assert.equal(r.status,"API_PACKAGE_MODE_VERIFIED");
  assert.equal(r.permissionChangeAttempted,false);assert.deepEqual(f.changes,[]);
});
test("unexpected modes, size, hard links, and symlink targets refuse mutation",t=>{
  const a=fixture(t);fs.chmodSync(a.target,0o775);
  assert.equal(a.run().reason,"PACKAGE_PREIMAGE_REQUIRES_REVIEW");assert.deepEqual(a.changes,[]);
  const b=fixture(t);fs.appendFileSync(b.target,"CHANGED");
  assert.equal(b.run().reason,"PACKAGE_PREIMAGE_REQUIRES_REVIEW");assert.deepEqual(b.changes,[]);
  const c=fixture(t);fs.linkSync(c.target,path.join(c.api,"another-link"));
  assert.equal(c.run().reason,"PACKAGE_PREIMAGE_REQUIRES_REVIEW");assert.deepEqual(c.changes,[]);
  const d=fixture(t);fs.renameSync(d.target,d.target+"-retained");fs.symlinkSync(d.target+"-retained",d.target);
  assert.equal(d.run().reason,"PACKAGE_PREIMAGE_REQUIRES_REVIEW");assert.deepEqual(d.changes,[]);
});
test("unsafe parent directory or symlinked parent prevents all mutation",t=>{
  const a=fixture(t);fs.chmodSync(a.api,0o777);
  assert.equal(a.run().reason,"ANCESTOR_DIRECTORY_REQUIRES_REVIEW");assert.deepEqual(a.changes,[]);
  const b=fixture(t);fs.renameSync(b.api,b.api+"-retained");fs.symlinkSync(b.api+"-retained",b.api);
  assert.equal(b.run().reason,"ANCESTOR_DIRECTORY_REQUIRES_REVIEW");assert.deepEqual(b.changes,[]);
});
test("change failure is sanitized and never triggers rollback or other writes",t=>{
  const f=fixture(t,{failChange:true}),r=f.run();
  assert.equal(r.reason,"EPERM");assert.equal(r.automaticRollbackPerformed,false);
  assert.equal(r.approvedPermissionChangeMayRemain,true);assert.equal(f.closed.length,1);
  assert.equal(fs.statSync(f.target).mode&0o777,0o777);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_FAILURE/);
});
test("concurrent content change after chmod is reported without rewriting or restoring bytes",t=>{
  const f=fixture(t,{afterChange:({target})=>fs.writeFileSync(target,Buffer.alloc(3788,66))}),r=f.run();
  assert.equal(r.status,"API_PACKAGE_MODE_REPAIR_STOPPED");assert.equal(r.approvedPermissionChangeMayRemain,true);
  assert.equal(r.automaticRollbackPerformed,false);assert.equal(fs.statSync(f.target).mode&0o777,0o755);
  assert.ok(["PACKAGE_POST_CHANGE_METADATA_FAILED","PACKAGE_CONTENT_VERIFICATION_FAILED"].includes(r.reason));
  assert.deepEqual(fs.readFileSync(f.target),Buffer.alloc(3788,66));
});
test("replacement after opening is refused before any chmod",t=>{
  const f=fixture(t),open=fs.openSync;
  f.io.openSync=(...args)=>{
    const fd=open(...args);fs.renameSync(f.target,f.target+"-retained");
    fs.writeFileSync(f.target,Buffer.alloc(3788,67),{mode:0o777});return fd;
  };
  assert.equal(f.run().reason,"PACKAGE_CHANGED");assert.deepEqual(f.changes,[]);assert.equal(f.closed.length,1);
});
test("exact delivered command parses and refuses unsupported hosts before opening files",()=>{
  const command=nativeCommand(),logs=[];
  const script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_API_PACKAGE_MODE"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,Buffer,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/chmod -R|chown|launchctl|child_process|spawnSync|writeFileSync|O_CREAT|base64|gunzip/);
});
