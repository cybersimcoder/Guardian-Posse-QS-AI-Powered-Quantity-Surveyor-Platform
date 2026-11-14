"""Self-contained metadata-only handoff for the stopped dependency-content gate."""
import argparse
import base64
import gzip
import hashlib
import html
from pathlib import Path

HERE = Path(__file__).resolve().parent


def command():
    packed = gzip.compress((HERE / "inspect_dependency_material.py").read_bytes(), mtime=0)
    data = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("    " + repr(data[i:i + 100]) for i in range(0, len(data), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({literal}, validate=True)
if hashlib.sha256(packed).hexdigest() != {hashlib.sha256(packed).hexdigest()!r}:
    raise SystemExit("STOP: metadata inspection handoff hash mismatch")
scope = {{"__name__": "read_only_dependency_material_inspection"}}
exec(compile(gzip.decompress(packed), "<read-only-dependency-material>", "exec"), scope)
print("GP_DEPENDENCY_MATERIAL_BEGIN", flush=True)
print(json.dumps(scope["inspect"](Path.home()), indent=2))
print("GP_DEPENDENCY_MATERIAL_END")
PY"""


def render():
    text = command()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Read-only dependency-content metadata inspection</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;background:#edf2f6;color:#192b3d;margin:0}}
main{{max-width:980px;margin:auto;background:white;padding:28px 24px 60px}}h1{{line-height:1.2}}
.notice{{padding:18px;background:#fff3dc;border-left:5px solid #a36b16}}code,small{{overflow-wrap:anywhere}}
small{{display:block}}textarea{{width:100%;height:270px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{padding:14px;border:0;background:#155a86;color:white;font-size:16px}}</style></head><body><main>
<p>Guardian Posse · WI-SIGN-35 · READ-ONLY METADATA</p>
<h1>Identify the dependency-content blocker without exporting contents</h1>
<div class="notice"><strong>Do not paste key material, file contents or private logs.</strong>
The corrected attempt is consumed. Preserve its complete output; do not retry,
delete, rename or whitelist anything. This command cannot resume preparation.</div>
<p>The previous report recorded the exact CLI permission transformation and original
input reverification PASS, then stopped at <code>PRIVATE_KEY_CONTENT_REFUSED</code>.
That marker alone does not establish an actual credential or a harmless fixture.</p>
<p>On the same Mac/account, use existing system Python without sudo. This command
binds the saved handoff/producer/downstream receipts to the returned observation
and checks the transformation hash. It reads only receipts and the stopped
<code>candidate/dependency-candidate/work/deployment/node_modules</code> beneath
<code>~/GuardianPosse-production-dependencies-modecopy.ccbab141b6e1</code>.</p>
<ul><li>Returns relative file names, hashes, sizes, first-marker line, sanitized
package name/version and a coarse text-shape category. <strong>No file snippets,
PEM/key bodies, arbitrary package fields or private logs are returned.</strong></li>
<li>Text-shape categories are not credential validation and never grant an
exception. Source strings, test fixtures and actual material remain separate
review possibilities. The strict producer is unchanged.</li>
<li>Bounds: 100,000 entries, 2 GiB dependency bytes, 512 MiB per file, 128 MiB
metadata total, 32 MiB per receipt, 2 MiB per package manifest, 40 returned
findings. One local file is held in memory at a time; large files may use up
to 512 MiB. Links are not followed and their count remains explicit.</li>
<li>No Node, pnpm, network, code execution from dependencies, output writes,
repairs, copying, cleanup, installation, services or signing. Original-input
reverification is reported as prior evidence, not rerun or promoted to acceptance.</li>
<li>Receipt matching is not a historical seal of this dependency tree. File hashes
and text shapes are current local observations; zero matches now would not erase
the earlier refusal or qualify a candidate.</li></ul>
<p>Wait for the inspection to finish. Return only JSON between
<code>GP_DEPENDENCY_MATERIAL_BEGIN</code> and <code>GP_DEPENDENCY_MATERIAL_END</code>.
Repairs and open gaps are retained in the final-PR repair register; no PR is
created or pushed by this command.</p>
<button id="copy" type="button">Copy read-only metadata command</button><span id="status" role="status"></span>
<textarea id="command" readonly aria-label="Read-only dependency metadata command" spellcheck="false">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<p>A command and its hash supplied together are not independent publisher authentication.
Missing/mismatched receipts or limits stop the inspection without a policy change.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output", required=True)
    args = p.parse_args()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render())
    print(out)
