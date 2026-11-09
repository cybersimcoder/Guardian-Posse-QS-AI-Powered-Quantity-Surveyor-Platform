"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = text => String(text).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const source = fs.readFileSync(path.join(__dirname, "mac-nucleus-publisher-readonly.cjs"), "utf8");
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH -u NODE_USE_ENV_PROXY -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u http_proxy -u https_proxy -u all_proxy node --input-type=commonjs <<'GP_MAC_PUBLISHER_READONLY'\n` +
    `const helper={exports:{}};\n(function(require,module,exports){\n${source}\n})(require,helper,helper.exports);\n` +
    `// Optional: specify the EXISTING runtime and actual ports here; never use a fresh build as identity custody.\n` +
    `const options={};\n` +
    `(async()=>{try{console.log(JSON.stringify(await helper.exports.collect(options)));}catch(e){\n` +
    `console.log(JSON.stringify({status:"STOPPED",reason:/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code||"")?e.code:"UNVERIFIED",productionReady:false}));process.exitCode=1;}})();\n` +
    `GP_MAC_PUBLISHER_READONLY`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Nucleus publisher — read-only check</title><style>
body{max-width:1000px;margin:32px auto;padding:0 20px;background:#091426;color:#e6edf7;font:16px/1.6 system-ui}
h1,h2{color:#6de1ec}section{border:1px solid #29435a;border-radius:12px;padding:18px;margin:16px 0}
textarea{box-sizing:border-box;width:100%;height:340px;background:#020914;color:#d9f0f2;border:1px solid #49667a;padding:12px;font:12px/1.5 monospace}
button{padding:10px 18px;background:#60d8e5;border:0;border-radius:6px;cursor:pointer}code{overflow-wrap:anywhere}
.warning{border-color:#c69436;color:#f4dba0}</style>
<h1>Mac Nucleus publisher: read-only handoff check</h1>
<p>Run in Terminal on the existing Apple Silicon Mac, as the installation user, without sudo, using Node 22 or newer.
The compiled candidate, working installation, keys and state remain unchanged.
If an existing Node 22+ runtime is unavailable, stop; do not install or upgrade tools for this check.
The command suppresses inherited Node preload/module and proxy settings for this process only.</p>
<section class="warning"><h2>What this can and cannot establish</h2>
<p>This validates public enrollment files, reports public Ed25519 fingerprints and probes only the encoder/decoder
loopback <code>/health</code> and <code>/status</code> routes. Node-ID correspondence is a reported identifier match, not signer-key proof.</p>
<p>It does not read Keychain, private PEM, credential state, .env files, queue keys or journals. It sends no telemetry,
makes no hosted requests, changes no enrollment, installs nothing and restarts nothing.
It invokes only macOS plutil to extract selected metadata from the owned Hub LaunchAgent. Existing servers may log GET requests.</p>
<p>A protected status route may return 401/403. The check reports authorization required, not “encoder down,”
and does not retrieve a token or weaken authentication. Hosted enrollment and retained receipt verification remain unverified.</p></section>
<section><h2>1. Copy the complete command</h2><p>Runtime discovery uses the owned Hub LaunchAgent's WorkingDirectory.
Ports come from its literal role-port settings, otherwise 7340/7341 are explicitly unverified default hints.
Missing public records in this location do not prove your preserved identities are absent elsewhere.</p>
<p>If discovery is unresolved, use the actual existing runtime location and actual ports after reviewing them.
Edit only <code>const options={};</code> to supply <code>runtimeRoot</code>, <code>encoderPort</code> and <code>decoderPort</code>.
Do not select the newly compiled inspection candidate merely because it exists.</p>
<button id="copy">Copy read-only command</button> <span id="status" role="status"></span>
<textarea id="command" readonly aria-label="Complete read-only publisher diagnostic">${esc(command)}</textarea>
<p>SHA-256 of the command: <code>${sha256}</code>. This checksum is not a release signature.</p></section>
<section><h2>2. Return only the final JSON line</h2><p>The output contains public fingerprints and fixed classifications,
not raw node IDs, session IDs, URLs, tokens, payloads, logs or file paths. Do not send any raw status response,
enrollment file, .env file, Keychain output or journal.</p>
<p><code>PUBLIC_RECORD_VALIDATED</code> means public-file consistency only.
<code>AUTHORIZATION_REQUIRED_NOT_EVIDENCE_OF_DOWN</code> leaves mirror status unknown.
Mirror counters, if readable, remain receiver-reported acknowledgements, not independently verified retained receipts.</p>
<p>Every result keeps <code>productionReady: false</code>. We must separately compare the public fingerprints with
authenticated production enrollment records and verify fresh signed receipt delivery.
Do not enroll, enable mirroring, rotate keys, clear queues or restart services to make the result green.</p></section>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use Copy."}};</script></html>`;
}
module.exports = { build, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Telemetry-ReadOnly-Check.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
