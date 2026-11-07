"use strict";
// Linux-only disposable cluster. No existing database URLs, ports or accounts.
const {test,before,after}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn,spawnSync}=require("node:child_process");
const sql=require("./mac-hub-scoped-catalog-sql.cjs"),mapping=require("./mac-hub-scoped-catalog-binding.cjs");
const summary=require("./mac-hub-scoped-catalog-summary.cjs"),runner=require("./mac-hub-scoped-catalog-process.cjs");
const BIN=path.resolve(__dirname,"../../generated-artifacts/catalog-qualification/runtime/bin");
const SCHEMA=`
CREATE EXTENSION pg_trgm;
CREATE TYPE public.fixture_enum AS ENUM ('SYNTHETIC_LITERAL');
CREATE FUNCTION public.fixture_fn() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW; END;$$;
CREATE TABLE public.fixture_parent(id integer PRIMARY KEY);
CREATE TABLE public.fixture_table(a text DEFAULT substr('SYNTHETIC_LITERAL',1,1),
 b integer GENERATED ALWAYS AS (1+1) STORED, CONSTRAINT fixture_check CHECK(b>0));
CREATE SEQUENCE public.fixture_sequence;
CREATE INDEX fixture_index ON public.fixture_table USING gin(a gin_trgm_ops);
ALTER TABLE public.fixture_table ADD CONSTRAINT fixture_fk FOREIGN KEY(b) REFERENCES public.fixture_parent(id);
CREATE TRIGGER fixture_trigger BEFORE UPDATE ON public.fixture_table FOR EACH ROW EXECUTE FUNCTION public.fixture_fn();
`;
let root,data,socket,env,started=false;
function execute(tool,args,input){
  const r=spawnSync(path.join(BIN,tool),args,{env,input,encoding:"utf8",timeout:15000,maxBuffer:1024*1024});
  assert.equal(r.error,undefined);
  assert.equal(r.status,0,`${tool}: ${r.stderr?.slice(0,1500)}`);
  return r.stdout;
}
function setupQuery(text,user="gp_fixture"){
  const r=spawnSync(path.join(BIN,"psql"),["-X","-w","-qAt","-v","ON_ERROR_STOP=1","-U",user],{
    env:{...env,PGHOST:socket,PGPORT:"16433",PGDATABASE:"postgres",
      PGPASSFILE:path.join(root,"disabled-passfile"),PGSERVICEFILE:path.join(root,"disabled-servicefile")},
    input:text,encoding:"utf8",timeout:15000,maxBuffer:1024*1024});
  assert.equal(r.status,0,r.stderr?.slice(0,1500));return r.stdout.trim();
}
before(()=>{
  assert.equal(process.platform,"linux","sandbox fixture only, never the Mac");
  assert(process.getuid()>0,"fixture must not run as root");
  for(const tool of ["postgres","initdb","pg_ctl","psql"])
    assert(fs.existsSync(path.join(BIN,tool)),"Build isolated exact-version fixture first");
  root=fs.mkdtempSync(path.join(os.tmpdir(),"gp-catalog-15-"));
  data=path.join(root,"data");socket=path.join(root,"socket");fs.mkdirSync(socket,{mode:0o700});
  env={HOME:root,PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C"};
  for(const tool of ["postgres","psql"])
    assert.match(execute(tool,["--version"]),/\(PostgreSQL\) 15\.18(?:\s|$)/);
  execute("initdb",["-D",data,"-U","gp_fixture","--auth-local=trust","--auth-host=reject",
    "--no-locale","--encoding=UTF8"]);
  execute("pg_ctl",["-D",data,"-l",path.join(root,"server.log"),"-w","-t","10","-o",
    `-F -c listen_addresses='' -c unix_socket_directories='${socket}' -p 16433 -c shared_buffers=16MB -c max_connections=10`,
    "start"]);
  started=true;
  assert.equal(setupQuery("SHOW listen_addresses"),"","TCP disabled");
  assert.equal(setupQuery("SHOW server_version_num"),"150018");
  setupQuery(SCHEMA);
});
after(()=>{
  if(started)execute("pg_ctl",["-D",data,"-m","fast","-w","-t","10","stop"]);
  if(root)fs.rmSync(root,{recursive:true,force:true});
});
async function review(bound,options={}){
  let spawns=0,fixtureOut="",fixtureErr="",r;
  try{r=await runner.run({tool:path.join(BIN,"psql"),env:{...env,PGHOST:socket,PGPORT:"16433",
    PGDATABASE:"postgres",PGUSER:options.user||"gp_fixture",PGPASSFILE:path.join(root,"disabled-passfile"),
    PGSERVICEFILE:path.join(root,"disabled-servicefile"),PGCONNECT_TIMEOUT:"5",
    PGOPTIONS:"-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000"},
    identitySql:sql.IDENTITY_SQL,acceptIdentity:v=>{
      assert.equal(v.version,"150018");assert.equal(v.readOnly,"on");
      assert.equal(v.isolation,"repeatable read");assert.equal(v.database,"postgres");
      assert.equal(v.user,options.user||"gp_fixture");assert.equal(v.currentUser,v.user);
      assert.equal(v.address,null,"fixture uses its private Unix socket, not a Mac endpoint");
    },querySql:v=>options.query||sql.bind(bound.targets,v.originalSchemas),
    spawnChild:(...args)=>{
      spawns++;const child=spawn(...args);
      child.stdout.on("data",b=>{if(fixtureOut.length<1800)fixtureOut+=b.toString().slice(0,1800-fixtureOut.length);});
      child.stderr.on("data",b=>{if(fixtureErr.length<1200)fixtureErr+=b.toString().slice(0,1200-fixtureErr.length);});
      return child;
    }});}catch(e){
    assert.equal(spawns,1,"no retry or privileged second session");
    // These diagnostics contain only this owned synthetic fixture, never Mac
    // data. The maintained runner still withholds raw output on every failure.
    e.syntheticFixtureStdout=fixtureOut;e.syntheticFixtureStderr=fixtureErr;throw e;
  }
  assert.equal(spawns,1);
  return r;
}
test("exact SQL runs on PostgreSQL 15.18 and matches synthetic routine/trigger metadata",async()=>{
  const originalPath=setupQuery("SHOW search_path");
  const bound=mapping.build(SCHEMA),r=await review(bound),report=summary.summarize(r.catalog,bound);
  assert(report.mappingCounts.every(x=>x.missing===0&&x.ambiguous===0));
  assert.equal(report.triggerFlags.length,1);
  assert.equal(report.triggerFlags[0].targetMatchesArchiveRoutine,true);
  assert(report.publicExtensions.some(x=>x.publicSpelling==="pg_trgm"));
  assert.equal(report.semanticApproval,"NOT_ESTABLISHED");
  assert.equal(report.acceptedRecovery,"NOT_VERIFIED");
  for(const privateText of ["fixture_fn","fixture_table","SYNTHETIC_LITERAL"])
    assert(!JSON.stringify(report).includes(privateText));
  assert.equal(setupQuery("SHOW search_path"),originalPath,"only transaction-local search path changed");
});
test("missing fixture objects stay unbound rather than widening the query",async()=>{
  const bound=mapping.build("CREATE TABLE public.fixture_absent(a integer);");
  const r=await review(bound),report=summary.summarize(r.catalog,bound);
  assert.equal(report.mappingCounts[0].missing,1);assert.equal(report.unboundTargetSample.length,1);
});
test("read-only fixture transaction refuses an attempted record write and rolls back",async()=>{
  const bound=mapping.build(SCHEMA);
  await assert.rejects(review(bound,{query:"INSERT INTO public.fixture_parent VALUES (42); ROLLBACK;\n"}),
    e=>e.code==="SCOPED_QUERY_FAILED_NO_RAW_OUTPUT");
  assert.equal(setupQuery("SELECT count(*) FROM public.fixture_parent"),"0");
});
test("missing metadata permission stops without a second identity or privileged fallback",async()=>{
  setupQuery("CREATE ROLE gp_catalog_denied LOGIN; REVOKE SELECT ON pg_catalog.pg_proc FROM PUBLIC;");
  try{
    await assert.rejects(review(mapping.build(SCHEMA),{user:"gp_catalog_denied"}),
      e=>/^SCOPED_QUERY_/.test(e.code)&&!e.message.includes("gp_catalog_denied"));
  }finally{setupQuery("GRANT SELECT ON pg_catalog.pg_proc TO PUBLIC;");}
});
test("real overload sentinel refuses more than 256 candidates without silent truncation",async()=>{
  const definitions=Array.from({length:257},(_,i)=>{
    const count=i%99+1,type=["int2","int4","int8"][Math.floor(i/99)];
    return `CREATE FUNCTION fixture_overloads.substr(${Array(count).fill("pg_catalog."+type).join(",")})
      RETURNS pg_catalog.int4 LANGUAGE sql AS 'SELECT 1';`;
  }).join("\n");
  setupQuery("CREATE SCHEMA fixture_overloads;"+definitions);
  try{
    const bound=mapping.build(SCHEMA),r=await review(bound);
    await assert.rejects(Promise.resolve().then(()=>summary.summarize(r.catalog,bound)),
      e=>e.code==="SCOPED_CATALOG_CANDIDATE_LIMIT");
  }finally{setupQuery("DROP SCHEMA fixture_overloads CASCADE;");}
});
test("real schema sentinel refuses more than 64 relevant namespaces",async()=>{
  const names=Array.from({length:65},(_,i)=>"fixture_ns_"+i);
  setupQuery(names.map(n=>`CREATE SCHEMA ${n};
    CREATE FUNCTION ${n}.now() RETURNS pg_catalog.int4 LANGUAGE sql AS 'SELECT 1';`).join("\n"));
  try{
    const bound=mapping.build(SCHEMA),r=await review(bound);
    assert.equal(r.catalog.limits.schemas,65);
    assert.throws(()=>summary.summarize(r.catalog,bound),e=>e.code==="SCOPED_CATALOG_RESULT_UNRECOGNIZED");
  }finally{setupQuery(names.map(n=>`DROP SCHEMA ${n} CASCADE;`).join("\n"));}
});
test("real membership recursion refuses more than 256 relevant roles",async()=>{
  const names=Array.from({length:257},(_,i)=>"fixture_role_"+i);
  setupQuery(names.map(n=>`CREATE ROLE ${n};`).join("\n")+`GRANT ${names.join(",")} TO gp_fixture;`);
  try{
    const bound=mapping.build(SCHEMA),r=await review(bound);
    assert.equal(r.catalog.limits.roles,257);
    assert.throws(()=>summary.summarize(r.catalog,bound),e=>e.code==="SCOPED_CATALOG_RESULT_UNRECOGNIZED");
  }finally{setupQuery("DROP ROLE "+names.join(",")+";");}
});
