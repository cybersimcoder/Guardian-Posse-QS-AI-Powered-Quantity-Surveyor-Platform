"""Create one in-memory, read-only retained-dependency check for the MacBook."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import re

from review_mac_app_stage import validate_expected

HERE = Path(__file__).resolve().parent
MODULES = ("packaging_inputs", "build_mac_hub_pkg", "mac_app_inputs",
           "review_mac_app_stage", "stage_mac_hub_app", "review_retained_mac_dependencies")
MARKER = "GP_RETAINED_DEPENDENCY_READ_ONLY"


def build(expected, folder, external_imports=False):
    validate_expected(expected)
    if not re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", folder):
        raise ValueError("invalid retained build folder")
    names = (*MODULES, "scan_mac_api_imports", "review_mac_api_imports") if external_imports else MODULES
    marker = "GP_RETAINED_API_IMPORTS_READ_ONLY" if external_imports else MARKER
    module_name = "review_mac_api_imports" if external_imports else "review_retained_mac_dependencies"
    schema = "gp.mac-hub.api-import-review.v1" if external_imports else "gp.mac-hub.retained-dependency-review.v1"
    payload = {name: (HERE / (name + ".py")).read_text() for name in names}
    raw = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
    pin = hashlib.sha256(raw).hexdigest()
    encoded = base64.b64encode(raw).decode()
    command = f"""python3 -I -B - <<'{marker}'
import base64, gzip, hashlib, json, os, platform, sys, types
from pathlib import Path
print("{marker}_BEGIN", flush=True)
try:
    if sys.version_info < (3, 9) or platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("HOST")
    raw = base64.b64decode({encoded!r}, validate=True)
    if hashlib.sha256(raw).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    payload = json.loads(gzip.decompress(raw))
    names = {list(names)!r}
    if set(payload) != set(names):
        raise ValueError("MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(payload[name], "<embedded-" + name + ">", "exec"), module.__dict__)
    home = Path.home()
    for ancestor in (home, *home.parents):
        if ancestor.is_symlink():
            raise ValueError("LINKED_HOME")
    if home.stat().st_uid != os.getuid() or home.stat().st_mode & 0o022:
        raise ValueError("HOME")
    expected = json.loads({json.dumps(expected, sort_keys=True)!r})
    result = sys.modules[{module_name!r}].inspect(home / {folder!r}, expected, {folder!r})
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":{schema!r},
        "status":"STOPPED_RETAINED_DEPENDENCY_REVIEW_NOT_APPROVED",
        "reason":"RETAINED_REVIEW_PREREQUISITE_OR_BYTE_CHECK_FAILED",
        "writeScope":"NO_APPLICATION_FILES_WRITTEN", "releaseReady":False,
        "dependenciesCopied":False, "dependenciesInstalled":False, "packagesExecuted":False,
        "signingPerformed":False, "keychainAccessed":False,
        "retention":"Preserve both retained builds and the existing app stage; do not repair or retry to force a pass."}}), flush=True)
    sys.exit(1)
finally:
    print("{marker}_END", flush=True)
{marker}
"""
    return command, pin


def render(expected, folder, external_imports=False):
    command, pin = build(expected, folder, external_imports)
    command_hash = hashlib.sha256(command.encode()).hexdigest()
    marker = "GP_RETAINED_API_IMPORTS_READ_ONLY" if external_imports else MARKER
    heading = "scan retained API import candidates" if external_imports else "inspect retained dependency availability"
    instruction = "WI-SIGN-09" if external_imports else "WI-SIGN-08"
    button = "Copy API import check" if external_imports else "Copy retained-dependency check"
    success = "STATIC_IMPORT_CANDIDATES_REVIEW_REQUIRED" if external_imports else "RETAINED_AVAILABILITY_INSPECTED_NOT_APPROVED"
    scope = ("""<p>This mode scans every inventoried <code>.js</code>, <code>.mjs</code> and
<code>.cjs</code> output below <code>artifacts/api-server/dist/</code>, including both required
API/worker entrypoints and lazy chunks. Bounds: 4,096 code files, 32 MiB per file,
256 MiB total; oversized inputs stop rather than being silently skipped.</p>
<p><strong>This is a conservative lexical candidate scan, not a JavaScript syntax parser.</strong>
It inventories literal import/export-from/dynamic-import/require candidates; classifies package
roots, Node builtin candidates and relative paths against the retained inventory; and reports
opaque templates, nonliteral loader calls and regex/division heuristic sites as review gaps.
Comments and ordinary strings are not intentionally treated as import code.</p>
<p>Results may contain false positives and omissions, including in template expressions,
regex grammar, aliased loaders and computed paths. A zero gap counter does not establish a complete
graph. No candidate alone establishes a mandatory package or authorizes omission of another package.
Optional requires, conditional exports, native modules, data assets and transitive dependencies
still need separate review. No package metadata or dependency store is scanned in this mode.</p>"""
             if external_imports else """<ul><li>Root/API/SDK <code>node_modules</code> and the internal <code>.pnpm</code> directory:
