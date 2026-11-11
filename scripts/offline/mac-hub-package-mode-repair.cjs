"use strict";

function repairApiPackageMode(deps={}){
  const fs=deps.fs||require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
  const home=deps.home||require("node:os").homedir(),uid=deps.uid??process.getuid?.();
  const out={status:"API_PACKAGE_MODE_REPAIR_STOPPED",stage:"PREPARE",input:"API_PACKAGE",
    permissionChangeAttempted:false,apiLaunchAttempted:false,attemptMarkerCreated:false,
    recursive:false,servicesChanged:false,applicationCodeExecuted:false,
    posixModeOnly:true,aclExplicitlyManaged:false,automaticRollbackPerformed:false};
  const check=(ok,code)=>{if(!ok)throw Object.assign(Error("STOP"),{safeCode:code});};
  const fields=(a,b,keys)=>keys.every(k=>a[k]===b[k]);
  const identity=(a,b)=>a.isFile()&&b.isFile()&&!b.isSymbolicLink()&&
    fields(a,b,["dev","ino","uid","gid","nlink","size","mtimeMs"]);
  const moment=(a,b)=>identity(a,b)&&fields(a,b,["mode","ctimeMs"]);
  let fd;
  try{
    check((deps.platform||process.platform)==="darwin"&&Number.isInteger(uid)&&uid>0&&
      path.isAbsolute(home)&&home!=="/"&&!/[\x00-\x1f\x7f]/.test(home),"NATIVE_MAC_USER_REQUIRED");
    check(fs.realpathSync(home)===home,"HOME_PATH_REQUIRES_REVIEW");
    check(Number.isInteger(fs.constants.O_NOFOLLOW)&&Number.isInteger(fs.constants.O_NONBLOCK),"SAFE_FILE_OPEN_UNAVAILABLE");
    const root=path.join(home,"GuardianPosseHub"),parents=[home,root,path.join(root,"artifacts"),path.join(root,"artifacts/api-server")];
    const snapshots=parents.map(p=>{
      const s=fs.lstatSync(p);
      check(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===uid&&!(s.mode&0o022),"ANCESTOR_DIRECTORY_REQUIRES_REVIEW");
      return s;
    });
    const checkParents=()=>parents.forEach((p,i)=>{
      const s=fs.lstatSync(p);
      check(s.isDirectory()&&!s.isSymbolicLink()&&
        fields(snapshots[i],s,["dev","ino","uid","gid","mode"]),"ANCESTOR_DIRECTORY_CHANGED");
    });
    const target=path.join(root,"artifacts/api-server/package.json"),named=fs.lstatSync(target);
    check(named.isFile()&&!named.isSymbolicLink()&&named.uid===uid&&named.nlink===1&&
      named.size===3788&&[0o777,0o755].includes(named.mode&0o7777),"PACKAGE_PREIMAGE_REQUIRES_REVIEW");
    fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    const before=fs.fstatSync(fd);
    check(moment(named,before)&&moment(before,fs.lstatSync(target)),"PACKAGE_CHANGED");
    const digest=s=>{
      const bytes=Buffer.alloc(s.size);
      try{
        let pos=0;
        while(pos<bytes.length){const n=fs.readSync(fd,bytes,pos,bytes.length-pos,pos);
          check(n>0,"PACKAGE_CHANGED_DURING_READ");pos+=n;}
        check(moment(s,fs.fstatSync(fd))&&moment(s,fs.lstatSync(target)),"PACKAGE_CHANGED_DURING_READ");
        return crypto.createHash("sha256").update(bytes).digest("hex");
      }finally{bytes.fill(0);}
    };
    const beforeDigest=digest(before);
    out.beforeMode=(before.mode&0o7777).toString(8);out.requestedMode="755";
    checkParents();
    check(moment(before,fs.fstatSync(fd))&&moment(before,fs.lstatSync(target)),"PACKAGE_CHANGED");
    out.stage="APPROVED_SINGLE_FILE_MODE_CHANGE";
    if((before.mode&0o7777)===0o777){out.permissionChangeAttempted=true;fs.fchmodSync(fd,0o755);}
    out.stage="POST_CHANGE_VERIFICATION";
    const after=fs.fstatSync(fd);
    check(identity(before,after)&&(after.mode&0o7777)===0o755&&
      moment(after,fs.lstatSync(target)),"PACKAGE_POST_CHANGE_METADATA_FAILED");
    check(digest(after)===beforeDigest,"PACKAGE_CONTENT_VERIFICATION_FAILED");
    checkParents();
    check(moment(after,fs.fstatSync(fd))&&moment(after,fs.lstatSync(target)),"PACKAGE_POST_CHANGE_METADATA_FAILED");
    out.status="API_PACKAGE_MODE_VERIFIED";out.stage="COMPLETE";out.verifiedMode="755";
    out.contentsUnchangedDuringThisOperation=true;out.ownershipUnchanged=true;out.fileIdentityUnchanged=true;
    return out;
  }catch(e){
    return {...out,reason:e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE"),
      approvedPermissionChangeMayRemain:out.permissionChangeAttempted,rawErrorsReturned:false};
  }finally{if(fd!==undefined)try{fs.closeSync(fd);}catch{}}
}
function nativeCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_API_PACKAGE_MODE\'\n'+
    repairApiPackageMode.toString()+'\nconsole.log(JSON.stringify(repairApiPackageMode(),null,2));\nGP_API_PACKAGE_MODE\n';
}
module.exports={repairApiPackageMode,nativeCommand};
