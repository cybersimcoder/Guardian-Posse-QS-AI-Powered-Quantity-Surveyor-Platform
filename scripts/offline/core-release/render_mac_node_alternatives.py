"""One phase-specific HTML for WI-SIGN-12; no native executable invocation."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_NODE_ALTERNATIVES_METADATA_ONLY"
MODULES = ("review_mac_node_prerequisites", "locate_mac_node_alternatives")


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
    phase = "HOST_AND_BOUNDED_METADATA"
    result = sys.modules["locate_mac_node_alternatives"].inspect()
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.node-alternative-locator.v1",
        "status":"STOPPED_NODE_ALTERNATIVE_OBSERVATION", "phase":phase,
        "reason":"HOST_OR_EMBEDDED_LOCATOR_PREREQUISITE_FAILED",
        "nodeExecuted":False, "parserExecuted":False, "executableBytesRead":0,
        "retainedBuildRead":False, "runtimeCopied":False, "permissionsChanged":False,
        "dependenciesInstalled":False, "releaseReady":False}}), flush=True)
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
<title>MacBook — Locate existing alternative Node candidates</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>MacBook: locate existing alternative Node candidates</h1>
<p class="warning"><strong>WI-SIGN-12 — names, links and permission metadata only.</strong>
No Node/parser/package manager is executed and no executable bytes or headers are read.
Nothing is installed, copied, selected, relinked, repaired or granted execution authority.</p>
<section><h2>Continue without repeating completed work</h2>
<p>The prior observations found a group-writable Homebrew Cellar ancestor and a global
Node path labeled 20.20.2. Do not chmod Cellar, relink Node or rebuild Z5LE81.
This locator does not repeat the two standard-location check or touch retained builds/app stages.</p>
<h2>Numbered operator procedure — WI-SIGN-12</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account, without sudo.</li>
<li>Open a fresh Terminal tab using existing Python 3.9+. Read the limited search scope below.</li>
<li>Use the single Copy button and paste the complete command once.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and <code>{MARKER}_END</code>.</li>
<li>Keep all existing tools and permissions unchanged. Do not run a found candidate or rerun
the old syntax-review command. Candidate qualification requires a separate decision.</li></ol></section>
<section><h2>Copy the alternative locator only</h2>
<button id="copy" type="button">Copy alternative Node locator</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact bounded search scope</h2>
<ul><li>Eight fixed aliases: <code>opt/node/bin/node</code>, <code>opt/node@22/bin/node</code>,
<code>opt/node@24/bin/node</code> and <code>opt/node@26/bin/node</code> under
<code>/opt/homebrew</code> and <code>/usr/local</code>.</li>
<li>At most 24 sampled version names per existing safe root:
<code>~/.nvm/versions/node</code>, <code>~/.local/share/fnm/node-versions</code>,
<code>~/Library/Application Support/fnm/node-versions</code>,
<code>~/.volta/tools/image/node</code>. Only numeric version names are returned;
other names are counted and withheld. There is no recursive search.</li>
<li>NVM/Volta candidates use <code>&lt;version&gt;/bin/node</code>;
fnm uses <code>&lt;version&gt;/installation/bin/node</code>.
Up to one extra directory entry detects truncation: 25 examined entries per root,
at most 104 total candidate locations. A truncated sample is not a full inventory.</li></ul>
<p>Resolution is limited to those tool prefixes/roots and ancestors, 160 component steps
and 16 symlinks per path. Outside targets are withheld and not inspected.
Unsafe/shared or redirected version-manager roots are not listed. Home paths are returned
with <code>~</code>, not the account name. No PATH, project, whole-disk, credential or
package-cache search occurs.</p>
<h2>Interpretation and evidence checklist</h2>
<p><code>ALTERNATIVE_NODE_METADATA_OBSERVED_NOT_QUALIFIED</code> means observations were returned,
not that a usable alternative was found. Preserve root phases/reasons, truncation flags,
candidate link/permission observations and handoff pins.
Path labels do not establish actual Node version or association with the retained build.
No candidate is ranked, selected, executed, hashed or architecture-qualified.
Another Homebrew candidate can have the same unacceptable Cellar ancestor.</p>
<p>Preserve the earlier refusals, retained builds, app stage and installed LSOA app.
The original failure phase, 11-file content approval, runtime closure and native signing gates
remain open. This assumes a trusted idle host, not hostile-filesystem or zero-write OS attestation.
Checksums are not signatures.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Locator copied. Paste it once in the MacBook Terminal.';}}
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
    print("NODE_ALTERNATIVE_HANDOFF_PREPARED_NOT_EXECUTED")


if __name__ == "__main__":
    main()
