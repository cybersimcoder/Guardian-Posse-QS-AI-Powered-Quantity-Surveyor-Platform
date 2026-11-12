"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { TARGET, OLD_HASH, NEW_HASH, GRAPH } = require("./repair-mac-listener-parser.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const root = path.resolve(__dirname, "../..");
  const replacement = fs.readFileSync(path.join(root, TARGET), "utf8");
  if (hash(replacement) !== NEW_HASH) throw Error("REVIEWED_REPLACEMENT_CHANGED");
  const sourceGraph = Object.fromEntries(GRAPH.map(file =>
    [file, file === TARGET ? OLD_HASH : hash(fs.readFileSync(path.join(root, file)))]));
  let command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_LISTENER_PARSER_REPAIR'\n";
  for (const [variable, name] of [["observer", "mac-nucleus-publisher-readonly.cjs"],
    ["repair", "repair-mac-listener-parser.cjs"]]) {
    command += `const ${variable}={exports:{}};\n(function(require,module,exports){\n` +
      fs.readFileSync(path.join(__dirname, name), "utf8") +
      `\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:require(name),${variable},${variable}.exports);\n`;
  }
  command += `const result=repair.exports.repair({sourceGraph:${JSON.stringify(sourceGraph)},replacement:${JSON.stringify(replacement)}});\n` +
    `console.log(JSON.stringify(result));if(!["PARSER_REPAIRED_NOT_ACTIVATED","ALREADY_REPAIRED_NO_CHANGES"].includes(result.status))process.exitCode=1;\n` +
    "GP_MAC_LISTENER_PARSER_REPAIR";
  return { command, sha256: hash(command) };
}
function instructions() {
  const { command, sha256 } = build();
  return `#### A1. Separately approved one-file listener-parser repair

Use only after explicit approval for this source-only repair. This is NOT a
read-only command. Do not run another installation or maintenance command at the
same time. Run in Mac Terminal as the existing installation user, without sudo.

The command checks the known old parser, unchanged launcher and other four
controller dependencies, then syntax-checks the exact reviewed replacement
without importing it. It refuses an observed lifecycle-operation lock, never
clearing it. Before replacement it creates and verifies a private recovery copy
and mode metadata under Telemetry/source-repairs/<recoveryId>. The original source
copy and metadata are 0600 inside 0700 storage. It stages the new file on the same
filesystem, revalidates source and backup, and atomically replaces ONLY
scripts/offline/lifecycle/listeners.mjs, retaining ownership and source mode.

It does not import the installed controller, edit start.sh, access Keychain or
journals, stop/start services, send telemetry or execute RTOS. Existing receipts,
keys, primary queues, mirror journals and their locks remain unchanged.

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a release signature).

Share the final JSON, including recoveryId. PARSER_REPAIRED_NOT_ACTIVATED proves
only the verified file replacement, not supervision, delivery or readiness.
ALREADY_REPAIRED_NO_CHANGES writes nothing and does not revalidate an earlier
backup. Any STOPPED_SOURCE_REPAIR may retain partial recovery material; inspect
parserChanged and installedChecksumVerified, preserve all files, and report it
without restoring, deleting, changing permissions or retrying blindly.
After review, use a freshly supplied read-only activation preflight. No downtime
or activation approval is included in this repair.
`;
}
function render() {
  const { command } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac listener parser — approved one-file repair</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}textarea{width:100%;height:350px;box-sizing:border-box;font:12px/1.5 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:10px 18px}.notice{padding:16px;border:2px solid #b9770e}</style>
<h1>Mac listener parser — approved one-file repair</h1>
<p>GP-OPS-001 · WI-RTOS-06 targeted extract.</p>
<p class="notice">SOURCE WRITE, NOT READ-ONLY. Approved scope: private recovery copy and one parser file. No service restart, Keychain access, journal changes or activation.</p>
<button id="copy">Copy approved parser repair</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="Approved Mac parser repair command">${esc(command)}</textarea>
<pre>${esc(instructions())}</pre>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copied").textContent=" Copied"}catch{e.focus();e.select();document.getElementById("copied").textContent=" Selected; use Copy"}};</script></html>`;
}
module.exports = { build, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Listener-Parser-Repair.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
