"""Prepare WI-SIGN-14 only. Rendering never acquires or runs the Node archive."""
import argparse
import base64
import gzip
import hashlib
import html
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_ARCHIVE_ACQUISITION"


def build():
    packed = gzip.compress((HERE / "acquire_mac_node_archive.py").read_bytes(), mtime=0)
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
    scope = {{"__name__": "embedded_archive_acquirer"}}
    exec(compile(gzip.decompress(packed), "<embedded-archive-acquirer>", "exec"), scope)
    phase = "ARCHIVE_ACQUISITION"
    result = scope["inspect"]()
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-archive-acquisition.v1",
        "status":"STOPPED_NODE_ARCHIVE_ACQUISITION", "phase":phase,
        "reason":"EMBEDDED_ACQUISITION_PREREQUISITE_FAILED",
        "nodeExecuted":False, "archiveExtracted":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Download and verify the pinned Node archive only</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Download and verify the pinned Node archive only</h1>
<p class="warning"><strong>WI-SIGN-14 — network download and new private files.</strong>
Unlike the previous read-only inspection, this command contacts nodejs.org and writes
the archive plus an unsigned local receipt into one new owner-only directory.
It does not extract, install or execute Node. Preparing this file did not run the download.</p>
<section><h2>Numbered operator procedure</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account, no sudo.
Use existing Python 3.9+ with HTTPS support. Nothing will be installed to satisfy prerequisites.</li>
<li>Open a fresh Terminal tab at the normal shell prompt. Exit a log viewer with q first.
Keep the host idle. Read the network/write scope and verification basis below.</li>
<li>If you approve that download and new-directory write, use the single Copy button
and paste the complete command once. Do not run earlier staging or parser commands.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and <code>{MARKER}_END</code>.</li>
<li>Stop afterward. Preserve the directory and any failure receipt/partial file.
No retry, extraction, double-click, Node startup, installation or cleanup is authorized.</li></ol></section>
<section><h2>Copy this phase only</h2>
<button id="copy" type="button">Copy archive download and verification</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact source, write scope and limits</h2>
<p>Downloads only <code>https://nodejs.org/dist/v22.23.5/node-v22.23.5-darwin-arm64.tar.gz</code>.
Expected archive SHA-256:
<code>e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d</code>.
No redirects, inherited proxies, cookies, package managers or installer tools are used.
Existing Python certificate trust is used; TLS failure stops, never repairs trust.</p>
<p>Creates <code>~/GuardianPosse-Node-archive-review.&lt;random&gt;</code> with mode 0700;
creates archive/receipt files with mode 0600. No chmod or existing-file overwrite.
The download starts as <code>.tar.gz.partial</code>; only a matching streamed hash and
matching saved-byte recheck allow its rename to the exact archive filename.
The other output is <code>acquisition-receipt.json</code>. Failures preserve partial bytes.</p>
<p>The archive is about 50 MB in the vendor listing, capped at 128 MiB here.
Requires a bounded Content-Length; refuses truncation and size/hash mismatches.
Download plus recheck has a 180-second cooperative deadline and 20-second socket timeout;
these are not hard OS cancellation guarantees. No automatic retry or resume.</p>
<h2>Verification basis — do not overstate it</h2>
<p>The Mac computes SHA-256 against the exact digest authenticated during the preceding
Linux-workspace source review. That review verified the official signed manifest with
releaser fingerprint <code>5BE8A3F6C8A5C01D106C0AD820B1A390B168D356</code>.
<strong>This command does not repeat PGP verification on the Mac.</strong>
It relies on that review and delivery of this pinned handoff; embedded hashes are not signatures.
No GPG installation, key import or new Mac keyring is needed or attempted.</p>
<p>Retain command/payload pins, source URL, expected/observed archive hashes, byte count,
new review-directory label, saved-byte result and local receipt.
<code>ARCHIVE_SHA256_VERIFIED_NOT_EXTRACTED</code> is archive acquisition evidence only:
not actual runtime version, native architecture, dependency closure, Apple signature,
notarization, startup, execution authority or release readiness.</p>
<p>Homebrew, PATH, the working Hub, installed LSOA app, retained builds, existing app stage,
identities, Keychain and services are not modified. No archive contents are inspected,
loaded or executed. Filesystem/network observations assume a trusted idle host.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. If you approve the stated download/write scope, paste once in MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Press Command+C, then paste once only if you approve the stated scope.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("ARCHIVE_ACQUISITION_HANDOFF_PREPARED_NOT_EXECUTED")
