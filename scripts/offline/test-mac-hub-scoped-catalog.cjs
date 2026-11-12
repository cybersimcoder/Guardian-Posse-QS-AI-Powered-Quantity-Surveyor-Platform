"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const {EventEmitter}=require("node:events"),{PassThrough}=require("node:stream"),{spawnSync}=require("node:child_process");
const mapping=require("./mac-hub-scoped-catalog-binding.cjs"),sql=require("./mac-hub-scoped-catalog-sql.cjs");
const summary=require("./mac-hub-scoped-catalog-summary.cjs"),native=require("./mac-hub-scoped-catalog-native.cjs");
const runner=require("./mac-hub-scoped-catalog-process.cjs"),renderer=require("./render-mac-hub-scoped-catalog.cjs");
const archive=require("./mac-hub-archive-review.cjs");
const targetParser=require("./mac-hub-scoped-catalog-target.cjs");
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const SCHEMA="CREATE TYPE public.private_enum AS ENUM ('PRIVATE_LITERAL');"+
 "CREATE FUNCTION public.private_fn() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.x:=now(); RETURN NEW; END;$$;"+
 "CREATE TABLE public.private_t(a text DEFAULT substr('PRIVATE',1,1),b int GENERATED ALWAYS AS (1+1) STORED,CONSTRAINT private_check CHECK(b>0));"+
 "CREATE SEQUENCE public.private_seq;"+
 "ALTER TABLE public.private_t ALTER COLUMN a SET DEFAULT 'PRIVATE';"+
 "CREATE INDEX private_index ON public.private_t USING gin(a gin_trgm_ops);"+
 "ALTER TABLE public.private_t ADD CONSTRAINT private_fk FOREIGN KEY(b) REFERENCES public.other_t(b);"+
 "CREATE TRIGGER private_trigger BEFORE UPDATE ON public.private_t FOR EACH ROW EXECUTE FUNCTION public.private_fn();";
const BINDING={directory:"backup_"+"a".repeat(24),clusterFingerprint:hash("pg-system-identifier:12345"),
 databaseFingerprint:hash("pg-database:12345:23456:synthetic_db"),files:["database.dump","archive-list.txt","schema-review.sql"]
 .map(name=>({name,bytes:1,sha256:"a".repeat(64)}))};
const identity=()=>({phase:"identity",version:"150018",database:"synthetic_db",user:"synthetic_user",
 currentUser:"synthetic_user",readOnly:"on",isolation:"repeatable read",address:"127.0.0.1",port:5432,
 databaseOid:"23456",cluster:"12345",originalSchemas:["pg_catalog","public"]});
