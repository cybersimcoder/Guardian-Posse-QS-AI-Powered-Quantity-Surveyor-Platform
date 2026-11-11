"use strict";
const {parseDiagnosticEnv,prepareApiDiagnostic}=require("./mac-hub-bounded-api-diagnostic.cjs");

function inspectApiDatabaseIdentity(deps={}){
  const out={status:"READ_ONLY_API_DATABASE_IDENTITY",apiLaunchAttempted:false,
    databaseConnected:false,filesystemChanges:false,servicesChanged:false,
    attemptMarkerCreated:false,configurationValuesReturned:false,usernamesReturned:false,
    identityModel:"REVIEWED_PG_8_20_0_DEFAULTS_NOT_NATIVE_MODULE_ATTESTATION"};
  try{
    const plan=(deps.prepare||prepareApiDiagnostic)(deps),env=plan.env;
    const url=new URL(env.DATABASE_URL),queryUsers=url.searchParams.getAll("user");
    const uriUser=decodeURIComponent(url.username),queryUser=queryUsers.at(-1)||"";
    const resolved=queryUser||uriUser||env.PGUSER||env.USER||"";
    const source=queryUser?"URL_USER_QUERY":uriUser?"URL_USERINFO":
      env.PGUSER?"PGUSER":env.USER?"USER":"MISSING";
    const osUser=(deps.userInfo||require("node:os").userInfo)();
    const osUsable=Number.isInteger(osUser.uid)&&osUser.uid===(plan.uid??process.getuid?.())&&
      typeof osUser.username==="string"&&!!osUser.username&&!/[\x00-\x1f\x7f]/.test(osUser.username);
    out.declaredInputs={urlUserinfoPresent:!!uriUser,urlUserQueryPresent:!!queryUser,
      PGUSER:!!env.PGUSER,USER:!!env.USER,LOGNAME:!!env.LOGNAME,USERNAME:!!env.USERNAME};
    out.reviewedPgUsernameSource=source;
    out.reviewedPgUsernameMissing=!resolved;
    out.reviewedPgUsernameContainsNulOrNewline=/[\0\r\n]/.test(resolved);
    out.currentOsIdentityAvailable=osUsable;
    out.resolvedUsernameMatchesCurrentOsUser=resolved&&osUsable?resolved===osUser.username:null;
    out.normalHubLiveEnvironmentNotAttested=true;
    out.configurationNotModified=true;
    return out;
  }catch(e){
    return {...out,status:"DATABASE_IDENTITY_REVIEW_STOPPED",
      reason:e?.safeCode||(["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code)?e.code:"CHECK_UNAVAILABLE"),
      rawErrorsReturned:false};
  }
}
function nativeCommand(){
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_API_DATABASE_IDENTITY\'\n'+
    [parseDiagnosticEnv,prepareApiDiagnostic,inspectApiDatabaseIdentity].map(f=>f.toString()).join("\n")+
    '\nconsole.log(JSON.stringify(inspectApiDatabaseIdentity(),null,2));\nGP_API_DATABASE_IDENTITY\n';
}
module.exports={inspectApiDatabaseIdentity,nativeCommand};
