"use strict";
const fs = require("node:fs"), path = require("node:path");
const esc = value => String(value ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function render(receipt) {
  for (const key of ["workspaceCommit", "workspaceTree", "githubCommit", "githubTree"]) {
    if (!/^[0-9a-f]{40}$/.test(receipt[key] ?? "")) throw new Error(`Invalid ${key}`);
  }
  if (receipt.workspaceTree !== receipt.githubTree) throw new Error("Source trees do not match");
  const branch = receipt.githubBranch;
  if (!/^[A-Za-z0-9/_-]+$/.test(branch ?? "")) throw new Error("Invalid branch");
  const masterSynced = branch === "master";
  const clone = `# Source-only clone into a NEW directory. Does not touch your running Hub.
git clone --branch ${branch} --single-branch https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git "$HOME/GuardianPosseHub-source-review" &&
cd "$HOME/GuardianPosseHub-source-review" &&
test "$(git rev-parse HEAD)" = "${receipt.githubCommit}" &&
test "$(git rev-parse 'HEAD^{tree}')" = "${receipt.githubTree}" &&
printf '%s\\n' "Pinned source verified. NOT installed, NOT production-ready."
# If either test fails, stop. Do not reset, install, restore, or restart services.`;
  const observe = `# First open Terminal in the folder containing your CURRENT Hub source.
# This collector comes from the fresh clone but observes your current directory.
node "$HOME/GuardianPosseHub-source-review/scripts/offline/capture-mac-hub-source-identity.mjs" "$PWD"`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mac Hub — source synchronization and production readiness</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 22px;color:#172331;background:#f5f8fb}section{background:white;border:1px solid #d5dfeb;border-radius:12px;padding:22px;margin:20px 0}h1{font-size:29px;line-height:1.2}h2{font-size:21px}table{border-collapse:collapse;width:100%}td,th{padding:12px;text-align:left;border-bottom:1px solid #dde4ed;vertical-align:top}code{overflow-wrap:anywhere;font-size:12px}textarea{width:100%;box-sizing:border-box;min-height:210px;font:12px/1.5 monospace;padding:12px}button{font:inherit;padding:10px 15px;background:#14548c;color:white;border:0;border-radius:6px;cursor:pointer}.warning{background:#fff4db;border-left:4px solid #aa751c;padding:15px}@media print{button{display:none}body{background:white;margin:0}section{break-inside:avoid}}</style></head><body>
<h1>Mac Hub: latest source and production readiness</h1><p>Snapshot recorded ${esc(receipt.capturedAt)}. Private repository; no public disclosure or installation is authorized by this report.</p>
<p class="warning"><strong>Overall status: NOT_READY for production release.</strong> Source synchronization is not native installation, runtime acceptance, release signing, governance continuity, or database recovery approval.</p>
<section><h2>Where the source stands</h2><table><tr><th>Location</th><th>Status</th></tr>
<tr><td>Replit workspace</td><td>Latest requested source committed; Talent type checks, API type checks and Talent production build passed. Scoped Talent, API and Hub source tests passed; this is not a whole-project pass.</td></tr>
<tr><td>GitHub ${esc(branch)}</td><td>Exact complete source-tree parity independently read back from GitHub. ${masterSynced ? "A fresh master clone contains this source." : "Master is not yet updated; use this review branch for the candidate source."}</td></tr>
<tr><td>MacBook Pro running Hub</td><td>NOT VERIFIED from this environment. Its current source, local changes and running-process binding have not been observed in this session. No cutover was performed.</td></tr>
<tr><td>Live governance tracking</td><td>Source is included in the GitHub snapshot. Fresh Mac-local event ingestion, ordered receipt continuity, signed identities and restart persistence remain unverified. A Git clone cannot carry those live observations or database records.</td></tr></table>
<p>Workspace commit: <code>${esc(receipt.workspaceCommit)}</code><br>GitHub commit: <code>${esc(receipt.githubCommit)}</code><br>Matching Git source tree: <code>${esc(receipt.githubTree)}</code></p>
<p>The workspace and GitHub commit IDs can differ because this is a complete source-snapshot commit that preserves GitHub ancestry. Equality was verified at the full Git tree, not inferred from five sample files. This receipt is unsigned operational metadata, not a signed customer release.</p></section>
<section><h2>What a clone does—and does not contain</h2><ul><li>Contains tracked source, the latest Talent changes, Mac Hub tooling and governance-tracking source at the pin above.</li><li>Does not contain the Mac's PostgreSQL data, Keychain identities, environment secrets, installed dependencies, local models, ignored runtime assets, or uncommitted field fixes.</li><li>Does not migrate a database, provision identities, activate Nucleus/SpiderClaw, restart services or prove a live governance chain.</li></ul>
<h3>1. Clone into a new review directory</h3><p>Use your existing GitHub authentication. The command refuses an occupied nonempty destination. Never clone over the working Hub.</p>
<button data-copy="clone">Copy source-only clone command</button><textarea id="clone" readonly aria-label="Source-only clone command">${esc(clone)}</textarea>
<h3>2. Observe the existing Hub source without changing it</h3><p>After the verified clone, open Terminal in your current Hub source folder and run this read-only observation. Share only the resulting sanitized JSON. It checks five allowlisted source files and the selected directory's Git identity; it does not inspect private files, ignored assets or local diffs, and does not prove which process is running.</p>
<button data-copy="observe">Copy read-only source observation</button><textarea id="observe" readonly aria-label="Read-only Hub source observation">${esc(observe)}</textarea></section>
<section><h2>Remaining release gates</h2><ol>
<li><strong>Whole-project checks:</strong> existing test, security audit, enclave monitor and Pi bundle freshness workflows are not green. The Talent suite also has unrelated existing failures. Scoped passes do not replace these gates.</li>
<li><strong>Native Mac acceptance:</strong> qualify the exact source and built bytes on the target Apple Silicon Mac, preserving its working state; then verify startup, login, offline behavior and restart/reboot.</li>
<li><strong>Database recovery:</strong> complete private review of the two unrecognized PostgreSQL routines, dependencies and recovery equivalence. Existing metadata diagnostics grant no restore approval.</li>
<li><strong>Live governance continuity:</strong> obtain fresh target observations for event receipt, chain order, identity, persistence and source-to-running-process binding. A generic healthy endpoint is insufficient.</li>
<li><strong>Governed products:</strong> exact-byte Nucleus acceptance, SpiderClaw activation/enforcement and separately authorized Pi roles need their own target receipts. Detected prerequisites are not activation.</li>
<li><strong>Release integrity:</strong> regenerate delivered-file integrity after the native build, verify independently anchored release signatures and obtain explicit human acceptance before cutover.</li></ol>
<p>No percentage is assigned: these are evidence gates, not interchangeable checklist points. No mission, schema execution, restore or live-device command was started.</p></section>
<script>document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{const t=document.getElementById(b.dataset.copy);try{await navigator.clipboard.writeText(t.value);b.textContent='Copied'}catch{t.focus();t.select();b.textContent='Selected — use Copy'}})</script></body></html>`;
}
module.exports = { render };
if (require.main === module) {
  const receipt = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const destination = path.join(__dirname, "../../exports/mac-hub/guardianpossehub-source-readiness.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(receipt));
  console.log("Exported exports/mac-hub/guardianpossehub-source-readiness.html");
}