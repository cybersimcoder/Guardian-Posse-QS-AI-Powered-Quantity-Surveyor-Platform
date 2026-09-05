import { link, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readContainedAdapter, SANDBOX_PROFILE_TEMPLATE } from "./governedTrainingRuntimeGuards.js";
const roots:string[]=[]; afterEach(async()=>Promise.all(roots.splice(0).map(r=>rm(r,{recursive:true,force:true}))));
describe("governed runner containment guards",()=>{
  it("profile parameterizes the exact run root and denies network and arbitrary home reads",()=>{
    expect(SANDBOX_PROFILE_TEMPLATE).toContain('(param "RUN_DIR")');
    expect(SANDBOX_PROFILE_TEMPLATE).toContain("(deny network*)");
    expect(SANDBOX_PROFILE_TEMPLATE).not.toContain("(allow file-read*)");
    expect(SANDBOX_PROFILE_TEMPLATE).not.toContain("/Users");
  });
  it("reads only the one contained regular adapter",async()=>{
    const r=await mkdtemp(path.join(os.tmpdir(),"orchestration-fixture-"));roots.push(r);const o=path.join(r,"output");await mkdir(o);const a=path.join(o,"adapter.safetensors");await writeFile(a,"fixture");
    await expect(readContainedAdapter(r,o,a,100)).resolves.toEqual(Buffer.from("fixture"));
    await writeFile(path.join(o,"extra"),"x");await expect(readContainedAdapter(r,o,a,100)).rejects.toThrow("unexpected");
  });
  it("rejects output replacement symlinks, path escape, oversize and hardlinks",async()=>{
    const r=await mkdtemp(path.join(os.tmpdir(),"orchestration-fixture-"));roots.push(r);const outside=await mkdtemp(path.join(os.tmpdir(),"outside-"));roots.push(outside);await writeFile(path.join(outside,"adapter.safetensors"),"x");
    const linked=path.join(r,"output");await symlink(outside,linked);await expect(readContainedAdapter(r,linked,path.join(linked,"adapter.safetensors"),100)).rejects.toThrow("symlink");
    await rm(linked);await mkdir(linked);const a=path.join(linked,"adapter.safetensors");await writeFile(a,"oversize");await expect(readContainedAdapter(r,linked,a,2)).rejects.toThrow("invalid");
    await rm(a);await writeFile(a,"x");await link(a,path.join(r,"hardlink"));await expect(readContainedAdapter(r,linked,a,10)).rejects.toThrow("invalid");
  });
});