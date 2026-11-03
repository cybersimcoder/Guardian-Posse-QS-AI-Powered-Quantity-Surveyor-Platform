"use strict";

function createPrivateApiOutput(home,attemptId,report,deps={}){
  const fs=deps.fs||require("node:fs"),path=require("node:path"),uid=deps.uid??process.getuid?.();
  const check=(ok,code)=>{if(!ok)throw Object.assign(Error("STOP"),{safeCode:code});};
  const safe=e=>e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR","EEXIST","ENOSPC","EDQUOT","EIO","EROFS"].includes(e?.code)?e.code:"LOG_IO_UNAVAILABLE");
  const same=(a,b)=>["dev","ino","uid","gid","mode"].every(k=>a[k]===b[k]);
  const handles={},cap=16384;let directory,dirBefore,dirFd,closed=false;
  Object.assign(report,{directoryCreated:false,verifiedAtClose:false,captureComplete:false,
    maximumCombinedLogBytes:32768,protection:"POSIX_DIRECTORY_700_FILES_600",rawLogsReturned:false,
    stdout:{file:"stdout.log",bytesWritten:0,created:false},
    stderr:{file:"stderr.log",bytesWritten:0,created:false}});
  const fail=e=>{if(!report.failureCode)report.failureCode=safe(e);};
  const directoryValid=()=>{
    const named=fs.lstatSync(directory),opened=fs.fstatSync(dirFd);
    check(named.isDirectory()&&!named.isSymbolicLink()&&opened.isDirectory()&&
      same(dirBefore,named)&&same(dirBefore,opened),"PRIVATE_LOG_DIRECTORY_CHANGED");
  };
  const fileValid=key=>{
    directoryValid();
    const h=handles[key],named=fs.lstatSync(h.target),opened=fs.fstatSync(h.fd);
    check(named.isFile()&&!named.isSymbolicLink()&&opened.isFile()&&
      same(h.before,named)&&same(h.before,opened)&&named.nlink===1&&opened.nlink===1&&
      named.size===report[key].bytesWritten&&opened.size===report[key].bytesWritten,
      "PRIVATE_LOG_FILE_CHANGED");
  };
  const close=observed=>{
    if(closed)return report;closed=true;
    try{
      directoryValid();
      for(const key of ["stdout","stderr"]){fileValid(key);fs.fsyncSync(handles[key].fd);fileValid(key);}
      directoryValid();report.verifiedAtClose=!report.failureCode;
    }catch(e){fail(e);}
    finally{
      for(const key of ["stdout","stderr"])if(handles[key]?.fd!==undefined)
        try{fs.closeSync(handles[key].fd);}catch(e){fail(e);report.verifiedAtClose=false;}
      if(dirFd!==undefined)try{fs.closeSync(dirFd);}catch(e){fail(e);report.verifiedAtClose=false;}
    }
    for(const key of ["stdout","stderr"]){
      report[key].bytesObserved=observed?.[key]??null;
      report[key].truncated=observed?observed[key]>report[key].bytesWritten:null;
    }
    report.captureComplete=!!(report.verifiedAtClose&&observed?.drained&&
      ["stdout","stderr"].every(key=>report[key].bytesWritten===observed[key]&&observed[key]<=cap));
    return report;
  };
  try{
    check(typeof home==="string"&&path.isAbsolute(home)&&home!=="/"&&
      !/[\x00-\x1f\x7f]/.test(home)&&Number.isInteger(uid)&&uid>=0&&/^[a-f0-9-]{36}$/.test(attemptId),
      "PRIVATE_LOG_INPUT_REQUIRES_REVIEW");
    const hs=fs.lstatSync(home);
    check(hs.isDirectory()&&!hs.isSymbolicLink()&&hs.uid===uid&&!(hs.mode&0o022)&&
      fs.realpathSync(home)===home,"PRIVATE_LOG_HOME_REQUIRES_REVIEW");
    check(Number.isInteger(fs.constants.O_NOFOLLOW)&&Number.isInteger(fs.constants.O_DIRECTORY),
      "SAFE_PRIVATE_LOG_OPEN_UNAVAILABLE");
    report.directoryRelative=".gp-api-diagnostic-"+attemptId+".logs";
    directory=path.join(home,report.directoryRelative);
    fs.mkdirSync(directory,{mode:0o700});report.directoryCreated=true;
    dirBefore=fs.lstatSync(directory);
    check(dirBefore.isDirectory()&&!dirBefore.isSymbolicLink()&&dirBefore.uid===uid&&
      (dirBefore.mode&0o7777)===0o700,"PRIVATE_LOG_DIRECTORY_REQUIRES_REVIEW");
    dirFd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
    directoryValid();
    for(const key of ["stdout","stderr"]){
      const target=path.join(directory,report[key].file);
      const fd=fs.openSync(target,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
      handles[key]={target,fd};report[key].created=true;
      const s=fs.fstatSync(fd);handles[key].before=s;
      check(s.isFile()&&s.uid===uid&&s.nlink===1&&(s.mode&0o7777)===0o600&&s.size===0,
        "PRIVATE_LOG_FILE_REQUIRES_REVIEW");
      fileValid(key);
    }
    return {report,close,append(key,bytes){
      try{
        check(!closed&&["stdout","stderr"].includes(key),"PRIVATE_LOG_STREAM_UNAVAILABLE");
        if(report.failureCode)return false;
        const remaining=cap-report[key].bytesWritten;
        if(remaining<=0)return true;
        fileValid(key);const part=bytes.subarray(0,remaining);let pos=0;
        while(pos<part.length){
          const n=fs.writeSync(handles[key].fd,part,pos,part.length-pos,null);
          check(Number.isInteger(n)&&n>0&&n<=part.length-pos,"PRIVATE_LOG_SHORT_WRITE");
          pos+=n;report[key].bytesWritten+=n;
        }
        fileValid(key);return true;
      }catch(e){fail(e);return false;}
    }};
  }catch(e){
    fail(e);closed=true;
    for(const key of Object.keys(handles))try{fs.closeSync(handles[key].fd);}catch{}
    if(dirFd!==undefined)try{fs.closeSync(dirFd);}catch{}
    throw Object.assign(Error("STOP"),{safeCode:safe(e)});
  }
}
module.exports={createPrivateApiOutput};
