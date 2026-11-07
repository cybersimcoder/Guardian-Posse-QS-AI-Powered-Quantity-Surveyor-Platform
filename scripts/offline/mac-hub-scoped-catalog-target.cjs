"use strict";
// Pure literal parser only. Do not import executable preflight entrypoints.
const stop=()=>{throw Object.assign(Error("Private connection configuration requires review"),
  {code:"SCOPED_CONFIG_LITERAL_REVIEW_REQUIRED"});};
function parse(text,macUser){
  if(typeof text!=="string"||/^\s*(?:export\s+)?PG[A-Z_]*\s*=/m.test(text))stop();
  const rows=text.split(/\r?\n/).filter(s=>/^\s*(?:export\s+)?DATABASE_URL\s*=/.test(s));
  if(rows.length!==1)stop();
  let value=rows[0].replace(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*/,"").trim();
  if(/^(['"])[\s\S]*\1$/.test(value))value=value.slice(1,-1);
  if(/[\s$`\\'"]/.test(value))stop();
  let u;try{u=new URL(value);}catch{stop();}
  if(!["postgres:","postgresql:"].includes(u.protocol)||u.hash||
    [...u.searchParams.keys()].some(k=>k!=="sslmode")||u.searchParams.getAll("sslmode").length>1)stop();
  const host=u.hostname.replace(/^\[|\]$/g,""),port=Number(u.port);
  if(!["localhost","127.0.0.1","::1"].includes(host)||port!==5432)stop();
  let database,user,password;
  try{database=decodeURIComponent(u.pathname.slice(1));user=u.username?decodeURIComponent(u.username):macUser;
    password=decodeURIComponent(u.password);}catch{stop();}
  if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$/.test(database)||!user||/[\0\r\n]/.test(user+password))stop();
  const sslmode=u.searchParams.get("sslmode")||"prefer";
  if(!["disable","allow","prefer","require","verify-ca","verify-full"].includes(sslmode))stop();
  return {host,port,database,user,password,sslmode};
}
module.exports={parse};
