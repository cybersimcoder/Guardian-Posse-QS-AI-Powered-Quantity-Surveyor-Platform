"""Render a source-only repair review, never an executable Mac handoff."""
import argparse
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def render():
    data = json.loads((HERE / "evidence/locked-workspace-source-reproduction.json").read_text())
    assert data["executionAuthorized"] is False and data["nativeProducerIntegrated"] is False
    assert data["testsPassed"] == 6 and data["testsSkipped"] == 0
    doc = (HERE / "LOCKED_WORKSPACE_SOURCE_REPAIR.md").read_text()
    bindings = "".join(
        f"<li><code>{name}</code><small>{hashlib.sha256((HERE / name).read_bytes()).hexdigest()}</small></li>"
        for name in ["locked-workspace-plan.mjs", "tests/locked-workspace-plan.test.mjs",
                     "LOCKED_WORKSPACE_SOURCE_REPAIR.md",
                     "evidence/locked-workspace-source-reproduction.json",
                     "evidence/dependency-lock-operator-observation.json"])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lock-preserving source repair — native assembly blocked</title>
<style>body{{margin:0;background:#edf2f6;color:#192b3d;font:16px/1.6 system-ui,sans-serif}}
main{{max-width:1080px;margin:auto;background:white;padding:28px 24px 60px}}
h1,h2{{line-height:1.25}}.notice{{padding:18px;background:#fff3dc;border-left:5px solid #a36b16}}
pre{{white-space:pre-wrap;overflow-wrap:anywhere;padding:18px;background:#f1f4f7;font:14px/1.6 monospace}}
small{{display:block;overflow-wrap:anywhere}}code{{overflow-wrap:anywhere}}</style></head>
<body><main><p>Guardian Posse · WI-SIGN-38 · SOURCE REVIEW ONLY</p>
<h1>Reproduced legacy version drift; tested a frozen-install replacement plan</h1>
<div class="notice"><strong>No executable Mac command. Native integration is not implemented.</strong>
The historical producer, working Hub, retained build and consumed attempts are unchanged.
Preparation and content policy remain blocked; this review grants no execution or signing authority.</div>
<h2>Measured in disposable source fixtures</h2>
<ul><li>pnpm 10.26.1 legacy hoisted deployment selected 1.1.0 despite a 1.0.0 lock and requested frozen mode.</li>
<li>Normal frozen production installation retained 1.0.0, unchanged lock bytes, assets and licenses.</li>
<li>Changed manifests, missing locks and empty offline stores failed explicitly; no offline network fallback.</li>
<li><strong>6 focused tests passed; none skipped.</strong> No Mac operation was performed.</li></ul>
<h2>Important remaining limits</h2>
<p>The replacement leaves a complete workspace, not the old portable deployment layout.
Native assembly, workspace links and runtime closure need separate review.
The previous exact-file content proposal cannot be reused for different locked versions.
All findings are retained for the final PR; no PR was opened or pushed.</p>
<h2>Retained repair and integration design</h2><pre>{html.escape(doc)}</pre>
<h2>Source bindings</h2><ul>{bindings}</ul>
<p>These checksums identify supplied bytes, not independent publisher authentication,
Mac attestation or release acceptance.</p></main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render())
    print(out)