function result(binding){
 const routines=binding.targets.filter(t=>t.kind==="ROUTINE"),triggers=binding.targets.filter(t=>t.kind==="TRIGGER");
 return {phase:"catalog",targetCount:binding.targets.length,
 mapping:Object.entries(binding.counts).filter(([,n])=>n).map(([kind,targets])=>({kind,targets,matched:targets,missing:0,ambiguous:0})),
 unboundOrdinals:[],candidates:[{name:"substr",catalog:true,originalPath:true,executable:true,volatility:"i",
 definer:false,configured:false,extensionMember:false,argumentTypes:[25,23,23],returnType:25,language:"internal"}],
 edges:[],limits:Object.fromEntries(Object.keys(summary.LIMITS).map(k=>[k,0])),
 machinery:Object.fromEntries(summary.MACHINERY.map(k=>[k,0])),
 extensions:[{name:"pg_trgm",version:"1.6"}],context:Object.fromEntries(summary.CONTEXT.map(k=>[k,0])),
 routineFlags:routines.map(t=>({ordinal:t.ordinal,...Object.fromEntries(summary.FLAGS.map(k=>[k,false])),argumentCount:0,language:"plpgsql"})),
 triggerFlags:triggers.map(t=>({ordinal:t.ordinal,type:19,enabled:"O",hasWhen:false,targetMatchesArchiveRoutine:true}))};
}
test("local mapper binds metadata names without extracting SQL values or multiplying a column default",()=>{
 const b=mapping.build(SCHEMA);
 assert.equal(b.counts.TABLE,1);assert.equal(b.counts.ATTRIBUTE,2);
 assert.equal(b.counts.CONSTRAINT,2);assert.equal(b.counts.ROUTINE,1);assert.equal(b.counts.TRIGGER,1);
 assert.equal(b.targets.find(t=>t.kind==="TRIGGER").routineName,"private_fn");
 assert(!JSON.stringify(b).includes("PRIVATE_LITERAL"));assert(!JSON.stringify(b).includes("PRIVATE'"));
});
test("quoted identifiers and SQL injection-like names remain private data, not SQL structure",()=>{
 const b=mapping.build('CREATE TABLE public."x\'; SELECT dangerous(); --" ("odd column" text DEFAULT \'PRIVATE\');');
 const text=sql.bind(b.targets,["pg_catalog","public"]);
 assert(!text.includes("dangerous()"));assert(!text.includes("odd column"));
 assert.equal((text.match(/__LOCAL_BINDING_HEX__/g)||[]).length,0);
 assert.equal(archive.statements(text).statements.length,3);
});
test("unqualified or unsupported archive mappings stop instead of guessing a namespace",()=>{
 assert.throws(()=>mapping.build("CREATE TABLE private_t(a int);"),e=>e.code==="SCOPED_ARCHIVE_MAPPING_UNSUPPORTED");
 assert.throws(()=>mapping.build("CREATE FUNCTION public.private_f(x int) RETURNS int LANGUAGE sql AS $$SELECT x;$$;"),
  e=>e.code==="SCOPED_ARCHIVE_MAPPING_UNSUPPORTED");
});
test("exact SQL manifest contains only transaction guards and catalog SELECT structure",()=>{
 const parsed=archive.statements(sql.IDENTITY_SQL+"\n"+sql.CATALOG_TEMPLATE).statements;
 assert.deepEqual(parsed.map(s=>s.tokens[0].value.toUpperCase()),["BEGIN","SELECT","SET","WITH","ROLLBACK"]);
 for(const token of parsed.flatMap(s=>s.tokens)){
  if(token.kind!=="word")continue;
  assert(!["PG_AUTHID","PG_SHADOW","PG_GET_EXPR","PG_GET_FUNCTIONDEF","PG_GET_INDEXDEF",
   "PG_AVAILABLE_EXTENSION_VERSIONS","NEXTVAL","DO","CALL","COPY","INSERT","UPDATE","DELETE","EXECUTE"].includes(token.value.toUpperCase()));
 }
 assert(!/\bSELECT\s+i\.\*/i.test(sql.CATALOG_TEMPLATE));
 assert.match(sql.IDENTITY_SQL,/REPEATABLE READ, READ ONLY/);
 assert.match(sql.CATALOG_TEMPLATE,/SET LOCAL search_path=pg_catalog/);
 assert.equal(sql.manifestSha256(),hash(sql.IDENTITY_SQL+"\n"+sql.CATALOG_TEMPLATE));
});
test("SQL binding is bounded and has exactly one private-data substitution",()=>{
 assert.equal((sql.CATALOG_TEMPLATE.match(/__LOCAL_BINDING_HEX__/g)||[]).length,1);
 assert.throws(()=>sql.bind([],Array(65).fill("x")),e=>e.code==="SCOPED_CATALOG_INPUT_LIMIT");
 assert.throws(()=>sql.bind(Array(10001).fill({}),[]),e=>e.code==="SCOPED_CATALOG_INPUT_LIMIT");
});
test("catalog summaries never emit private names, OIDs, arbitrary versions or extra source values",()=>{
 const b=mapping.build(SCHEMA),raw=result(b);
 raw.extensions.push({name:"PRIVATE_EXTENSION",version:"PRIVATE_VERSION"});
 raw.routineFlags[0].language="SYNTHETIC_CUSTOM_LANGUAGE";
 const r=summary.summarize(raw,b),text=JSON.stringify(r);
 assert(!text.includes("PRIVATE_EXTENSION"));assert(!text.includes("PRIVATE_VERSION"));assert(!text.includes("SYNTHETIC_CUSTOM_LANGUAGE"));
 assert(!text.includes("private_fn"));assert(!text.includes('"argumentTypes"'));
 assert.equal(r.unlistedExtensionCount,1);assert.equal(r.candidateOverloads.find(x=>x.publicSpelling==="substr").overloads,1);
 assert.equal(r.restoreApproval,"NOT_GRANTED");assert.equal(r.acceptedRecovery,"NOT_VERIFIED");
});
test("catalog limit, count, candidate and unknown-result-shape failures stop",()=>{
 const b=mapping.build(SCHEMA);
 for(const modify of [r=>r.targetCount++,r=>r.limits.edges=50001,r=>r.candidates[0].name="PRIVATE",
  r=>r.mapping[0].targets++,r=>r.privateUnknownField="PRIVATE",r=>r.routineFlags.push(r.routineFlags[0])]){
  const raw=result(b);modify(raw);
  assert.throws(()=>summary.summarize(raw,b),e=>/^SCOPED_CATALOG_/.test(e.code));
 }
});
test("live identity requires exact version, read-only mode, private identity and both fingerprints",()=>{
 const target={database:"synthetic_db",user:"synthetic_user"};
 native.verifyIdentity(identity(),target,"127.0.0.1",BINDING);
 for(const change of [{version:"160014"},{readOnly:"off"},{database:"other_db"},{port:5433},{cluster:"999"},{databaseOid:"999"}]){
  assert.throws(()=>native.verifyIdentity({...identity(),...change},target,"127.0.0.1",BINDING),
   e=>e.code==="SCOPED_CONNECTION_IDENTITY_MISMATCH");
 }
});
function fakeChild({badIdentity=false,badJson=false,stall=false}={}){
 const calls=[],child=new EventEmitter();
 child.pid=987654;child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();
 child.stdin.on("data",buf=>{
  calls.push(buf.toString());
  if(stall)return;
  queueMicrotask(()=>{
   if(calls.length===1)child.stdout.write(badJson?"PRIVATE_NOT_JSON\n":JSON.stringify(badIdentity?{...identity(),readOnly:"off"}:identity())+"\n");
   else{child.stdout.write(JSON.stringify({phase:"catalog",synthetic:true})+"\n");child.emit("close",0,null);}
  });
 });
 return {child,calls};
}
async function processCase(opts={}){
 const fake=fakeChild(opts),signals=[];
 const promise=runner.run({tool:"/synthetic/psql",env:{},identitySql:sql.IDENTITY_SQL,
  acceptIdentity:v=>native.verifyIdentity(v,{database:"synthetic_db",user:"synthetic_user"},"127.0.0.1",BINDING),
  querySql:()=> "SYNTHETIC_CATALOG_SQL",deadlineMs:opts.stall?5:500,killGraceMs:1,
  spawnChild:()=>fake.child,groupAbsent:()=>opts.groupVerified!==false,
  signalGroup:(pid,s)=>{signals.push({pid,s});queueMicrotask(()=>fake.child.emit("close",null,"SIGTERM"));}});
 return {fake,signals,promise};
}
test("one synthetic child sends metadata SQL only after identity validation and exits",async()=>{
 const c=await processCase(),r=await c.promise;
 assert.equal(r.catalog.phase,"catalog");assert.equal(c.fake.calls.length,2);
 assert.equal(c.signals.length,0);
});
test("identity mismatch or malformed output never sends the catalog query or raw error",async()=>{
 for(const options of [{badIdentity:true},{badJson:true}]){
  const c=await processCase(options);
  await assert.rejects(c.promise,e=>e.code.startsWith("SCOPED_")&&!e.message.includes("PRIVATE"));
  assert.equal(c.fake.calls.length,1);assert(c.signals.length>0);
 }
});
test("a stalled synthetic client is terminated within its deadline without retry",async()=>{
 const c=await processCase({stall:true});
 await assert.rejects(c.promise,e=>e.code==="SCOPED_QUERY_DEADLINE");
 assert.equal(c.fake.calls.length,1);assert.equal(c.signals[0].s,"SIGTERM");
});
test("close without verified process-group exit cannot produce success",async()=>{
 const c=await processCase({groupVerified:false});
 await assert.rejects(c.promise,e=>e.code==="SCOPED_QUERY_CHILD_EXIT_UNVERIFIED");
 assert(c.signals.some(s=>s.s==="SIGKILL"));
 assert.equal(c.fake.calls.length,2);
});
function nativeFixture(){
 const cfg=Buffer.from("DATABASE_URL=postgresql://synthetic_user:SYNTHETIC_ONLY@127.0.0.1:5432/synthetic_db\n");
 const home="/synthetic",configFile=home+"/runtime/.env.offline",bin="/opt/homebrew/Cellar/postgresql@15/15.18/bin/psql";
 const stat=(dir,privateFile=false)=>({dev:1,ino:privateFile?2:dir?3:4,uid:dir?0:501,
  mode:dir?0o40755:privateFile?0o100600:0o100755,size:privateFile?cfg.length:10,nlink:1,mtimeMs:1,ctimeMs:1,
  isDirectory:()=>dir,isFile:()=>!dir,isSymbolicLink:()=>false});
 let opens=0,queries=0,reads=0;
 const io={realpathSync:p=>p.startsWith("/opt/")?bin:home,lstatSync:p=>{
  if(p==="/nonexistent")throw Object.assign(Error("synthetic absence"),{code:"ENOENT"});
  const s=stat(p!==configFile&&p!==bin,p===configFile);
  if(p.startsWith(home))s.uid=501;return s;
 },openSync:()=>{opens++;return 12;},readFileSync:()=>Buffer.from(cfg),fstatSync:()=>stat(false,true),closeSync:()=>{}};
 const deps={platform:"darwin",arch:"arm64",node:22,uid:501,home,macUser:"synthetic_user",fs:io,
 execute:(tool,args)=>({status:0,stdout:tool==="/bin/ls"?"-rw------- 1 synthetic synthetic 10 Jan 1 fixture\n":
   tool==="/usr/bin/file"?"Mach-O 64-bit executable arm64\n":"psql (PostgreSQL) 15.18\n"}),
 readArchive:opts=>{reads++;opts.schemaPolicy?.(SCHEMA);return {reportedArtifactHashesMatch:true};},
 runSession:async opts=>{
  queries++;assert.equal(opts.env.PGPASSWORD,"SYNTHETIC_ONLY");
  assert.equal(opts.env.PGPASSFILE,"/nonexistent/gp-catalog-disabled");
  assert(!Object.keys(opts.env).includes("ADMIN_KEY"));
  const v=identity();opts.acceptIdentity(v);assert(opts.querySql(v).includes("ROLLBACK;"));
  return {identity:v,catalog:result(mapping.build(SCHEMA))};
 }};
 const options={authorizeCatalogSession:true,binding:BINDING,runtimeRelativePath:"runtime",
 configRelativePath:"runtime/.env.offline",approvedAddress:"127.0.0.1"};
 return {deps,options,counts:()=>({opens,queries,reads})};
}
test("missing execution approval refuses before any private read or connection",async()=>{
 const f=nativeFixture(),r=await native.collect({...f.options,authorizeCatalogSession:false},f.deps);
 assert.equal(r.reason,"SCOPED_CATALOG_EXECUTION_NOT_AUTHORIZED");
 assert.deepEqual(f.counts(),{opens:0,queries:0,reads:0});
});
test("missing exact file binding refuses without inventing a filename",async()=>{
 const f=nativeFixture(),r=await native.collect({...f.options,configRelativePath:undefined},f.deps);
 assert.equal(r.databaseConnectionAttempted,false);
 assert.deepEqual(f.counts(),{opens:0,queries:0,reads:0});
});
test("synthetic native integration rechecks files and returns only sanitized metadata",async()=>{
 const f=nativeFixture(),r=await native.collect(f.options,f.deps);
 assert.equal(r.status,"SCOPED_CATALOG_METADATA_OBSERVED");
 assert.equal(r.databaseConnections,1);assert.equal(r.localFilesWritten,false);
 assert.equal(r.restoreApproval,"NOT_GRANTED");assert.equal(r.acceptedRecovery,"NOT_VERIFIED");
 assert.deepEqual(f.counts(),{opens:2,queries:1,reads:2});
 for(const value of ["SYNTHETIC_ONLY","synthetic_user","synthetic_db","private_fn","23456"])
  assert(!JSON.stringify(r).includes(value),value);
});
test("a changed config after a synthetic query prevents final success",async()=>{
 const f=nativeFixture(),original=f.deps.fs.readFileSync;let reads=0;
 f.deps.fs.readFileSync=()=>{
  const bytes=original();if(++reads>1)bytes[0]=88;return bytes;
 };
 const r=await native.collect(f.options,f.deps);
 assert.equal(r.status,"STOPPED");assert.equal(r.reason,"SCOPED_CONFIG_CHANGED");
 assert.equal(r.databaseConnectionAttempted,true);assert.equal(r.restoreExecuted,false);
 assert(!JSON.stringify(r).includes("SYNTHETIC_ONLY"));
});
test("a present libpq isolation path refuses before a database attempt",async()=>{
 const f=nativeFixture(),original=f.deps.fs.lstatSync;
 f.deps.fs.lstatSync=p=>p==="/nonexistent"?{}:original(p);
 const r=await native.collect(f.options,f.deps);
 assert.equal(r.reason,"SCOPED_CLIENT_ISOLATION_PATH_UNVERIFIED");
 assert.equal(r.databaseConnectionAttempted,false);assert.equal(f.counts().queries,0);
});
test("prepared command compiles and cannot connect, even if accidentally run",()=>{
 const b=renderer.build({binding:BINDING,sourceRelativePath:"approved/source",runtimeRelativePath:"runtime"});
 assert.equal(b.armed,false);
 assert.equal(spawnSync(process.execPath,["--check"],{input:b.script,encoding:"utf8"}).status,0);
 assert.equal(spawnSync("/bin/bash",["-n"],{input:b.command,encoding:"utf8"}).status,0);
 const r=spawnSync(process.execPath,["-"],{input:b.script,encoding:"utf8",timeout:5000});
 assert.equal(r.status,0,r.stderr);const out=JSON.parse(r.stdout);
 assert.equal(out.status,"PREPARATION_ONLY_NOT_ARMED");assert.equal(out.databaseConnections,0);
 assert.equal(out.protectedConfigRead,false);
 assert.throws(()=>renderer.build({binding:BINDING,sourceRelativePath:"approved/source",
  runtimeRelativePath:"runtime",authorizeCatalogSession:true}),e=>e.code==="SCOPED_EXACT_PRIVATE_FILE_PATH_REQUIRED");
});
test("all prepared helper modules import without output, preflight or subprocess effects",()=>{
 const files=renderer.FILES.map(n=>"./scripts/offline/"+n);
 const script=`const cp=require("node:child_process");let calls=0;
 cp.spawn=cp.spawnSync=()=>{calls++;throw Error("Unexpected child");};
 for(const n of ${JSON.stringify(files)})require(n);
 setImmediate(()=>{if(calls)process.exitCode=1;else process.stdout.write("IMPORTS_ARE_PURE");});`;
 const r=spawnSync(process.execPath,["-e",script],{encoding:"utf8",timeout:5000});
 assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,"");
 assert.equal(r.stdout,"IMPORTS_ARE_PURE");
 assert(!renderer.FILES.includes("mac-hub-local-db-preflight.cjs"));
});
test("pure private target parsing rejects overrides, remote hosts, options and guessed ports",()=>{
 for(const text of ["PGHOST=remote\nDATABASE_URL=postgresql://synthetic@127.0.0.1:5432/synthetic_db",
 "DATABASE_URL=postgresql://synthetic@remote:5432/synthetic_db",
 "DATABASE_URL=postgresql://synthetic@127.0.0.1/synthetic_db",
 "DATABASE_URL=postgresql://synthetic@127.0.0.1:5432/synthetic_db?options=unsafe",
 "DATABASE_URL=$(unsafe)\n"]){
  assert.throws(()=>targetParser.parse(text,"synthetic"),e=>e.code==="SCOPED_CONFIG_LITERAL_REVIEW_REQUIRED");
 }
 const r=targetParser.parse("DATABASE_URL='postgresql://synthetic@127.0.0.1:5432/synthetic_db'","synthetic");
 assert.equal(r.port,5432);assert.equal(r.password,"");
});
