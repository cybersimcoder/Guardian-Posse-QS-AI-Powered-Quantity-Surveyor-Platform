"""Build the WI-SIGN-29 read-only input-discovery handoff."""
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import argparse

HERE = Path(__file__).resolve().parent
PINS = {
    "RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json":
        "ddc31e02b03b6d6c559518884695a2ed715d6464f0ebd2b0c1d59ef9c86bcf4b",
    "PNPM_TOOL_REVIEW.json":
        "9abee1bfa7a21d1be17271317a2d7469addb5fbb3da404a09563df1482d06510",
}


def configuration():
    def load(name):
        raw = (HERE / name).read_bytes()
        if name in PINS and hashlib.sha256(raw).hexdigest() != PINS[name]:
            raise ValueError("Reviewed input document changed: " + name)
        return json.loads(raw)
    return {
        "stageName": "GuardianPosseHub-isolated-build.v8Lsk5",
        "policy": load("RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json"),
        "nodePolicy": load("NODE_BUILD_EXECUTION_POLICY.json"),
        "pnpmReview": load("PNPM_TOOL_REVIEW.json"),
    }


def command():
    config = configuration()
    source = (HERE / "inspect_production_inputs.py").read_bytes()
    envelope = json.dumps({"source": source.decode(), "config": config},
                          separators=(",", ":")).encode()
    packed = gzip.compress(envelope, mtime=0)
    encoded, pin = base64.b64encode(packed).decode(), hashlib.sha256(packed).hexdigest()
    # Keep each shell input line well below terminal canonical input limits.
    literal = "(\n" + "\n".join("    " + repr(encoded[i:i + 100])
                                for i in range(0, len(encoded), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({literal}, validate=True)
if hashlib.sha256(packed).hexdigest() != {pin!r}:
    raise SystemExit("STOP: read-only payload hash mismatch")
envelope = json.loads(gzip.decompress(packed))
scope = {{"__name__": "reviewed_production_input_discovery"}}
exec(compile(envelope["source"], "<reviewed-readonly-input-discovery>", "exec"), scope)
print("GP_PRODUCTION_INPUT_DISCOVERY_BEGIN", flush=True)
result = scope["inspect"](Path.home(), envelope["config"])
print(json.dumps(result, indent=2))
print("GP_PRODUCTION_INPUT_DISCOVERY_END")
PY"""


def render():
    text = command()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GP Mac signing preparation — read-only input discovery</title>
<style>body{{margin:0;background:#edf2f6;color:#182b3c;font:16px/1.6 system-ui,sans-serif}}
main{{max-width:960px;margin:auto;background:white;padding:28px 22px 60px}}
h1{{line-height:1.2}}.notice{{background:#fff5df;border-left:5px solid #a86912;padding:16px}}
textarea{{width:100%;height:300px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{padding:13px 20px;border:0;background:#155a86;color:white;font-size:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block;margin-top:12px}}
li{{margin:8px 0}}@media print{{textarea,button{{display:none}}}}</style></head>
<body><main><p>Guardian Posse · WI-SIGN-29 · MacBook Pro</p>
<h1>Locate and verify the production-preparation inputs</h1>
<div class="notice"><strong>Read-only. No dependency preparation or signing.</strong>
Your source-policy approval is retained. This step only reads files and prints
metadata. It does not execute Node, pnpm, Git, the application or a certificate
probe; it does not download, install, copy or change files, services or keys.</div>
<h2>Run on the same Mac and user account</h2>
<ol><li>Leave the retained build and working Hub unchanged. Keep the Mac idle while this reads.</li>
<li>Click Copy command, paste into Terminal and run with the existing system Python 3.
Do not use sudo or install tools if Python is unavailable.</li>
<li>Allow up to five minutes. Return the JSON between the BEGIN/END markers,
not private source files, package configuration, logs or credentials.</li>
<li>If an input is missing or refused, return the result. Do not rebuild,
change permissions, alter a receipt or repeat a signing probe.</li></ol>
<button id="copy" type="button">Copy command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only Terminal command">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<h2>Checks performed</h2><ul>
<li>Rebinds the retained receipt and original source inventory to the approved
exact-source policy. It does not repeat the compiled-artifact hashing step.</li>
<li>Looks for the original checkout in HOME children, plus one additional level
inside GP/source/review folders. Excludes the known working GuardianPosseHub and
retained build roots. Reads Git HEAD/reference metadata only as data. For a
matching HEAD it hashes all inventoried source files and checks executable modes.
It does not inspect Git credentials or execute repository hooks.</li>
<li>Locates private Node qualification receipts, checks their recorded policy and
success fields, and hashes the exact runtime binary without starting it. Returned
receipt hashes identify the bytes observed now, not independent attestation.</li>
<li>Checks the known pnpm cache and a location parsed as data from the retained
build wrapper. Verifies all 1,068 independently reviewed vendor files; the exact
top-level Corepack marker is inspected as metadata only, never read or copied.</li></ul>
<h2>Important limits</h2>
<p>This is <strong>not</strong> the maintained dependency producer's full plan.
Git index cleanliness, hidden index flags, unlisted source files, full build
freshness, import/native compatibility, runtime behavior and signatures remain
unchecked. Multiple checkout candidates are returned, not silently selected.
A checkout stored elsewhere or implemented as a linked Git worktree may not
be found. A missing input is not evidence that the previous build failed.</p>
<p>No approval to prepare dependencies, run a package manager or sign is
inferred. A trusted idle host is assumed; no hostile-host protection or security
sandbox is claimed. A command and hash delivered together are not an independent
signing trust root. The single operator reference is the Guardian Posse
Operations Manual, WI-SIGN-29.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    target = Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(render())
    print(target)
