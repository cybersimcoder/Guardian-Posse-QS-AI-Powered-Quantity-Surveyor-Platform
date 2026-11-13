"""Render WI-SIGN-11 as one self-contained Python-only metadata check."""
import argparse
import base64
import gzip
import hashlib
import html
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_PREREQUISITES_READ_ONLY"


def build():
    source = (HERE / "review_mac_node_prerequisites.py").read_bytes()
    packed = gzip.compress(source, mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    # Short physical lines also avoid an unnecessarily long pasted heredoc line.
    literal = "(\n" + "\n".join("        " + repr(encoded[i:i + 100])
                               for i in range(0, len(encoded), 100)) + "\n    )"
    command = f"""python3 -I -B - <<'{MARKER}'
import base64, gzip, hashlib, json, sys, types
print("{MARKER}_BEGIN", flush=True)
phase = "PYTHON_AND_PAYLOAD"
try:
    if sys.version_info < (3, 9):
        raise ValueError("PYTHON")
    packed = base64.b64decode({literal}, validate=True)
    if hashlib.sha256(packed).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    module = types.ModuleType("node_metadata_review")
    exec(compile(gzip.decompress(packed), "<embedded-node-metadata-review>", "exec"), module.__dict__)
    phase = "HOST_AND_NODE_METADATA"
    result = module.inspect()
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-prerequisite-observation.v1",
        "status":"STOPPED_NODE_PREREQUISITE_OBSERVATION", "phase":phase,
        "reason":"HOST_OR_EMBEDDED_OBSERVATION_PREREQUISITE_FAILED",
        "nodeExecuted":False, "parserExecuted":False, "retainedBuildRead":False,
        "dependenciesInstalled":False, "dependenciesCopied":False,
        "writeScope":"NO_APPLICATION_FILES_WRITTEN", "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
"""
    return command, pin


def render():
    command, pin = build()
    command_hash = hashlib.sha256(command.encode()).hexdigest()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Node prerequisites, without executing Node</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>MacBook: Node prerequisites without executing Node</h1>
<p class="warning"><strong>WI-SIGN-11 — metadata and eight-byte headers only.</strong>
This is a new diagnostic, not a retry of the failed syntax review.
It never launches Node, Acorn, the API, a package manager or a shell subprocess.
It changes no files, links, permissions, services, trust or keys.</p>
<section><h2>Continue from the failed review</h2>
<p>Preserve the <code>STOPPED_SYNTAX_REVIEW_NOT_APPROVED</code> JSON, Z5LE81,
both retained builds, the existing app stage and the installed LSOA app.
The original failure's phase and whether its parser ran remain unknown.</p>
<h2>Numbered operator procedure — WI-SIGN-11</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account. Do not use sudo.</li>
<li>Open a fresh Terminal tab and use the existing Python 3.9+. Do not install anything.</li>
<li>Use the single Copy button below and paste the complete command once.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and <code>{MARKER}_END</code>.</li>
<li>Preserve the result. Do not rerun the old syntax command, install/relink Node,
change permissions or remove quarantine attributes to force a pass.</li></ol></section>
<section><h2>Copy the prerequisite observation only</h2>
<button id="copy" type="button">Copy Node prerequisite check</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact read scope</h2>
<p>Only <code>/opt/homebrew/bin/node</code> and <code>/usr/local/bin/node</code>,
their link paths and resolved ancestor metadata are considered. There are no directory listings,
PATH/cache/nvm searches, retained-code reads, executable hashes or package-content scans.</p>
<p>Link resolution is limited to the Homebrew/local prefixes and their ancestors:
160 path-component steps and 16 symlinks per location. Outside/nonstandard paths are not
followed; their text is withheld. A safe regular executable may supply exactly one read
of at most eight bytes. Headers are classified, not printed as source text.
Unexpected permissions, changing paths, file types or errors are reported without repairs.</p>
<h2>Interpretation and evidence checklist</h2>
<p><code>NODE_PREREQUISITES_OBSERVED_NOT_EXECUTED</code> means observations were returned,
not that every location passed. Retain per-location phases, reasons, owner classes, modes,
link observations, header categories and the handoff pins.</p>
<p>The old selector stops at its first existing target; it does not fall through an unsafe first
target to a compatible second one. The prediction remains unknown when an earlier observation
is incomplete. A matching header does not check Node version, startup, libraries, parser
behavior, signatures or runtime dependency closure, and cannot explain the older failure by itself.</p>
<p>This assumes an idle, trusted operator host, not hostile-filesystem attestation.
Python/macOS may perform ordinary bookkeeping; no zero-write OS guarantee is made.
Checksums are not signatures. The 11-file content review and native signing-tool gates remain open.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Prerequisite check copied. Paste it once in the MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Press Command+C, then paste it once.';}}
}});</script></body></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("NODE_PREREQUISITE_HANDOFF_PREPARED_NOT_EXECUTED")


if __name__ == "__main__":
    main()
