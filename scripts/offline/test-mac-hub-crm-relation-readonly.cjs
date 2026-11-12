"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {CRM_SQL,summarizeCrmRelation,buildNativeSource,nativeCommand}=require("./mac-hub-crm-relation-readonly.cjs");
const fact={kind:"r",exactName:true,publicSchema:true,schemaInEffectivePath:true,
  schemaUsage:true,unqualifiedVisible:true,selectPrivilege:true,rowSecurityEnabled:false};
const metadata=()=>({bound:true,unqualifiedResolves:true,publicSchemaInEffectivePath:true,matches:[{...fact}]});
test("absent, hidden and case-variant relations remain distinct without returning records or names",()=>{
  const a=summarizeCrmRelation({...metadata(),matches:[],unqualifiedResolves:false});
  assert.equal(a.exactNameMatchCount,0);assert.equal(a.repairAuthorized,false);
  const hidden={...fact,publicSchema:false,schemaInEffectivePath:false,unqualifiedVisible:false,privateSchema:"PRIVATE"};
  const b=summarizeCrmRelation({...metadata(),matches:[hidden,{...fact,exactName:false}]});
  assert.equal(b.exactNameMatchCount,1);assert.equal(b.caseVariantMatchCount,1);
  assert.equal(b.matches[0].unqualifiedVisible,false);assert.doesNotMatch(JSON.stringify(b),/PRIVATE|privateSchema/);
  assert.throws(()=>summarizeCrmRelation({...metadata(),matches:Array(33).fill(fact)}));
  assert.throws(()=>summarizeCrmRelation({...metadata(),matches:[{...fact,kind:"PRIVATE"}]}));
  assert.throws(()=>summarizeCrmRelation({...metadata(),matches:[{...fact,schemaUsage:"yes"}]}));
});
test("maintained baseline is hash-pinned and generated SQL does not query application rows or force a search path",()=>{
  assert.throws(()=>buildNativeSource("changed"),/BASELINE_CHANGED/);
  assert.doesNotMatch(CRM_SQL,/\b(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|COPY|EXECUTE)\b/i);
  assert.doesNotMatch(CRM_SQL,/FROM\s+(?:public\.)?crm_contacts/i);
  assert.ok(CRM_SQL.includes("pg_catalog.pg_class"));assert.ok(CRM_SQL.includes("LIMIT 33"));
  assert.doesNotMatch(buildNativeSource(),/SET LOCAL search_path/);
});
async function run(change={}){
  const root="/synthetic/GuardianPosseHub",config=root+"/.env.offline";
  const tool="/opt/homebrew/Cellar/postgresql@15/15.18_1/bin/psql";
  let bytes=Buffer.from("DATABASE_URL=postgresql://127.0.0.1:5432/synthetic_db\n"),logs=[],calls=0;
  const stat=file=>({uid:1001,mode:file===root?0o700:0o600,nlink:1,size:bytes.length,dev:1,ino:2,mtimeMs:1,ctimeMs:1,
    isDirectory:()=>file===root,isFile:()=>file!==root,isSymbolicLink:()=>false});
  const io={constants:fs.constants,lstatSync:f=>f===tool?{...stat(f),mode:0o755}:stat(f),
    realpathSync:f=>f==="/opt/homebrew/opt/postgresql@15/bin/psql"?tool:f,
    openSync:(f,flags)=>{assert.equal(f,config);assert.ok(flags&fs.constants.O_NOFOLLOW);return 7;},
    fstatSync:()=>stat(config),readFileSync:fd=>{assert.equal(fd,7);return Buffer.from(bytes);},closeSync(){}};
  const hasher=algorithm=>{
    let input="";const h={update:s=>{input+=s;return h;},digest:format=>{
      if(!change.wrongCluster&&input==="pg-system-identifier:1111111111111111111")
        return "4103cce99f7c7d16a45a3127dcf6c15b659c2df716820c7f138275dfe615890c";
      if(input==="pg-database:1111111111111111111:23456:synthetic_db")
        return "485c2077f9ff3fc26ac3e1dfbb37814eaa2d18d94fe4b7e4b0b741676fad13c8";
      return crypto.createHash(algorithm).update(input).digest(format);
    }};return h;
  };
  const spawnSync=(file,args,options)=>{
    assert.equal(file,tool);
    if(args[0]==="--version")return {status:0,stdout:"psql (PostgreSQL) 15.18\n"};
    calls++;assert.equal(options.env.PGUSER,"synthetic_user");
    assert.ok(options.env.PGOPTIONS.includes("default_transaction_read_only=on"));
    assert.ok(args.includes("-X")&&args.includes("-w"));
    assert.ok(options.input.startsWith("BEGIN READ ONLY;")&&options.input.endsWith("ROLLBACK;"));
    assert.doesNotMatch(options.input,/SET LOCAL search_path/);
    assert.ok(options.input.includes(CRM_SQL));
    if(change.queryError)return {status:1,stderr:"PRIVATE_SQL_ERROR"};
    const v={database:"synthetic_db",user:"synthetic_user",readOnly:"on",address:"127.0.0.1",port:5432,
      version:"150018",cluster:"1111111111111111111",oid:"23456"};
    const m=metadata();if(change.badShape)m.matches[0].schemaUsage="PRIVATE";
    if(change.configChanged)bytes=Buffer.from("PRIVATE_CHANGED_CONFIG");
    return {status:0,stdout:JSON.stringify(v)+"\n"+JSON.stringify(m)+"\n"};
  };
  const modules={"node:fs":io,"node:os":{homedir:()=>"/synthetic",userInfo:()=>({uid:1001,username:"synthetic_user"})},
    "node:path":path,"node:crypto":{createHash:hasher},"node:dns/promises":{lookup:async()=>({address:"127.0.0.1"})},
    "node:child_process":{spawnSync}};
  const sandbox={require:n=>{assert.ok(n in modules);return modules[n];},process:{platform:"darwin",getuid:()=>1001},
    Buffer,URL,console:{log:s=>logs.push(s)}};
  const command=nativeCommand(),script=command.slice(command.indexOf("\n")+1,command.lastIndexOf("GP_CRM_RELATION_READONLY"));
  await vm.runInNewContext(script,sandbox,{timeout:2500});
  assert.equal(calls,1);assert.equal(logs.length,1);
  assert.doesNotMatch(logs[0],/synthetic_user|synthetic_db|PRIVATE/);
  const result=JSON.parse(logs[0]);
  assert.equal(result.status,Object.keys(change).length?"READ_ONLY_CRM_RELATION_STOPPED":"BOUND_CRM_RELATION_METADATA_OBSERVED");
  if(!Object.keys(change).length){
    assert.equal(result.applicationRecordsRead,false);assert.equal(result.apiLaunchAttempted,false);
    assert.equal(result.exactNameMatchCount,1);assert.equal(result.filesWritten,false);
  }
}
test("exact delivered command binds identity and refuses config, query, fingerprint and metadata failures",async()=>{
  for(const change of [{},{wrongCluster:true},{configChanged:true},{queryError:true},{badShape:true}])await run(change);
});
test("exact native source refuses non-Mac execution without connecting or reading private config",async()=>{
  const logs=[];await vm.runInNewContext(buildNativeSource(),{require,process:{platform:"linux",getuid:()=>1001},
    Buffer,URL,console:{log:s=>logs.push(s)}});
  assert.equal(JSON.parse(logs[0]).stage,"HOST_AND_CONFIG");
  assert.equal(JSON.parse(logs[0]).status,"READ_ONLY_CRM_RELATION_STOPPED");
});
