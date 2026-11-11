"use strict";
const fs = require("node:fs"), path = require("node:path");
const { validateBinding } = require("./mac-hub-archive-review.cjs");
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build(binding, observation) {
  validateBinding(binding);
  if (observation?.schema !== "gp.mac-hub.archive-review-inventory.v1" ||
      observation.reportedArtifactHashesMatch !== true ||
      observation.clusterFingerprint !== binding.clusterFingerprint ||
      observation.databaseFingerprint !== binding.databaseFingerprint ||
      observation.routineAndTriggerPolicy?.routineCount !== 3 ||
      observation.routineAndTriggerPolicy?.triggerCount !== 22)
    throw Error("Matching retained-archive observation required");
  const base = `$HOME/GuardianPosseHub-recovery/${binding.directory}`;
  const hashCommand = "/usr/bin/shasum -a 256 " + binding.files.map(f => `"${base}/${f.name}"`).join(" \\\n  ") + "\n";
  const viewCommand = '/usr/bin/env -i PATH=/usr/bin:/bin TERM="${TERM:-xterm-256color}" HOME=/nonexistent ' +
    `LESSSECURE=1 LESSHISTFILE=/dev/null /usr/bin/less -N +222 "${base}/schema-review.sql"\n`;
  const template = {
    schema: "gp.mac-hub.private-archive-human-review.v1",
    status: "NOT_REVIEWED", clusterFingerprint: binding.clusterFingerprint,
    databaseFingerprint: binding.databaseFingerprint, files: binding.files,
    qualifiedReviewerPerformedReview: false, reviewerIdentityAndDetailedFindings: "KEPT_MAC_LOCAL",
    hashesMatchBeforeAndAfterReview: false, privateCustodyConfirmed: false,
    exactArchiveUnmodified: false,
    review: {
      routine1AndItsTrigger: "NOT_REVIEWED",
      routine2AndIts19Triggers: "NOT_REVIEWED",
      routine3AndIts2Triggers: "NOT_REVIEWED",
      extensionAnd14Types: "NOT_REVIEWED",
      tablesSequencesAnd621Defaults: "NOT_REVIEWED",
      indexesAndConstraints: "NOT_REVIEWED",
      sessionSettingsSearchPathsDependenciesAndEntireArchive: "NOT_REVIEWED"
    },
    blockerCategories: [], signature: "NONE", attestation: "OPERATOR_REPORTED_NOT_INDEPENDENTLY_VERIFIED",
    restoreApproval: "NOT_GRANTED_BY_THIS_REPORT", restoreExecuted: false,
    acceptedRecovery: "NOT_VERIFIED", servicesRestarted: false, accountsCreated: false, encodeRequested: false
  };
  return { base, hashCommand, viewCommand, template };
}
function render(binding, observation) {
  const { base, hashCommand, viewCommand, template } = build(binding, observation);
  const files = binding.files.map(f => `<tr><td>${esc(f.name)}</td><td>${f.bytes}</td><td><code>${f.sha256}</code></td></tr>`).join("");
  const panel = (id, title, content, button) => `<h3>${title}</h3><button type="button" data-copy="${id}">${button}</button>
<span id="${id}-status" role="status"></span><textarea id="${id}" readonly spellcheck="false" aria-label="${title}">${esc(content)}</textarea>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CPWEAEO — Private Mac-local archive review guide</title>
<style>body{font:16px/1.6 system-ui,sans-serif;color:#172331;background:#f6f8fb;max-width:1080px;margin:32px auto;padding:0 20px}section{background:white;border:1px solid #ced8e2;border-radius:8px;padding:22px;margin:20px 0}h1,h2,h3{line-height:1.25}.warning{padding:18px;background:#fff3da;border-left:5px solid #aa6400}code{overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #d4dce6;padding:10px}textarea{box-sizing:border-box;width:100%;height:150px;padding:12px;font:12px/1.5 monospace;margin:12px 0}#report{height:460px}button{font:inherit;background:#14548c;color:white;border:0;border-radius:5px;padding:10px 16px;cursor:pointer}.table-wrap{overflow-x:auto}@media print{body{background:white;margin:0;font-size:11pt}section{break-inside:avoid}button{display:none}textarea{height:auto;min-height:110px}}</style>
<h1>Private Mac-local archive review guide</h1>
<p>CPWEAEO — qualified human review of the existing retained backup. No new diagnostic classifier or restore command.</p>
<div class="warning"><strong>Current status: restore blocked.</strong> The reported archive hashes match. One routine matches a reference/exception-only class; two remain unclassified. All 22 trigger targets resolve with no detected WHEN expressions, but bindings alone do not approve execution. This guide cannot inspect the Mac, determine safety, verify reviewer authority, or grant recovery acceptance.</div>
<section><h2>1. Who reviews and what stays private</h2>
<p>A person qualified to review PostgreSQL 16 DDL, PL/pgSQL, trigger semantics and dependency/name resolution must inspect the actual retained SQL on the Mac. If nobody qualified is available, leave review incomplete. Do not approve from function names, header checks, screenshots, counts or guessed body patterns.</p>
<p>Keep the dump, SQL, table/column/function names, literals, detailed findings, reviewer identity and any protected configuration Mac-local. Do not upload them to chat, cloud AI, email or another machine. Confirm storage and terminal/session recording, screen sharing, scrollback export and sync remain within the authorized private boundary. Do not place findings in browser storage or an online editor.</p>
<p>Use the existing service-owner account without sudo. Do not open SQL with a client that autoexecutes it. Do not run the extracted schema in psql. No service restarts, source edits, permissions changes, account creation, installations, schema writes or Encode are part of this guide.</p></section>
<section><h2>2. Bind the exact retained files before and after review</h2>
<p>Folder: <code>${esc(base)}</code>. Retain it unchanged; do not normalize line endings or save edited SQL. The most recent bound check reported safe private metadata/ACLs; ordinary hashing does <strong>not</strong> reverify ownership, links, ACLs, encryption, sync exclusion or immutability. Stop if access/custody has changed or is uncertain.</p>
<p>Run the hash command before opening the schema, compare <strong>every</strong> digest with the table, then run it again after review. A mismatch invalidates review for these bytes. Do not generate a replacement backup or change expected hashes to clear a mismatch. Hashes bind content; they are not signatures or live database attestation.</p>
<div class="table-wrap"><table><thead><tr><th>File</th><th>Reported bytes</th><th>Expected SHA-256</th></tr></thead><tbody>${files}</tbody></table></div>
${panel("hash", "Read-only hash comparison", hashCommand, "Copy hash command")}
<p>The hash command prints file digests and local paths. Compare locally; no need to return its raw output. Normal file access times and OS logs may update.</p></section>
<section><h2>3. Read locally, without executing the SQL</h2>
${panel("view", "Private local schema pager", viewCommand, "Copy private pager command")}
<p>This opens the existing schema at line 222 with line numbers. The clean environment avoids inherited pager hooks; LESSSECURE requests restricted pager operations and LESSHISTFILE disables pager history. These settings are not an OS sandbox or independently verified privacy enforcement. The file's private contents will be visible in the local terminal. If the required tools are unavailable, stop rather than installing replacements.</p>
<p>In less, type <code>235g</code> or <code>249g</code> to jump to the unknown functions, <code>45548g</code> to reach the trigger block, <code>/CREATE TYPE</code> to search, and <code>q</code> to quit. Search for other DDL categories privately; do not copy SQL back here.</p></section>
<section><h2>4. Focused function and trigger review</h2>
<div class="table-wrap"><table><thead><tr><th>Archive routine</th><th>Exact statement lines</th><th>Trigger dependencies</th><th>Observed—not approval</th></tr></thead><tbody>
<tr><td>1</td><td>222–228</td><td>Trigger 1, line 45548</td><td>Reference body match; exception-only class; restricted invoker header.</td></tr>
<tr><td>2</td><td>235–242</td><td>Triggers 4–22; statements at 45569 through 45695, every 7 lines</td><td>Unclassified body; 19 dependent triggers.</td></tr>
<tr><td>3</td><td>249–256</td><td>Triggers 2–3, lines 45555 and 45562</td><td>Unclassified body; 2 dependent triggers.</td></tr></tbody></table></div>
<ol><li>Read each <strong>entire</strong> function header and body. Establish exact control flow, data reads/writes, return behavior and exception behavior. Examine declarations, initializer expressions, dynamic SQL, function/operator/cast calls, external/file/network/program capabilities and hidden side effects. Do not infer the unknown bodies from their short length.</li>
<li>Review exact argument/return types, language, invoker/definer status, GUCs, support functions, strictness, volatility and parallel attributes. The observed header class is a bounded check, not review of effective privileges or referenced object behavior.</li>
<li>Resolve unqualified names against the actual relevant search paths and dependencies. An unqualified now() is not accepted merely because the name resembles a built-in. Do not edit the archive to qualify names; unresolved resolution remains a blocker.</li>
<li>Inspect <strong>all 22 trigger statements</strong>, not just target links. Establish private target tables, BEFORE/AFTER/INSTEAD OF timing, INSERT/UPDATE/DELETE/TRUNCATE events, row/statement level, constraint/deferrability, arguments and actual effects. Explain consequences for data restoration, immutability and retained audit chains.</li>
<li>Assess routine 1 too: a known exception-only body can still deny operations or be bound to an unsuitable event. Review privileges and dependency behavior for the intended test-restore context. Source reference matching is not installed-release attestation.</li></ol></section>
<section><h2>5. Complete the remaining executable-schema review</h2>
<p>The routines are not the entire archive. Use archive-list.txt and the complete schema-review.sql to account for every statement and selected archive entry. The prior report observed:</p>
<ul><li><strong>1 schema, 1 extension, 14 types:</strong> determine exact identities/kinds privately. Review extension installation/update code and dependencies; enum-only assumptions are not sufficient. Consider type input/output functions, domain constraints and casts if present.</li>
<li><strong>775 tables, 621 sequences, 621 ownership bindings and 621 defaults:</strong> inspect table definitions, generated expressions, defaults and called functions; sequence references/bounds/ownership; data effects and dependency order. Ordinary-looking column expressions can invoke executable behavior.</li>
<li><strong>636 indexes, 1,029 constraints and 291 foreign-key entries:</strong> review expressions, predicates, operator classes/access methods, custom casts/functions, constraint validation and data effects. Do not add foreign-key counts to other categories without inspecting the actual entry types.</li>
<li><strong>11 SET statements, 1 SELECT, all ALTER/COMMENT/CREATE statements:</strong> inspect actual session settings, search paths, body-check settings and the SELECT's effects. Confirm no unexplained executable capability or unsupported metacommand. Two recognized dump restriction metacommands were observed; that recognition alone does not approve the SQL.</li>
<li><strong>775 table-data and 621 sequence-set entries:</strong> schema extraction does not review raw rows or prove row/sequence recovery. Establish how the exact dump's selected entries and restore ordering would interact with the reviewed schema. Keep all records private. Data recovery remains a later verification step.</li></ul>
<p>Stop for any unreviewed statement, unresolved dependency/name, external effect, unexpected privileged behavior, missing custody evidence or uncertainty. Do not remove objects, weaken guards, change privileges, disable triggers, substitute bodies or restore a partial selection to obtain a pass.</p>
<p>A test database on the same cluster is <strong>logical separation, not an OS or network sandbox</strong>. Review must address the authority and host effects available during restoration. No restoration follows from this guide.</p></section>
<section><h2>6. Return only a sanitized review status</h2>
<p>The template below deliberately starts NOT_REVIEWED. Copy it and change flags/statuses only to reflect work actually completed by the qualified reviewer. Use per-category values <code>NOT_REVIEWED</code>, <code>REQUIRES_FURTHER_REVIEW</code>, <code>BLOCKED</code> or <code>REVIEWED_FOR_ISOLATED_TEST</code>. Overall status: <code>INCOMPLETE</code>, <code>BLOCKED</code> or <code>REVIEW_COMPLETED_OPERATOR_REPORTED</code>; the last requires every category reviewed, hashes matching before/after, confirmed custody and a qualified actual review. It is still an unsigned operator report.</p>
<p>For blockers, return category labels only, such as ROUTINE_2_BODY, ROUTINE_3_BODY, TRIGGER_SEMANTICS, SEARCH_PATH_DEPENDENCY, TYPE_OR_EXTENSION, DEFAULT_OR_GENERATED_EXPRESSION, INDEX_OR_CONSTRAINT, ARCHIVE_ENTRY_COVERAGE or CUSTODY_UNCONFIRMED. Do not include private names, SQL, exception text, raw errors, unknown routine hashes, reviewer names or secrets.</p>
${panel("report", "Sanitized human-review report template", JSON.stringify(template, null, 2) + "\n", "Copy status template")}
<p><strong>Leave restoreApproval and acceptedRecovery unchanged.</strong> A completed self-report requires assessment; it does not mint authority, independent attestation, signatures or accepted recovery. Only a subsequent separately bound, controlled restore into a newly created test database can establish database recoverability. That is not full application/key recovery, loaded-runtime qualification or permission to change the working Hub.</p></section>
<script>for(const button of document.querySelectorAll('[data-copy]'))button.addEventListener('click',async()=>{const id=button.dataset.copy,box=document.getElementById(id),status=document.getElementById(id+'-status');try{await navigator.clipboard.writeText(box.value);status.textContent=' Copied.';}catch{box.focus();box.select();status.textContent=' Selected. Press Command+C.';}});</script></html>`;
}
module.exports = { build, render };
if (require.main === module) {
  const binding = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const raw = fs.readFileSync(process.argv[3], "utf8");
  if (Buffer.byteLength(raw) > 65536) throw Error("Observation too large");
  const observation = JSON.parse(raw.split(/\r?\n/).find(line => line.startsWith("{")));
  const output = path.resolve("exports/mac-hub/mac-hub-private-archive-review-guide.html");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, render(binding, observation)); console.log(output);
}
