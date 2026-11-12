"use strict";

function repairTwoHubDirectoryModes(deps = {}) {
  const fs=deps.fs||require("node:fs"),path=require("node:path");
  const home=deps.home||require("node:os").homedir(),uid=deps.uid??process.getuid?.();
  const out={status:"TWO_DIRECTORY_PERMISSION_REPAIR",changes:[],recursive:false,
    fileContentsChanged:false,filePermissionsChanged:false,ownershipChanged:false,
    servicesChanged:false,databaseConnected:false,applicationCodeExecuted:false};
  const handles=[],check=(ok,code)=>{if(!ok)throw Object.assign(new Error("STOP"),{safeCode:code});};
  const identity=(a,b)=>a.isDirectory()&&b.isDirectory()&&!b.isSymbolicLink()&&
    a.dev===b.dev&&a.ino===b.ino&&a.uid===b.uid;
  const safeBase=target=>{
    const s=fs.lstatSync(target);
    check(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===uid&&!(s.mode&0o022),"BASE_DIRECTORY_REQUIRES_REVIEW");
    return s;
  };
  try{
    check((deps.platform||process.platform)==="darwin"&&Number.isInteger(uid)&&uid>0&&
      path.isAbsolute(home)&&home!=="/"&&!/[\x00-\x1f\x7f]/.test(home),"NATIVE_MAC_USER_REQUIRED");
    check(fs.realpathSync(home)===home,"HOME_PATH_REQUIRES_REVIEW");
    const homeBefore=safeBase(home),root=path.join(home,"GuardianPosseHub"),rootBefore=safeBase(root);
    check(Number.isInteger(fs.constants.O_NOFOLLOW)&&Number.isInteger(fs.constants.O_DIRECTORY),
      "SAFE_DIRECTORY_OPEN_UNAVAILABLE");
    for(const role of ["scripts","scripts/offline"]){
      const target=path.join(root,role),before=fs.lstatSync(target);
      check(before.isDirectory()&&!before.isSymbolicLink()&&before.uid===uid&&
        [0o777,0o755].includes(before.mode&0o7777),"TARGET_DIRECTORY_PREIMAGE_REQUIRES_REVIEW");
      const fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_DIRECTORY);
      handles.push({role,target,fd,before});
      const opened=fs.fstatSync(fd);
      check(identity(before,opened)&&before.mode===opened.mode&&
        identity(opened,fs.lstatSync(target)),"TARGET_DIRECTORY_CHANGED");
    }
    for(const h of handles)check(identity(h.before,fs.lstatSync(h.target))&&
      fs.lstatSync(h.target).mode===h.before.mode,"TARGET_DIRECTORY_CHANGED");
    for(const h of handles){
      check(identity(homeBefore,safeBase(home))&&identity(rootBefore,safeBase(root)),"BASE_DIRECTORY_CHANGED");
      const before=fs.fstatSync(h.fd),named=fs.lstatSync(h.target);
      check(identity(h.before,before)&&identity(before,named)&&before.mode===named.mode&&
        [0o777,0o755].includes(before.mode&0o7777),"TARGET_DIRECTORY_CHANGED");
      const mode=(before.mode&0o7777)&~0o022;
      const row={directory:h.role,beforeMode:(before.mode&0o7777).toString(8),
        requestedMode:mode.toString(8),permissionChangeAttempted:mode!==(before.mode&0o7777)};
      out.changes.push(row);
      if(row.permissionChangeAttempted)fs.fchmodSync(h.fd,mode);
      const after=fs.fstatSync(h.fd),afterNamed=fs.lstatSync(h.target);
      check(identity(before,after)&&identity(after,afterNamed)&&
        (after.mode&0o7777)===mode&&(afterNamed.mode&0o7777)===mode,"POST_CHANGE_VERIFICATION_FAILED");
      row.verifiedMode=mode.toString(8);
    }
    out.status="TWO_DIRECTORY_PERMISSIONS_VERIFIED";
    return out;
  }catch(e){return {...out,status:"PERMISSION_REPAIR_STOPPED",
    reason:e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE"),
    earlierApprovedChangesMayRemain:out.changes.some(r=>r.permissionChangeAttempted),
    automaticRollbackPerformed:false,rawErrorsReturned:false};
  }finally{for(const h of handles)try{fs.closeSync(h.fd);}catch{}}
}
function nativeCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_TWO_DIRECTORY_PERMISSIONS\'\n'+
    repairTwoHubDirectoryModes.toString()+'\nconsole.log(JSON.stringify(repairTwoHubDirectoryModes(),null,2));\nGP_TWO_DIRECTORY_PERMISSIONS\n';
}
module.exports={repairTwoHubDirectoryModes,nativeCommand};
