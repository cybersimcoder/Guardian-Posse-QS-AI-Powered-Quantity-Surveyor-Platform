"""Prepare WI-SIGN-17 without staging files or running native signature tools."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_ONLY_SIGNATURE_INSPECTION"
MODULES = ("inspect_mac_node_candidate", "inspect_mac_node_archive",
           "mac_node_signature_tools", "stage_mac_node_signature")


def build():
    sources = {name: (HERE / (name + ".py")).read_text() for name in MODULES}
    packed = gzip.compress(json.dumps(sources, sort_keys=True).encode(), mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("        " + repr(encoded[i:i+100])
                               for i in range(0, len(encoded), 100)) + "\n    )"
    return f"""python3 -I -B - <<'{MARKER}'
import base64, gzip, hashlib, json, sys, types
print("{MARKER}_BEGIN", flush=True)
phase = "PYTHON_AND_PAYLOAD"
try:
    if sys.version_info < (3, 9):
        raise ValueError("PYTHON")
    packed = base64.b64decode({literal}, validate=True)
    if hashlib.sha256(packed).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    sources = json.loads(gzip.decompress(packed))
    names = {list(MODULES)!r}
    if set(sources) != set(names):
        raise ValueError("MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(sources[name], "<embedded-" + name + ">", "exec"), module.__dict__)
    phase = "NODE_ONLY_STAGING_AND_SIGNATURE_INSPECTION"
    result = sys.modules["stage_mac_node_signature"].stage_and_inspect({pin!r})
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-only-signature-inspection.v1",
        "status":"STOPPED_NODE_ONLY_STAGING", "phase":phase,
        "reason":"EMBEDDED_PHASE_PREREQUISITE_FAILED",
        "nodeExecuted":False, "signingPerformed":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Proposed Node-only staging and signature inspection</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Node-only staging and existing-signature inspection</h1>
<p class="warning"><strong>WI-SIGN-17 — PREPARED ONLY. Separate Mac-side execution approval required.</strong>
Do not paste this command until that approval is explicit. Preparing this handoff
has not staged Node or checked its Apple signature. This phase is not read-only:
if separately approved and run, it creates one new private directory, one
non-executable Node file and one evidence receipt. It never runs Node.</p>
<section><h2>Numbered operator procedure — only after separate execution approval</h2><ol>
<li>Use the same Apple Silicon MacBook, normal non-root operator account and existing
Python 3.9+. No sudo or package installation. Keep the host idle.</li>
<li>Preserve the working Hub, installed LSOA, retained build Z5LE81,
existing app stage, archive and all earlier reports. Do not repeat downloads,
builds, baseline/key probes, app staging or syntax review.</li>
<li>Open a fresh Terminal tab at the normal prompt; exit a log viewer with q first.
Use the single Copy button and paste once, only after execution approval.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and
<code>{MARKER}_END</code>. The JSON includes the private stage location.</li>
<li>Stop on success or failure. Preserve any partial stage and receipt.
Do not retry, delete, repair, activate, run Node or run the parser.</li></ol></section>
<section><h2>Proposed command — not authorized to run by preparation approval</h2>
<button id="copy" type="button">Copy proposed phase command</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact input, write scope and limits</h2>
<p>Only archive input:
<code>~/GuardianPosse-Node-archive-review.tz37oji3/node-v22.23.5-darwin-arm64.tar.gz</code>,
50,004,868 bytes, SHA-256
<code>e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d</code>.
No acquisition-receipt content, installed runtime or application is read.</p>
<p>Reuses the explicit header guards, self-test and positive-counter invariants.
Each scan is limited to 512 MiB expanded data, 30,000 headers, 256 MiB/member,
64 KiB/metadata header and 512-character paths. The whole data phase has a
180-second cooperative deadline; blocked OS reads are not forcibly cancelled.</p>
<p>Before creating a stage, validates the entire archive and exact Node member,
then rehashes the archive. Creates a fresh
<code>~/GuardianPosse-Node-signature-review.&lt;random&gt;</code> directory, mode
<code>0700</code>. The sole staged member is
<code>node-v22.23.5-darwin-arm64/bin/node</code>, written as <code>node</code>,
mode <code>0600</code>: it is data, not an activated executable.
Requires 113,024,160 bytes and SHA-256
<code>ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8</code>.
No npm, npx, corepack or archive links are created or followed.
Full link-graph resolution remains unqualified.</p>
<p>A second guarded archive scan writes only that member; its observations must
match the first scan. Rehashes the archive and staged binary before signature
inspection, and rehashes the staged binary afterward. Rechecks file/ancestor
identity, ownership and modes. Creation of the new stage necessarily changes
home-directory metadata; only its expected size/time/link-count changes are
allowed at that creation boundary. No existing permissions are repaired.</p>
<h2>Signature operations — not signing</h2>
<p>Checks the root-owned, non-writable system tool path, then invokes only
<code>/usr/bin/codesign --display --verbose=4 &lt;staged-node&gt;</code> and
<code>/usr/bin/codesign --verify --strict --verbose=2 &lt;staged-node&gt;</code>.
No shell, inherited app credentials, stdin, Node execution, Keychain credential
probe, signing, certificate export, Gatekeeper assessment, notarization or
network submission. Each tool call has a 20-second deadline, 64 KiB combined
output cap and process-group termination. Only bounded sanitized fields and exit
statuses are returned, not raw output or local absolute paths.</p>
<p>System trust services/caches may be used by codesign; this is not an OS-wide
zero-network or zero-write guarantee. No <code>security</code>,
<code>spctl</code>, <code>stapler</code>, signing or trust-repair fallback is run.
Missing/invalid signatures, tool failure, timeout, excess output or changed bytes
stop the phase. Ad-hoc signatures remain labeled even if strict verification passes.</p>
<h2>Configuration-management evidence checklist</h2><ul>
<li>Retain this HTML and command/payload pins, marked JSON and earlier reports.</li>
<li>Retain archive checksum, guard self-test, counter and member observations.</li>
<li>Retain stage location, binary hash/size/mode and signature display/verification findings.</li>
<li>Retain <code>inspection-receipt.json</code> (mode <code>0600</code>) and
its SHA-256 from Terminal JSON. The receipt is an unsigned record, not attestation.</li>
<li>On failure, retain the phase/reason and any incomplete file; receipt failure
is explicit. No automatic cleanup, retry or activation occurs.</li></ul>
<p><code>NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED</code>
means staged-byte checks and strict signature verification passed, not that the
expected publisher was approved. Publisher identity pinning, resolved/transitive
dependencies, runtime version/startup, parser behavior, public-content review,
app signing, PKG signing, notarization, installation and release acceptance stay open.
The working Hub, installed LSOA, retained builds, existing app stage, Homebrew,
PATH, identities, trust/quarantine and services are not modified.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Do not paste until separate Mac-side execution approval.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Copy manually only when needed; execution still requires separate approval.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("NODE_SIGNATURE_HANDOFF_PREPARED_NOT_EXECUTED")
