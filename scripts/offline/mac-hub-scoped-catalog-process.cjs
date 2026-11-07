"use strict";
const {spawn}=require("node:child_process");
const {StringDecoder}=require("node:string_decoder");
const stop=code=>Object.assign(Error("Scoped query process stopped"),{code});
// One child and one database connection. Identity must be approved before the
// second SQL chunk is sent. Never return stdout/stderr on failure.
function run({tool,env,identitySql,acceptIdentity,querySql,spawnChild=spawn,deadlineMs=30000,killGraceMs=1000,
  signalGroup=(pid,s)=>process.kill(-pid,s),groupAbsent=pid=>{
    try{process.kill(-pid,0);return false;}catch(e){return e.code==="ESRCH";}
  }}){
  return new Promise((resolve,reject)=>{
    let child,timer,killTimer,closeTimer,failed,identity,catalog,buffer="",bytes=0,stderrBytes=0,lineCount=0;
    const decoder=new StringDecoder("utf8");let finished=false;
    const finish=()=>{
      if(finished)return;finished=true;
      clearTimeout(timer);clearTimeout(killTimer);clearTimeout(closeTimer);
      if(failed)reject(failed);
      else if(!identity||!catalog)reject(stop("SCOPED_QUERY_RESULT_INCOMPLETE"));
      else resolve({identity,catalog});
    };
    const signal=s=>{
      try{if(child?.pid)signalGroup(child.pid,s);}catch{}
    };
    const abort=code=>{
      if(failed)return;
      failed=stop(code);signal("SIGTERM");
      killTimer=setTimeout(()=>signal("SIGKILL"),killGraceMs);
      // Do not wait indefinitely for pipes or a stranded close event.
      closeTimer=setTimeout(()=>{
        signal("SIGKILL");
        if(child?.pid&&!groupAbsent(child.pid))failed=stop("SCOPED_QUERY_CHILD_EXIT_UNVERIFIED");
        finish();
      },killGraceMs+1000);
    };
    try{child=spawnChild(tool,["-X","-w","-qAt","-v","ON_ERROR_STOP=1"],{
      env,detached:true,stdio:["pipe","pipe","pipe"]});
    }catch{reject(stop("SCOPED_QUERY_START_FAILED"));return;}
    timer=setTimeout(()=>abort("SCOPED_QUERY_DEADLINE"),deadlineMs);
    child.on("error",()=>abort("SCOPED_QUERY_START_FAILED"));
    child.stdin.on("error",()=>abort("SCOPED_QUERY_INPUT_FAILED"));
    child.stderr.on("data",chunk=>{
      stderrBytes+=chunk.length;
      if(stderrBytes>65536)abort("SCOPED_QUERY_STDERR_LIMIT");
    });
    child.stdout.on("data",chunk=>{
      bytes+=chunk.length;
      if(bytes>1048576){abort("SCOPED_QUERY_OUTPUT_LIMIT");return;}
      buffer+=decoder.write(chunk);
      while(!failed&&buffer.includes("\n")){
        const at=buffer.indexOf("\n"),line=buffer.slice(0,at);buffer=buffer.slice(at+1);
        if(!line.trim())continue;
        let v;try{v=JSON.parse(line);}catch{abort("SCOPED_QUERY_RESULT_UNRECOGNIZED");break;}
        lineCount++;
        if(lineCount===1){
          try{acceptIdentity(v);identity=v;}
          catch{abort("SCOPED_CONNECTION_IDENTITY_MISMATCH");}
          if(!failed){
            try{child.stdin.end(querySql(v));}
            catch{abort("SCOPED_QUERY_BINDING_FAILED");}
          }
        }else if(lineCount===2&&v?.phase==="catalog")catalog=v;
        else abort("SCOPED_QUERY_RESULT_UNRECOGNIZED");
      }
    });
    child.on("close",(code,signalName)=>{
      buffer+=decoder.end();
      if(child.pid&&!groupAbsent(child.pid)){
        // Keep the grace/SIGKILL timers alive even if close arrived but an owned
        // descendant still holds the process group. Close is not exit proof.
        if(!failed)abort("SCOPED_QUERY_CHILD_EXIT_UNVERIFIED");
        return;
      }
      if(!failed&&(code!==0||signalName||buffer.trim()||lineCount!==2||stderrBytes))
        failed=stop("SCOPED_QUERY_FAILED_NO_RAW_OUTPUT");
      finish();
    });
    child.stdin.write(identitySql);
  });
}
module.exports={run};
