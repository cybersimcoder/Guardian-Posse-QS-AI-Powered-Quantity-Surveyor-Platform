import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {allowed,copyTree,selectManager,buildNetworkGuard} from "./rehearse-full-hub-offline-build.mjs";

test("internal snapshot refuses credentials, package configs and runtime trees",()=>{
  for(const file of ["artifacts/app/.env","lib/a/.env.offline","scripts/private.key",
    "docs/private.pem","native/signing.p12","artifacts/a/node_modules/x",
    "artifacts/a/dist/index.html",".ssh/key","lib/a/.clerk/session","lib/a/.npmrc",
    "scripts/.pnpmfile.cjs","generated-artifacts/a/report.json"])
    assert.equal(allowed(file),false,file);
  for(const file of ["artifacts/app/src/main.tsx","artifacts/app/.env.example",
    "docs/release-public.pem","scripts/run.sh"])assert.equal(allowed(file),true,file);
});
test("copied bytes and private output modes match their inventory",t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"gp-build-copy-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const src=path.join(root,"source"),dst=path.join(root,"copy");fs.mkdirSync(src);
  fs.writeFileSync(path.join(src,"a.txt"),"synthetic");fs.writeFileSync(path.join(src,".env"),"excluded-synthetic");
  const rows=[];copyTree(src,dst,rows,"scripts");
  assert.equal(fs.readFileSync(path.join(dst,"a.txt"),"utf8"),"synthetic");
  assert.equal(fs.statSync(path.join(dst,"a.txt")).mode&0o777,0o600);
  assert.equal(rows.length,1);assert.equal(rows[0].bytes,9);
  assert.equal(fs.existsSync(path.join(dst,".env")),false);
  fs.symlinkSync(src,path.join(src,"foreign"));
  assert.throws(()=>copyTree(path.join(src,"foreign"),path.join(root,"foreign"),[],"scripts/foreign"),
    /UNREVIEWED_SOURCE_LINK/);
});
test("manager selection works without which and refuses an empty search path",t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"gp-build-tool-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,"tool.cjs"),"",{mode:0o700});fs.symlinkSync("tool.cjs",path.join(root,"pnpm"));
  assert.deepEqual(selectManager(root),{command:process.execPath,prefix:[path.join(root,"tool.cjs")]});
  assert.throws(()=>selectManager(""),/EXISTING_PACKAGE_MANAGER_UNAVAILABLE/);
});
test("build guard denies ordinary TCP, DNS and UDP but allows the private compiler socket",t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"gp-build-net-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const guard=path.join(root,"guard.cjs"),log=path.join(root,"denied.jsonl");
  fs.writeFileSync(guard,buildNetworkGuard(root,log));
  const program=`
    const assert=require("node:assert/strict"),net=require("node:net"),dns=require("node:dns"),dgram=require("node:dgram");
    for(const invoke of [()=>net.connect(9,"127.0.0.1"),()=>dns.lookup("example.invalid",()=>{}),
      ()=>dns.promises.resolve("example.invalid"),()=>new dns.Resolver().resolve("example.invalid",()=>{}),
      ()=>dgram.createSocket("udp4")])assert.throws(invoke,e=>e.code==="ENETUNREACH");
    const address=${JSON.stringify(path.join(root,"compiler.sock"))};
    const server=net.createServer(socket=>socket.end()).listen(address,()=>{
      const client=net.createConnection(address);
      client.on("end",()=>server.close());
    });
  `;
  const child=spawnSync(process.execPath,["--require",guard,"-e",program],{
    env:{PATH:"/usr/bin:/bin"},encoding:"utf8",timeout:10000});
  assert.equal(child.status,0,child.stderr);assert.equal(log&&fs.readFileSync(log,"utf8").trim().split("\n").length,5);
});
