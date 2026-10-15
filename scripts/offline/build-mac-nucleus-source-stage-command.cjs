"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { validate, NETWORK_REVIEW_FOLDERS, OWNER_REVIEW_FOLDERS } = require("./mac-nucleus-source-stage.cjs");
function build(manifest, { nodeExecutable = "node" } = {}) {
  validate(manifest);
  if (nodeExecutable !== "node" &&
      (typeof nodeExecutable !== "string" || !path.isAbsolute(nodeExecutable) ||
       !/^\/[A-Za-z0-9_./@+-]+\/node$/.test(nodeExecutable) ||
       nodeExecutable.split("/").some(p => p === "." || p === "..")))
    throw Error("INVALID_NODE_EXECUTABLE");
  const minimal = { schema: manifest.schema, cloneUrl: manifest.cloneUrl,
    reviewFolder: manifest.reviewFolder,
    reviewBranch: manifest.reviewBranch,
    reviewCommit: manifest.reviewCommit, reviewTree: manifest.reviewTree,
    files: manifest.files.map(({ path, sha256, mode }) => ({ path, sha256, mode })) };
  const helper = fs.readFileSync(path.join(__dirname, "mac-nucleus-source-stage.cjs"), "utf8");
  const command = `/usr/bin/env -u NODE_OPTIONS ${nodeExecutable} --input-type=commonjs <<'GP_NUCLEUS_SOURCE_ONLY'\n${helper}\n` +
    `try {\n  process.umask(0o077);\n  const result = stageSource({ manifest: ${JSON.stringify(minimal)} });\n` +
    `  console.log(JSON.stringify(result));\n} catch (e) {\n` +
    `  const safe = typeof e.code === "string" && /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code) ? e.code : "STAGING_PREREQUISITE_OR_IO_FAILED";\n` +
    `  console.log(JSON.stringify({ status: "STOPPED", reason: safe, partialSourceMayRemain: true, productionReady: false }));\n` +
    `  process.exitCode = 1;\n}\nGP_NUCLEUS_SOURCE_ONLY\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(manifest, options = {}) {
  const { command, sha256 } = build(manifest, options);
  const networkReview = NETWORK_REVIEW_FOLDERS.includes(manifest.reviewFolder);
  const ownerReview = OWNER_REVIEW_FOLDERS.includes(manifest.reviewFolder);
  const title = ownerReview ? "MacBook owner-access review" : networkReview ? "Mac Network → Nucleus review" : "Mac codec review";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — source staging only</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;background:#f6f8fb;color:#172331}section{background:white;border:1px solid #d0d9e2;padding:22px;border-radius:10px;margin:20px 0}.warning{border-left:5px solid #aa6400;background:#fff3da;padding:16px}code{overflow-wrap:anywhere}button{font:inherit;background:#14548c;color:white;border:0;border-radius:6px;padding:12px 18px;cursor:pointer}textarea{width:100%;box-sizing:border-box;height:430px;margin-top:14px;font:12px/1.5 monospace;padding:14px}#status{margin-left:12px}</style>
<h1>${title}: stage source, do not activate</h1>
<p class="warning"><strong>Run on the physical Apple Silicon Mac, without sudo.</strong> This command creates a source checkout. It does not update the running encoder, decoder or Hub.</p>
<section><h2>Approved scope</h2><ul>
<li>Requires existing native ARM64 Node 22+, Git, private GitHub access and 10 GiB free. It installs no tools.</li>
<li>Creates only the new <code>$HOME/${esc(manifest.reviewFolder ?? "GuardianPosseHub-codec-review")}</code> source folder. Stops on any existing folder, file or dangling link at that path.</li>
<li>Uses existing GitHub authentication locally. Git may use its existing credential helper; no Nucleus Keychain identities are read, created or rotated. Missing authentication stops the command.</li>
<li>Fetches exact commit <code>${esc(manifest.reviewCommit)}</code> from <code>${esc(manifest.cloneUrl)}</code>, not a moving branch.</li>
${manifest.reviewBranch ? `<li>Before creating the new folder, checks existing GitHub access and that <code>${esc(manifest.reviewBranch)}</code> still identifies the pinned commit. A failed access check creates no new folder.</li>` : ""}
<li>Checks the pinned Git tree, ${manifest.files.length} selected source SHA-256 values, file modes and clean checkout before executing the verified source-only plan.</li>
<li>Leaves the working Hub, fresh checkout, nginx, models, Pi roles, keys, counters, journals, codebooks and database untouched. It installs no dependencies, runs no build or service, and sends no receipts or mirror events.</li>
<li>Retains an unsigned staging record inside the new repository's <code>.git</code> directory. Its flags describe this script's actions, not a machine-wide observation. It is not a release signature or runtime acceptance.</li></ul></section>
${ownerReview ? `<section><h2>MacBook-first owner access</h2><p>Run this on the MacBook Pro, not the working Mac mini. This fetches the private repository baseline plus the focused owner-access and source-staging changes; unrelated new workspace changes are excluded.</p><p>Source staging does not enroll an owner, open Keychain owner credentials, create accounts, initialize a database, start the candidate or grant approval to update the mini. The private pnpm manager is not executed by this command.</p><p>Build and native acceptance come later. Transfer verified release bytes, not the MacBook's owner pin, owner key, sessions or database. Preserve and independently qualify the mini's existing identity and recovery.</p></section>` : ""}
${networkReview ? `<section><h2>Missing feature and handoff boundary</h2>
<p>The operator reported the witness, evidence service, custody-history service and route missing from the checked Mac source tree. This candidate carries all four, the root route integration, collector and witness guide. The entire Git tree is pinned, including shared schemas and dependencies; this is not a four-file hotfix.</p>
<p>This stages a complete private source-review snapshot, including other existing workspace source. It is not approval to deploy that complete snapshot. The default GitHub branch and working Mac remain unchanged.</p>
<p>The copyable command is self-contained and needs neither an installed staging helper nor pnpm. Node 22+ is its minimum; this does not qualify a different Node/pnpm pair for a native build.</p>
<p><strong>Do not run the witness against the older running Hub yet.</strong> Staging source does not add routes to that running process. A reviewed isolated build, recovery acceptance, controlled activation and then the live witness remain separate steps. Do not rotate the old session key before legacy evidence is verified with its original key.</p>
</section>` : ""}
${manifest.reviewFolder === "GuardianPosseHub-network-nucleus-retry-review" ? `<section><h2>Preserve the occupied review</h2><p>The earlier <code>$HOME/GuardianPosseHub-network-nucleus-review</code> remains unverified and untouched. This command does not delete, rename, repair, or resume it. It creates only the separately approved retry folder and stops if that new path is occupied.</p><p>Source review is separate from promotion to the default GitHub branch. This staging command never pushes or merges Git changes.</p></section>` : ""}
${options.nodeExecutable && options.nodeExecutable !== "node" ? `<section><h2>Explicit Node executable</h2><p>The complete command uses <code>${esc(options.nodeExecutable)}</code> directly. No manual line replacement, PATH change, Homebrew relinking, or service-toolchain change is needed. The host check still requires macOS ARM64, Node 22+, and a non-root user. This is a staging minimum, not native build or runtime qualification.</p></section>` : ""}
${manifest.repairProvenance?.kind === "AUTH_AND_TIMESTAMP_FINALFIX" ? `<section><h2>Corrections and recurring-failure prevention</h2>
<p>This candidate contains the optional API-token method correction, the exact-path timestamp-only integrity guard, retained before/after hashes, automated build regression gates and shared installation instructions.</p>
<p>Workspace validation: 37 script checks and 9 Nucleus panel tests passed. Those checks do not establish native build or runtime acceptance for this candidate.</p>
<p>The maintained normal build and Sovereign release build run <code>pnpm run test:mac-nucleus-build</code>. Older generic installers use a different path and are not certified by this correction.</p>
<p><strong>Not yet released:</strong> the default Git branch was not advanced. Existing customer archives and installed agents have not been updated. Native qualification, separately approved release promotion, affected-package rebuilds, integrity generation and signing still remain. Shared instructions are not model training.</p>
</section>` : ""}
<section><h2>Run the complete command</h2><p>Copy this entire command into Terminal on the Mac. Return only its final sanitized JSON line. Never send credentials, Git logs, configuration contents or private data.</p>
<button type="button" id="copy">Copy complete staging command</button><span role="status" id="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete Mac source staging command">${esc(command)}</textarea>
<p>If copying is blocked, select the entire command field and copy it manually.</p></section>
<section><h2>Expected result and stop handling</h2><p><code>SOURCE_STAGED_PLAN_ONLY</code> means the exact source was staged and its source-only plan passed. <strong>Production remains NOT_READY.</strong> Recovery, compiled-output qualification, isolated runtime acceptance, controlled service cutover, receipt acceptance, bandwidth measurement and VeriGate acceptance remain separate gates.</p>
<p>On <code>STOPPED</code>, keep any partial source folder for review. Do not delete it, reset either existing checkout, retry over it, or bypass the gate. The command has no automatic cleanup or rollback of the working installation.</p>
<p>Command SHA-256: <code>${sha256}</code>. This checksum detects changes; it is not a signature or an independent trust anchor.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Complete command copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Command selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
if (require.main === module) {
  const [input, output, nodeExecutable] = process.argv.slice(2);
  if (!input || !output) throw Error("Usage: build-mac-nucleus-source-stage-command.cjs VERIFIED_MANIFEST_JSON NEW_HTML");
  fs.writeFileSync(output, render(JSON.parse(fs.readFileSync(input, "utf8")),
    nodeExecutable ? { nodeExecutable } : {}), { flag: "wx", mode: 0o600 });
}
