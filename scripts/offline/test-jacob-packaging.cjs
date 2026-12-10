"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const packaging = require("../jacob/packaging-inputs.cjs");
const {fixture} = require("./core-release/tests/fixtures/unified-jacob.cjs");
const {products, stageSource, inspectSource} = require("./mac-isolated-build-source.cjs");
const {build} = require("./build-isolated-mac-hub.cjs");
const {execFileSync} = require("node:child_process");
test("pinned canonical source and compatibility links stage without the checkout", t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"jacob-source-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const source=path.join(root,"checkout"), home=path.join(root,"home");
  fs.mkdirSync(source); fs.mkdirSync(home); fixture(source, {nativeAgent:false});
  // Ignored dependency/build bytes are not source provenance.
  for(const id of ["api-server","guardian-qs"]) fs.rmSync(path.join(source,`artifacts/${id}/node_modules`),{recursive:true});
  fs.rmSync(path.join(source,"artifacts/guardian-qs/dist"),{recursive:true});
  fs.rmSync(path.join(source,"lib/nucleus-sdk/dist"),{recursive:true});
  fs.rmSync(path.join(source,"isolated-governance-monitor"),{recursive:true});
  const git=(...args)=>execFileSync("git",["-C",source,...args],{encoding:"utf8",
    env:{PATH:process.env.PATH,GIT_CONFIG_GLOBAL:"/dev/null",GIT_CONFIG_NOSYSTEM:"1",
      GIT_AUTHOR_NAME:"Fixture",GIT_AUTHOR_EMAIL:"fixture@example.invalid",
      GIT_COMMITTER_NAME:"Fixture",GIT_COMMITTER_EMAIL:"fixture@example.invalid"}}).trim();
  git("init","-q");git("add",".");git("commit","-qm","Synthetic source fixture");
  const snapshot=inspectSource(source,git("rev-parse","HEAD"),home), staged=stageSource(snapshot,home);
  const steps=[];
  const run=(_command,_args,options)=>{
    steps.push(options.step); fs.writeFileSync(options.log,"Synthetic compiler, not native acceptance\n");
    const root=options.cwd;
    const emit=(p,data="synthetic compiled bytes")=>{
      const f=path.join(root,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,data);
    };
    if(options.step==="pnpm-version") return "10.26.1";
    if(options.step==="nucleus-sdk-build"){
      emit("lib/nucleus-sdk/dist/index.js");emit("lib/nucleus-sdk/dist/bin/nucleus-field.js");
      fs.mkdirSync(path.join(root,"artifacts/api-server/node_modules/.bin"),{recursive:true});
    }
    if(options.step==="api-server-build") emit("artifacts/api-server/dist/index.mjs");
    if(options.step==="guardian-qs-build"){
      const d=packaging.delivery(root);
      for(const id of d.moduleIds) emit(`${d.output}/${id}/example.txt`,`synthetic ${id}`);
      for(const p of ["index.html","brown-federal-demo/index.html","brown-federal-workspace/index.html",
        "jacob-icons/jacob-32.png","jacob-icons/jacob-180.png","assets/main.js"]) emit(`${d.output}/${p}`);
      const flags={authMode:options.env.VITE_GP_AUTH_MODE,localOperatorAccess:options.env.VITE_GP_LOCAL_OPERATOR_ACCESS};
      emit(`${d.output}/owner-access-build.json`,JSON.stringify({flags,profile:"native-loopback"}));
      packaging.writeBuildRecord(root,{inputSha256:"a".repeat(64)},flags);
    }
    if(options.step==="governance-monitor-build") emit("isolated-governance-monitor/hub-governance-monitor.mjs");
    return "";
  };
  const report=build({snapshot,home,pnpm:process.execPath,run});
  assert.equal(report.frontendCount,1);assert.equal(report.jacobDelivery.moduleCount,10);
  assert.equal(report.jacobDelivery.nativeAcceptance,"NOT_VERIFIED");
  assert.equal(report.status,"NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  assert.equal(steps.filter(s=>s==="guardian-qs-build").length,1);
  for(const id of packaging.delivery(source).moduleIds) assert.ok(!steps.includes(`${id}-build`));
  fs.rmSync(source,{recursive:true});
  assert.equal(packaging.checkSource(staged.source).moduleIds.length,10);
  assert.ok(staged.deliveredRows.some(r=>r.path==="artifacts/guardian-crm/src"&&r.mode==="120000"));
});
test("unified resources relocate without the original source or sibling builds", t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"jacob-package-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const original=path.join(root,"original"), relocated=path.join(root,"relocated");
  fs.mkdirSync(original); fixture(original);
  fs.cpSync(original,relocated,{recursive:true,verbatimSymlinks:true});
  fs.rmSync(original,{recursive:true});
  assert.equal(packaging.checkSource(relocated).moduleIds.length,10);
  assert.deepEqual(products(relocated).map(p=>p.dir),["guardian-qs"]);
  for(const alias of packaging.aliases(relocated).keys()) packaging.verifyAlias(relocated,alias);
});
test("every module, public asset and literal alias is mandatory", t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"jacob-reject-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true})); fixture(root);
  const alias="artifacts/guardian-crm/src";
  fs.unlinkSync(path.join(root,alias)); fs.symlinkSync("../../lib/jacob-autospec/src",path.join(root,alias));
  assert.throws(()=>packaging.checkSource(root),/compatibility link/);
  fs.unlinkSync(path.join(root,alias)); fs.symlinkSync("../../lib/jacob-guardian-crm/src",path.join(root,alias));
  fs.rmSync(path.join(root,"artifacts/guardian-qs/dist/public/guardian-crm/example.txt"));
  assert.throws(()=>packaging.writeBuildRecord(root,{inputSha256:"a".repeat(64)},{}),/ENOENT/);
});
test("current build and native shell preserve identity and never adopt companion custody", () => {
  const root=path.resolve(__dirname,"../.."), read=p=>fs.readFileSync(path.join(root,p),"utf8");
  const config=JSON.parse(read("scripts/offline/macos-app/electron-builder.json"));
  assert.equal(config.appId,"works.kojie.guardian-posse-offline");
  assert.equal(config.productName,"Guardian Posse");
  assert.equal(config.mac.extendInfo.CFBundleDisplayName,"Jacob");
  assert.equal(config.mac.icon,"assets/jacob.icns");
  const shell=read("scripts/offline/macos-app/main.js");
  assert.ok(shell.includes('entryPath: "jacob"')); assert.ok(!shell.includes('app.setName("Jacob")'));
  assert.ok(shell.includes('tray.setToolTip("Jacob · Guardian Posse")'));
  const companion=read("desktop/lsoa-agent/electron-builder.yml");
  assert.ok(companion.includes("appId: com.guardianposse.lsoa"));
  assert.ok(read("scripts/offline/start.sh").includes('_JACOB_SINGLE_FRONTEND'));
  assert.ok(read("artifacts/guardian-qs/scripts/build-production.mjs").includes('VITE_JACOB_SINGLE_FRONTEND = "1"'));
});