at most 2,048 immediate entries per location, counted by type without running them.</li>
<li>The retained build's <code>pnpm-store</code>: presence only; store contents are not enumerated.</li>
<li>Root/API/SDK declared runtime, optional and peer dependency names: at most 100 per manifest.
Only candidate package.json metadata along in-build ancestor lookup paths is inspected.</li>
<li>Relative aliases may be followed only within this retained build. Absolute links, escaped/private
targets, excessive link chains, unsafe ownership/modes and shared hardlinked metadata are reported without reading
those targets. No global caches or directories outside the selected build are inspected.</li></ul>""")
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — {heading}</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 22px;color:#182430;background:#f5f7fa}}
section{{background:white;border:1px solid #ccd4df;border-radius:8px;padding:22px;margin:20px 0}}
.warning{{border-left:5px solid #946000;background:#fff3d6;padding:16px}}code,small{{overflow-wrap:anywhere}}
textarea{{width:100%;height:240px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{font:inherit;background:#174e7a;color:white;border:0;border-radius:6px;padding:12px 18px;cursor:pointer}}
button:focus-visible{{outline:3px solid #b07800;outline-offset:3px}}small{{display:block}}</style></head>
<body><h1>MacBook: {heading}</h1>
<p class="warning"><strong>Read-only, one retained build only.</strong> No files are copied, installed or changed.
No package code, Node, pnpm or build command is executed. No Keychain access, signing, network request,
global-cache scan, app execution or service change is requested. Ordinary Python/macOS bookkeeping
is not a zero-write operating-system guarantee.</p>
<section><h2>Continue without restaging</h2>
<p>Retained folder: <code>~/{html.escape(folder)}</code><br>
Source commit: <code>{expected["sourceCommit"]}</code><br>
Expected retained receipt SHA-256: <code>{expected["retainedBuildReceiptSha256"]}</code></p>
<p>The existing app stage <code>{html.escape(expected["stageFolder"])}</code> is not read or modified.
Neither retained build is modified. Only the selected build is inspected;
the installed LSOA app, credentials and running services remain outside the inspection.
The command embeds its own review helpers in memory; it does not import retained package code or update Git.</p>
<h2>Numbered operator procedure — {instruction}</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account, without <code>sudo</code>.</li>
<li>Open a fresh Terminal tab. Exit any saved-log viewer with <code>q</code> first.</li>
<li>Use the existing Python 3.9+. If unavailable, stop; this handoff does not authorize installing it.</li>
<li>Keep the retained build idle. Copy the one command below and paste it once.
It rechecks retained inventory bytes and then inspects bounded metadata; allow it to finish.</li>
<li>Return only JSON between <code>{marker}_BEGIN</code> and <code>{marker}_END</code>.
Do not send package files, template contents, credentials, environment values or cache contents.</li></ol></section>
<section><h2>Copy this retained-dependency check only</h2>
<button id="copy" type="button">{button}</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Review procedure payload SHA-256: {pin}</small></section>
<section><h2>Scope and interpretation</h2>
<p><code>{success}</code> means the retained receipt,
source/build inventories and bytes matched the prior checksums, and the selected bounded inspection finished.
It does not mean dependencies are complete, frozen, approved, signed or ready to copy.</p>
{scope}
<p>The JSON contains relative paths, package candidate metadata, hashes and status counts,
not package scripts or file contents. An absent candidate is not definitive Node resolution;
dependencies can be bundled or use other entrypoints. Package presence is not transitive/native-module
qualification or a verified lockfile closure. Metadata not covered by the retained inventories is an
availability observation, not previously approved release input.</p>
<p>These checks assume an idle, trusted operator host; they are not hostile-filesystem attestation.
Checksums are not release signatures or independent attestations. Native signing tools remain uninspected.</p>
<p>On refusal, preserve both retained builds and the existing app stage; return the sanitized result.
Do not restage, install dependencies, repair links, edit receipts or rerun to force a pass.
The prior 11-file local content checklist remains open and independent of this command.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Retained-dependency check copied. Paste it once in the MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Press Command+C, then paste it once in the MacBook Terminal.';}}
}});</script></body></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging-report", required=True)
    parser.add_argument("--retained-folder", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--external-imports", action="store_true",
                        help="scan inventoried API code outputs instead of dependency metadata")
    args = parser.parse_args()
    expected = json.loads(Path(args.staging_report).read_text())
    document = render(expected, args.retained_folder, args.external_imports)
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, "x", encoding="utf8") as stream:
        stream.write(document)
    print(json.dumps({"status": "RETAINED_DEPENDENCY_HANDOFF_PREPARED_NOT_EXECUTED",
                      "output": str(output), "signingPerformed": False}))


if __name__ == "__main__":
    main()
