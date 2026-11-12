"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const review=require("./mac-hub-archive-review.cjs");
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const NODE_MARKER="GP_CONSOLIDATED_ARCHIVE_READONLY";
function build(binding, { sourceRelativePath, targetedExpectation } = {}) {
  review.validateBinding(binding);
  if (typeof sourceRelativePath !== "string" || !/^[A-Za-z0-9_./-]+$/.test(sourceRelativePath) ||
    sourceRelativePath.startsWith("/") || sourceRelativePath.split("/").some(s => !s || s === "." || s === ".."))
    throw Object.assign(Error("Verified source stage required"),{code:"REVIEW_SOURCE_STAGE_REQUIRED"});
  const source=fs.readFileSync(path.join(__dirname,"mac-hub-archive-consolidated-review.cjs"),"utf8");
  const targeted=targetedExpectation!==undefined;
  let expected;
  if(targeted){
    expected=require("./mac-hub-archive-targeted-review.cjs").validateExpected(targetedExpectation?.counts);
    if(!/^[a-f0-9]{64}$/.test(targetedExpectation.priorAnalysisSha256||""))
      throw Object.assign(Error("Prior analysis source checksum required"),{code:"TARGETED_PRIOR_ANALYSIS_CHECKSUM_REQUIRED"});
  }
  const targetedSource=targeted?fs.readFileSync(path.join(__dirname,"mac-hub-archive-targeted-review.cjs"),"utf8"):null;
  const helperHashes=Object.fromEntries(["mac-hub-archive-review.cjs","mac-hub-archive-routine-policy.cjs"]
    .map(n=>[n,hash(fs.readFileSync(path.join(__dirname,n)))]));
  const script=`
"use strict";
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const binding=${JSON.stringify(binding)};
let phase="HOST",review;
try {
  if(process.platform!=="darwin"||process.arch!=="arm64"||process.getuid()<=0||
    Number(process.versions.node.split(".")[0])<22)throw Object.assign(Error(),{code:"NATIVE_APPLE_SILICON_NODE22_USER_REQUIRED"});
  phase="VERIFIED_REVIEW_HELPERS";
  const root=fs.realpathSync(process.argv[2]),helper=n=>path.join(root,"scripts/offline",n);
  for(const [name,expected]of Object.entries(${JSON.stringify(helperHashes)})){
    if(createHash("sha256").update(fs.readFileSync(helper(name))).digest("hex")!==expected)
      throw Object.assign(Error(),{code:"REVIEW_HELPER_BYTES_CHANGED"});
  }
  review=require(helper("mac-hub-archive-review.cjs"));
  const policy=require(helper("mac-hub-archive-routine-policy.cjs"));
  const extra={exports:{}};
  (function(require,module,exports){
${source}
  })(name=>{
    if(name==="./mac-hub-archive-review.cjs")return review;
    if(name==="./mac-hub-archive-routine-policy.cjs")return policy;
    throw Object.assign(Error(),{code:"UNEXPECTED_ANALYSIS_DEPENDENCY"});
  },extra,extra.exports);
  let analyzer=extra.exports;
  ${targeted?`const targetedModule={exports:{}};
  (function(require,module,exports){
${targetedSource}
  })(name=>{
    if(name==="./mac-hub-archive-consolidated-review.cjs")return extra.exports;
    throw Object.assign(Error(),{code:"UNEXPECTED_TARGETED_ANALYSIS_DEPENDENCY"});
  },targetedModule,targetedModule.exports);
  analyzer=targetedModule.exports;`:""}
  phase="VERIFY_AND_CLASSIFY_EXACT_RETAINED_FILES";
  const references=[{label:"log_agg_compliance_archive_worm",bodyDigest:"57b4cb782200a9a1450eba8da806ba57c4842f308cb4ce7b5873e60fe9d68dc5"}];
  const result=review.collect({binding,references,schemaPolicy:${targeted?
    `text=>analyzer.analyze(text,{expectedInventory:${JSON.stringify(expected)}})`:"analyzer.analyze"}});
  const consolidated=result.routineAndTriggerPolicy;
  const queue=consolidated.reviewQueue;
  const compact=${targeted?"consolidated":`{...consolidated,reviewQueue:{siteCount:queue.siteCount,siteCountsByArea:queue.siteCountsByArea,
    sampleLimit:6,sample:queue.sample.slice(0,6),omittedSiteCount:Math.max(0,queue.siteCount-6)}}`};
  console.log(JSON.stringify({status:"${targeted?"TARGETED_ARCHIVE_REVIEW_OBSERVED":"CONSOLIDATED_ARCHIVE_REVIEW_INVENTORY_OBSERVED"}",
    reportedArtifactHashesMatch:result.reportedArtifactHashesMatch,helperBytesVerified:true,
    bundledAnalysisSha256:${JSON.stringify(hash(targetedSource||source))},
    ${targeted?`bundledConsolidatedAnalysisSha256:${JSON.stringify(hash(source))},
    priorObservedAnalysisSha256:${JSON.stringify(targetedExpectation.priorAnalysisSha256)},`:""}targetDirectory:binding.directory,
    clusterFingerprint:binding.clusterFingerprint,databaseFingerprint:binding.databaseFingerprint,
    targetBindingScope:result.targetBindingScope,archiveEntries:result.toc.entries,
    publicReferenceScope:"PREVIOUSLY_MATCHED_PUBLIC_GUARD_NOT_A_NEW_FULL_REFERENCE_SCAN",
    archiveDescriptorCounts:result.toc.descriptorCounts,unsupportedTocLines:result.toc.unsupportedLines,
    ${targeted?"targetedReview":"consolidated"}:compact,databaseAccess:result.databaseAccess,sqlExecuted:result.sqlExecuted,
    localFilesWritten:result.localFilesWritten,restoreApproval:result.restoreApproval,
    restoreExecuted:result.restoreExecuted,acceptedRecovery:result.acceptedRecovery},null,${targeted?0:2}));
} catch(e) {
  const result=review?review.failure(e):{status:"STOPPED",databaseAccess:"NONE",sqlExecuted:false,
    localFilesWritten:false,restoreExecuted:false,acceptedRecovery:"NOT_VERIFIED"};
  console.error(JSON.stringify({...result,phase,
    reason:/^[A-Z][A-Z0-9_]{0,79}$/.test(e.code||"")?e.code:"CONSOLIDATED_REVIEW_UNAVAILABLE"},null,2));
  process.exitCode=1;
}
`;
  const command=`if /bin/bash <<'GP_CONSOLIDATED_REVIEW_SHELL'
set -euo pipefail
source_root="$HOME/${sourceRelativePath}"
node_bin="$(command -v node)"
[[ "$node_bin" = /* && -x "$node_bin" ]] || exit 1
/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin:/usr/sbin:/sbin" "$node_bin" - "$source_root" <<'${NODE_MARKER}'
${script}${NODE_MARKER}
GP_CONSOLIDATED_REVIEW_SHELL
then
  :
else
  /usr/bin/printf 'Read-only review stopped. Preserve all files and return the sanitized result.\\n'
fi
`;
  return {command,script,sha256:hash(command),analysisSha256:hash(targetedSource||source),
    consolidatedAnalysisSha256:hash(source),targeted};
}
function render(binding, options) {
  const b=build(binding, options);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — ${b.targeted?"targeted":"consolidated"} read-only archive review</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 22px;color:#172331;background:#f7f9fb}section{background:white;border:1px solid #ccd5df;border-radius:10px;padding:22px;margin:20px 0}code{overflow-wrap:anywhere}textarea{width:100%;box-sizing:border-box;height:380px;font:12px/1.5 monospace;padding:12px}button{font:inherit;padding:12px 18px;border:0;border-radius:6px;color:white;background:#174b7e}.warning{border-left:4px solid #a56c00;background:#fff3d9;padding:14px}h1{line-height:1.2}</style>
<h1>${b.targeted?"Targeted":"Consolidated"} read-only archive review</h1>
<p>Target: <code>$HOME/GuardianPosseHub-recovery/${escape(binding.directory)}</code></p>
<p class="warning"><strong>Inventory only—not restoration approval.</strong> Nothing in this handoff authorizes database creation, SQL execution, migration, service stops, source activation or Pi changes.</p>
<section><h2>1. Scope and retained evidence</h2>
${b.targeted?"<p><strong>Targeted mode:</strong> groups remaining non-allowlisted call-like occurrences by hardcoded public spelling candidates or opaque per-run ordinals; reviews non-simple index keys/operator classes and partial-index predicate token patterns. All counters must align internally and match your previously reported corrected inventory. A mismatch stops the review. Public spellings never establish installed catalog objects or safe execution; private groups are neither identities nor hashes. No private names, SQL or unknown digests are returned.</p>":""}
<p>This extends the approved local review. It rechecks ownership, private modes, no granting ACLs, no symlinks, single-link files, stable identities and all three reported hashes before and after analysis. The archive is hashed without parsing table records. The listing and schema—including routine definitions—stay in local process memory.</p>
<p>Reviews lexical shapes for enum/other types, extensions, tables, sequences, defaults, generated/check expressions, constraints, indexes/predicates, call sites, session statements and ownership/privilege statements. Expression spans are bounded to their own clauses; identity clauses are counted separately. Numeric cast modifiers are distinguished from function-like matches but their type dependencies remain unreviewed. Unsupported extraction boundaries stay visible. Known function names are not proof of lookup, argument resolution or safe execution. Casts, operators, dependencies and installed extension code remain unverified.</p>
<p><strong>Counting correction:</strong> this supersedes the earlier analyzer's overlapping generated-column scans. Earlier totals for generated/default expressions and function-like matches can be inflated; they are not confirmed functions or defects in your archive. Changed diagnostic totals are not evidence that retained bytes changed. Exact file hashes remain the independent binding.</p>
<p>Outputs only counts, public allowlisted identifiers, statement ordinals and up to six prioritized line-range samples. It does not return private names, literals, bodies or unknown digests. Samples are bounded; total and omitted counts remain visible.</p>
<p>Reads exactly the following retained files. Keep them private; do not upload them:</p><ul>${binding.files.map(f=>`<li><code>${escape(f.name)}</code> — ${f.bytes} bytes; SHA-256 <code>${escape(f.sha256)}</code></li>`).join("")}</ul>
<p>The two reader helpers are checked against their exact expected bytes in the retained source stage. The new analyzer is bundled visibly in this command; it need not be copied into or installed on the Mac source tree. Fingerprints refer to the reported backup, not a new live-database observation or signature.</p></section>
<section><h2>2. Run once on the existing Mac</h2>
<ol><li>Keep the working Hub and both Pis unchanged. Use the existing Apple Silicon Mac user and Node 22 or newer; do not use sudo or install tools.</li>
<li>Use <strong>Copy complete command</strong> below. Inspect the visible command if desired, then paste it into Mac Terminal once.</li>
<li>Wait for the JSON. There is no confirmation/password prompt and no PostgreSQL client invocation.</li></ol>
<button id="copy" type="button">Copy complete command</button> <span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete read-only archive review command">${escape(b.command)}</textarea>
<p>If copying fails, select the entire command field and copy manually. Command SHA-256: <code>${b.sha256}</code>. Bundled analyzer SHA-256: <code>${b.analysisSha256}</code>. These are checksums, not release signatures.</p></section>
<section><h2>3. Return only the sanitized JSON</h2>
<p>Expected status: <code>${b.targeted?"TARGETED_ARCHIVE_REVIEW_OBSERVED":"CONSOLIDATED_ARCHIVE_REVIEW_INVENTORY_OBSERVED"}</code>, or <code>STOPPED</code>. Return the whole ${b.targeted?"single-line ":""}JSON beginning with its opening brace, even if Terminal wraps it across visual lines. Do not paste SQL, records, private object names or raw errors.</p>
<p>The command does not write files, connect to PostgreSQL or execute retained SQL. Only bounded native <code>/bin/ls -lde</code> access checks are started. Normal filesystem access times and OS logs may update.</p>
<p>All statements receive one primary inventory class, including an explicit unclassified bucket. A recognized shape is not semantic approval. Unsupported cases, lookup, operator/type behavior, session values, ownership and runtime dependencies remain review items. Even zero unclassified statements does not authorize a restore. Preserve the backup and the <code>NOT_VERIFIED</code> recovery gate.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const box=document.getElementById("command");try{await navigator.clipboard.writeText(box.value);document.getElementById("copy-status").textContent="Copied. Paste once into Mac Terminal.";}catch{box.focus();box.select();document.getElementById("copy-status").textContent="Command selected. Copy the full selection manually.";}});</script></html>`;
}
module.exports={build,render,NODE_MARKER};
