import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root=fileURLToPath(new URL("../../",import.meta.url));
const manifestPath="docs/defense/qualification-manifest.json";
const script="scripts/qualification/defense-case-manifest.mjs";
const run=(cwd,mode)=>spawnSync(process.execPath,[script,mode],{cwd,encoding:"utf8",timeout:10000});
function fixture() {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"gp-defense-manifest-"));
  const manifest=JSON.parse(fs.readFileSync(path.join(root,manifestPath),"utf8"));
  for(const file of [...manifest.files.map(f=>f.path),manifestPath]) {
    const destination=path.join(directory,file);
    fs.mkdirSync(path.dirname(destination),{recursive:true});
    fs.copyFileSync(path.join(root,file),destination);
  }
  return {directory,manifest,cleanup:()=>fs.rmSync(directory,{recursive:true,force:true})};
}

test("committed defense manifest matches current canonical source paths",()=>{
  const result=run(root,"--check");
  assert.equal(result.status,0,result.stderr);
});
test("renamed artifact paths are stale until explicitly regenerated",()=>{
  const f=fixture();
  try {
    const legacy={...f.manifest,files:f.manifest.files.map(file=>({...file,
      path:file.path.replace("artifacts/guardianposse-grid/","artifacts/atombeam-grid/")}))};
    fs.writeFileSync(path.join(f.directory,manifestPath),JSON.stringify(legacy,null,2)+"\n");
    assert.notEqual(run(f.directory,"--check").status,0);
    assert.equal(run(f.directory,"--write").status,0);
    assert.equal(run(f.directory,"--check").status,0);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.directory,manifestPath),"utf8")),f.manifest);
  } finally {f.cleanup();}
});
test("source drift remains fail-closed and check never rewrites the manifest",()=>{
  const f=fixture();
  try {
    fs.appendFileSync(path.join(f.directory,f.manifest.files[0].path),"\n// isolated drift fixture\n");
    const before=fs.readFileSync(path.join(f.directory,manifestPath),"utf8");
    assert.notEqual(run(f.directory,"--check").status,0);
    assert.equal(fs.readFileSync(path.join(f.directory,manifestPath),"utf8"),before);
  } finally {f.cleanup();}
});
test("missing declared source fails rather than accepting a partial inventory",()=>{
  const f=fixture();
  try {
    fs.unlinkSync(path.join(f.directory,f.manifest.files[0].path));
    assert.notEqual(run(f.directory,"--check").status,0);
  } finally {f.cleanup();}
});
