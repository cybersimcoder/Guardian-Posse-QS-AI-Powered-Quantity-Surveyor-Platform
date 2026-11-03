/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" node - <<'GP_HUB_LOG_FILE'
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
let fd,stage="DOWNLOADED_FILE";
function check(ok){if(!ok)throw Error("STOP");}
try{
  check(process.platform==="darwin"&&process.getuid()>0);
  const file=path.join(os.homedir(),"Downloads","mac-hub-startup-logs-readonly.cjs");
  fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const before=fs.fstatSync(fd);
  check(before.isFile()&&before.uid===process.getuid()&&before.nlink===1&&!(before.mode&0o022)&&before.size>0&&before.size<=65536);
  const bytes=Buffer.alloc(before.size);let position=0;
  while(position<bytes.length){
    const n=fs.readSync(fd,bytes,position,bytes.length-position,position);check(n>0);position+=n;
  }
  check([fs.fstatSync(fd),fs.lstatSync(file)].every(s=>
    ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k=>s[k]===before[k])));
  check(crypto.createHash("sha256").update(bytes).digest("hex")==="995a119ce07c3ae5183ebe8500109fa31a2862693635bcc4ee7ed6ce986ec1af");
  fs.closeSync(fd);fd=undefined;
  stage="BOUNDED_LOG_REVIEW";
  const localModule={exports:{}};
  new Function("require","module",bytes.toString("utf8"))(require,localModule);
  console.log(JSON.stringify(localModule.exports.collectBoundedHubStartupLogs(),null,2));
}catch{
  if(fd!==undefined)try{fs.closeSync(fd);}catch{}
  console.log(JSON.stringify({status:"BASELINE_CHECK_STOPPED",stage,rawErrors:"WITHHELD",restoreAuthorized:false}));
  process.exitCode=1;
}
GP_HUB_LOG_FILE
