"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const native=require("./mac-hub-scoped-catalog-native.cjs");
const archive=require("./mac-hub-archive-review.cjs");
const sql=require("./mac-hub-scoped-catalog-sql.cjs");
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FILES=["mac-hub-scoped-catalog-target.cjs","mac-hub-archive-consolidated-review.cjs",
  "mac-hub-scoped-catalog-binding.cjs","mac-hub-scoped-catalog-sql.cjs","mac-hub-scoped-catalog-summary.cjs",
  "mac-hub-scoped-catalog-process.cjs","mac-hub-scoped-catalog-native.cjs"];
const MARKER="GP_SCOPED_CATALOG_PREPARED";
function build(options){
  archive.validateBinding(options.binding);
  native.relative(options.sourceRelativePath);native.relative(options.runtimeRelativePath);
  if(options.authorizeCatalogSession===true){
    native.relative(options.configRelativePath);
    if(!options.configRelativePath.includes("/")||!["127.0.0.1","::1"].includes(options.approvedAddress))
      throw Object.assign(Error("Exact execution binding missing"),{code:"SCOPED_EXECUTION_BINDING_INCOMPLETE"});
  }
  const sources=Object.fromEntries(FILES.map(n=>["./"+n,fs.readFileSync(path.join(__dirname,n),"utf8")]));
  const hashes=Object.fromEntries(Object.entries(sources).map(([n,s])=>[n,hash(s)]));
  const staged=Object.fromEntries(["mac-hub-archive-review.cjs","mac-hub-archive-routine-policy.cjs"]
    .map(n=>[n,hash(fs.readFileSync(path.join(__dirname,n)))]));
  const settings={binding:options.binding,runtimeRelativePath:options.runtimeRelativePath,
    ...(options.configRelativePath?{configRelativePath:options.configRelativePath}:{}),
    ...(options.approvedAddress?{approvedAddress:options.approvedAddress}:{}),
    authorizeCatalogSession:options.authorizeCatalogSession===true};
  const script=`"use strict";
(async()=>{
const options=${JSON.stringify(settings)};
if(options.authorizeCatalogSession!==true){
 console.log(JSON.stringify({status:"PREPARATION_ONLY_NOT_ARMED",databaseConnections:0,
 protectedConfigRead:false,sqlExecuted:false,localFilesWritten:false,restoreApproval:"NOT_GRANTED",acceptedRecovery:"NOT_VERIFIED"}));
 return;
}
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const root=fs.realpathSync(process.argv[2]),cache={};
for(const [n,expected]of Object.entries(${JSON.stringify(staged)})){
 const p=path.join(root,"scripts/offline",n);
 if(createHash("sha256").update(fs.readFileSync(p)).digest("hex")!==expected)throw Error("STAGED_HELPER_BYTES_CHANGED");
 cache["./"+n]={exports:require(p)};
}
const sources=${JSON.stringify(sources)},hashes=${JSON.stringify(hashes)};
const allowed=new Set(["node:fs","node:os","node:path","node:crypto","node:child_process","node:dns/promises","node:string_decoder"]);
function load(n){
 if(allowed.has(n))return require(n);
 if(cache[n])return cache[n].exports;
 if(typeof sources[n]!=="string"||createHash("sha256").update(sources[n]).digest("hex")!==hashes[n])throw Error("BUNDLED_HELPER_BYTES_CHANGED");
 const m={exports:{}};cache[n]=m;
 new Function("require","module","exports",sources[n])(load,m,m.exports);
 return m.exports;
}
const report=await load("./mac-hub-scoped-catalog-native.cjs").collect(options);
console.log(JSON.stringify(report));
if(report.status==="STOPPED")process.exitCode=1;
})().catch(()=>{console.error(JSON.stringify({status:"STOPPED",reason:"SCOPED_BOOTSTRAP_UNAVAILABLE",
 rawErrorsAndPrivateValuesReturned:false,restoreApproval:"NOT_GRANTED",acceptedRecovery:"NOT_VERIFIED"}));process.exitCode=1;});
`;
  const command=`/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin:/usr/sbin:/sbin" "$(command -v node)" - "$HOME/${options.sourceRelativePath}" <<'${MARKER}'\n${script}${MARKER}\n`;
  return {script,command,commandSha256:hash(command),moduleSha256:hashes,sqlManifestSha256:sql.manifestSha256(),
    armed:settings.authorizeCatalogSession};
}
function render(options){
  const b=build(options);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — Scoped Catalog Helper Preparation</title><style>body{max-width:1100px;margin:30px auto;padding:0 22px;color:#172331;background:#f7f9fb;font:16px/1.6 system-ui,sans-serif}section{background:white;border:1px solid #ccd5df;padding:20px;margin:20px 0}.notice{padding:18px;border-left:4px solid #a56c00;background:#fff3d9}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 monospace}textarea{width:100%;height:260px;font:12px/1.5 monospace;box-sizing:border-box}h1{line-height:1.2}</style>
<h1>Scoped catalog helper — ${b.armed?"execution binding prepared":"preparation only"}</h1>
<p class="notice"><strong>${b.armed?"A separately approved single local catalog session is required before use.":"NOT ARMED. No execution approval or exact configuration-file binding is present."}</strong>
No database connection was made to prepare this page. Do not run the legacy catalog helper or alter the verified Mac stage.</p>
<section><h2>1. Operator approval checklist</h2><ol>
<li>Confirm the exact existing runtime and configuration-file paths privately. A folder name alone does not identify a configuration file. Do not paste connection strings or file contents into chat.</li>
<li>Review the complete SQL template below and the bounded catalog-review scope in the Operations Manual's archive-review work instruction.</li>
<li>Approve one local PostgreSQL 15.18 catalog session separately. The current preparation command remains disabled unless a newly approved execution binding is generated.</li>
<li>The eventual command must use existing tools, validate identities before its catalog query, and roll back/disconnect. No retries, archive SQL, records, expression deparsing, file writes, service changes or Pi actions.</li>
<li>Return only sanitized single-line JSON from an approved run. STOPPED never means permission to repair access or broaden queries.</li></ol></section>
<section><h2>2. Configuration-management evidence</h2>
<p>SQL manifest SHA-256: <code>${b.sqlManifestSha256}</code>. This hashes the public identity SQL and catalog template, not private bound SQL or credentials. Checksums are not signatures.</p>
<pre>${escape(JSON.stringify(b.moduleSha256,null,2))}</pre>
<p>Connection limits: 5-second connect and statement timeouts; 1-second lock timeout; 30-second query-process deadline. Raw output ≤1 MiB; sanitized output ≤32 KiB. Separate Linux PostgreSQL 15.18 fixture and real-process tests exist; this page is not evidence of execution on the installed Mac server. The command remains unarmed.</p></section>
<section><h2>3. Exact SQL manifest</h2>
<p>The single <code>__LOCAL_BINDING_HEX__</code> marker is replaced on the Mac with hexadecimal UTF-8 JSON containing locally extracted object metadata and original schema positions. No SQL or credentials are interpolated. The bound private SQL and its digest are not returned.</p>
<pre>${escape(sql.IDENTITY_SQL+"\n"+sql.CATALOG_TEMPLATE)}</pre></section>
<section><h2>4. Visible ${b.armed?"bound":"disabled preparation"} command</h2>
<p>${b.armed?"Review execution approval before using.":"Do not run this to perform a catalog review. With approval disabled, it only returns PREPARATION_ONLY_NOT_ARMED before reading the config or starting a connection. No copy/run button is provided."}</p>
<textarea readonly aria-label="Visible scoped catalog command" spellcheck="false">${escape(b.command)}</textarea>
<p>Command checksum: <code>${b.commandSha256}</code>.</p></section>
<section><h2>5. Remaining limits</h2><p>Names, overloads, direct edges and matching counters do not prove full call resolution, live/archive definition equality, installed extension bytes or restored execution behavior. Always retain semantic approval NOT_ESTABLISHED, restore approval NOT_GRANTED and recovery NOT_VERIFIED.</p></section></html>`;
}
module.exports={build,render,FILES,MARKER};
