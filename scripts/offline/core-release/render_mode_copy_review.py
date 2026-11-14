"""Render a locked exact-command review; enabling requires a separate new approval."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import render_dependency_preparation

HERE = Path(__file__).resolve().parent
CORE = "scripts/offline/core-release/"
MODE_PIN = "114ea642b994627d1f2ac1cb20cb973b3fa6018dbdf7485a65c161396d6a763f"


def payload(approved=False):
    previous = render_dependency_preparation.payload(False)
    added = {}
    for name in ["compiled-cli-copy-preparation.mjs", "tracked-preparation-runner.mjs",
                 "run-compiled-cli-preparation.mjs", "DEPENDENCY_EXECUTABLE_MODE_POLICY_APPROVED.json"]:
        raw = (HERE / name).read_bytes()
        added[CORE + name] = {"text": raw.decode(), "sha256": hashlib.sha256(raw).hexdigest()}
    if added[CORE + "DEPENDENCY_EXECUTABLE_MODE_POLICY_APPROVED.json"]["sha256"] != MODE_PIN:
        raise ValueError("Approved exact-file policy changed")
    pins = {**previous["pins"], "copyModePolicy": MODE_PIN,
            "precedingPlanReceipt": "a2e04d8e993e5469ae0c04a6592772e45cad5635a4a70ddf17c729aff6211fcc",
            "stoppedReceipt": "995a285eaf7f00bf6407c6387110674022ba146ae3d8e551206c321c65e25355"}
    return {"authority": "APPROVED_SINGLE_MODE_COPY_CONNECTED_PREPARATION" if approved else "NOT_GRANTED",
            "historicalFiles": previous["procedureFiles"], "newFiles": added, "pins": pins}


def command(approved=False):
    package = {"source": (HERE / "mode_copy_preparation_handoff.py").read_text(),
               "payload": payload(approved)}
    packed = gzip.compress(json.dumps(package, separators=(",", ":")).encode(), mtime=0)
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("    " + repr(encoded[i:i + 100])
                                for i in range(0, len(encoded), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({literal}, validate=True)
if hashlib.sha256(packed).hexdigest() != {hashlib.sha256(packed).hexdigest()!r}:
    raise SystemExit("STOP: mode-copy handoff hash mismatch")
package = json.loads(gzip.decompress(packed))
scope = {{"__name__": "reviewed_mode_copy_preparation"}}
exec(compile(package["source"], "<reviewed-mode-copy-preparation>", "exec"), scope)
print("GP_MODE_COPY_PREPARATION_BEGIN", flush=True)
print(json.dumps(scope["prepare"](Path.home(), package["payload"]), indent=2))
print("GP_MODE_COPY_PREPARATION_END")
PY"""


