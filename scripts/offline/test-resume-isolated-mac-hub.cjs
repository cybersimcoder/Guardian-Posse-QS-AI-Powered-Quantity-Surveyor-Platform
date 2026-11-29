"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync, spawnSync } = require("node:child_process");
const { build, terminateFailedGroup } = require("./build-isolated-mac-hub.cjs");
const { resumeBuild } = require("./resume-isolated-mac-hub.cjs");
const { inspectSource, digest } = require("./mac-isolated-build-source.cjs");
function fixture(t) {
  const testParent = process.platform === "darwin" ? fs.realpathSync("/tmp") : os.tmpdir();
  const home = fs.realpathSync(fs.mkdtempSync(path.join(testParent, "gp-resume-test-")));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const source = path.join(home, "review"); fs.mkdirSync(source);
  const put = (root, p, bytes) => {
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(root, p), bytes);
  };
  const files = { "pnpm-lock.yaml": "lockfileVersion: '9.0'\n", "package.json": "{}",
    ".agents/memory/private-history.md": "synthetic excluded history\n",
    "lib/nucleus-sdk/package.json": JSON.stringify({ name: "@guardian-posse/nucleus-sdk",
      bin: { "nucleus-field": "dist/bin/nucleus-field.js" } }),
    "artifacts/api-server/package.json": '{"name":"@workspace/api-server"}',
    "artifacts/guardian-qs/package.json": '{"name":"@workspace/guardian-qs","scripts":{"build":"vite build"}}',
    "artifacts/guardian-qs/vite.config.ts": "// synthetic fixture\n" };
  for (const [p,b] of Object.entries(files)) put(source,p,b);
  const git = (...args) => execFileSync("git",["-C",source,...args], { encoding:"utf8",
    env: { PATH:process.env.PATH,GIT_CONFIG_GLOBAL:"/dev/null",GIT_CONFIG_NOSYSTEM:"1",
      GIT_AUTHOR_NAME:"Fixture",GIT_AUTHOR_EMAIL:"fixture@example.invalid",
      GIT_COMMITTER_NAME:"Fixture",GIT_COMMITTER_EMAIL:"fixture@example.invalid" } }).trim();
  git("init","-q");git("add",".");git("commit","-qm","Synthetic resume source");
  const pin=git("rev-parse","HEAD");
  let stage;
  assert.throws(() => build({ snapshot:inspectSource(source,pin,home),home,pnpm:process.execPath,
    run:(_cmd,_args,o)=>{
      fs.writeFileSync(o.log,"synthetic failure, not native evidence");
      if(o.step==="pnpm-version")return "10.26.1";
      stage=path.dirname(o.cwd);
      put(stage,"pnpm-store/download-retained","retained download bytes");
      throw Error("synthetic registry interruption");
    } }));
  const historical = path.join(stage,"build-receipt.json");
  const old=JSON.parse(fs.readFileSync(historical));
  old.platform="darwin";old.architecture="arm64";
  fs.writeFileSync(historical,JSON.stringify(old)+"\n");
  const original=fs.readFileSync(historical);
  const options={stage,source,pin,home,pnpm:process.execPath,historicalHash:digest(original),
    verifyStopped:()=>({status:"SYNTHETIC",systemWideAbsence:"NOT_PROVEN"})};
  const calls=[];
  const runner=(_cmd,args,o)=>{
    calls.push({args,step:o.step,env:o.env,cwd:o.cwd});
    fs.writeFileSync(o.log,"synthetic compiler only");
    if(o.step==="pnpm-version")return "10.26.1";
    if(o.step==="nucleus-sdk-build"){
      put(o.cwd,"lib/nucleus-sdk/dist/index.js","synthetic");
      put(o.cwd,"lib/nucleus-sdk/dist/bin/nucleus-field.js",'throw Error("MUST NOT EXECUTE");');
      fs.mkdirSync(path.join(o.cwd,"artifacts/api-server/node_modules/.bin"),{recursive:true,mode:0o700});
    }
    if(o.step==="api-server-build")put(o.cwd,"artifacts/api-server/dist/index.mjs","synthetic");
    if(o.step==="guardian-qs-build")put(o.cwd,"artifacts/guardian-qs/dist/public/index.html","synthetic");
    if(o.step==="governance-monitor-build")put(o.cwd,"isolated-governance-monitor/hub-governance-monitor.mjs","synthetic");
    return "";
  };
  return {options,calls,runner,stage,source,historical,original,put};
}
test("resume reuses exact stage and download store, creates separate completion, preserves historical bytes", t=>{
  const f=fixture(t),r=resumeBuild({...f.options,run:f.runner});
  assert.equal(r.status,"NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  assert.equal(r.productionReady,false);assert.equal(r.applicationStart,"NOT_RUN");
  assert.equal(r.historicalReceiptSha256,digest(f.original));
  assert.ok(fs.readFileSync(f.historical).equals(f.original));
  assert.equal(fs.readFileSync(path.join(f.stage,"pnpm-store/download-retained"),"utf8"),"retained download bytes");
  const install=f.calls.find(c=>c.step==="frozen-dependency-install");
  assert.equal(install.args[install.args.indexOf("--store-dir")+1],path.join(f.stage,"pnpm-store"));
  for(const flag of ["--frozen-lockfile","--ignore-scripts","--network-concurrency=4"])
    assert.ok(install.args.includes(flag));
  assert.equal(install.env.NPM_CONFIG_IGNORE_PNPMFILE,"true");assert.equal(install.env.CI,"true");
  assert.equal(install.env.DATABASE_URL,undefined);
  assert.ok(f.calls.every(c=>c.cwd===path.join(f.stage,"source")));
  assert.ok(fs.existsSync(path.join(f.stage,r.resumeRecords,"build-artifact-inventory.json")));
  assert.equal(fs.existsSync(path.join(f.stage,".resume-lock")),false);
  assert.throws(()=>resumeBuild({...f.options,run:f.runner}),/occupied/);
});
test("another registry interruption retains cache, immutable failure and permits a separately recorded retry",t=>{
  const f=fixture(t);
  assert.throws(()=>resumeBuild({...f.options,run:(cmd,args,o)=>{
    if(o.step==="frozen-dependency-install")throw Error("interrupted again");return f.runner(cmd,args,o);
  }}),/interrupted again/);
  const first=fs.readdirSync(f.stage).find(n=>n.startsWith("resume-attempt."));
  const bytes=fs.readFileSync(path.join(f.stage,first,"build-receipt.json"));
  assert.equal(JSON.parse(bytes).status,"NATIVE_BUILD_FAILED");
  const r=resumeBuild({...f.options,run:f.runner});
  assert.notEqual(r.resumeRecords,first);
  assert.ok(fs.readFileSync(path.join(f.stage,first,"build-receipt.json")).equals(bytes));
  assert.ok(fs.readFileSync(f.historical).equals(f.original));
});
test("exclusive resume and stale locks cannot be bypassed",t=>{
  const f=fixture(t);
  const r=resumeBuild({...f.options,run:(cmd,args,o)=>{
    if(o.step==="pnpm-version")
      assert.throws(()=>resumeBuild({...f.options,run:f.runner}),/lock occupied/);
    return f.runner(cmd,args,o);
  }});
  assert.equal(r.productionReady,false);
  const g=fixture(t);fs.mkdirSync(path.join(g.stage,".resume-lock"));
  assert.throws(()=>resumeBuild({...g.options,run:g.runner}),/lock occupied/);
  assert.ok(fs.existsSync(path.join(g.stage,".resume-lock")));
});
test("changed pin, receipt, inventory, configuration, tool, source and output stop before package execution",t=>{
  for(const kind of ["hash","pin","receipt","inventory","source","config","tool","output","parent"]){
    const f=fixture(t),opts={...f.options,run:f.runner};
    if(kind==="hash")opts.historicalHash="a".repeat(64);
    if(kind==="pin")opts.pin="a".repeat(40);
    if(kind==="receipt")fs.appendFileSync(f.historical," ");
    if(kind==="inventory")fs.appendFileSync(path.join(f.stage,"source-inventory.json")," ");
    if(kind==="source")fs.appendFileSync(path.join(f.stage,"source/package.json")," ");
    if(kind==="config")fs.writeFileSync(path.join(f.stage,"build-config/empty-user.npmrc"),"scripts=true");
    if(kind==="tool")fs.appendFileSync(path.join(f.stage,"build-tools/pnpm"),"# changed");
    if(kind==="output")fs.mkdirSync(path.join(f.stage,"source/lib/nucleus-sdk/dist"));
    if(kind==="parent"){fs.renameSync(path.join(f.stage,"pnpm-store"),path.join(f.stage,"moved-store"));
      fs.symlinkSync(path.join(f.stage,"moved-store"),path.join(f.stage,"pnpm-store"));}
    assert.throws(()=>resumeBuild(opts),undefined,kind);assert.equal(f.calls.length,0);
    assert.equal(fs.readdirSync(f.stage).some(n=>n.startsWith("resume-attempt.")),false);
  }
});
test("unknown native preflight and unconfirmed process termination never unlock unsafe retries",t=>{
  const f=fixture(t);
  assert.throws(()=>resumeBuild({...f.options,run:f.runner,verifyStopped:()=>({status:"UNKNOWN"})}),/unverified/);
  assert.equal(f.calls.length,0);
  const error=Object.assign(Error("termination unknown"),{retainResumeLock:true});
  assert.throws(()=>resumeBuild({...f.options,run:(cmd,args,o)=>{
    if(o.step==="frozen-dependency-install")throw error;return f.runner(cmd,args,o);
  }}),/termination unknown/);
  assert.ok(fs.existsSync(path.join(f.stage,".resume-lock")));
  assert.ok(fs.readFileSync(f.historical).equals(f.original));
});
test("failed process group needs an observed exit, not only a successful kill request",()=>{
  const calls=[];
  terminateFailedGroup(1234,(pid,signal)=>{
    calls.push([pid,signal]);if(signal===0)throw Object.assign(Error("gone"),{code:"ESRCH"});
  },()=>{});
  assert.deepEqual(calls,[[-1234,"SIGKILL"],[-1234,0]]);
  assert.throws(()=>terminateFailedGroup(1234,()=>{},()=>{}),e=>e.retainResumeLock===true);
  assert.throws(()=>terminateFailedGroup(1234,()=>{throw Object.assign(Error("denied"),{code:"EPERM"});},()=>{}),
    e=>e.retainResumeLock===true);
});
test("unconfirmed consumer process termination aborts later builds and retains the resume lock",t=>{
  const f=fixture(t);
  assert.throws(()=>resumeBuild({...f.options,run:(cmd,args,o)=>{
    if(o.step==="api-server-typecheck")
      throw Object.assign(Error("consumer process still present"),{retainResumeLock:true});
    return f.runner(cmd,args,o);
  }}),/consumer process still present/);
  assert.equal(f.calls.some(c=>c.step==="guardian-qs-build"),false);
  assert.ok(fs.existsSync(path.join(f.stage,".resume-lock")));
  const records=fs.readdirSync(f.stage).find(n=>n.startsWith("resume-attempt."));
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.stage,records,"build-receipt.json")))
    .processGroupTermination,"UNKNOWN");
  assert.ok(fs.readFileSync(f.historical).equals(f.original));
});
test("CLI refuses cloud execution before staging, network or compiler work",{skip:process.platform==="darwin"},()=>{
  const r=spawnSync(process.execPath,[path.join(__dirname,"resume-isolated-mac-hub.cjs")],{encoding:"utf8"});
  assert.equal(r.status,1);assert.match(r.stderr,/Apple Silicon Mac/);
});
