"""WI-SIGN-13 focused, self-contained read-only native candidate handoff."""
import argparse
import base64
import gzip
import hashlib
import html
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_CANDIDATE_BYTES"


def build():
    packed = gzip.compress((HERE / "inspect_mac_node_candidate.py").read_bytes(), mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("        " + repr(encoded[i:i+100])
                               for i in range(0, len(encoded), 100)) + "\n    )"
    return f"""python3 -I -B - <<'{MARKER}'
import base64, gzip, hashlib, json, sys
print("{MARKER}_BEGIN", flush=True)
phase = "PYTHON_AND_PAYLOAD"
try:
    if sys.version_info < (3, 9):
        raise ValueError("PYTHON")
    packed = base64.b64decode({literal}, validate=True)
    if hashlib.sha256(packed).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    scope = {{"__name__": "embedded_candidate_inspector"}}
    exec(compile(gzip.decompress(packed), "<embedded-candidate-inspector>", "exec"), scope)
    phase = "CANDIDATE_INSPECTION"
    result = scope["inspect"]()
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-candidate-byte-inspection.v1",
        "status":"STOPPED_NODE_CANDIDATE_INSPECTION", "phase":phase,
        "reason":"EMBEDDED_INSPECTION_PREREQUISITE_FAILED",
        "nodeExecuted":False, "parserExecuted":False, "runtimeCopied":False,
        "permissionsChanged":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    command_hash = hashlib.sha256(command.encode()).hexdigest()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Inspect the existing Node candidate without execution</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Inspect the existing Node candidate — no execution</h1>
<p class="warning"><strong>WI-SIGN-13 — read-only byte and metadata inspection.</strong>
This reads one executable and its exact local installation receipt, not application code.
It does not launch Node or system inspection tools, copy files, install anything,
change permissions, repair Homebrew or authorize the runtime.</p>
<section><h2>Numbered operator procedure</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account, without sudo.</li>
<li>Open a fresh Terminal tab at its normal shell prompt using existing Python 3.9+.
If a log viewer is open, exit it with q first. Keep the host idle during inspection.</li>
<li>Read the exact scope below, then use the single Copy button and paste once.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and <code>{MARKER}_END</code>.</li>
<li>Preserve every result, including a refusal. Do not retry, run Node, rerun syntax
review, copy a runtime, chmod Cellar or rebuild Z5LE81.</li></ol></section>
<section><h2>Copy this phase only</h2>
<button id="copy" type="button">Copy read-only candidate inspection</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact scope and limits</h2>
<p>Reads <code>/opt/homebrew/Cellar/node@22/22.23.1/bin/node</code> once, up to
256 MiB, retaining only its header/load-command prefix in memory for interpretation.
Reads at most 1 MiB from the sibling formula directory's <code>INSTALL_RECEIPT.json</code>.
Both reads share a 30-second cooperative deadline; blocked OS calls are not forcibly interrupted.
No directory enumeration or symlink following is permitted.</p>
<p>Records SHA-256, byte count, ownership/modes and change checks. Parses only thin ARM64
Mach-O declarations: at most 4 MiB and 4,096 load commands. Returns sanitized declared
library/rpath references without reading their targets. A signature command is not signature
verification. Receipt output is restricted to its hash/metadata and two boolean bottle facts;
raw receipt text is never returned.</p>
<p>The known group-writable <code>/opt/homebrew/Cellar</code> ancestor is allowed
for this diagnostic read only and remains visible. Other group-writable inputs,
world-writable inputs, unexpected owners, symlinks and hardlinked leaves stop their read.
This does not weaken or modify the original parser selector.</p>
<h2>Evidence checklist and interpretation</h2>
<p>Retain the handoff pins, status/phase/reason, binary hash and byte count, ancestry,
header/load-command findings and receipt observation. Missing or refused receipt evidence
is a provenance gap, not a reason to install anything. Hashes and local receipts are
not publisher signatures. The path label is not actual Node version or retained-build provenance.</p>
<p><code>CANDIDATE_BYTES_OBSERVED_NOT_QUALIFIED</code> grants no execution or copying
authority. Startup, actual version, signature validity, dynamic-library resolution and
runtime closure remain unverified. Copying out of a writable ancestor cannot establish
trusted origin. All public-source, signing and release gates remain open.</p>
<p>The working Hub, installed LSOA app, retained builds, existing app stage, identities,
Keychain and services are untouched by the procedure. Trusted idle host assumed:
this is not a hostile-filesystem, OS sandbox, zero-write or zero-egress attestation.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Paste once in the MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Press Command+C, then paste once.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("CANDIDATE_INSPECTION_HANDOFF_PREPARED_NOT_EXECUTED")