def render(approved=False):
    text, spec = command(approved), payload(approved)
    label = "APPROVED SINGLE NEW ATTEMPT" if approved else "REVIEW ONLY — DO NOT RUN"
    rows = "".join(f"<li><code>{html.escape(name)}</code><small>{value['sha256']}</small></li>"
                   for name, value in spec["newFiles"].items())
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Exact compiled-CLI copy preparation review</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;margin:0;background:#edf2f6;color:#192b3d}}
main{{max-width:1000px;margin:auto;background:white;padding:28px 24px 60px}}h1{{line-height:1.2}}
.notice{{background:#fff3dc;padding:18px;border-left:5px solid #a36b16}}li{{margin:9px 0}}
small,code{{overflow-wrap:anywhere}}small{{display:block}}textarea{{width:100%;height:280px;
font:12px/1.5 monospace;box-sizing:border-box}}button{{padding:14px 18px;border:0;background:#155a86;color:white;font-size:16px}}</style>
</head><body><main><p>Guardian Posse · WI-SIGN-34 · {label}</p>
<h1>Review one fresh, corrected dependency-preparation attempt</h1>
<div class="notice"><strong>{"Run only within the new exact-command approval." if approved else
"This is a locked review, not an approved Mac operation. Do not run it."}</strong>
The permission policy was approved separately. It did not authorize another
attempt, registry access, manager execution or signing.
{"The command below is enabled for the separately approved single attempt." if approved else
"The command refuses before Mac input reads, writes or process launches. Its copy button is disabled."}</div>
<h2>Preserved inputs and new claim</h2><ul>
<li>Keep the working Hub/LSOA, selected checkout
<code>~/GuardianPosseHub-twelve-ccbab141b6e1-review</code>, retained build
<code>~/GuardianPosseHub-isolated-build.v8Lsk5</code> and their state unchanged.
Source: <code>{spec["pins"]["sourceCommit"]}</code>;
build receipt: <code>{spec["pins"]["buildReceipt"]}</code>.</li>
<li>Both prior attempts stay consumed. Do not rerun, rename, delete or repair
<code>~/GuardianPosse-release-input-plan.ccbab141b6e1</code> or
<code>~/GuardianPosse-production-dependencies.ccbab141b6e1</code>.</li>
<li>Exact new fixed claim:
<code>~/GuardianPosse-production-dependencies-modecopy.ccbab141b6e1</code>.
An occupied path stops before staging or Node startup; no automatic alternate name.
The new root is exclusively created with mode <code>0700</code> and private files.</li>
<li>Require at least <strong>20 GiB free disk space</strong> for the normalized
input copy, producer's own source/tool copy, dependency store and outputs.
This precheck is not a disk quota or capacity guarantee.</li></ul>
<h2>Exact proposed operation</h2><ol>
<li>Read and hash the existing Node 22.23.5 binary/receipt, original build receipt,
completed plan receipt, stopped receipt and all nine historical procedure files.
Receipt reads remain capped at 32 MiB with exact external hashes required.
No Node/Apple signing probe, Keychain access or global tool provisioning.</li>
<li>After the fresh claim only, copy those nine unchanged verified procedure files
into its <code>procedure/</code> and add the four reviewed files listed below.
Reuse the already verified pnpm 10.26.1 tool input in the prior staging folder;
do not rerun tool staging or use the stopped attempt's download cache.</li>
<li>Start the same pinned private Node with
<code>--no-addons --no-global-search-paths --disable-proto=throw</code> and the
new <code>run-compiled-cli-preparation.mjs --materialize --fetch</code> entry.
Git checks use read-only metadata and disabled optional locks, not Git status
or source clean filters. The shell environment is stripped of credentials,
Node preload options and inherited npm/proxy configuration.</li>
<li>The new producer verifies the source/build/tool/runtime/policy/stopped
receipt bindings again, then creates <code>candidate/normalized-build-source/</code>.
It verifies the source-declared bin and compiled inventory, copies inputs,
and sets only <code>lib/nucleus-sdk/dist/bin/nucleus-field.js</code> to
<code>0755</code> in that new copy. Required size: <strong>15,164 bytes</strong>;
SHA-256: <code>2cb531d6dea5544cf23d7166aa4745a985d2aa6ca57819a3ad542dda8adec562</code>.
Regular-file identity, single-link ownership and exact bytes are checked before
and after. All other source bytes/modes remain unchanged.</li>
<li>Record the input inventory and immutable permission transformation. Invoke
the unchanged strict producer in <code>candidate/dependency-candidate/</code>
with the normalized copy, original byte-bound build records and frozen lockfile.
Run pnpm version validation and production-only hoisted deployment, permitting
locked registry downloads into a fresh private store/cache. Lifecycle scripts
and pnpmfile hooks are disabled before manager startup.</li>
<li>Reverify original retained inputs and policies. Retain dependency files,
proposals, private maps/logs, transformation and receipts on success or failure.
Only a newly normalized copy's permission is recorded; historical compiled
modes are not retroactively attested.</li></ol>
<h2>Process and acceptance limits</h2>
<p>pnpm receives the same fixed invocation flags, stripped environment, 1 MiB
log cap and ten-minute per-phase deadline as the original producer. A tracked
runner retains ownership of its live child groups and aborts them on entry
SIGTERM/SIGINT. The handoff caps combined output at 2 MiB and has a 25-minute
outer deadline, allowing cooperative cleanup before forcing entry termination.
Forced termination reports descendants as unverified. Preserve everything and
do not retry if any termination or receipt-write result is uncertain.</p>
<p>Private folders, environment stripping and deadlines are <strong>not an OS
filesystem/network sandbox</strong>, hostile-host protection or a disk quota.
The new producer and launch files are source-tested, not Mac-qualified.</p>
<p><strong>Not included:</strong> application or dependency entry-point execution,
rebuilds, installation, state migration, services/devices, certificate probes,
signing keys, real signing, notarization or publication.
pnpm itself is explicitly executed in the proposed enabled operation.
Successful dependency staging still means <strong>NOT QUALIFIED</strong>, never
full Hub/resource/import/native ABI/runtime acceptance or release readiness.</p>
<h2>New reviewed files and command</h2><ul>{rows}</ul>
<button id="copy" type="button" {"" if approved else "disabled"}>Copy {"approved" if approved else "locked review"} command</button>
<span id="status" role="status"></span>
<textarea id="command" readonly aria-label="Exact mode-copy preparation command" spellcheck="false">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<small>Approved mode-policy SHA-256: {MODE_PIN}</small>
<p>A command and its hash supplied together are not independent publisher authentication.
After a separate execution approval only, return JSON between
<code>GP_MODE_COPY_PREPARATION_BEGIN</code> and
<code>GP_MODE_COPY_PREPARATION_END</code>. Never return private logs/maps or file contents.
Operations Manual WI-SIGN-34 is the operator reference.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    # Enabling is intentionally not exposed in this review-only CLI.
    args = parser.parse_args()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render(False))
    print(out)
