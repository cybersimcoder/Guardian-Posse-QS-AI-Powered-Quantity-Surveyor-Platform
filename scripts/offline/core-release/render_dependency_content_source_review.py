"""Render the source-only candidate review. No executable Mac command is emitted."""
import argparse
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def render():
    proposal = (HERE / "DEPENDENCY_CONTENT_POLICY_PROPOSAL.json").read_bytes()
    policy = json.loads(proposal)
    assert policy["approval"] == "NOT_GRANTED" and policy["executionAuthorized"] is False
    assert policy["preparationBlocker"] == "DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED"
    evidence = json.loads((HERE / "evidence/public-dependency-marker-provenance.json").read_bytes())
    rows = ""
    for f in evidence["files"]:
        omit = f["reviewCategory"] == "PUBLIC_FIXTURE_DECODED_PRIVATE_PEM_SHAPED_STRING"
        rows += f'<tr><td><code>{html.escape(f["relativePath"])}</code><small>{f["sha256"]}</small></td><td>{f["bytes"]:,}</td><td>{"Omit exact fixture copy" if omit else "Retain exact bytes"}</td></tr>'
    bindings = ""
    for name in ["dependency-content-copy.mjs", "reviewed-dependency-content.mjs",
                 "DEPENDENCY_CONTENT_POLICY_PROPOSAL.json", "tests/dependency-content-copy.test.mjs",
                 "evidence/public-dependency-marker-provenance.json",
                 "evidence/dependency-content-source-review.json"]:
        bindings += f"<li><code>{name}</code><small>{hashlib.sha256((HERE / name).read_bytes()).hexdigest()}</small></li>"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Source-only dependency-content repair review — blocked</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;margin:0;background:#edf2f6;color:#192b3d}}
main{{max-width:1120px;margin:auto;padding:28px 24px 60px;background:white}}
h1,h2{{line-height:1.25}}.notice{{padding:18px;border-left:5px solid #a52b24;background:#fff0ed}}
td,th{{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #d9e1e8}}
table{{border-collapse:collapse;width:100%}}code,small{{overflow-wrap:anywhere}}small{{display:block;font-size:11px}}
pre{{white-space:pre-wrap;overflow-wrap:anywhere;background:#edf2f6;padding:18px;font-size:12px}}</style>
</head><body><main><p>Guardian Posse · WI-SIGN-36 · SOURCE REVIEW ONLY</p>
<h1>Exact-file dependency-content repair candidate</h1>
<div class="notice"><strong>No Mac command is provided or enabled.</strong>
The source-only repair was authorized; this policy is NOT_GRANTED and executionAuthorized
remains false. Do not retry, rename, delete or repair any consumed attempt.
The production adapter also refuses on <code>DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED</code>,
even if this exact content policy were later marked approved.</div>
<h2>What was prepared</h2>
<p>A separate copy-stage engine and fixed-scope adapter. The original strict producer,
13 reviewed procedure files and historical handoffs remain unchanged. A future,
separately reviewed integration would need the existing source/build/tool/private-Node,
hook, manager and integrity controls. This candidate does not replace them.</p>
<ul><li>Retain 13 exact public delimiter/example files without rewriting their bytes.
Verify full-file size/hash, path, package name/version, manifest hash and marker count.</li>
<li>Propose omitting only the two exact public fixture files below from a <strong>fresh
candidate copy</strong>. Require the originals to be present and exact first; never
prune tests generally or touch the working Hub, retained build or prior outputs.</li>
<li>Recheck source, policy and copied output. Preserve licenses/assets, bounded
filesystem checks and explicit stopped output. Record exact omission and input/output
inventory hashes in a new transformation record; no key bodies are exported.</li>
<li>No fixture, dependency or native-library code, Node app, pnpm, network,
installation, service, signing, Keychain or notarization operation is invoked.</li></ul>
<h2>Separate fixture-use review</h2>
<p>Clerk's fixture declarations are not exported as a public package subpath.
ImapFlow's bounded literal fixture references were in tests. The selected pinned app
source had no direct literal reference. These are static review facts, <strong>not
complete compiled/dynamic-use proof</strong>. Omissions remain proposals, not Mac changes.</p>
<h2>New lock-provenance blocker</h2>
<p>Four observed versions are absent from the pinned Git source's root lock:
<code>@clerk/backend@3.28.0</code>, <code>@google-cloud/storage@7.22.0</code>,
<code>imapflow@1.7.8</code> and <code>jose@6.2.17</code>. Four other observed
packages matched its integrity entries. This does not establish tampering or tell
us whether the retained postbuild lock differs. The next evidence needed is a
<strong>read-only, hash-bound retained/deployment lock comparison</strong>, not another
preparation attempt. The copy-stage engine explicitly does not verify source/build
binding, complete dependency/import/data closure or native compatibility.</p>
<h2>Verification and final PR</h2>
<p><strong>44 new source regressions passed; 62 existing dependency/policy checks
also passed.</strong> Tests use disposable synthetic non-credential fixtures, not
downloaded fixture keys. They cover exact scope, retention/omission, changed/unknown
matches, policy and execution separation, private paths, links, bounded inputs,
drift, occupied output, no CLI and the production lock blocker.</p>
<p>Repairs, tests, static review and the unresolved lock gap are retained in the
final-PR repair register and operator manual. No PR was opened/pushed and no release
acceptance is claimed.</p>
<h2>Exact proposed file dispositions</h2><table><thead><tr><th>Path and SHA-256</th><th>Bytes</th><th>Proposal</th></tr></thead><tbody>{rows}</tbody></table>
<h2>Inactive policy</h2><pre>{html.escape(proposal.decode())}</pre>
<small>Policy file SHA-256: {hashlib.sha256(proposal).hexdigest()}</small>
<h2>Reviewed source bindings</h2><ul>{bindings}</ul>
<p>These checksums preserve supplied byte identity. They are not independent
publisher signatures, host attestation, a qualified native release or permission
to execute. Source approval alone never consumes or creates a Mac execution grant.</p>
</main></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    target = Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(render())
    print(target)
