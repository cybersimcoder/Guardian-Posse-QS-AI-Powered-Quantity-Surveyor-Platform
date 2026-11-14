"""Produce the self-contained read-only stopped-output comparison handoff."""
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def command():
    raw = (HERE / "inspect_dependency_drift.py").read_bytes()
    packed = gzip.compress(raw, mtime=0)
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("    " + repr(encoded[i:i + 100])
                                for i in range(0, len(encoded), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({literal}, validate=True)
if hashlib.sha256(packed).hexdigest() != {hashlib.sha256(packed).hexdigest()!r}:
    raise SystemExit("STOP: comparison handoff hash mismatch")
scope = {{"__name__": "read_only_stopped_dependency_comparison"}}
exec(compile(gzip.decompress(packed), "<read-only-dependency-comparison>", "exec"), scope)
print("GP_DEPENDENCY_DRIFT_BEGIN", flush=True)
print(json.dumps(scope["inspect"](Path.home()), indent=2))
print("GP_DEPENDENCY_DRIFT_END")
PY"""


def render():
    text = command()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Read-only dependency drift comparison</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;margin:0;background:#edf2f6;color:#192b3d}}
main{{max-width:940px;margin:auto;padding:30px 24px;background:white}}h1{{line-height:1.2}}
.notice{{padding:16px;background:#fff3dc;border-left:5px solid #a36b16}}
textarea{{width:100%;height:280px;font:12px/1.5 monospace;box-sizing:border-box}}
button{{padding:14px;border:0;background:#155a86;color:white;font-size:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}</style></head><body><main>
<p>Guardian Posse · WI-SIGN-32 · READ-ONLY INSPECTION</p>
<h1>Identify the changed private working-copy file</h1>
<p class="notice">The connected preparation attempt is consumed. <strong>Do not rerun
preparation, delete or rename its output.</strong> This comparison cannot resume it.</p>
<p>Use the same MacBook Pro account and existing system Python. No sudo or downloads.
The command reads the stopped receipt and inventories, then hashes existing
retained and private working-copy files. It prints relative names, sizes, hashes
and executable-mode differences only—no file contents or private logs.</p>
<ul><li>Stopped output: <code>~/GuardianPosse-production-dependencies.ccbab141b6e1</code></li>
<li>Retained build: <code>~/GuardianPosseHub-isolated-build.v8Lsk5</code></li>
<li>Checks the stopped receipt against the operator-returned semantic observation
and the build receipt/inventories against their exact expected hashes.
Semantic observation matching is not independent raw receipt attestation.</li>
<li>Compares every inventoried source and compiled file. Source modes are inventory-bound.
Compiled executable modes use the current retained file because the historical
compiled inventory did not record them; that limitation stays explicit.</li>
<li>Reads at most 5 GiB total, 256 MiB per file and 32 MiB per metadata document;
returns at most 40 differing paths and a truncation indicator. It does not follow
directory links or execute inspected files.</li></ul>
<p><strong>No Node, pnpm, package/application code, registry access, output writes,
repairs, retry, installation, services, signing or publication.</strong> A clean
comparison now would not erase the earlier stop or qualify the candidate.</p>
<p>Copy and run this read-only command. Wait for the comparison to finish, then
return JSON between <code>GP_DEPENDENCY_DRIFT_BEGIN</code> and
<code>GP_DEPENDENCY_DRIFT_END</code>. Keep private logs and file contents local.</p>
<button type="button" id="copy">Copy read-only comparison</button><span id="status" role="status"></span>
<textarea readonly id="command" aria-label="Read-only dependency comparison command" spellcheck="false">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<p>A command and its hash delivered together are not independent publisher authentication.
This is diagnosis only; a changed producer or new preparation attempt requires a
separate decision.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    path = Path(args.output)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(render())
    print(path)
