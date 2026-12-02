"""Render one self-contained read-only review handoff for a reported Mac stage."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

from review_mac_app_stage import validate_expected
from review_mac_app_dependencies import public_candidates

HERE = Path(__file__).resolve().parent
MODULES = ("packaging_inputs", "build_mac_hub_pkg", "desktop_payload", "jacob_runtime", "mac_app_inputs", "review_mac_app_stage")


def build(expected, dependencies=False):
    validate_expected(expected)
    if dependencies:
        public_candidates(expected)
    names = (*MODULES, "review_mac_app_dependencies") if dependencies else MODULES
    marker = "GP_APP_DEPENDENCY_REVIEW_ONLY" if dependencies else "GP_APP_STAGE_REVIEW_ONLY"
    module_name = "review_mac_app_dependencies" if dependencies else "review_mac_app_stage"
    function = "inspect" if dependencies else "review"
    failure_schema = "gp.mac-hub.app-dependency-review.v1" if dependencies else "gp.mac-hub.app-stage-review.v1"
    # Ship reviewed helpers in the command; never load code from the Mac stage.
    payload = {name: (HERE / (name + ".py")).read_text() for name in names}
    raw = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
    encoded = base64.b64encode(raw).decode()
    pin = hashlib.sha256(raw).hexdigest()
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
    expected = json.loads({json.dumps(expected, sort_keys=True)!r})
    home = Path.home()
    for ancestor in (home, *home.parents):
        if ancestor.is_symlink():
            raise ValueError("LINKED_HOME")
    if home.stat().st_uid != os.getuid() or home.stat().st_mode & 0o022:
        raise ValueError("HOME")
    result = getattr(sys.modules[{module_name!r}], {function!r})(home / expected["stageFolder"][2:], expected)
    result["reviewProcedurePayloadSha256"] = {pin!r}
    print(json.dumps(result), flush=True)
except Exception:
    print(json.dumps({{"schema":{failure_schema!r}, "status":"STOPPED_REVIEW_NOT_APPROVED",
        "reason":"REVIEW_PREREQUISITE_OR_BYTE_CHECK_FAILED", "releaseReady":False,
        "inputApproval":"NOT_GRANTED", "signingPerformed":False, "buildPerformed":False,
        "writeScope":"NO_APPLICATION_FILES_WRITTEN",
        "retention":"Preserve the existing stage and builds; do not restage or repair to force a pass."}}), flush=True)
    sys.exit(1)
finally:
    print("{marker}_END", flush=True)
{marker}
"""
    return command, pin


