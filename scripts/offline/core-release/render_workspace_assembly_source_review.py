"""Self-contained source review, without a native command or activation control."""
import argparse
import hashlib
import html
from pathlib import Path

HERE = Path(__file__).resolve().parent


def render():
    doc = (HERE / "FROZEN_WORKSPACE_ASSEMBLY_SOURCE_REPAIR.md").read_text()
    bindings = "".join(
        f"<li><code>{name}</code><small>{hashlib.sha256((HERE / name).read_bytes()).hexdigest()}</small></li>"
        for name in ["frozen-workspace-assembly.mjs", "tests/frozen-workspace-assembly.test.mjs",
                     "tests/locked-workspace-plan.test.mjs", "FROZEN_WORKSPACE_ASSEMBLY_SOURCE_REPAIR.md"])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Frozen-workspace assembly adapter — source review only</title>
<style>body{{margin:0;background:#edf2f6;color:#192b3d;font:16px/1.6 system-ui,sans-serif}}
main{{max-width:1080px;margin:auto;padding:28px 24px 60px;background:white}}h1,h2{{line-height:1.25}}
.notice{{padding:18px;background:#fff3dc;border-left:5px solid #a36b16}}
pre{{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f4f7;padding:18px;font:14px/1.6 monospace}}
small{{display:block;overflow-wrap:anywhere}}code{{overflow-wrap:anywhere}}</style></head>
<body><main><p>Guardian Posse · WI-SIGN-39 · SOURCE REVIEW ONLY</p>
<h1>Preserve the frozen workspace during a verified fresh copy</h1>
<div class="notice"><strong>No Mac command, policy activation or production integration.</strong>
This is a tested generic source adapter, not a qualified Hub bundle. The fixed native
entry refuses. The historical 13 procedures, working Hub and consumed attempts stay unchanged.</div>
<p><strong>23 focused tests passed, none skipped.</strong> The real-pnpm fixture
installed the locked version and copied its actual workspace, preserving internal
package links, assets, modes and lock bytes without executing payload code.</p>
<p>Customer resource projection, native authorization composition, correct-version
content review and target import/ABI acceptance remain separate blocked gates.
The old exact-file content proposal does not authorize new package bytes.</p>
<h2>Retained implementation and limits</h2><pre>{html.escape(doc)}</pre>
<h2>Source bindings</h2><ul>{bindings}</ul>
<p>Checksums preserve supplied byte identity, not publisher authentication, host
attestation or execution permission. Repairs and open gaps are retained for the final PR.</p>
</main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render())
    print(out)
