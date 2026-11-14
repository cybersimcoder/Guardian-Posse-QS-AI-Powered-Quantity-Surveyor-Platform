"""WI-SIGN-16: corrected explicit-header read-only archive inspection."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_ARCHIVE_INSPECTION_CORRECTED"
MODULES = ("inspect_mac_node_candidate", "inspect_mac_node_archive")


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
    phase = "SAVED_ARCHIVE_INSPECTION"
    result = sys.modules["inspect_mac_node_archive"].inspect()
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-archive-inspection.v2",
        "status":"STOPPED_NODE_ARCHIVE_INSPECTION", "phase":phase,
        "reason":"EMBEDDED_INSPECTION_PREREQUISITE_FAILED",
        "nodeExecuted":False, "filesExtractedToDisk":False,
        "networkRequested":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Corrected read-only Node archive inspection</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Corrected saved Node archive inspection — no extracted files</h1>
<p class="warning"><strong>WI-SIGN-16 — corrected read-only, in-memory inspection.</strong>
No new download, files, Node/parser execution, runtime copying, installation,
permission repair or trust modification. Preserve the earlier report with the zero
header count. This corrected command uses an explicit header loop and a new marker;
it is not the earlier inspection or download command.</p>
<section><h2>Numbered operator procedure</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account with existing Python 3.9+.
No sudo, package installation or changes to Homebrew.</li>
<li>Open a fresh Terminal tab at the normal shell prompt; exit any log viewer with q first.
Keep the host idle. Leave the saved archive in its existing review directory.</li>
<li>Use the single Copy button and paste once. Do not run the earlier download,
staging, build or parser commands again.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and <code>{MARKER}_END</code>.</li>
<li>Stop after success or failure. Preserve the archive and earlier receipt;
do not retry, extract, install, run Node or start the syntax review.</li></ol></section>
<section><h2>Copy this inspection phase only</h2>
<button id="copy" type="button">Copy corrected read-only inspection</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact input and bounds</h2>
<p>Reads only
<code>~/GuardianPosse-Node-archive-review.tz37oji3/node-v22.23.5-darwin-arm64.tar.gz</code>
and its ancestor metadata. Requires the returned 50,004,868-byte size and SHA-256
<code>e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d</code>.
No path discovery, directory enumeration, receipt-content read or fallback download.</p>
<p>Checks the compressed hash before and after inspection and compares file/ancestor identities.
Decompresses in memory, bounded to 512 MiB, 30,000 tar headers, 256 MiB per ordinary member,
64 KiB per extended-metadata header and 512 characters per returned path.
Uses a 180-second cooperative deadline, not forced cancellation of blocked OS reads.</p>
<p>Before opening the archive, runs a tiny in-memory header-guard self-test.
Every physical 512-byte header is counted and bounded explicitly before any extended
metadata body is read; no TarFile iteration or subclass hook is used.
Success requires positive counters and
<code>headerCount = entryCount + metadataHeaderCount</code>, with
<code>ordinaryHeaderCount = entryCount</code>.
Any inconsistency stops rather than reporting success. Python version/implementation
are returned without interpreter paths. Unsupported PAX metadata stops for review.</p>
<p>Refuses unsafe/out-of-root paths, duplicates/case collisions, unsupported device/sparse
entries, privileged modes and lexically escaping links. Returns counts and at most
24 path samples and 16 link samples. Parent type conflicts are checked.
Link targets are not followed and the complete link graph is not resolved:
these observations are not extraction approval.</p>
<p>Reads only the exact regular <code>node-v22.23.5-darwin-arm64/bin/node</code>
member into the Node inspection path: its full member hash plus a prefix of at most
4 MiB + 32 bytes for Mach-O interpretation. Other member bodies are skipped as
stream data, not imported or executed. No archive member is written to disk.</p>
<h2>Evidence checklist and interpretation</h2>
<p>Retain handoff pins, status/phase/reason, archive hash, entry/header/type counts,
metadata/ordinary counts, self-test/invariant results, Python version/implementation,
samples, Node member hash/size/mode, ARM64/header and declared library/rpath findings.
Nonstandard library references may be withheld by the conservative string filter.</p>
<p><code>ARCHIVE_INSPECTED_IN_MEMORY_NOT_EXECUTION_QUALIFIED</code> is an observation,
not runtime or extraction approval. A signature command is not Apple signature
verification. Library declarations are not resolved targets or transitive closure;
actual version/startup and parser behavior remain unknown.</p>
<p>The checksum relies on the prior workspace signature-verified manifest; no fresh Mac PGP
verification occurs. The working Hub, installed LSOA app, retained builds, app stage,
Homebrew, PATH, identities, Keychain and services remain outside this procedure.
Trusted idle host assumed; ordinary OS bookkeeping is not a zero-write guarantee.</p></section>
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
    print("ARCHIVE_INSPECTION_HANDOFF_PREPARED_NOT_EXECUTED")
