import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURE } from "./check-mac-nucleus-single-host.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = fs.readFileSync(path.join(root, "scripts/offline/check-mac-nucleus-single-host.mjs"), "utf8");
const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=module - --approved-local-fixture <<'GP_SINGLE_HOST_NC2'\n${source}\nGP_SINGLE_HOST_NC2\n`;
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — single-host synthetic NC2 test</title>
<style>
body{margin:0;background:#f5f7fa;color:#17212b;font:16px/1.55 system-ui,sans-serif}
main{max-width:900px;margin:30px auto;background:white;padding:30px;border:1px solid #d7dfe7;border-radius:10px}
h1{font-size:27px;line-height:1.2}h2{font-size:21px}.notice{padding:16px;background:#fff7e6;border-left:4px solid #9a5b00}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace;background:#f0f3f6;padding:16px;max-height:550px;overflow:auto}
button{font:inherit;padding:12px 20px;background:#174b73;color:white;border:0;border-radius:6px;cursor:pointer}
button:focus-visible{outline:3px solid #d77b00;outline-offset:3px}
@media(max-width:650px){main{margin:0;padding:20px;border:0;border-radius:0}}
</style></head><body><main>
<h1>Mac Hub: one synthetic NC2 text test</h1>
<div class="notice"><strong>Operator authorization required before execution. NOT_READY.</strong>
This is a diagnostic runbook, not an installer or a signed release. Review first; run once only after approving the fixture operation.</div>
<h2>What this tests</h2>
<p>The existing ARM64 MacBook Pro API compresses one ${Buffer.byteLength(FIXTURE).toLocaleString("en-US")}-byte, explicitly synthetic text fixture.
A separate bounded decoder in this diagnostic process restores it in memory and checks byte equality and SHA-256.</p>
<p>Uses exactly one POST to <code>http://127.0.0.1:18080/api/nucleus/compress-transfer</code>.
Requires the previously observed Node PID 2701 to remain the listener. No retries or endpoint fallbacks.
Missing route, denied access, redirects, oversized responses or an unexpected codec contract stop the test.</p>
<h2>Effects and exclusions</h2>
<p>The normal API operation may advance embedded codec counters and mint a transfer receipt.
Existing API request logging can also occur. The checker itself writes no files and reads no Keychain,
private keys, environment files, primary queues or codec sequence-state files.</p>
<p>No calls to the field encoder/decoder on 7340/7341, no session reset, codebook activation,
installer, account enrollment, source checkout update, routing change, router/modem modification or drone command.
The API implementation currently reviewed runs this NC2 path in process; loaded native runtime bytes remain unverified.</p>
<h2>Limits</h2>
<ul><li>First synthetic text round-trip only; not representative router, Leica imagery or point-cloud data.</li>
<li>Does not exercise the 7341 field decoder, establish signed receipt acceptance or test SpiderClaw compliance.</li>
<li>Codec bytes, base64 characters and HTTP JSON body bytes are distinct metrics.
No Ethernet/wire savings, capacity, sustained throughput or customer production acceptance is asserted.</li>
<li>No Codebook is activated or qualified. Hosted enrollment and ownership remain separate gates.</li></ul>
<h2>Run on the Mac after approval</h2>
<p>Use the normal logged-in user, never sudo. Copy the complete command and run once.
Do not install or restart anything to make a refusal pass.</p>
<button type="button" id="copy">Copy complete Mac command</button>
<p id="copy-status" role="status" aria-live="polite"></p>
<details><summary>Review the tested command</summary><pre id="command">${escape(command)}</pre></details>
<h2>Return only JSON</h2>
<p>A successful result is <code>LOCAL_SYNTHETIC_TEXT_ROUNDTRIP_PASS</code> with exact-byte equality
and matching hashes; readiness still remains <code>NOT_READY</code>.
If blocked or failed, stop and return the JSON. Do not bypass authentication, retry, reset or change services.
No compressed response, key, token or raw error belongs in chat.</p>
<p>Workspace verification: eight focused tests passed, using the actual source NC2 encoder and independent diagnostic decoder.
Includes contract/size/equality failures, HTTP denial, malformed/oversized responses, strict decoding and non-Mac refusal.
Physical Mac execution remains unverified.</p>
</main><script>
document.getElementById("copy").addEventListener("click",async()=>{
 const code=document.getElementById("command"),status=document.getElementById("copy-status");
 try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(code.textContent);status.textContent="Copied. Run once on the Mac, only after authorization."}
 catch{document.querySelector("details").open=true;const range=document.createRange();range.selectNodeContents(code);
 const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);status.textContent="Command selected. Press Command-C after reviewing and approving the scope."}
});
</script></body></html>`;
const output = path.join(root, "docs/offline-edition/generated/MAC_HUB_SINGLE_HOST_NUCLEUS_TEST.html");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html);
console.log("Rendered single-host synthetic NC2 operator runbook; physical execution requires separate approval.");
