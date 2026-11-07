"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const {createHash}=require("node:crypto"),{spawnSync}=require("node:child_process");
const renderer=require("./render-mac-hub-consolidated-review.cjs");
const reader=require("./mac-hub-archive-review.cjs");
const root=path.resolve(__dirname,"../..");
const options={sourceRelativePath:"Verified-Source/source"};
const digest=s=>createHash("sha256").update(s).digest("hex");
function fixture(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"gp-consolidated-review-"));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  fs.chmodSync(home,0o700);
  const base=path.join(home,"GuardianPosseHub-recovery"),name="backup_"+"a".repeat(24);
  fs.mkdirSync(base,{mode:0o700});const dir=path.join(base,name);fs.mkdirSync(dir,{mode:0o700});
  const schema="CREATE TYPE public.private_type AS ENUM ('private_label');\n"+
    "CREATE TABLE public.private_table (id bigint DEFAULT pg_catalog.nextval('private_sequence'::regclass),updated_at timestamptz DEFAULT now());\n"+
    "CREATE FUNCTION public.private_func() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.private_col:=now(); RETURN NEW; END;$$;\n"+
    "CREATE TRIGGER private_trigger BEFORE UPDATE ON public.private_table FOR EACH ROW EXECUTE FUNCTION public.private_func();";
  const contents={"database.dump":"synthetic opaque archive bytes",
    "archive-list.txt":"1; 0 0 TABLE public private_table private_owner\n",
    "schema-review.sql":schema};
  const files=Object.entries(contents).map(([name,text])=>{
    fs.writeFileSync(path.join(dir,name),text,{mode:0o600});
    return {name,bytes:Buffer.byteLength(text),sha256:digest(text)};
  });
  return {home,dir,binding:{directory:name,clusterFingerprint:"a".repeat(64),
    databaseFingerprint:"b".repeat(64),files}};
}
function execute(script,f,{badHelper=false}={}){
  let result,exit=0;const calls=[];
  const io=Object.create(fs);
  io.readFileSync=(p,...args)=>badHelper&&String(p).endsWith("mac-hub-archive-review.cjs")
    ?Buffer.from("changed helper bytes"):fs.readFileSync(p,...args);
  const fakeReader={...reader,collect:opts=>reader.collect({...opts,home:f.home,
    platform:"darwin",arch:"arm64",node:22,uid:process.getuid(),execute:(file,args)=>{
      calls.push({file,args});assert.equal(file,"/bin/ls");assert.equal(args[0],"-lde");
      return {status:0,stdout:(fs.statSync(args[1]).isDirectory()?"drwx------":"-rw-------")+" 1 local local 10 Jan 1 00:00 fixture\n"};
    }})};
  vm.runInNewContext(script,{require:n=>n==="node:fs"?io:n.endsWith("mac-hub-archive-review.cjs")?
    fakeReader:require(n),process:{platform:"darwin",arch:"arm64",getuid:()=>process.getuid(),
      versions:{node:"22.23.1"},argv:["node","-",root],set exitCode(v){exit=v;}},
    console:{log:s=>result=JSON.parse(s),error:s=>result=JSON.parse(s)}},{timeout:10000});
  return {result,exit,calls};
}
test("generated command and shell compile with exact binding, module hash and clean environment",t=>{
  const f=fixture(t),b=renderer.build(f.binding,options);
  assert.equal(digest(b.command),b.sha256);
  assert.equal(digest(fs.readFileSync(path.join(__dirname,"mac-hub-archive-consolidated-review.cjs"))),b.analysisSha256);
  assert.equal(spawnSync(process.execPath,["--check"],{input:b.script,encoding:"utf8"}).status,0);
  const bash=spawnSync("/bin/bash",["-n"],{input:b.command,encoding:"utf8"});
  assert.equal(bash.status,0,bash.stderr);
  assert.match(b.command,/env -i HOME="\$HOME"/);
  assert.match(b.command,/source_root="\$HOME\/Verified-Source\/source"/);
  assert(!b.command.includes("postgresql@16"));
});
test("explicit verified source stage is mandatory and cannot inject shell commands",t=>{
  const f=fixture(t);
  for(const sourceRelativePath of [undefined,"","/absolute","../outside","a/../b","a//b","a/./b","a;echo","a/$HOME","a\nb","a/\"b"]){
    assert.throws(()=>renderer.build(f.binding,{sourceRelativePath}),e=>e.code==="REVIEW_SOURCE_STAGE_REQUIRED");
  }
});
test("synthetic full macro hashes exact files, returns compact private-safe findings and never connects or writes",t=>{
  const f=fixture(t),b=renderer.build(f.binding,options);
  const before=f.binding.files.map(x=>fs.readFileSync(path.join(f.dir,x.name)));
  const r=execute(b.script,f);
  assert.equal(r.result.status,"CONSOLIDATED_ARCHIVE_REVIEW_INVENTORY_OBSERVED");
  assert.equal(r.result.reportedArtifactHashesMatch,true);
  assert.equal(r.result.consolidated.objectAndExpressionCounts.enumTypes,1);
  assert.equal(r.result.consolidated.routineAndTriggerSummary.triggers,1);
  assert.equal(r.result.consolidated.callSiteClasses.unqualifiedKnownName,2);
  assert.equal(r.result.consolidated.restoreApproval,"NOT_GRANTED");
  assert.equal(r.result.acceptedRecovery,"NOT_VERIFIED");
  assert.equal(r.result.localFilesWritten,false);assert.equal(r.result.sqlExecuted,false);
  assert.equal(r.result.databaseAccess,"NONE");assert.equal(r.exit,0);
  assert(!JSON.stringify(r.result).includes("private_"));
  assert(r.calls.length>0);
  f.binding.files.forEach((x,i)=>assert.deepEqual(fs.readFileSync(path.join(f.dir,x.name)),before[i]));
});
test("wrong artifact hash stops before returning inventory or modifying retained files",t=>{
  const f=fixture(t);f.binding.files[0].sha256="c".repeat(64);
  const r=execute(renderer.build(f.binding,options).script,f);
  assert.equal(r.result.status,"STOPPED");
  assert.equal(r.result.reason,"ARCHIVE_REPORTED_HASH_MISMATCH");
  assert.equal(r.result.restoreExecuted,false);assert.equal(r.exit,1);
});
test("changed source helper stops before opening retained artifacts",t=>{
  const f=fixture(t),r=execute(renderer.build(f.binding,options).script,f,{badHelper:true});
  assert.equal(r.result.status,"STOPPED");assert.equal(r.result.reason,"REVIEW_HELPER_BYTES_CHANGED");
  assert.equal(r.calls.length,0);
});
test("unsupported host refuses before filesystem or child process access",t=>{
  const f=fixture(t);let result,exit=0;
  vm.runInNewContext(renderer.build(f.binding,options).script,{require,process:{platform:"linux",
    set exitCode(v){exit=v;}},console:{error:s=>result=JSON.parse(s)}});
  assert.equal(result.status,"STOPPED");assert.equal(exit,1);assert.equal(result.localFilesWritten,false);
});
test("HTML is self-contained and clipboard/manual fallback both yield the exact full command",async t=>{
  const f=fixture(t),{createRequire}=require("node:module");
  const {JSDOM}=createRequire(path.join(root,"artifacts/guardian-qs/package.json"))("jsdom");
  const html=renderer.render(f.binding,options);
  assert(!/<(?:script|img|link)[^>]+(?:src|href)=/i.test(html));
  const dom=new JSDOM(html,{runScripts:"dangerously",url:"https://local.example/"});
  let copied;
  Object.defineProperty(dom.window.navigator,"clipboard",{value:{writeText:async text=>{copied=text;}}});
  const box=dom.window.document.getElementById("command");
  dom.window.document.getElementById("copy").click();await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(copied,renderer.build(f.binding,options).command);
  dom.window.navigator.clipboard.writeText=async()=>{throw Error("denied");};
  dom.window.document.getElementById("copy").click();await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(box.selectionEnd-box.selectionStart,box.value.length);
  dom.window.close();
});
