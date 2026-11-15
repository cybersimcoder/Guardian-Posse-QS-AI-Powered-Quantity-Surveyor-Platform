"""Render the separately approved connected preparation operation, locked by default."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import render_stage_plan

HERE = Path(__file__).resolve().parent


def payload(approved=False):
    previous = render_stage_plan.payload(False)
    package_pin = hashlib.sha256(json.dumps(previous["files"], sort_keys=True).encode()).hexdigest()
    if package_pin != "5ab412bb87f6d38cccb098932ee5c3e2780a1f28e4468ef447e59a57d4ee5b94":
        raise ValueError("Previously staged procedure package changed")
    return {
        "authority": "APPROVED_SINGLE_CONNECTED_DEPENDENCY_PREPARATION" if approved else "NOT_GRANTED",
        "precedingPlanObservationSha256": "f3258f8e1ee852409d8a34bc8116454d631220c00f20584fe573a25fe708ddb4",
        "procedureFiles": {name: value["sha256"] for name, value in previous["files"].items()},
        "pins": previous["pins"],
    }


def command(approved=False):
    package = {"source": (HERE / "prepare_dependencies_handoff.py").read_text(),
               "payload": payload(approved)}
    packed = gzip.compress(json.dumps(package, separators=(",", ":")).encode(), mtime=0)
    data = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("    " + repr(data[i:i + 100])
                                for i in range(0, len(data), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({literal}, validate=True)
if hashlib.sha256(packed).hexdigest() != {hashlib.sha256(packed).hexdigest()!r}:
    raise SystemExit("STOP: preparation handoff hash mismatch")
package = json.loads(gzip.decompress(packed))
scope = {{"__name__": "reviewed_connected_dependency_preparation"}}
exec(compile(package["source"], "<reviewed-dependency-preparation>", "exec"), scope)
print("GP_DEPENDENCY_PREPARATION_BEGIN", flush=True)
result = scope["prepare"](Path.home(), package["payload"])
print(json.dumps(result, indent=2))
print("GP_DEPENDENCY_PREPARATION_END")
PY"""


def render(approved=False):
    text = command(approved)
    state = "APPROVED CONNECTED PREPARATION" if approved else "REVIEW ONLY — EXECUTION LOCKED"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GP connected dependency-candidate preparation</title>
<style>body{{margin:0;background:#edf2f6;color:#192b3d;font:16px/1.6 system-ui,sans-serif}}
main{{max-width:960px;margin:auto;background:white;padding:28px 22px 60px}}h1{{line-height:1.2}}
.notice{{background:#fff3dc;padding:16px;border-left:5px solid #a36b16}}li{{margin:9px 0}}
code,small{{overflow-wrap:anywhere}}textarea{{width:100%;height:280px;font:12px/1.5 monospace;box-sizing:border-box}}
button{{padding:13px 18px;border:0;background:#155a86;color:white;font-size:16px}}
small{{display:block;margin:12px 0}}</style></head><body><main>
<p>Guardian Posse · WI-SIGN-31 · {state}</p>
<h1>Create a private production-dependency candidate</h1>
<div class="notice"><strong>This is no longer a read-only plan.</strong> It runs the
reviewed package manager and permits locked dependency downloads into a new private
working area. {"Use only within the explicit approval below." if approved else "Do not run yet. This review command is locked and refuses before input reads, execution or output writes."}</div>
<h2>Completed prerequisite</h2><p>The operator returned successful private tool staging
and a completed read-only plan for source
<code>ccbab141b6e1101fefea2924ebe296e42d53d053</code>. That attempt is consumed.
Its directory remains an input; it must not be rerun or reset.</p>
<h2>Exact new operation</h2><ol>
<li>Recheck the preceding saved plan against the operator-reported observation.
Its semantic digest is not an independently witnessed raw receipt hash. Recheck
all nine previously staged procedure files, the exact private Node binary and its receipt.</li>
<li>Require at least 10 GiB free disk space and refuse an occupied
<code>~/GuardianPosse-production-dependencies.ccbab141b6e1</code>. The maintained
producer creates that exact folder exclusively before invoking pnpm; no attempt
folder is deleted, renamed or automatically replaced.</li>
<li>Use <code>~/GuardianPosse-Node-build-runtime.6xeq0wn6/node</code> and the already
staged producer under <code>~/GuardianPosse-release-input-plan.ccbab141b6e1/procedure</code>,
with <code>--materialize --fetch</code>, not <code>--plan</code>.</li>
<li>Reverify the same selected review checkout, retained build/artifacts, approved
compatibility policy and complete private pnpm tool input. Copy inventoried
source/build/tool bytes into the new working area. The working Hub/LSOA, original
source/build, original Node, historical stores and pnpm cache remain unchanged.</li>
<li>Run reviewed pnpm 10.26.1 under private Node 22.23.5 for manager version validation
and production-only hoisted deployment. Allow frozen-lockfile registry downloads
into a fresh isolated store/cache. Disable lifecycle scripts and pnpmfile hooks
in the stripped environment before manager startup. No dependency/application
entry points are intentionally executed; pnpm itself is explicitly executed.</li>
<li>Retain the candidate dependency files, review proposal, assembly input map,
private logs and receipt. Native ABI, imports, data assets and disabled-hook
generated files remain separate qualification gates.</li></ol>
<h2>Boundaries and failure handling</h2><p>No rebuild, application launch, installer,
database/state migration, service/device action, signing-key access, certificate
probe, real signing, notarization or publication. Approval does not mark the
dependency proposal, app or release ready. The source was built under Node 26;
preparation under Node 22 does not qualify runtime compatibility.</p>
<p>Expect substantial disk use: a source/build copy, a fresh download store and
dependency outputs. Ten GiB free is a precheck, not a disk quota or guarantee of
sufficient capacity. Each maintained pnpm step has a deadline; the outer command
has bounded output and a 25-minute limit. Private directories and environment
isolation are not an OS filesystem/network sandbox.</p>
<p>Preserve all output on any failure. Do not remove an occupied output or retry
under another name without a new decision. Return only the JSON between
<code>GP_DEPENDENCY_PREPARATION_BEGIN</code> and
<code>GP_DEPENDENCY_PREPARATION_END</code>, never private logs.</p>
<h2>Command</h2><button id="copy" type="button" {"" if approved else "disabled"}>Copy {"approved" if approved else "locked review"} command</button>
<span id="status" role="status"></span>
<textarea id="command" readonly aria-label="Dependency preparation command" spellcheck="false">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<p>A command and its hash delivered together are not independent publisher
authentication. This phase needs its own approval; prior policy/staging/plan
approvals do not authorize connected preparation. Operations Manual: WI-SIGN-31.</p>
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
