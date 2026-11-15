"""Render a locked review or explicitly approved fixed tool-stage/plan attempt."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
FILES = [
    "scripts/offline/mac-isolated-build-source.cjs",
    "scripts/offline/verify-cached-pnpm.cjs",
    *["scripts/offline/core-release/" + name for name in [
        "stage-pnpm-build-tool.mjs", "materialize-production-dependencies.mjs",
        "production-dependency-inputs.mjs", "retained-build-compatibility.mjs",
        "NODE_BUILD_EXECUTION_POLICY.json", "PNPM_TOOL_REVIEW.json",
        "RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json",
    ]],
]
ROOT = HERE.parents[2]
POLICY_PIN = "ddc31e02b03b6d6c559518884695a2ed715d6464f0ebd2b0c1d59ef9c86bcf4b"
REVIEW_PIN = "9abee1bfa7a21d1be17271317a2d7469addb5fbb3da404a09563df1482d06510"


def payload(approved=False):
    files = {}
    for name in FILES:
        raw = (ROOT / name).read_bytes()
        files[name] = {"text": raw.decode(), "sha256": hashlib.sha256(raw).hexdigest()}
    for name, pin in [("PNPM_TOOL_REVIEW.json", REVIEW_PIN),
                      ("RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json", POLICY_PIN)]:
        if files["scripts/offline/core-release/" + name]["sha256"] != pin:
            raise ValueError("Reviewed document changed")
    policy = json.loads(files["scripts/offline/core-release/RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json"]["text"])
    node = json.loads(files["scripts/offline/core-release/NODE_BUILD_EXECUTION_POLICY.json"]["text"])
    if node["release"] != "v" + policy["preparationNode"]:
        raise ValueError("Node policy mismatch")
    return {
        "authority": "APPROVED_SINGLE_TOOL_STAGE_AND_READ_ONLY_PLAN" if approved else "NOT_GRANTED",
        "files": files,
        "pins": {
            "node": node["memberSha256"],
            "nodeReceipt": "09d55a1429d36ad46e0ba9dd12a1b65d70307fa1449844dd2b2d9c16425b0fca",
            "buildReceipt": policy["buildReceiptSha256"], "sourceCommit": policy["sourceCommit"],
            "sourceFiles": policy["sourceFiles"], "policy": POLICY_PIN, "pnpmReview": REVIEW_PIN,
        },
    }


def command(approved=False):
    package = payload(approved)
    source = (HERE / "stage_plan_handoff.py").read_text()
    packed = gzip.compress(json.dumps({"source": source, "payload": package},
                                      separators=(",", ":")).encode(), mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    lines = "(\n" + "\n".join("    " + repr(encoded[i:i + 100])
                              for i in range(0, len(encoded), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({lines}, validate=True)
if hashlib.sha256(packed).hexdigest() != {pin!r}:
    raise SystemExit("STOP: stage/plan handoff hash mismatch")
package = json.loads(gzip.decompress(packed))
scope = {{"__name__": "reviewed_stage_and_plan_handoff"}}
exec(compile(package["source"], "<reviewed-stage-and-plan>", "exec"), scope)
print("GP_TOOL_STAGE_AND_PLAN_BEGIN", flush=True)
result = scope["execute"](Path.home(), package["payload"])
print(json.dumps(result, indent=2))
print("GP_TOOL_STAGE_AND_PLAN_END")
PY"""


def render(approved=False):
    text = command(approved)
    package = payload(approved)
    files_pin = hashlib.sha256(json.dumps(package["files"], sort_keys=True).encode()).hexdigest()
    label = "APPROVED TOOL STAGING AND READ-ONLY PLAN" if approved else "REVIEW ONLY — EXECUTION LOCKED"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GP tool staging and dependency-plan review</title>
