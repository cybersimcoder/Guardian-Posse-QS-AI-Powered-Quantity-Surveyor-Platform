"""Prepare WI-SIGN-24 from pinned sources; never run or provision Mac tools."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

from mac_api_ast_tools import assets, validate_assets
from review_mac_app_stage import validate_expected
from render_retained_mac_dependencies import MODULES as RETAINED_MODULES
from qualify_mac_build_node import POLICY

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_PRIVATE_BUILD_NODE"
FOLDER = "GuardianPosseHub-isolated-build.Z5LE81"
EXPECTED = {
    "schema": "gp.mac-hub.app-staging.v1",
    "status": "STAGED_FOR_REVIEW_NOT_APPROVED",
    "stageFolder": "~/GuardianPosseHub-app-staging.bwcaebkh",
    "sourceCommit": "7d52d99d9a44adf00c8589905401a1e99e875d34",
    "retainedBuildReceiptSha256": "35e90cc82e89241226ef5378ceaba98e400865d09907699fd37a68001acb4f76",
    "artifactInventorySha256": "18e367af8cffecb92ea9142846f4c94c83c5ba4cb467c042751a43e8330a8e6f",
    "postbuildSourceInventorySha256": "d65b6cb2a87923260e4fbc0c51c8fcb7a5b1261f3910d64120c7a97913f377ba",
    "reviewProposalSha256": "d8ceb1d553856803116a45d08a67fbda501df893ff98999d2907fb8536b75f2f",
    "copiedInventoriedFileCount": 11400,
    "artifactCount": 1161,
    "proposedPublicFileCount": 11,
}
MODULES = (
    "inspect_mac_node_candidate", "mac_node_readonly_inputs",
    "mac_node_compatibility", "review_mac_node_qualification", "mac_node_signature_tools",
    "mac_node_execution_tools", "mac_api_ast_tools", *RETAINED_MODULES,
    "scan_mac_api_imports", "review_mac_api_imports", "review_mac_api_ast", "qualify_mac_build_node")


def build(parser_assets):
    validate_expected(EXPECTED)
    validate_assets(parser_assets)
    policy = json.loads((HERE / "NODE_BUILD_EXECUTION_POLICY.json").read_text())
    if policy != POLICY:
        raise ValueError("unreviewed execution policy")
    payload = {"modules": {name: (HERE / (name + ".py")).read_text() for name in MODULES},
               "policy": policy, "assets": parser_assets, "expected": EXPECTED}
    packed = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("    " + repr(encoded[i:i+100])
                               for i in range(0, len(encoded), 100)) + "\n)"
    return f"""python3 -I -B - <<'{MARKER}'
import base64, gzip, hashlib, json, sys, types
print("{MARKER}_BEGIN", flush=True)
try:
    if sys.version_info < (3, 9):
        raise ValueError("PYTHON_39_REQUIRED")
    packed = base64.b64decode({literal}, validate=True)
    if hashlib.sha256(packed).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD_HASH")
    payload = json.loads(gzip.decompress(packed))
    if set(payload) != {{"modules", "policy", "assets", "expected"}}:
        raise ValueError("PAYLOAD_FIELDS")
    names = {list(MODULES)!r}
    if set(payload["modules"]) != set(names):
        raise ValueError("PAYLOAD_MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(payload["modules"][name], "<embedded-" + name + ">", "exec"), module.__dict__)
    result = sys.modules["qualify_mac_build_node"].qualify(
        {pin!r}, payload["policy"], payload["assets"], payload["expected"], {FOLDER!r})
    print(json.dumps(result), flush=True)
    if result["status"].startswith("STOPPED"):
        sys.exit(1)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.private-build-node-qualification.v1",
        "status":"STOPPED_HANDOFF_PREREQUISITE", "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render(parser_assets):
    command, pin = build(parser_assets)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Approved private Node build-runtime qualification</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code{{overflow-wrap:anywhere}}textarea{{width:100%;height:260px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>WI-SIGN-24 — Private build-runtime qualification</h1>
<p class="warning"><strong>Executes the exact approved Node release and pinned parser.</strong>
The operator approved official signed-release provenance, not a fabricated Apple Team pin.
This is not a production installer or permission to install, sign, notarize, launch the Hub,
change global tools/trust or repeat certificate probes.</p>
<section><h2>Numbered operator procedure</h2><ol>
<li>Use the same non-root Apple Silicon MacBook/operator and existing Python 3.9+.
Start a fresh Terminal tab at its normal prompt. No sudo or tool installation.</li>
<li>Preserve the working Hub, LSOA, Z5LE81, app staging, original 0600 Node and
certificate-probe folders. The command uses the original pinned signature-inspection
receipt and exact Node bytes; it never changes that source.</li>
<li>Click Copy once and paste the complete command once. It creates a fresh private
<code>~/GuardianPosse-Node-build-runtime.*</code> folder, verifies Apple signature validity
on the copy, enables only that copy, and runs Node --version, a pinned Acorn 8.16.0
synthetic fixture, then the retained API static review.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and <code>{MARKER}_END</code>.
Do not return raw logs or source. A private qualification receipt is retained.</li>
<li>Stop after the result, including failure. Preserve the new folder; do not delete,
rename, rerun or repair it automatically. No package managers, application code,
backend startup, signing, Keychain credentials or service changes run.</li></ol>
<p>The maintained operator starting point is
<code>docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md</code>, WI-SIGN-24.
This phase is not another installation SOP.</p></section>
<section><h2>Exact scope and trust</h2>
<p>Node <strong>v22.23.5 Darwin ARM64</strong>, archive SHA-256
<code>{POLICY["archiveSha256"]}</code>; executable SHA-256 <code>{POLICY["memberSha256"]}</code>.
The official manifest's PGP signature was verified in the review workspace against
release primary fingerprint <code>{POLICY["releasePrimaryFingerprint"]}</code>.
That prior verification is carried as reviewed policy, not repeated on this Mac.
Apple signature validity is an additional check; the expected vendor Apple Team reference
remains unresolved and is not used as its own authority. GP certificate pins are unchanged.</p>
<p>Each child has a stripped environment, closed inherited descriptors, private working
directory, bounded I/O/deadlines and process-group cleanup. This is not an OS/network sandbox;
Apple verification and OS services may use their own caches/network.</p>
<p><strong>Even success is not complete dependency closure or production readiness.</strong>
The parser does not import or evaluate API or dependency code. Runtime resolution,
native dependencies, complete app construction, Developer ID signing, notarization,
Gatekeeper and actual Mac/Pi acceptance remain required. Retained source is historical
input, not a claim that it contains the newer native-AppKit builder.</p>
<p>Handoff payload SHA-256: <code>{pin}</code>.</p></section>
<section><h2>Approved scoped command</h2><button id="copy" type="button">Copy Mac qualification command</button>
<p id="status" role="status" aria-live="polite"></p>
<textarea id="command" readonly aria-label="Complete Mac qualification command">{html.escape(command)}</textarea></section>
<details><summary>Bundled Acorn license</summary><pre>{html.escape(parser_assets["license"])}</pre></details>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Paste once in the MacBook Terminal.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Copy the complete selection manually.';}}
}});</script></body></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parser-root", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    document = render(assets(args.parser_root))
    with args.output.open("x", encoding="utf8") as stream:
        stream.write(document)


if __name__ == "__main__":
    main()
