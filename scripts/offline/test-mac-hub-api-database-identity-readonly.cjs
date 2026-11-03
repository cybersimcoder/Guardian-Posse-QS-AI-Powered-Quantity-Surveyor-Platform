"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const path=require("node:path"),vm=require("node:vm"),{spawnSync}=require("node:child_process");
const {inspectApiDatabaseIdentity,nativeCommand}=require("./mac-hub-api-database-identity-readonly.cjs");
const uid=process.getuid();
function review(env){
  return inspectApiDatabaseIdentity({prepare:()=>({uid,env:{DATABASE_URL:"postgresql://localhost:5432/PRIVATE_DB",...env}}),
    userInfo:()=>({uid,username:"PRIVATE_OS_USER"})});
}
test("missing USER and PGUSER is distinguished from a wrong password without connecting",()=>{
  const r=review({LOGNAME:"PRIVATE_OS_USER",USERNAME:"PRIVATE_OS_USER"});
  assert.equal(r.reviewedPgUsernameMissing,true);assert.equal(r.reviewedPgUsernameSource,"MISSING");
  assert.equal(r.currentOsIdentityAvailable,true);assert.equal(r.databaseConnected,false);
  assert.equal(r.apiLaunchAttempted,false);assert.equal(r.filesystemChanges,false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|postgresql:\/\//);
});
test("configured username precedence matches pg, including last query user and empty query fallback",()=>{
  const uri="postgresql://PRIVATE_URI_USER:PRIVATE_PASSWORD@localhost:5432/PRIVATE_DB";
  assert.equal(review({DATABASE_URL:uri,PGUSER:"PRIVATE_PGUSER",USER:"PRIVATE_OS_USER"}).reviewedPgUsernameSource,"URL_USERINFO");
  assert.equal(review({DATABASE_URL:uri+"?user=PRIVATE_QUERY"}).reviewedPgUsernameSource,"URL_USER_QUERY");
  assert.equal(review({DATABASE_URL:uri+"?user=PRIVATE_QUERY&user="}).reviewedPgUsernameSource,"URL_USERINFO");
  assert.equal(review({PGUSER:"PRIVATE_PGUSER",USER:"PRIVATE_OS_USER"}).reviewedPgUsernameSource,"PGUSER");
  const r=review({USER:"PRIVATE_OS_USER"});
  assert.equal(r.reviewedPgUsernameSource,"USER");assert.equal(r.resolvedUsernameMatchesCurrentOsUser,true);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|postgresql:\/\//);
});
test("malformed encoding and unavailable preparation expose no configuration values",()=>{
  const r=review({DATABASE_URL:"postgresql://PRIVATE%XX@localhost:5432/PRIVATE_DB"});
  assert.equal(r.status,"DATABASE_IDENTITY_REVIEW_STOPPED");
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE|localhost/);
  const stopped=inspectApiDatabaseIdentity({prepare:()=>{throw Object.assign(Error("PRIVATE_FAILURE"),{safeCode:"INPUT_CHANGED"});}});
  assert.equal(stopped.reason,"INPUT_CHANGED");assert.doesNotMatch(JSON.stringify(stopped),/PRIVATE_FAILURE/);
});
test("real pg 8.20 constructor reproduces missing default USER without any database client",()=>{
  const modulePath=path.resolve(__dirname,"../../node_modules/.pnpm/pg@8.20.0/node_modules/pg/lib/connection-parameters.js");
  const code="const C=require("+JSON.stringify(modulePath)+");"+
    'const p=new C({connectionString:"postgresql://localhost:5432/PRIVATE_FIXTURE_DB"});'+
    'console.log(JSON.stringify({present:!!p.user,matches:p.user==="PRIVATE_SYNTHETIC_USER"}));';
  for(const [env,expected] of [[{},false],[{LOGNAME:"PRIVATE_SYNTHETIC_USER"},false],
    [{USER:"PRIVATE_SYNTHETIC_USER"},true],[{PGUSER:"PRIVATE_SYNTHETIC_USER"},true]]){
    const r=spawnSync(process.execPath,["-e",code],{env,encoding:"utf8",timeout:3000});
    assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).present,expected);
    assert.equal(JSON.parse(r.stdout).matches,expected);assert.doesNotMatch(r.stdout,/PRIVATE_/);
  }
});
test("exact native identity command is read-only and refuses unsupported hosts",()=>{
  const command=nativeCommand(),logs=[];
  const script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_API_DATABASE_IDENTITY"));
  new vm.Script(script);
  vm.runInNewContext(script,{require,process,Buffer,URL,console:{log:v=>logs.push(v)}});
  assert.equal(JSON.parse(logs[0]).reason,"NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command,/writeFile|fchmod|O_CREAT|runBoundedApiDiagnostic|new Pool|new Client/);
});
test("username startup error is recognized without mistaking it for password failure or exposing log text",()=>{
  const {classifyHubStartupTail}=require("./mac-hub-startup-logs-readonly.cjs");
  const r=classifyHubStartupTail(Buffer.from("[PRIVATE_ROUTE] error: no PostgreSQL user name specified in startup packet\n"),false);
  assert.deepEqual(r.recognizedErrors.map(row=>row.category),["DATABASE_USERNAME_UNSPECIFIED"]);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_ROUTE|startup packet/);
  const other=classifyHubStartupTail(Buffer.from("password authentication failed for user PRIVATE_ROLE\n"),false);
  assert.deepEqual(other.recognizedErrors.map(row=>row.category),["DATABASE_AUTHENTICATION_FAILURE"]);
});
