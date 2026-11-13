"""Render one self-contained read-only review handoff for a reported Mac stage."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

from review_mac_app_stage import validate_expected

HERE = Path(__file__).resolve().parent
MODULES = ("packaging_inputs", "build_mac_hub_pkg", "mac_app_inputs", "review_mac_app_stage")


def build(expected):
    validate_expected(expected)
    # Ship reviewed helpers in the command; never load code from the Mac stage.
    payload = {name: (HERE / (name + ".py")).read_text() for name in MODULES}
    raw = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
    encoded = base64.b64encode(raw).decode()
    pin = hashlib.sha256(raw).hexdigest()
    command = f"""python3 -I -B - <<'GP_APP_STAGE_REVIEW_ONLY'
import base64, gzip, hashlib, json, os, platform, sys, types
from pathlib import Path
print("GP_APP_STAGE_REVIEW_ONLY_BEGIN", flush=True)
try:
    if sys.version_info < (3, 9) or platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("HOST")
    raw = base64.b64decode({encoded!r}, validate=True)
    if hashlib.sha256(raw).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    payload = json.loads(gzip.decompress(raw))
    names = {list(MODULES)!r}
    if set(payload) != set(names):
        raise ValueError("MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(payload[name], "<embedded-" + name + ">", "exec"), module.__dict__)
    expected = json.loads({json.dumps(expected, sort_keys=True)!r})
    home = Path.home()
    for ancestor in (home, *home.parents):
        if ancestor.is_symlink():
            raise ValueError("LINKED_HOME")
    if home.stat().st_uid != os.getuid() or home.stat().st_mode & 0o022:
        raise ValueError("HOME")
    result = sys.modules["review_mac_app_stage"].review(home / expected["stageFolder"][2:], expected)
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.app-stage-review.v1", "status":"STOPPED_REVIEW_NOT_APPROVED",
        "reason":"REVIEW_PREREQUISITE_OR_BYTE_CHECK_FAILED", "releaseReady":False,
        "inputApproval":"NOT_GRANTED", "signingPerformed":False, "buildPerformed":False,
        "writeScope":"NO_APPLICATION_FILES_WRITTEN",
        "retention":"Preserve the existing stage and builds; do not restage or repair to force a pass."}}), flush=True)
    sys.exit(1)
finally:
    print("GP_APP_STAGE_REVIEW_ONLY_END", flush=True)
GP_APP_STAGE_REVIEW_ONLY
"""
    return command, pin


def render(expected):
    command, pin = build(expected)
    command_hash = hashlib.sha256(command.encode()).hexdigest()
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — existing app stage review only</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 22px;color:#182430;background:#f5f7fa}}
section{{background:white;border:1px solid #ccd4df;border-radius:8px;padding:22px;margin:20px 0}}
.warning{{border-left:5px solid #946000;background:#fff3d6;padding:16px}}code{{overflow-wrap:anywhere}}
textarea{{width:100%;height:240px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{font:inherit;background:#174e7a;color:white;border:0;border-radius:6px;padding:12px 18px;cursor:pointer}}
button:focus-visible{{outline:3px solid #b07800;outline-offset:3px}}small{{display:block;overflow-wrap:anywhere}}</style>
</head><body><h1>MacBook: review the existing app stage</h1>
<p class="warning"><strong>Read-only review, not another staging command.</strong>
No application files are written. No build, app execution, Keychain access, tool installation,
network request, service change, signing, notarization or publication is requested.
Normal Python/macOS bookkeeping is not a zero-write operating-system guarantee.</p>
<section><h2>Continue from the successful stage</h2>
<p>Existing stage: <code>{html.escape(expected["stageFolder"])}</code><br>
Source commit: <code>{expected["sourceCommit"]}</code><br>
Expected proposal SHA-256: <code>{expected["reviewProposalSha256"]}</code></p>
<p>Keep both retained builds and this stage unchanged. This command does not read the installed LSOA app
or rerun baseline/key probes. It carries its own review helpers in memory and never imports staged code.</p>
<h2>Numbered operator procedure — WI-SIGN-06</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account. No <code>sudo</code>.</li>
<li>Open a fresh Terminal tab. Exit a saved-log viewer with <code>q</code> first if needed.</li>
<li>Use the existing Python 3.9+. If unavailable, stop; do not install anything under this handoff.</li>
<li>Copy the single command below and paste it once. It hashes all staged inputs, so allow it to finish.</li>
<li>Return only the JSON between <code>GP_APP_STAGE_REVIEW_ONLY_BEGIN</code> and
<code>GP_APP_STAGE_REVIEW_ONLY_END</code>. It contains public-source paths/hashes and dependency counts,
not file contents, environment values or certificate details. Do not send the full proposal or file contents.</li>
</ol></section>
<section><h2>Copy this review command only</h2>
<button id="copy" type="button">Copy review command</button><p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Review procedure payload SHA-256: {pin}</small></section>
<section><h2>What this result establishes</h2>
<p><code>STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED</code> means the staged inventory and
retained build records match the previously returned checksums. Checksums are consistency checks,
not signatures, independent attestations or approval.</p>
<p>Public-source candidates remain individually unapproved. A structural public-file check is not a secret scan.
Review exact content locally under separate review authority; do not paste configuration contents here.</p>
<p>Dependency observations cover only the root, API and Nucleus SDK manifests and adjacent
<code>node_modules</code> presence. They do not resolve imports, determine bundled/external dependencies,
validate transitive/native modules or establish offline runtime closure. Missing declarations or
dependency directories are reported, not repaired. Native tools remain uninspected and unstaged.</p>
<p>No builder-compatible inventory or approval pin is generated. Input approval, dependency preparation,
native-tool preparation, app signing, Installer signing, notarization and hardware acceptance remain separate gates.</p>
<p>On <code>STOPPED_REVIEW_NOT_APPROVED</code>, preserve everything and return the short result.
Do not rerun staging, delete files, modify receipts or retry to bypass a refusal.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Review command copied. Paste it once in the MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Press Command+C, then paste it once in the MacBook Terminal.';}}
}});</script></body></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging-report", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    expected = json.loads(Path(args.staging_report).read_text())
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, "x", encoding="utf8") as stream:
        stream.write(render(expected))
    print(json.dumps({"status": "READ_ONLY_REVIEW_HANDOFF_PREPARED_NOT_EXECUTED",
                      "output": str(output), "signingPerformed": False}))


if __name__ == "__main__":
    main()
