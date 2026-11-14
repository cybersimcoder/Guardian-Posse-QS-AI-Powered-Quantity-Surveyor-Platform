"""Generate the same-Mac, read-only lock metadata comparison handoff."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
EVIDENCE_PIN = "193b3f25045ba80911171b0f9fe467c79b5500b7b95a5e7a9945827aaca0c962"


def command():
    raw = (HERE / "evidence/public-dependency-marker-provenance.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != EVIDENCE_PIN:
        raise ValueError("Public observation scope changed")
    packages = [{key: p[key] for key in ("name", "version", "registryIntegrity", "manifestSha256")}
                for p in json.loads(raw)["packages"]]
    body = {"source": (HERE / "inspect_dependency_locks.py").read_text(), "packages": packages}
    packed = gzip.compress(json.dumps(body, separators=(",", ":")).encode(), mtime=0)
    data = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("    " + repr(data[i:i + 100]) for i in range(0, len(data), 100)) + "\n)"
    return f"""/usr/bin/python3 -I -B - <<'PY'
import base64, gzip, hashlib, json
from pathlib import Path
packed = base64.b64decode({literal}, validate=True)
if hashlib.sha256(packed).hexdigest() != {hashlib.sha256(packed).hexdigest()!r}:
    raise SystemExit("STOP: read-only lock handoff hash mismatch")
package = json.loads(gzip.decompress(packed))
scope = {{"__name__": "read_only_dependency_lock_comparison"}}
exec(compile(package["source"], "<read-only-dependency-locks>", "exec"), scope)
print("GP_DEPENDENCY_LOCKS_BEGIN", flush=True)
print(json.dumps(scope["inspect"](Path.home(), package["packages"]), indent=2))
print("GP_DEPENDENCY_LOCKS_END")
PY"""


def render():
    text = command()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Read-only retained and deployed lock comparison</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;margin:0;background:#edf2f6;color:#192b3d}}
main{{max-width:1040px;margin:auto;background:white;padding:28px 24px 60px}}
h1,h2{{line-height:1.25}}.notice{{background:#fff3dc;border-left:5px solid #a36b16;padding:18px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}textarea{{box-sizing:border-box;width:100%;height:270px;font:12px/1.5 monospace}}
button{{padding:14px;border:0;background:#155a86;color:white;font-size:16px}}</style></head><body><main>
<p>Guardian Posse · WI-SIGN-37 · READ-ONLY METADATA</p>
<h1>Compare the actual retained and deployed locks without changing them</h1>
<div class="notice"><strong>This cannot resume or repair preparation.</strong>
Preserve all consumed attempts, retained build and working Hub. No policy activation,
fixture removal, install, application, signing or new preparation is authorized.
The production lock blocker remains set even if every reported comparison matches.</div>
<p>Use the <strong>same Mac and account</strong>, with existing system Python and
<strong>without sudo</strong>. Verify the selected command locally, then run it once.
It uses the stopped handoff's exact returned hash, checks its receipt graph, verifies
the original build receipt and bound postbuild/copy inventories, and compares:</p>
<ul><li>The retained build's root <code>pnpm-lock.yaml</code>.</li>
<li>The normalized copy and working source root locks against the same unchanged
lock row in those inventories.</li>
<li>The stopped deployment root lock and <code>node_modules/.pnpm/lock.yaml</code>,
when present. A missing optional lock is explicit, never a pass.</li>
<li>Current hashes of the eight deployed package manifests against the prior
public-package observation.</li></ul>
<p>Only eight known package names/versions, integrity-match booleans, role-relative
paths, file sizes and SHA-256 hashes are returned. <strong>No lock contents,
registry/tarball URLs, arbitrary package fields, credentials, key bodies or logs
are exported.</strong> No YAML object constructors, plugins or external parser are used.</p>
<h2>Bounds and interpretation</h2>
<p>Maximum 32 MiB per receipt/inventory/lock, 2 MiB per manifest, 256 MiB and 64
completed reads total. Targeted PNPM lockfile-version 9.0 packages-map parsing is
limited to 500,000 lines, 65,536 characters per line, eight named packages and
25 entries per package. Unsupported YAML/layout/integrity forms are explicit;
package membership does not prove the selected dependency graph.</p>
<p>Symlinks, unsafe ownership/permissions, changed metadata or receipt/inventory
mismatches stop the comparison. Read-only metadata identity is checked before,
during and at the end of reads. This is not an atomic filesystem snapshot or host
attestation. Deployment locks are current observations, not historically sealed
files. A differing Git/postbuild lock is not by itself proof of tampering.</p>
<p><strong>No Node, pnpm, Git, shell subprocess, network, copy, output write,
dependency-code execution, service or signing tool is invoked by the Python inspection.</strong>
The command reads only the described receipts, inventories, locks and manifests
under the known build and stopped attempt, and uses the previous Git-lock hash
without reading a checkout or invoking Git.</p>
<p>Wait for completion; return <strong>only the JSON</strong> between
<code>GP_DEPENDENCY_LOCKS_BEGIN</code> and <code>GP_DEPENDENCY_LOCKS_END</code>.
If it refuses, return that JSON and preserve everything. Do not update locks or retry preparation.</p>
<button id="copy" type="button">Copy read-only lock comparison</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only lock comparison command">{html.escape(text)}</textarea>
<small>Command SHA-256: {hashlib.sha256(text.encode()).hexdigest()}</small>
<p>A supplied command and matching checksum are not independent publisher
authentication. Source checks and returned metadata do not qualify an installation.
The operator manual and final-PR repair register retain this procedure and its gaps.</p>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const t=document.getElementById('command'),s=document.getElementById('status');
try{{await navigator.clipboard.writeText(t.value);s.textContent=' Copied.';}}
catch(e){{t.focus();t.select();s.textContent=' Select and copy manually.';}}
}});</script></main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render())
    print(out)
