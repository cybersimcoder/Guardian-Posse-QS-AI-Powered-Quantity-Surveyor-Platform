"""WI-SIGN-18 preparation only: embed exact read-only sources and public review."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_READ_ONLY_QUALIFICATION"
MODULES = ("inspect_mac_node_candidate", "mac_node_readonly_inputs",
           "mac_node_compatibility", "review_mac_node_qualification")
SOURCE_REVIEW = HERE / "NODE_PUBLISHER_SOURCE_REVIEW.json"


def build():
    payload = {"modules": {name: (HERE / (name + ".py")).read_text() for name in MODULES},
               "sourceReview": json.loads(SOURCE_REVIEW.read_text())}
    packed = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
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
    payload = json.loads(gzip.decompress(packed))
    if set(payload) != {{"modules", "sourceReview"}}:
        raise ValueError("PAYLOAD_FIELDS")
    sources = payload["modules"]
    names = {list(MODULES)!r}
    if set(sources) != set(names):
        raise ValueError("MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(sources[name], "<embedded-" + name + ">", "exec"), module.__dict__)
    phase = "EXISTING_STAGE_READ_ONLY_REVIEW"
    result = sys.modules["review_mac_node_qualification"].review({pin!r}, payload["sourceReview"])
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-read-only-qualification.v1",
        "status":"STOPPED_NODE_READ_ONLY_REVIEW", "phase":phase,
        "reason":"EMBEDDED_REVIEW_PREREQUISITE_FAILED",
        "nodeExecuted":False, "filesWrittenByThisProcedure":False,
        "subprocessInvoked":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    sources = json.loads(SOURCE_REVIEW.read_text())["sources"]
    references = "".join(f'<li><a href="{html.escape(item["url"], quote=True)}">'
                         f'{html.escape(item["title"])}</a>: {html.escape(item["finding"])}</li>'
                         for item in sources)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Proposed existing-stage read-only Node qualification</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small,a{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Existing-stage read-only Node review</h1>
<p class="warning"><strong>WI-SIGN-18 — PREPARED ONLY. Separate Mac-side execution approval required.</strong>
Do not paste before that approval. This command reads existing bytes and prints JSON only:
no files, permissions or services are changed by the procedure. It never runs Node,
the parser, codesign or another subprocess.</p>
<section><h2>Numbered operator procedure — after separate approval only</h2><ol>
<li>Use the same Apple Silicon MacBook and non-root operator with existing Python
3.9+. No sudo, package installation, download, rebuild, new staging or key probe.</li>
<li>Preserve the working Hub, installed LSOA, retained builds, app stage, archive
and reports. Leave <code>~/GuardianPosse-Node-signature-review.hsg6gr4z</code> unchanged.</li>
<li>After separate approval, open a fresh Terminal tab at the normal prompt.
Exit a log viewer with q first. Use the single Copy button and paste once.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and
<code>{MARKER}_END</code>.</li>
<li>Stop on success, unresolved findings or failure. No automatic retry, repair,
restaging, deletion, executable-bit activation or Node/parser execution.</li></ol></section>
<section><h2>Proposed command — not authorized by preparation approval</h2>
<button id="copy" type="button">Copy proposed read-only review</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact input scope and bounds</h2>
<p>Reads only <code>node</code> and <code>inspection-receipt.json</code> inside
<code>~/GuardianPosse-Node-signature-review.hsg6gr4z</code>, their ancestor metadata,
and public OS metadata at <code>/System/Library/CoreServices/SystemVersion.plist</code>
with its ancestor metadata. No directory enumeration, archive read, runtime
discovery, library-target lookup or application/configuration read.</p>
<p>Requires Node size 113,024,160 bytes and SHA-256
<code>ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8</code>,
and receipt SHA-256
<code>5f9d0978b2fb68aa6d314c37a13a73a9a7806eb7be8defbcc312c80ebde33abf</code>.
Both must be operator-owned single-link regular files in mode <code>0600</code>;
the existing stage must be operator-owned mode <code>0700</code>.
Symlinked, writable or changed ancestry stops review. No permissions are repaired.</p>
<p>The receipt is hashed before bounded JSON parsing, including duplicate-key
refusal and validation against the WI-SIGN-17 payload/Node/archive bindings.
It remains an unsigned historical observation, not instructions or authority.</p>
<p>Reads in at most 64 KiB chunks. Node hashing is bounded to its pinned size;
only 4 MiB + 32 bytes are retained for Mach-O interpretation. Receipt and OS plist
reads are each bounded to 64 KiB. Load commands are bounded to 4 MiB and 4,096
commands; build-tool records to 32. A 120-second cooperative deadline does not
forcibly cancel blocked OS reads. Rehashes Node and receipt after review and
rechecks their metadata plus OS-file ancestry. Prints JSON only; no new receipt.</p>
<h2>Publisher identity — unresolved, not self-approved</h2>
<p>The workspace reviewed the public sources below on 2026-11-13. No adequate
independent expected Team ID was established in those sources; this does not
prove none exists. The observed <code>HX7739G8FX</code>, a second copy of the same
archive, third-party documentation and user-submitted issue reports are not used
as their own identity authority. This handoff therefore performs no additional
signature-tool invocation or invented identity requirement.</p>
<p>The checksum-bound WI-SIGN-17 receipt supplies only the historical strict
signature result and observed signer. Prior manifest-backed exact-byte provenance
is separate. Publisher approval remains <code>UNRESOLVED</code>.</p>
<ul>{references}</ul>
<h2>Compatibility and dependency findings</h2>
<p>Parses thin ARM64 <code>MH_EXECUTE</code> metadata, declared libraries/rpaths,
and <code>LC_BUILD_VERSION</code> or <code>LC_VERSION_MIN_MACOSX</code> when present.
Malformed, conflicting or non-macOS platform metadata stops review.
A missing minimum-OS command stays unresolved, not guessed from build documentation.
Compares the declared minimum to the host OS version and reports MET, NOT_MET or
UNRESOLVED. That version predicate is not startup or runtime qualification.</p>
<p>Library declarations remain unresolved: Apple system libraries may be supplied
by the dyld shared cache. No missing-path inference, shared-cache scan, transitive
dependency resolution or dynamic loader execution occurs.
Dependency closure and runtime acceptance stay unverified.</p>
<h2>Configuration-management evidence checklist</h2><ul>
<li>Retain this HTML's command/payload pins and marked returned JSON.</li>
<li>Retain receipt/Node hash-size bindings and final input recheck result.</li>
<li>Keep historical signature findings separate from the publisher-source review.</li>
<li>Retain minimum-OS command/source, SDK/host version and version-gate status.</li>
<li>Retain explicit unresolved publisher and dependency-closure gates.</li></ul>
<p><code>READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES</code> is the honest
completion status when the reads and checks finish. It is not publisher approval,
runtime approval, Gatekeeper/notarization acceptance, app/PKG qualification or a
release-ready verdict. No new authority is granted, including when the minimum-OS
version gate is MET. A NOT_MET version gate remains an explicit adverse finding.</p>
<p>Trusted idle host assumed. No network request, subprocess, credential probe,
signing, trust/quarantine change or application write is performed by this procedure.
Ordinary Python/OS bookkeeping is not an OS-wide zero-write attestation.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Do not paste until separate Mac-side execution approval.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Copy manually when needed; execution still requires separate approval.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("NODE_READ_ONLY_HANDOFF_PREPARED_NOT_EXECUTED")
