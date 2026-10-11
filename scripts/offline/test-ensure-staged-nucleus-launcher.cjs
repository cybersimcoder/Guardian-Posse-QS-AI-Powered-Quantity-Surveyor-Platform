"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { ensureStagedNucleusLauncher: ensure } = require("./ensure-staged-nucleus-launcher.cjs");
const { failLauncherWrite } = require("./launcher-write-fault-fixture.cjs");
const target = "lib/nucleus-sdk/dist/bin/nucleus-field.js";
const launcher = "artifacts/api-server/node_modules/.bin/nucleus-field";
function fixture(t) {
  const stage = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "GuardianPosseHub-isolated-build.'quote-")));
  fs.chmodSync(stage, 0o700);
  t.after(() => fs.rmSync(stage, {recursive:true,force:true}));
  const source = path.join(stage,"source"), cli = 'throw Error("CLI MUST NEVER EXECUTE");\n';
  const put = (p, data) => {
    fs.mkdirSync(path.dirname(path.join(source,p)), {recursive:true,mode:0o700});
    fs.writeFileSync(path.join(source,p), data, {mode:0o600});
  };
  put(target,cli);
  put("lib/nucleus-sdk/package.json",JSON.stringify({
    name:"@guardian-posse/nucleus-sdk",bin:{"nucleus-field":"dist/bin/nucleus-field.js"}
  }));
  fs.mkdirSync(path.dirname(path.join(source,launcher)),{recursive:true,mode:0o700});
  return {source,put,hash:crypto.createHash("sha256").update(cli).digest("hex")};
}
test("fresh SDK gets exactly one explicit-Node launcher, without execution; verified reuse changes no bytes", t => {
  const f=fixture(t), report=ensure(f.source,f.hash), file=path.join(f.source,launcher);
  assert.equal(report.filesCreated,1); assert.equal(report.cliExecution,"NOT_RUN");
  assert.equal(report.productionReady,false);
  const before=fs.readFileSync(file);
  assert.ok(before.toString().includes("'\\''")); assert.ok(before.toString().endsWith(' "$@"\n'));
  assert.equal(fs.statSync(file).mode & 0o777,0o700);
  const shell=spawnSync("/bin/sh",["-n",file],{encoding:"utf8"});
  assert.equal(shell.status,0,shell.stderr);
  assert.equal(ensure(f.source,f.hash).filesCreated,0);
  assert.ok(fs.readFileSync(file).equals(before));
});
test("foreign file and dangling link are never overwritten", t => {
  for(const kind of ["file","link"]) {
    const f=fixture(t), file=path.join(f.source,launcher);
    if(kind==="file") fs.writeFileSync(file,"keep");
    else fs.symlinkSync("/missing/never-replace",file);
    assert.throws(()=>ensure(f.source,f.hash),/occupied/);
    if(kind==="file") assert.equal(fs.readFileSync(file,"utf8"),"keep");
    else assert.equal(fs.readlinkSync(file),"/missing/never-replace");
  }
});
test("wrong target hash and SDK declaration stop before creation", t => {
  for(const kind of ["hash","manifest"]) {
    const f=fixture(t);
    if(kind==="hash") f.put(target,"changed");
    else f.put("lib/nucleus-sdk/package.json",'{"name":"wrong"}');
    assert.throws(()=>ensure(f.source,f.hash),/differs/);
    assert.equal(fs.existsSync(path.join(f.source,launcher)),false);
  }
});
test("linked target or parent, missing parent, and non-private stage stop without repair", t => {
  for(const kind of ["target","parent","missing","public"]) {
    const f=fixture(t), parent=path.dirname(path.join(f.source,launcher));
    if(kind==="public") fs.chmodSync(path.dirname(f.source),0o755);
    else if(kind==="missing") fs.rmdirSync(parent);
    else {
      const file=kind==="target" ? path.join(f.source,target) : parent;
      const moved=path.join(f.source,"moved");
      fs.renameSync(file,moved); fs.symlinkSync(moved,file);
    }
    assert.throws(()=>ensure(f.source,f.hash));
    assert.equal(fs.existsSync(path.join(f.source,launcher)),false);
  }
});
for (const phase of ["write", "chmod", "fsync"]) {
  test(`interrupted ${phase} preserves incomplete output and blocks successful reuse`, t => {
    const f = fixture(t), file = path.join(f.source, launcher);
    const inputs = [target, "lib/nucleus-sdk/package.json"].map(p =>
      [p, fs.readFileSync(path.join(f.source, p))]);
    failLauncherWrite(phase, () => ensure(f.source, f.hash));
    assert.ok(fs.lstatSync(file).isFile());
    const partial = fs.readFileSync(file);
    assert.throws(() => ensure(f.source, f.hash), /occupied/);
    assert.ok(fs.readFileSync(file).equals(partial));
    for (const [p, bytes] of inputs) assert.ok(fs.readFileSync(path.join(f.source, p)).equals(bytes));
    assert.equal(fs.readdirSync(path.dirname(file)).length, 1);
  });
}
