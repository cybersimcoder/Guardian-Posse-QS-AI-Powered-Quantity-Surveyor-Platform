"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { validateBinding } = require("./mac-owner-postbuild-readonly.cjs");
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
function build(input) {
  const binding = Object.fromEntries(["folder", "commit", "ownerDigest", "artifacts", "frontends"]
    .map(key => [key, input[key]]));
  validateBinding(binding);
  const checker = fs.readFileSync(path.join(__dirname, "mac-owner-postbuild-readonly.cjs"), "utf8");
  const command = '/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin:/usr/sbin:/sbin" ' +
    "/opt/homebrew/opt/node@22/bin/node --input-type=commonjs <<'GP_OWNER_POSTBUILD_READONLY'\n" +
    checker + "\nmain(" + JSON.stringify(binding) + ");\nGP_OWNER_POSTBUILD_READONLY\n";
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MacBook Pro Hub — corrected read-only check</title>
<style>body{font:16px/1.6 system-ui;max-width:1000px;margin:32px auto;padding:0 22px;color:#172331}section{border:1px solid #cad5df;border-radius:8px;padding:20px;margin:20px 0}code{overflow-wrap:anywhere}.notice{background:#fff3da;border-left:5px solid #aa6400;padding:16px}textarea{width:100%;box-sizing:border-box;height:420px;font:12px/1.5 monospace;padding:12px}button{background:#14548c;color:white;border:0;border-radius:6px;padding:12px 18px;font:inherit}</style>
<h1>MacBook Pro Hub: corrected retained-build check</h1>
<p class="notice">Replaces the previous read-only diagnostic, not your build.
Preserve the build stage and receipts. No rebuild, installation, owner enrollment,
database access, Keychain access, signing or service change.</p>
<section><h2>What was corrected</h2>
<p>The builder intentionally records one source alias:
<code>artifacts/guardian-qs/public/kojie-tools</code> pointing to
<code>../../kojie-tools/public</code>. The old diagnostic rejected all symlinks.
This check admits only that exact source alias, validates its target directory,
and hashes the recorded link text. Compiled-output symlinks, unexpected source
links, linked parents and changed bytes still stop the check.</p>
<p>Any failing inventory row now reports its relative path and inventory name.
This correction is regression-tested with synthetic fixtures, not yet witnessed
on your retained Mac stage.</p></section>
<section><h2>Exact retained candidate</h2>
<p>Run on the MacBook Pro as the usual signed-in user, without sudo, using the
already selected Node 22.23.1. Global tools remain unchanged.</p>
<ul><li>Stage: <code>$HOME/${escape(binding.folder)}</code></li>
<li>Source commit: <code>${binding.commit}</code></li>
<li>Operator-supplied owner inventory hash: <code>${binding.ownerDigest}</code></li>
<li>Expected compiled artifacts: ${binding.artifacts}; frontends: ${binding.frontends}.</li>
<li>Wider inventories remain checked against the local unsigned build receipt,
not an independent release signature.</li></ul></section>
<section><h2>Run the complete corrected check</h2>
<button id="copy">Copy complete corrected check</button>
<span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete corrected read-only MacBook check">${escape(command)}</textarea>
</section><section><h2>Results and stop handling</h2>
<p>Expected: <code>RETAINED_BUILD_BYTES_CHECKED_RUNTIME_ACCEPTANCE_PENDING</code>,
then <code>VISIBLE_LISTENERS_OBSERVED</code>. Listener output reports only
current-user-visible sockets; it does not establish service identity, select an
API/UI or infer database configuration.</p>
<p>If stopped, preserve all existing files and report the result including
<code>inventoryPath</code> when present. Never delete the alias, edit receipts,
rotate keys or rebuild to bypass the stop. Native owner acceptance, recovery,
isolated runtime qualification, all-product workflow checks and signing remain
pending. This check does not authorize activation.</p></section>
<script>document.getElementById("copy").onclick=async()=>{const el=document.getElementById("command");try{await navigator.clipboard.writeText(el.value);document.getElementById("status").textContent="Copied";}catch{el.focus();el.select();document.getElementById("status").textContent="Command selected; copy it manually.";}};</script></html>`;
  return { command, html };
}
module.exports = { build };
