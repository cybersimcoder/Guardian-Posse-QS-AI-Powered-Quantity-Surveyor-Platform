/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" node - <<'GP_VERIFIED_CATALOG_FILE'
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
let fd;
function check(ok){if(!ok)throw Error("STOP");}
try{
  check(process.platform==="darwin"&&process.getuid()>0);
  const file=path.join(os.homedir(),"Downloads","mac-hub-executable-catalog-native.cjs");
  fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const before=fs.fstatSync(fd);
  check(before.isFile()&&before.uid===process.getuid()&&before.nlink===1&&!(before.mode&0o022)&&before.size>0&&before.size<=65536);
  const bytes=Buffer.alloc(before.size);let position=0;
  while(position<bytes.length){
    const n=fs.readSync(fd,bytes,position,bytes.length-position,position);check(n>0);position+=n;
  }
  check([fs.fstatSync(fd),fs.lstatSync(file)].every(s=>
    ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k=>s[k]===before[k])));
  check(crypto.createHash("sha256").update(bytes).digest("hex")==="e373747ef70835710c0a08ac91f9a5878a35008dba32d12b39a366bb5627bf60");
  fs.closeSync(fd);fd=undefined;
  new Function("require",bytes.toString("utf8"))(require);
}catch{
  if(fd!==undefined)try{fs.closeSync(fd);}catch{}
  console.log(JSON.stringify({status:"DIAGNOSTIC_FILE_CHECK_STOPPED",rawErrors:"WITHHELD",restoreAuthorized:false}));
  process.exitCode=1;
}
GP_VERIFIED_CATALOG_FILE