<style>body{{margin:0;background:#edf2f6;color:#192b3d;font:16px/1.6 system-ui,sans-serif}}
main{{max-width:960px;margin:auto;background:white;padding:28px 22px 60px}}
h1{{line-height:1.2}}.notice{{background:#fff3dc;padding:16px;border-left:5px solid #a36b16}}
code,small{{overflow-wrap:anywhere}}textarea{{width:100%;height:280px;font:12px/1.5 monospace;box-sizing:border-box}}
button{{padding:13px 18px;border:0;background:#155a86;color:white;font-size:16px}}
small{{display:block;margin:12px 0}}li{{margin:9px 0}}</style></head><body><main>
<p>Guardian Posse · WI-SIGN-30 · {label}</p>
<h1>Stage a private tool copy, then run the dependency plan</h1>
<div class="notice"><strong>This operation writes a new private tool folder.</strong>
It is not dependency materialization and is not signing. {"Run only within the exact approval below." if approved else "Do not run yet. This review command refuses before any Mac reads or writes; approval is required for the enabled handoff."}</div>
<h2>Exact inputs</h2><ul>
<li>Selected checkout: <code>~/GuardianPosseHub-twelve-ccbab141b6e1-review</code></li>
<li>Retained build: <code>~/GuardianPosseHub-isolated-build.v8Lsk5</code>, source
<code>ccbab141b6e1101fefea2924ebe296e42d53d053</code></li>
<li>Existing private Node: <code>~/GuardianPosse-Node-build-runtime.6xeq0wn6/node</code>.
Qualification-receipt SHA-256: <code>{package["pins"]["nodeReceipt"]}</code></li>
<li>Reviewed pnpm cache: <code>~/.cache/node/corepack/v1/pnpm/10.26.1</code></li></ul>
<h2>One attempt, bounded effects</h2><ol>
<li>Verify existing Node/receipt bytes, retained build receipt and selected source
metadata against their pins before creating output. Receipt reads use the same
32 MiB cap as the maintained producer; exact hashes remain mandatory. A size
refusal identifies the input role, observed size and limit without exposing
private contents. Node and source-metadata limits are unchanged.</li>
<li>Exclusively create <code>~/GuardianPosse-release-input-plan.ccbab141b6e1</code>
with private permissions. An occupied folder is a stop; never delete or rename it
to repeat the attempt without a new decision.</li>
<li>Write the nine embedded reviewed preparation files under <code>procedure/</code>
and create private logs, scratch space and a receipt only in that new folder.</li>
<li>Start the existing hash-pinned private Node to run the maintained tool-stager.
Copy all 1,068 verified pnpm vendor files to <code>pnpm/</code>, excluding the exact
top-level Corepack marker without reading it. <strong>pnpm is not executed.</strong></li>
<li>Start the same Node to run the maintained producer with <code>--plan</code>
against the selected checkout, retained build, private tool copy and approved
compatibility policy. Git metadata commands verify pin/index/untracked state;
tracked source and compiled artifact bytes are reverified. No Git status, clean
filter, lifecycle hook, package manager or application entry point is invoked.</li>
<li>Print the sanitized plan result. Keep all output and any partial copy after
failure. No automatic retries, repairs, global tool changes or cleanup occur.</li></ol>
<h2>Not authorized by this operation</h2><p>No registry downloads, dependency
materialization, app/SDK execution, rebuild, installation, state migration,
service/device actions, Keychain access, certificate probes, signing,
notarization or publication. Working Hub/LSOA, source checkouts, retained builds
and the original Node/cache remain unchanged. A passing plan is not runtime,
native ABI, dependency-closure or release qualification.</p>
<p>Use existing system Python 3 without sudo. The enabled command uses two bounded
private Node processes and read-only Git metadata commands. Each process has
bounded output and a five-minute deadline. Missing inputs stop without installing tools.
Private folders/process limits are not an OS security sandbox or disk quota.</p>
<h2>Command for this phase</h2>
<button id="copy" type="button">Copy {"approved" if approved else "locked review"} command</button>
<span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Stage and plan command">{html.escape(text)}</textarea>
<small>Procedure package SHA-256: {files_pin}</small>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<p>A command and its hash supplied together are not independent publisher
authentication. Approval enables only the stated single attempt; the reviewed
procedure files remain identical. Return only JSON between
<code>GP_TOOL_STAGE_AND_PLAN_BEGIN</code> and <code>GP_TOOL_STAGE_AND_PLAN_END</code>,
not private logs. Single operator reference: Operations Manual, WI-SIGN-30.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--approved", action="store_true")
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render(args.approved))
    print(out)