def render(expected, dependencies=False):
    command, pin = build(expected, dependencies)
    command_hash = hashlib.sha256(command.encode()).hexdigest()
    checklist = ""
    heading = "review dependency layout and public files" if dependencies else "review the existing app stage"
    marker = "GP_APP_DEPENDENCY_REVIEW_ONLY" if dependencies else "GP_APP_STAGE_REVIEW_ONLY"
    instruction = "WI-SIGN-07" if dependencies else "WI-SIGN-06"
    success = ("LAYOUT_INSPECTED_CONTENT_REVIEW_AND_CLOSURE_REQUIRED" if dependencies else
               "STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED")
    scope = ("""Dependency observations enumerate only inventoried root/API/SDK dependency directories,
file/byte/manifest counts, a bounded top-level sample, and direct manifest-path checks for declared packages.
Missing direct manifests are layout gaps, not proof that a bundled dependency is required or absent at runtime.
Package links and dependency stores are not followed, and no package code or Node resolver runs."""
             if dependencies else """Dependency observations cover only the root, API and Nucleus SDK manifests and adjacent
<code>node_modules</code> presence.""")
    if dependencies:
        rows = "".join(
            f'<tr><td><input type="checkbox" aria-label="Locally reviewed {html.escape(path)}">'
            f'<code>{html.escape(path)}</code></td><td><code>{hashed}</code></td></tr>'
            for path, hashed in sorted(public_candidates(expected).items()))
        checklist = f"""<section><h2>Local public-file review checklist — {len(public_candidates(expected))} exact paths</h2>
<p>These unchecked boxes are a visual checklist only. They are not saved or submitted and grant no approval.
Review all listed exact files under <code>{html.escape(expected["stageFolder"])}/inputs/</code>
using an existing trusted read-only text viewer. In Finder, choose Go → Go to Folder
and enter that folder; Command+Shift+Period reveals dotfiles. Select a file and use
Quick Look (Space) only if it displays the complete text without opening an editor.
If no suitable read-only viewer is available, stop rather than installing one.
Do not double-click <code>.pem</code> files, import keys, source templates, execute configuration,
edit files or send contents here.</p>
<ol><li><strong>.npmrc:</strong> confirm it contains only intended package-manager configuration:
no credentials, tokens, authenticated registry URLs or private machine/user data.</li>
<li><strong>Environment templates:</strong> inspect every value, comment and URL.
Confirm examples/placeholders only: no real secrets, passwords, customer/host data or private endpoints.
A filename ending in <code>.example</code> does not establish safety.</li>
<li><strong>Public keys:</strong> confirm public Ed25519 SPKI material only and intended distribution purpose.
Compare all copies with an independently maintained release/verifier trust reference.
Matching copies or hashes alone do not establish key ownership, trust or approval.</li>
<li>For any doubt, stop and report the path plus a short issue category only.
Keep contents local and preserve the staged bytes. Do not delete or replace a file to force a pass.</li></ol>
<table><thead><tr><th>Path below inputs/</th><th>Expected SHA-256</th></tr></thead><tbody>{rows}</tbody></table>
<p>No approval is requested by the Terminal command. Content review outcomes and the approval basis
must be handled separately; no builder-compatible inventory is created here.</p></section>"""
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — existing app stage review only</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 22px;color:#182430;background:#f5f7fa}}
section{{background:white;border:1px solid #ccd4df;border-radius:8px;padding:22px;margin:20px 0}}
.warning{{border-left:5px solid #946000;background:#fff3d6;padding:16px}}code{{overflow-wrap:anywhere}}
textarea{{width:100%;height:240px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{font:inherit;background:#174e7a;color:white;border:0;border-radius:6px;padding:12px 18px;cursor:pointer}}
button:focus-visible{{outline:3px solid #b07800;outline-offset:3px}}small{{display:block;overflow-wrap:anywhere}}</style>
</head><body><h1>MacBook: {heading}</h1>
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
<h2>Numbered operator procedure — {instruction}</h2><ol>
<li>Use the same Apple Silicon MacBook and normal operator account. No <code>sudo</code>.</li>
<li>Open a fresh Terminal tab. Exit a saved-log viewer with <code>q</code> first if needed.</li>
<li>Use the existing Python 3.9+. If unavailable, stop; do not install anything under this handoff.</li>
<li>Copy the single command below and paste it once. It hashes all staged inputs, so allow it to finish.</li>
<li>Return only the JSON between <code>{marker}_BEGIN</code> and
<code>{marker}_END</code>. It contains public-source paths/hashes and bounded dependency metadata,
not file contents, environment values or certificate details. Do not send the full proposal or file contents.</li>
</ol></section>
<section><h2>Copy this review command only</h2>
<button id="copy" type="button">Copy review command</button><p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Review procedure payload SHA-256: {pin}</small></section>
<section><h2>What this result establishes</h2>
<p><code>{success}</code> means the staged inventory and
retained build records match the previously returned checksums. Checksums are consistency checks,
not signatures, independent attestations or approval.</p>
<p>Public-source candidates remain individually unapproved. A structural public-file check is not a secret scan.
Review exact content locally under separate review authority; do not paste configuration contents here.</p>
<p>{scope} They do not resolve imports, determine bundled/external dependencies,
validate transitive/native modules or establish offline runtime closure. Missing declarations or
dependency directories are reported, not repaired. Native tools remain uninspected and unstaged.</p>
<p>No builder-compatible inventory or approval pin is generated. Input approval, dependency preparation,
native-tool preparation, app signing, Installer signing, notarization and hardware acceptance remain separate gates.</p>
<p>On <code>STOPPED_REVIEW_NOT_APPROVED</code>, preserve everything and return the short result.
Do not rerun staging, delete files, modify receipts or retry to bypass a refusal.</p></section>
{checklist}
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Review command copied. Paste it once in the MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Press Command+C, then paste it once in the MacBook Terminal.';}}
}});</script></body></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging-report", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--dependency-review-report",
                        help="previous successful stage-review JSON; enables layout review and local checklist")
    args = parser.parse_args()
    expected = json.loads(Path(args.staging_report).read_text())
    dependencies = args.dependency_review_report is not None
    if dependencies:
        report = json.loads(Path(args.dependency_review_report).read_text())
        if (report.get("schema") != "gp.mac-hub.app-stage-review.v1" or
                report.get("status") != "STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED" or
                any(report.get(key) != expected.get(key) for key in
                    ("stageFolder", "sourceCommit", "reviewProposalSha256", "artifactCount"))):
            raise ValueError("previous review does not match selected stage")
        expected["publicSourceCandidates"] = report["publicSourceCandidates"]
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, "x", encoding="utf8") as stream:
        stream.write(render(expected, dependencies))
    print(json.dumps({"status": "READ_ONLY_REVIEW_HANDOFF_PREPARED_NOT_EXECUTED",
                      "output": str(output), "signingPerformed": False}))


if __name__ == "__main__":
    main()
