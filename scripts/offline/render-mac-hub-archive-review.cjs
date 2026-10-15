"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const review = require("./mac-hub-archive-review.cjs");
const references = require("./build-mac-hub-routine-references.cjs");
const escape = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MARKER = "GP_MAC_EXACT_ARCHIVE_REVIEW";
function bundle(detailed) {
  const source = fs.readFileSync(path.join(__dirname, "mac-hub-archive-review.cjs"), "utf8");
  const policy = detailed ? fs.readFileSync(path.join(__dirname, "mac-hub-archive-routine-policy.cjs"), "utf8") : null;
  const policyModule = detailed ? `const policy={exports:{}};(function(require,module,exports){\n${policy}\n})` +
    `(name=>name==="./mac-hub-archive-review.cjs"?review.exports:require(name),policy,policy.exports);\n` : "";
  return `const review={exports:{}};(function(require,module,exports){\n${source}\n})(require,review,review.exports);\n` + policyModule;
}
function build(binding, detailed = false) {
  review.validateBinding(binding);
  const refs = references.buildReferences();
  const command = `node --input-type=commonjs <<'${MARKER}'\n` + bundle(detailed) +
    `try{const result=review.exports.collect({binding:${JSON.stringify(binding)},references:${JSON.stringify(refs)}` +
    (detailed ? ",schemaPolicy:policy.exports.analyze" : "") + `});\n` +
    `console.log(JSON.stringify(result));}catch(e){console.log(JSON.stringify(review.exports.failure(e)));process.exitCode=1;}\n${MARKER}\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function buildBatch(bindings) {
  if (!Array.isArray(bindings) || bindings.length !== 2) throw Error("TWO_ARCHIVE_BINDINGS_REQUIRED");
  bindings.forEach(review.validateBinding);
  if (bindings[0].directory === bindings[1].directory ||
      bindings[0].clusterFingerprint !== bindings[1].clusterFingerprint ||
      bindings[0].databaseFingerprint !== bindings[1].databaseFingerprint)
    throw Error("DISTINCT_SAME_SOURCE_ARCHIVES_REQUIRED");
  const script = bundle(true) + `
const results=[];
for(const binding of ${JSON.stringify(bindings)}){
  try{
    results.push({directory:binding.directory,inventory:review.exports.collect({
      binding,references:${JSON.stringify(references.buildReferences())},schemaPolicy:policy.exports.analyze})});
  }catch(error){
    results.push({directory:binding.directory,inventory:review.exports.failure(error)});
    process.exitCode=1;break;
  }
}
console.log(JSON.stringify({schema:"gp.mac-hub.archive-review-pair.v1",
  status:results.length===2&&results.every(r=>r.inventory.status==="EXACT_ARCHIVE_REVIEW_INVENTORY_OBSERVED")
    ?"EXACT_ARCHIVE_PAIR_INVENTORIES_OBSERVED":"STOPPED",
  results,remainingArchivesNotRead:2-results.length,chronologicalOrder:"NOT_ESTABLISHED",
  archiveEquivalence:"NOT_ESTABLISHED",archiveReview:"INCOMPLETE_INVENTORY_ONLY",
  databaseAccess:"NONE",localFilesWritten:false,sqlExecuted:false,
  restoreExecuted:false,acceptedRecovery:"NOT_VERIFIED",productionReady:false}));
`;
  const command = `/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin:/usr/sbin:/sbin" /opt/homebrew/opt/node@22/bin/node --input-type=commonjs <<'${MARKER}'\n${script}${MARKER}\n`;
  return { script, command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(binding, detailed = false) {
  const { command, sha256 } = build(binding, detailed);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Exact Mac backup archive — private review inventory</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>${detailed ? "Classify retained routines and trigger targets" : "Review the exact retained Mac archive"}</h1><p>CPWEAEO — read-only archive inventory, not restore approval.</p>
<div class="warning">The backup exists, but recoverability is not verified. Do not create a new backup, restore the archive, initialize an account, restart, cut over or retry Encode through this check.</div>
<section><h2>1. Exact target and scope</h2>
<p>Run on the Apple Silicon Mac as the existing service owner, using the qualified Node 22 or newer, without sudo. Reads only the three reported files under <code>$HOME/GuardianPosseHub-recovery/${escape(binding.directory)}</code>. Verifies owner, private mode, single-link files, no symlinks, unchanged file identities, and all three reported hashes before and after inventory.</p>
<p>Uses bounded native <code>/bin/ls -lde</code> metadata checks to reject granting ACLs; no database connection, PostgreSQL client, shell execution, SQL execution or configuration/key-file read. Files are not modified. Filesystem access times or OS logs may update normally.</p>
<p>Hashes <code>database.dump</code> without parsing records. Reads <code>archive-list.txt</code> and <code>schema-review.sql</code> privately on the Mac. Returns only public object-type/statement counts and routine ordinals/line ranges. Unknown private names, bodies and their individual hashes are never returned.</p>
<p>Recognized routine bodies are compared locally with the current repository's public reference hashes, preserving internal SQL bytes. This is not signature, attribute, dependency or trigger-binding review, nor proof of the installed runtime. SQL strings and comments remain opaque to the lexical inventory; it is not a complete SQL security analyzer. Encryption and sync exclusion are not freshly reverified by this inventory.</p></section>
${detailed ? "<section><h2>Additional private routine/trigger classification</h2><p>Classifies only a finite set of simple PL/pgSQL bodies: literal exception-only guards, direct NEW/OLD returns, or a single NEW-row timestamp assignment using explicitly qualified pg_catalog.now()/CURRENT_TIMESTAMP. Unqualified now() needs search-path review. Header matching is restricted to zero-argument trigger functions with supported invoker/default attributes. Unknown syntax remains unclassified.</p><p>Links zero-argument trigger calls to unique archive routine ordinals locally, and flags WHEN expressions for private review. It returns no private function, table, trigger or column names, exception messages or unknown-body digests. These classes and links are not full application/restore safety: types, defaults, index expressions, constraints, dependencies, search paths and other behavior remain unapproved. Do not treat a match as consent to restore.</p></section>" : ""}
<section><h2>2. Copy and paste into Mac Terminal</h2>
<button id="copy" type="button">Copy exact archive-review command</button><span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only exact archive review command">${escape(command)}</textarea>
<p>No interactive confirmation prompt is needed: this command makes no backup or restore writes. Checksum: <code>${sha256}</code> — not a signature.</p></section>
<section><h2>3. Return only sanitized JSON</h2>
<p>Expected <code>EXACT_ARCHIVE_REVIEW_INVENTORY_OBSERVED</code>, or <code>STOPPED</code> if bytes/access/format do not match. Preserve the existing backup and review files. Do not upload archives, SQL, records, private names or raw errors.</p>
<p>The inventory identifies exact retained objects and public-reference comparisons for further private review. Unknown/unclassified objects and lexical limitations remain visible. A successful inventory does <strong>not</strong> approve restoration or establish accepted recovery. Actual executable-schema review must finish before restoration into a newly created test database.</p>
<p>The source fingerprints are those reported for this backup, not a new live-database attestation. Source activation, account creation, restarts and Encode remain separately gated.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('copy-status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('copy-status').textContent=' Command selected. Press Command+C.';}});</script></html>`;
}
function renderBatch(bindings) {
  const { command, sha256 } = buildBatch(bindings);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook Hub — verify both retained backup sets</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:32px auto;padding:0 22px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:9px;margin:20px 0}code{overflow-wrap:anywhere}.warning{background:#fff3da;padding:16px;border-left:5px solid #aa6400}button{font:inherit;background:#14548c;color:white;border:0;border-radius:6px;padding:12px 18px}textarea{width:100%;box-sizing:border-box;height:420px;font:12px/1.5 monospace;padding:12px}</style>
<h1>Verify both retained MacBook backup sets</h1>
<p>CPWEAEO — read-only exact-byte verification and private schema inventory.</p>
<section><h2>What the returned receipt inventory established</h2>
<p>Two completed-backup receipts match the last observed cluster and database fingerprints. Their three declared file sizes match, but their hashes differ. Neither equal sizes nor differing hashes establish equivalent data, corruption, chronological order or which backup is suitable for recovery.</p>
<p>We are checking both existing sets rather than making another database export or selecting a supposed newest backup from random directory names. Nothing is deleted or overwritten.</p>
<ol>${bindings.map(b => `<li><code>$HOME/GuardianPosseHub-recovery/${escape(b.directory)}</code></li>`).join("")}</ol></section>
<section><h2>Scope and limits</h2>
<p class="warning">Run only on the approved Apple Silicon MacBook Pro, as the existing service owner, without sudo. Uses the same explicit Node 22 path as the successful receipt finder. Do not run on the Mac mini or Pis.</p>
<p>Verifies private directory/file ownership, modes, no granting ACLs, no symlinks, single-link files, stable file identities, and all six declared file hashes before and after each inventory. The only subprocess is bounded native <code>/bin/ls -lde</code> for access metadata.</p>
<p>Reads <code>database.dump</code> only to hash its bytes, without parsing table records. Reads the retained <code>archive-list.txt</code> and <code>schema-review.sql</code> privately in local process memory. It reports public descriptor/statement counts and routine/trigger ordinal classifications. Unknown private object names, bodies, exception messages and individual body hashes are not returned.</p>
<p>Finite routine classification covers supported exception-only guards, direct NEW/OLD returns and qualified timestamp assignments. Unknown syntax stays unclassified. Unqualified calls, dependencies, search paths, expressions and trigger behavior remain review requirements. Current repository reference matches are not installed-release attestation.</p>
<p>No network requests, credential/config reads, database connections, PostgreSQL tools, SQL execution, new backup, restore, file writes, account changes, service restarts, source activation or Encode execution. Ordinary filesystem access times and OS logs may update.</p>
<p>These receipt hashes are caller-reported unsigned bindings, not independent signatures. This does not freshly verify the live database, archive freshness, sync exclusion or encryption. It does not regenerate review SQL from the dump or prove that the retained SQL fully represents its executable contents.</p></section>
<section><h2>Copy and paste once into Mac Terminal</h2>
<button id="copy" type="button">Copy read-only check for both retained sets</button> <span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only two-backup verification command">${escape(command)}</textarea>
<p>No confirmation or password prompt is expected. Transport SHA-256: <code>${sha256}</code> — not a release signature.</p></section>
<section><h2>Return only the single sanitized JSON line</h2>
<p>Expected <code>EXACT_ARCHIVE_PAIR_INVENTORIES_OBSERVED</code> with two directory-labeled results. A failure produces <code>STOPPED</code>, preserves completed observations, and does not inspect any remaining backup set. Do not change permissions, remove files, restore or export again to bypass a stop.</p>
<p>Do not upload the archives, listings, SQL, private routine definitions or raw errors. Successful hash/inventory checks leave <code>archiveReview: INCOMPLETE_INVENTORY_ONLY</code> and <code>acceptedRecovery: NOT_VERIFIED</code>. Executable archive review and a separately bounded restore test remain necessary before recovery acceptance.</p></section>
<script>document.getElementById('copy').onclick=async()=>{const el=document.getElementById('command');try{await navigator.clipboard.writeText(el.value);document.getElementById('copy-status').textContent='Copied.';}catch{el.focus();el.select();document.getElementById('copy-status').textContent='Selected; use Copy.';}};</script></html>`;
}
module.exports = { build, buildBatch, render, renderBatch, MARKER };
if (require.main === module) {
  const binding = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const detailed = process.argv[3] === "--routine-policy";
  const output = path.resolve(detailed ? "exports/mac-hub/mac-hub-archive-routine-policy.html" : "exports/mac-hub/mac-hub-exact-archive-review.html");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, render(binding, detailed)); console.log(output);
}
