"use strict";
// Owned disposable stand-ins only: never execute psql or open a database.
const test=require("node:test"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const runner=require("./mac-hub-scoped-catalog-process.cjs");
const STANDIN=`
const {spawn}=require("node:child_process");
const mode=process.env.GP_STANDIN_MODE;
let received="",identified=false,nested;
if(mode==="ignore-term"||mode==="descendant")process.on("SIGTERM",()=>{
  if(nested&&!nested.killed)nested.kill("SIGKILL");
});
const keep=setInterval(()=>{},1000);
function identify(){
 process.stdout.write(JSON.stringify({phase:mode==="mismatch"?"WRONG":"identity",
   descendantPid:nested?.pid||null})+"\\n");
 identified=true;
}
process.stdin.on("data",buf=>{
 received+=buf;
 if(!identified&&received.includes("IDENTITY")){
  if(mode==="stall"||mode==="ignore-term")return;
  if(mode==="descendant"){
   nested=spawn(process.execPath,["-e","setInterval(()=>{},1000)"],
    {stdio:["ignore",process.stdout,process.stderr],env:{PATH:"/usr/bin:/bin"}});
   nested.on("spawn",identify);return;
  }
  identify();
 }
 if(identified&&received.includes("CATALOG")){
  if(mode==="descendant"||mode==="catalog-stall")return;
  if(mode==="stdout-overflow")return process.stdout.write("X".repeat(1048577));
  if(mode==="stderr-overflow")return process.stderr.write("X".repeat(65537));
  if(mode==="null-result")return process.stdout.write("null\\n");
  process.stdout.write(JSON.stringify({phase:"catalog",synthetic:true})+"\\n",()=>{
   if(mode!=="premature-close"){clearInterval(keep);process.exit(0);}
  });
 }
});
`;
const absent=pid=>{try{process.kill(-pid,0);return false;}catch(e){return e.code==="ESRCH";}};
const processAbsent=pid=>{try{process.kill(pid,0);return false;}catch(e){return e.code==="ESRCH";}};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function exercise(t,mode){
  const children=[],signals=[];let queries=0,descendantPid;
  t.after(async()=>{
    for(const child of children){
      if(absent(child.pid))continue;
      try{process.kill(-child.pid,"SIGTERM");}catch{}
      for(let n=0;n<20&&!absent(child.pid);n++)await delay(50);
      if(!absent(child.pid))try{process.kill(-child.pid,"SIGKILL");}catch{}
    }
  });
  const started=Date.now();
  const promise=runner.run({tool:"SYNTHETIC_NOT_PSQL",env:{GP_STANDIN_MODE:mode,PATH:"/usr/bin:/bin"},
    identitySql:"IDENTITY\n",acceptIdentity:v=>{
      assert.equal(v?.phase,"identity");descendantPid=v.descendantPid;
    },querySql:()=>{queries++;return "CATALOG\n";},deadlineMs:1600,killGraceMs:700,
    spawnChild:(tool,args,options)=>{
      assert.equal(tool,"SYNTHETIC_NOT_PSQL");
      assert.equal(options.detached,true);
      const child=spawn(process.execPath,["-e",STANDIN],options);
      children.push(child);
      if(mode==="lost-close"){
        const emit=child.emit;
        child.emit=function(name,...args){return name==="close"?true:emit.call(this,name,...args);};
      }
      if(mode==="premature-close"){
        child.stdout.on("data",buf=>{
          if(buf.toString().includes('"phase":"catalog"'))
            setImmediate(()=>child.emit("close",0,null));
        });
      }
      return child;
    },
    signalGroup:(pid,signal)=>{
      // The only allowable group is the one just created by this test.
      assert(children.some(c=>c.pid===pid));assert(pid>1);
      signals.push(signal);process.kill(-pid,signal);
    }});
  let value,error;
  try{value=await promise;}catch(e){error=e;}
  assert.equal(children.length,1,"no retries or second stand-in");
  assert(Date.now()-started<6000,"bounded settlement");
  assert(absent(children[0].pid),"owned process group must be gone");
  if(descendantPid)assert(processAbsent(descendantPid),"owned descendant must be reaped");
  return {value,error,queries,signals};
}
test("real stand-in accepts identity before one catalog request",async t=>{
  const r=await exercise(t,"success");
  assert.equal(r.error,undefined);assert.equal(r.value.catalog.synthetic,true);
  assert.equal(r.queries,1);assert.deepEqual(r.signals,[]);
});
test("real identity refusal sends no catalog request",async t=>{
  const r=await exercise(t,"mismatch");
  assert.equal(r.error?.code,"SCOPED_CONNECTION_IDENTITY_MISMATCH");assert.equal(r.queries,0);
});
for(const [mode,code]of [
  ["stall","SCOPED_QUERY_DEADLINE"],["ignore-term","SCOPED_QUERY_DEADLINE"],
  ["catalog-stall","SCOPED_QUERY_DEADLINE"],
  ["stdout-overflow","SCOPED_QUERY_OUTPUT_LIMIT"],["stderr-overflow","SCOPED_QUERY_STDERR_LIMIT"],
  ["null-result","SCOPED_QUERY_RESULT_UNRECOGNIZED"],
  ["premature-close","SCOPED_QUERY_CHILD_EXIT_UNVERIFIED"],["lost-close","SCOPED_QUERY_DEADLINE"],
  ["descendant","SCOPED_QUERY_DEADLINE"]
]){
  test(`real ${mode} settles fail-closed with no owned process left`,async t=>{
    const r=await exercise(t,mode);
    assert.equal(r.error?.code,code);assert.equal(r.value,undefined);
    assert(!r.error.message.includes("XXXX"));
    if(["ignore-term","descendant"].includes(mode))assert(r.signals.includes("SIGKILL"));
  });
}
