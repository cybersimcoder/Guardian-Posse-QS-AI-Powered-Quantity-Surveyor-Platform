"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const os=require("node:os"),path=require("node:path");
const {createPrivateApiOutput}=require("./mac-hub-api-private-output.cjs");
const id="73044727-777b-4a97-86f5-91cb50cb4910";
function fixture(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-private-capture-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const report={},io=Object.create(fs);
  return {home,report,io,open:()=>createPrivateApiOutput(home,id,report,{fs:io}),
    directory:path.join(home,".gp-api-diagnostic-"+id+".logs")};
}
test("unfamiliar text is kept exactly in owner-only files without returning raw output",t=>{
  const f=fixture(t),writer=f.open(),raw=Buffer.from("PRIVATE_UNCLASSIFIED_FAILURE\n");
  assert.equal(writer.append("stderr",raw),true);
  writer.close({stdout:0,stderr:raw.length,drained:true});
  assert.equal(f.report.verifiedAtClose,true);assert.equal(f.report.captureComplete,true);
  assert.equal(fs.statSync(f.directory).mode&0o7777,0o700);
  for(const key of ["stdout","stderr"])assert.equal(fs.statSync(path.join(f.directory,key+".log")).mode&0o7777,0o600);
  assert.deepEqual(fs.readFileSync(path.join(f.directory,"stderr.log")),raw);
  assert.doesNotMatch(JSON.stringify(f.report),/PRIVATE_UNCLASSIFIED|gp-private-capture-/);
  assert.equal(writer.close(),f.report);
});
test("each output file is capped at 16 KB and truncation is explicit",t=>{
  const f=fixture(t),writer=f.open(),large=Buffer.alloc(40000,65);
  for(const key of ["stdout","stderr"]){writer.append(key,large);writer.append(key,large);}
  writer.close({stdout:80000,stderr:80000,drained:true});
  assert.equal(f.report.verifiedAtClose,true);assert.equal(f.report.captureComplete,false);
  for(const key of ["stdout","stderr"]){
    assert.equal(f.report[key].bytesWritten,16384);assert.equal(f.report[key].truncated,true);
    assert.equal(fs.statSync(path.join(f.directory,key+".log")).size,16384);
  }
});
test("existing directories and symlinks are refused without overwriting anything",t=>{
  const a=fixture(t);fs.mkdirSync(a.directory,{mode:0o700});
  fs.writeFileSync(path.join(a.directory,"stdout.log"),"RETAINED");
  assert.throws(()=>a.open(),e=>e.safeCode==="EEXIST");
  assert.equal(fs.readFileSync(path.join(a.directory,"stdout.log"),"utf8"),"RETAINED");
  const b=fixture(t);fs.symlinkSync(a.directory,b.directory);
  assert.throws(()=>b.open(),e=>e.safeCode==="EEXIST");
  assert.equal(fs.readFileSync(path.join(a.directory,"stdout.log"),"utf8"),"RETAINED");
});
test("partial writes are completed and zero writes fail safely",t=>{
  const a=fixture(t);a.io.writeSync=(fd,b,p,n,offset)=>fs.writeSync(fd,b,p,Math.min(n,3),offset);
  const writer=a.open(),text=Buffer.from("PRIVATE_PARTIAL_WRITE");
  assert.equal(writer.append("stdout",text),true);
  writer.close({stdout:text.length,stderr:0,drained:true});
  assert.equal(a.report.captureComplete,true);
  assert.deepEqual(fs.readFileSync(path.join(a.directory,"stdout.log")),text);
  const b=fixture(t);b.io.writeSync=()=>0;const second=b.open();
  assert.equal(second.append("stdout",text),false);
  second.close({stdout:text.length,stderr:0,drained:true});
  assert.equal(b.report.failureCode,"PRIVATE_LOG_SHORT_WRITE");assert.equal(b.report.verifiedAtClose,false);
});
test("disk-full failure is reported without raw details and leaves partial files in place",t=>{
  const f=fixture(t);f.io.writeSync=()=>{throw Object.assign(Error("PRIVATE_DISK_DETAIL"),{code:"ENOSPC"});};
  const writer=f.open();
  assert.equal(writer.append("stderr",Buffer.from("PRIVATE")),false);
  writer.close({stdout:0,stderr:7,drained:true});
  assert.equal(f.report.failureCode,"ENOSPC");assert.equal(f.report.verifiedAtClose,false);
  assert.equal(fs.statSync(path.join(f.directory,"stderr.log")).mode&0o777,0o600);
  assert.doesNotMatch(JSON.stringify(f.report),/PRIVATE_DISK_DETAIL/);
});
test("changed log permissions prevent subsequent writes instead of silently repairing modes",t=>{
  const f=fixture(t),writer=f.open(),target=path.join(f.directory,"stderr.log");
  fs.chmodSync(target,0o644);
  assert.equal(writer.append("stderr",Buffer.from("PRIVATE")),false);
  writer.close({stdout:0,stderr:7,drained:true});
  assert.equal(f.report.failureCode,"PRIVATE_LOG_FILE_CHANGED");
  assert.equal(fs.statSync(target).size,0);assert.equal(fs.statSync(target).mode&0o777,0o644);
});
test("fsync failure retains data but cannot be called verified retention",t=>{
  const f=fixture(t),writer=f.open(),text=Buffer.from("PRIVATE_DATA");
  writer.append("stdout",text);
  f.io.fsyncSync=()=>{throw Object.assign(Error("PRIVATE_DETAIL"),{code:"EIO"});};
  writer.close({stdout:text.length,stderr:0,drained:true});
  assert.equal(f.report.failureCode,"EIO");assert.equal(f.report.verifiedAtClose,false);
  assert.deepEqual(fs.readFileSync(path.join(f.directory,"stdout.log")),text);
});
test("partial setup failure closes descriptors and never changes an existing home mode",t=>{
  const f=fixture(t),closed=[];
  f.io.openSync=(target,...args)=>{
    if(target.endsWith("stderr.log"))throw Object.assign(Error("PRIVATE_SETUP_DETAIL"),{code:"EPERM"});
    return fs.openSync(target,...args);
  };
  f.io.closeSync=fd=>{closed.push(fd);fs.closeSync(fd);};
  assert.throws(()=>f.open(),e=>e.safeCode==="EPERM");
  assert.equal(closed.length,2);assert.equal(f.report.directoryCreated,true);
  assert.equal(fs.statSync(f.home).mode&0o777,0o700);
  assert.equal(fs.statSync(path.join(f.directory,"stdout.log")).size,0);
});
