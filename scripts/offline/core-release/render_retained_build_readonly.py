"""Render a self-contained read-only Mac handoff, not a signed software release."""
import argparse
import base64
import gzip
import hashlib
import html
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent


def command(stage, receipt, source):
    if not (re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", stage) and
            re.fullmatch(r"[a-f0-9]{64}", receipt) and re.fullmatch(r"[a-f0-9]{40}", source)):
        raise ValueError("Explicit build folder, receipt hash and source commit required")
    packed = gzip.compress((HERE / "inspect_retained_build.py").read_bytes(), mtime=0)
    encoded = base64.b64encode(packed).decode()
    pin = hashlib.sha256(packed).hexdigest()
    # Isolated Python, no downloads, imports or writes of application/tool files.
    text = f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib
payload = base64.b64decode({encoded!r}, validate=True)
if hashlib.sha256(payload).hexdigest() != {pin!r}:
    raise SystemExit("STOP: review payload hash mismatch")
scope = {{"__name__": "retained_build_handoff"}}
exec(compile(gzip.decompress(payload), "<reviewed-readonly-inspector>", "exec"), scope)
from pathlib import Path
import json
print("GP_RETAINED_BUILD_READONLY_BEGIN")
result = scope["inspect"](Path.home(), {stage!r}, {receipt!r}, {source!r})
print(json.dumps(result, indent=2))
print("GP_RETAINED_BUILD_READONLY_END")
PY"""
    return text


def render(stage, receipt, source):
    text = command(stage, receipt, source)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GP retained Mac build — read-only byte check</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;margin:0;background:#edf2f6;color:#192b3e}}
main{{max-width:940px;margin:auto;background:white;padding:28px 22px 60px}}h1{{line-height:1.2}}
.notice{{padding:16px;border-left:5px solid #a66a16;background:#fff7e8}}textarea{{width:100%;
height:330px;font:13px/1.5 monospace;white-space:pre;box-sizing:border-box}}code{{overflow-wrap:anywhere}}
li{{margin:8px 0}}button{{padding:12px 18px;background:#155a86;color:white;border:0;font-size:16px}}
small{{display:block;overflow-wrap:anywhere;margin:12px 0}}@media print{{button,textarea{{display:none}}}}</style>
</head><body><main>
<p>Guardian Posse · WI-SIGN-27 · Read-only native handoff</p>
<h1>Check the completed Mac build without rebuilding it</h1>
<div class="notice"><strong>Not signing, installation or production approval.</strong>
The existing build remains untouched. This command reads and hashes files, then
prints a bounded metadata report. No keys, Keychain, package manager, application,
network operation or service changes are invoked.</div>
<h2>Exact retained candidate</h2>
<p>Folder: <code>~/{html.escape(stage)}</code><br>
Source commit: <code>{source}</code><br>Receipt SHA-256: <code>{receipt}</code></p>
<p>The receipt reports a Node 26.10.0 build; the separately qualified preparation
runtime is Node 22.23.5. The check records this difference, never converts it into
runtime approval or silently rebuilds. It also reports missing source-policy metadata.</p>
<h2>Run once on the same MacBook Pro and account</h2>
<ol><li>Keep the Mac idle and do not modify the retained build during inspection.</li>
<li>Use Copy command, open Terminal, paste and run. It uses the existing system
Python 3 in isolated mode and writes no script or receipt. If Python is unavailable,
stop rather than installing tools.</li>
<li>It may take several minutes to hash the inventoried outputs. Return only the
JSON between the BEGIN/END markers, not private logs or source contents.</li>
<li>If it stops, preserve the files and return its fixed reason. Do not change
permissions, delete folders or repeat prior signing probes to bypass a refusal.</li></ol>
<button type="button" id="copy">Copy command</button><span id="copy-status" role="status"></span>
<textarea id="command" readonly aria-label="Read-only Terminal command" spellcheck="false">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<h2>What it verifies</h2><ul>
<li>The original receipt bytes match the supplied pin, completion/source identity,
ARM64 metadata and recorded successful build steps.</li>
<li>Receipt-bound original/postbuild source and compiled-artifact inventory bytes match;
source path sets and declared artifact counts agree.</li>
<li>Every inventoried compiled artifact matches its recorded hash and size. Selected
root/API package manifests and lock/workspace metadata match the postbuild inventory.</li>
<li>Reads are bounded and reject linked file paths, group/world-writable inputs,
oversized inputs, unsafe paths and observed changes. No raw file contents are returned.</li></ul>
<h2>What it does not verify</h2><p>It does not inspect every source file, enumerate
all extra files, resolve dependency graphs, approve generated source changes, test
native ABI/runtime imports or verify Application/Installer signatures or notarization.
It does not independently attest the Mac, authenticate a supplied hash or resist a
hostile same-user process. The command and its hash delivered together are not an
independent signing trust root.</p>
<p><strong>Next gate:</strong> use the results to prepare the exact-source
dependency compatibility plan. Actual dependency copying/downloads, runtime
execution, assembly, signing and notarization remain separately scoped.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('copy-status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy the command manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage-name", required=True)
    parser.add_argument("--receipt-sha256", required=True)
    parser.add_argument("--source-commit", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    target = Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(render(args.stage_name, args.receipt_sha256, args.source_commit))
    print(target)
