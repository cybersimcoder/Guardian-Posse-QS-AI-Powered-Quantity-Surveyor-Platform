const vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),constants=require('node:fs').constants;
const test=require('node:test'),fs=require('node:fs');
const script=fs.readFileSync(require.resolve('./mac-hub-executable-catalog-native.cjs'),'utf8');new vm.Script(script);
const root='/synthetic/GuardianPosseHub',config=root+'/.env.offline',tool='/opt/homebrew/Cellar/postgresql@15/15.18_1/bin/psql';
const original=Buffer.from('DATABASE_URL=postgresql://synthetic_user:synthetic_password@127.0.0.1:5432/synthetic_db\n');
async function run(change={}){
 let bytes=Buffer.from(original),logs=[],calls=[];
 const st=file=>({uid:1001,mode:file===root?0o700:0o600,nlink:1,size:bytes.length,dev:1,ino:2,mtimeMs:1,ctimeMs:1,isDirectory:()=>file===root,isFile:()=>file!==root,isSymbolicLink:()=>false});
 const fs={constants,lstatSync:file=>file===tool?{...st(file),mode:0o755}:st(file),realpathSync:file=>file==='/opt/homebrew/opt/postgresql@15/bin/psql'?tool:file,openSync:(file,flags)=>{assert.equal(file,config);assert.ok(flags&constants.O_NOFOLLOW);return 7;},fstatSync:()=>st(config),readFileSync:fd=>{assert.equal(fd,7);return Buffer.from(bytes);},closeSync:()=>{}};
 function hasher(algorithm){let input='';const h={update:s=>{input+=s;return h;},digest:format=>{
  if(input==='pg-system-identifier:1111111111111111111')return '4103cce99f7c7d16a45a3127dcf6c15b659c2df716820c7f138275dfe615890c';
  if(input==='pg-database:1111111111111111111:23456:synthetic_db')return '485c2077f9ff3fc26ac3e1dfbb37814eaa2d18d94fe4b7e4b0b741676fad13c8';
  return crypto.createHash(algorithm).update(input).digest(format);
 }};return h;}
 const spawnSync=(file,args,options)=>{
  assert.equal(file,tool);calls.push(args);
  if(args[0]==='--version')return{status:0,stdout:'psql (PostgreSQL) '+(change.badClient?'16.14':'15.18')+'\n'};
  assert.equal(options.env.PGHOSTADDR,'127.0.0.1');assert.equal(options.env.PGPORT,'5432');assert.equal(options.env.PGPASSWORD,'synthetic_password');
  assert.ok(!options.env.PGOPTIONS.includes('search_path'));assert.ok(options.env.PGOPTIONS.includes('default_transaction_read_only=on'));assert.ok(args.includes('-X'));assert.ok(args.includes('-w'));
  assert.ok(options.input.startsWith('BEGIN READ ONLY;'));assert.ok(options.input.endsWith('ROLLBACK;'));assert.ok(options.input.includes('SET LOCAL search_path=pg_catalog;'));assert.ok(options.input.includes('pg_catalog.pg_depend'));assert.ok(options.input.includes('pg_available_extension_versions'));assert.ok(!options.input.includes('pg_get_expr'));
  assert.ok(!/\b(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|COPY|PREPARE|EXECUTE)\b/.test(options.input));
  if(change.queryError)return{status:1,stderr:'sensitive-private-error'};
  const v={database:'synthetic_db',user:'synthetic_user',readOnly:'on',address:'127.0.0.1',port:5432,version:change.badServer?'160014':'150018',cluster:change.wrongCluster?'2222222222222222222':'1111111111111111111',oid:'23456',schemas:['pg_catalog','public'],tempSchemaOid:0,resolvedNowOid:1299};
  const m={bound:!change.badBinding,review:{"extensions":[{"name":"plpgsql","version":"1.0","available":true},{"name":"vector","version":"0.8.1","available":true},{"name":"sensitive_extension","version":"sensitive_version","available":false}],"types":[{"kind":"ENUM","count":5}],"expressions":[{"kind":"DEFAULT","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0},{"kind":"GENERATED_COLUMN","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0},{"kind":"INDEX_EXPRESSION_OR_PREDICATE","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0},{"kind":"CHECK_CONSTRAINT","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0},{"kind":"TRIGGER_WHEN","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0},{"kind":"VIEW_OR_RULE","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0},{"kind":"ROW_SECURITY_POLICY","objects":0,"routineEdges":0,"nonCatalogRoutineEdges":0,"operatorEdges":0,"nonCatalogOperatorEdges":0}],"customRoutines":2,"definerRoutines":0,"configuredRoutines":0,"nonPlpgsqlRoutines":0,"eventTriggers":0,"foreignServers":0,"untrustedProceduralLanguages":0}};
  if(change.stringOid)m.review.customRoutines="2";
  if(change.configChanged)bytes=Buffer.from(original.toString().replace('synthetic_password','changed_password'));
  return {status:0,stdout:JSON.stringify(v)+'\n'+JSON.stringify(m)+'\n'};
 };
 const sandbox={require:n=>{if(n==='node:fs')return fs;if(n==='node:os')return{homedir:()=>'/synthetic',userInfo:()=>({username:'synthetic_user'})};if(n==='node:path')return path;if(n==='node:crypto')return{createHash:hasher};if(n==='node:dns/promises')return{lookup:async()=>({address:'127.0.0.1'})};if(n==='node:child_process')return{spawnSync};throw Error('Unexpected module');},process:{platform:'darwin',getuid:()=>1001,exitCode:0},Buffer,URL,console:{log:x=>logs.push(x)}};
 await vm.runInNewContext(script,sandbox,{timeout:2500});assert.equal(logs.length,1);assert.ok(!/synthetic_password|synthetic_db|synthetic_user|sensitive_extension|sensitive_schema|sensitive-private-error/.test(logs[0]));const result=JSON.parse(logs[0]);assert.equal(result.restoreAuthorized,false);
 const stopped=change.badClient||change.badServer||change.wrongCluster||change.badBinding||change.stringOid||change.configChanged||change.queryError;
 if(stopped){assert.equal(result.status,'READ_ONLY_EXECUTABLE_CATALOG_STOPPED');assert.equal(sandbox.process.exitCode,1);}else{assert.equal(result.status,'BOUND_EXECUTABLE_CATALOG_METADATA_OBSERVED');assert.equal(result.unknownExtensionCount,1);assert.equal(result.publicExtensions.length,2);assert.equal(result.expressionsDeparsed,false);assert.equal(result.executableSchemaReview,'INCOMPLETE_METADATA_ONLY');assert.equal(result.applicationRecordsRead,false);assert.equal(result.persistentSettingsChanged,false);}
}
test('native command refuses identity/version/config/count changes and redacts output',async()=>{for(const change of [{},{badClient:true},{badServer:true},{wrongCluster:true},{badBinding:true},{stringOid:true},{configChanged:true},{queryError:true}])await run(change);});
test('delivered native source preserves the maintained SQL and summarizer byte-for-byte',()=>{
 const {SQL_SELECT,summarize}=require('./mac-hub-executable-catalog-metadata.cjs');
 const match=/const sql = \[([\s\S]+?)\n  \]\.join\("\\n"\);/.exec(script);
 assert.ok(match);
 const sql=JSON.parse('['+match[1].replace(/,\s*$/,'')+']').join('\n');
 assert.ok(sql.includes(SQL_SELECT));assert.ok(script.includes(summarize.toString()));
});
test('download launcher pins the exact tested native bytes',()=>{
 const launcher=fs.readFileSync(require.resolve('./mac-hub-executable-catalog-launcher.sh'),'utf8');
 const digest=crypto.createHash('sha256').update(script).digest('hex');
 assert.ok(launcher.includes(digest));
});
test('download launcher rejects changed, unsafe or unstable files before evaluating code',()=>{
 const launcher=fs.readFileSync(require.resolve('./mac-hub-executable-catalog-launcher.sh'),'utf8');
 const source=launcher.slice(launcher.indexOf('\n')+1,launcher.lastIndexOf('GP_VERIFIED_CATALOG_FILE'));
 for(const change of [{},{corrupt:true},{permissions:true},{hardlink:true},{symlink:true},{changed:true},{truncated:true},{wrongOwner:true}]){
  const bytes=Buffer.from(script);if(change.corrupt)bytes[0]^=1;
  let executed=false,logs=[],stats=0;
  const stat=()=>({uid:change.wrongOwner?1002:1001,nlink:change.hardlink?2:1,mode:change.permissions?0o666:0o644,
   size:bytes.length,dev:1,ino:2,mtimeMs:change.changed&&stats++>0?2:1,ctimeMs:1,isFile:()=>true});
  const io={constants,openSync:(file,flags)=>{assert.ok(file.endsWith('/Downloads/mac-hub-executable-catalog-native.cjs'));assert.ok(flags&constants.O_NOFOLLOW);if(change.symlink)throw Error('sensitive-file');return 9;},
   fstatSync:stat,lstatSync:stat,closeSync:()=>{},readSync:(fd,b,offset,length,position)=>{if(change.truncated)return 0;bytes.copy(b,offset,position,position+length);return length;}};
  const sandbox={require:n=>{if(n==='node:fs')return io;if(n==='node:os')return{homedir:()=>'/synthetic'};if(n==='node:path')return path;if(n==='node:crypto')return crypto;throw Error('Unexpected module');},
   process:{platform:'darwin',getuid:()=>1001,exitCode:0},Buffer,console:{log:x=>logs.push(x)},
   Function:function(name,text){assert.equal(name,'require');assert.equal(text,script);return()=>{executed=true;};}};
  vm.runInNewContext(source,sandbox,{timeout:2500});
  if(Object.keys(change).length){assert.equal(executed,false);assert.equal(JSON.parse(logs[0]).status,'DIAGNOSTIC_FILE_CHECK_STOPPED');}
  else{assert.equal(executed,true);assert.equal(logs.length,0);}
 }
});
