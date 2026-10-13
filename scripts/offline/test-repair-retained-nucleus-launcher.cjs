"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { repairRetainedLauncher, PIN, TARGET, LAUNCHER } = require("./repair-retained-nucleus-launcher.cjs");
const { failLauncherWrite } = require("./launcher-write-fault-fixture.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
function fixture() {
  // macOS temporary paths may use /var while the repair resolves /private/var.
  // Record the canonical fixture path without weakening the real wrapper check.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-retained-'quoted-")));
  fs.chmodSync(root, 0o700);
  const put = (p, bytes) => {
    fs.mkdirSync(path.dirname(path.join(root, p)), {recursive:true,mode:0o700});
    fs.writeFileSync(path.join(root, p), bytes, {mode:0o600});
  };
  const cli = 'throw Error("CLI MUST NEVER EXECUTE");\n';
  put(TARGET, cli);
  fs.mkdirSync(path.dirname(path.join(root, LAUNCHER)), {recursive:true,mode:0o700});
  put("source/pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  put("source/lib/nucleus-sdk/package.json", JSON.stringify({
    name:"@guardian-posse/nucleus-sdk",bin:{"nucleus-field":"dist/bin/nucleus-field.js"}
  }));
  const source = Buffer.from(JSON.stringify(["pnpm-lock.yaml","lib/nucleus-sdk/package.json"].map(p => {
    const bytes = fs.readFileSync(path.join(root,"source",p));
    return {path:p,bytes:bytes.length,sha256:sha(bytes)};
  }))+"\n");
  const artifacts = Buffer.from(JSON.stringify([
    {path:TARGET.slice(7),bytes:Buffer.byteLength(cli),sha256:sha(Buffer.from(cli))}
  ])+"\n");
  put("source-inventory.json",source);
  put("remaining-compilation/postbuild-source-inventory.json",source);
  put("remaining-compilation/build-artifact-inventory.json",artifacts);
  const historical = Buffer.from(JSON.stringify({sourceCommit:PIN,node:process.versions.node,
    platform:"darwin",architecture:"arm64",status:"NATIVE_BUILD_FAILED",sourceInventorySha256:sha(source),
    steps:[{id:"frozen-dependency-install",status:"FAILED"}]}));
  put("build-receipt.json",historical);
  put("remaining-compilation/receipt.json",JSON.stringify({
    schema:"gp.mac-hub.retained-compilation.v1",status:"NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    sourceCommit:PIN,node:process.versions.node,historicalReceiptSha256:sha(historical),
    postbuildSourceInventorySha256:sha(source),artifactInventorySha256:sha(artifacts),
    artifactCount:1,frontendCount:12,productionReady:false,installation:"NOT_RUN",
    applicationStart:"NOT_RUN",deviceActions:"NOT_RUN",steps:[{status:"PASS"}]
  }));
  const manager = path.join(path.dirname(root),"guardian-pnpm-10.26.1.fEJeMS/node_modules/pnpm/bin/pnpm.cjs");
  put("build-tools/pnpm","#!/bin/sh\nexec "+quote(process.execPath)+" "+quote(manager)+' "$@"\n');
  const options = {stage:root,historicalHash:sha(historical),sourceHash:sha(source),
    artifactHash:sha(artifacts),artifactCount:1};
  const snapshot = () => {
    const result = {};
    const walk = p => {
      for(const name of fs.readdirSync(path.join(root,p))) {
        const rel = p ? p+"/"+name : name, s = fs.lstatSync(path.join(root,rel));
        if(s.isDirectory()) walk(rel);
        else result[rel] = s.isSymbolicLink() ? "link:"+fs.readlinkSync(path.join(root,rel)) :
          sha(fs.readFileSync(path.join(root,rel)));
      }
    };
    walk(""); return result;
  };
  return {root,options,snapshot,cleanup:()=>fs.rmSync(root,{recursive:true,force:true})};
}
test("linked temporary parent still exercises the real toolchain and failure gates", () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-tmp-alias-")));
  const alias = path.join(base, "alias"), target = path.join(base, "target");
  try {
    fs.mkdirSync(target, { mode: 0o700 });
    fs.symlinkSync(target, alias, "dir");
    const child = spawnSync(process.execPath, ["--test", "--test-name-pattern=^(creates one quoted launcher|interrupted retained)",
      __filename], { encoding: "utf8", env: { ...process.env, TMPDIR: alias, TMP: alias, TEMP: alias } });
    assert.equal(child.status, 0, child.stdout + child.stderr);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
test("creates one quoted launcher, preserves records, does not execute CLI, refuses rerun", () => {
  const f=fixture();
  try {
    const before=f.snapshot(), report=repairRetainedLauncher(f.options), after=f.snapshot();
    assert.deepEqual(Object.keys(after).filter(p=>!(p in before)),[LAUNCHER]);
    for(const p of Object.keys(before)) assert.equal(after[p],before[p]);
    assert.equal(report.filesCreatedInStage,1);
    assert.equal(report.cliExecution,"NOT_RUN");
    assert.equal(report.productionReady,false);
    assert.equal(fs.statSync(path.join(f.root,LAUNCHER)).mode & 0o777,0o700);
    const syntax=spawnSync("/bin/sh",["-n",path.join(f.root,LAUNCHER)],{encoding:"utf8"});
    assert.equal(syntax.status,0,syntax.stderr);
    assert.throws(()=>repairRetainedLauncher(f.options),/occupied/);
    assert.deepEqual(f.snapshot(),after);
  } finally { f.cleanup(); }
});
test("refuses changed inputs without any write", () => {
  for(const rel of [TARGET,"build-receipt.json","source-inventory.json",
    "remaining-compilation/receipt.json","remaining-compilation/postbuild-source-inventory.json",
    "remaining-compilation/build-artifact-inventory.json","source/pnpm-lock.yaml",
    "source/lib/nucleus-sdk/package.json","build-tools/pnpm"]) {
    const f=fixture();
    try {
      fs.appendFileSync(path.join(f.root,rel),"changed");
      const before=f.snapshot();
      assert.throws(()=>repairRetainedLauncher(f.options));
      assert.deepEqual(f.snapshot(),before);
    } finally { f.cleanup(); }
  }
});
test("refuses occupied files and broken symlinks without overwrite", () => {
  for(const kind of ["file","link"]) {
    const f=fixture();
    try {
      const file=path.join(f.root,LAUNCHER);
      if(kind==="file") fs.writeFileSync(file,"keep");
      else fs.symlinkSync("/missing/no-replacement",file);
      const before=f.snapshot();
      assert.throws(()=>repairRetainedLauncher(f.options),/occupied/);
      assert.deepEqual(f.snapshot(),before);
    } finally { f.cleanup(); }
  }
});
test("refuses linked target, linked parent, missing parent and public stage", () => {
  for(const kind of ["target","parent","missing","public"]) {
    const f=fixture();
    try {
      const parent=path.dirname(path.join(f.root,LAUNCHER));
      if(kind==="public") fs.chmodSync(f.root,0o755);
      else if(kind==="missing") fs.rmdirSync(parent);
      else {
        const file=kind==="parent" ? parent : path.join(f.root,TARGET);
        const other=path.join(f.root,"moved");
        fs.renameSync(file,other); fs.symlinkSync(other,file);
      }
      const before=f.snapshot();
      assert.throws(()=>repairRetainedLauncher(f.options));
      assert.deepEqual(f.snapshot(),before);
    } finally { f.cleanup(); }
  }
});
test("command refuses cloud execution", {skip:process.platform==="darwin"}, () => {
  const r=spawnSync(process.execPath,[path.join(__dirname,"repair-retained-nucleus-launcher.cjs")],
    {encoding:"utf8"});
  assert.equal(r.status,1); assert.match(r.stderr,/Apple Silicon Mac/);
});
for (const phase of ["write", "chmod", "fsync"]) {
  test(`interrupted retained ${phase} keeps receipts and partial launcher, never succeeds on rerun`, () => {
    const f = fixture();
    try {
      const before = f.snapshot();
      failLauncherWrite(phase, () => repairRetainedLauncher(f.options));
      const after = f.snapshot();
      assert.deepEqual(Object.keys(after).filter(p => !(p in before)), [LAUNCHER]);
      for (const p of Object.keys(before)) assert.equal(after[p], before[p]);
      assert.throws(() => repairRetainedLauncher(f.options), /occupied/);
      assert.deepEqual(f.snapshot(), after);
    } finally { f.cleanup(); }
  });
}
