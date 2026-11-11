#!/usr/bin/env python3
"""Package only reviewed acceptance tools, never Hub state, credentials or installers."""
import argparse
import base64
import hashlib
import html
import io
import json
import os
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def digest(content):
    return hashlib.sha256(content).hexdigest()


def package(destination, commit, tree):
    if not all(re.fullmatch(r"[0-9a-f]{40}", value) for value in [commit, tree]):
        raise ValueError("Full local base commit and tree references are required.")
    if destination.exists() or destination.is_symlink():
        raise ValueError("Refusing an existing output path.")
    tool = ROOT / "scripts/offline/verify-cmmc-hub-exports.mjs"
    guide = ROOT / "docs/cmmc-hub-update-and-acceptance.md"
    if tool.is_symlink() or guide.is_symlink():
        raise ValueError("Refusing linked package inputs.")
    status = {
        "schema": "gp.cmmc.hub-acceptance-kit.v1",
        "status": "PREPARATION_ONLY_SOURCE_HANDOFF_BLOCKED",
        "localApplicationBaseCommit": commit, "localApplicationBaseTree": tree,
        "sourceReferenceScope": "Local application base only; acceptance tools are separately hash-inventoried.",
        "githubSourceVerified": False, "sourceUpdateIncluded": False,
        "runtimeInstallerIncluded": False, "installationPerformed": False,
        "nativeBuildObserved": False, "physicalHubAccepted": False,
        "releaseSignature": "NOT_PROVIDED", "productionReady": False,
    }
    files = {
        "verify-cmmc-hub-exports.mjs": tool.read_bytes(),
        "acceptance-guide.md": guide.read_bytes(),
        "source-status.json": (json.dumps(status, indent=2, sort_keys=True) + "\n").encode(),
    }
    sums = "".join(f"{digest(content)}  {name}\n" for name, content in sorted(files.items()))
    files["SHA256SUMS"] = sums.encode()
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
        for name, content in sorted(files.items()):
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100600 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, content)
    archive_bytes = archive.getvalue()
    sections = []
    for block in guide.read_text().split("\n\n"):
        if not block.strip():
            continue
        escaped = re.sub(r"`([^`]+)`", r"<code>\1</code>", html.escape(block))
        if block.startswith("## "):
            sections.append(f"<h2>{escaped[3:]}</h2>")
        elif block.startswith("# "):
            sections.append(f"<h1>{escaped[2:]}</h1>")
        else:
            sections.append(f"<p>{escaped.replace(chr(10), '<br>')}</p>")
    encoded = base64.b64encode(archive_bytes).decode()
    title = "Mac Hub CMMC update — preparation and acceptance"
    document = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><style>
body{{font:16px/1.6 system-ui,sans-serif;color:#142238;background:#f2f5f8;margin:0}}
main{{max-width:950px;margin:30px auto;padding:30px;background:white;border:1px solid #ccd6e0}}
h1{{font-size:28px;line-height:1.25}}h2{{border-top:1px solid #d4dce5;padding-top:22px;margin-top:30px}}
code{{font:13px/1.5 monospace;overflow-wrap:anywhere}}
.warning{{padding:16px;background:#fff2d7;border-left:4px solid #ac7415}}
.download{{display:inline-block;background:#153f69;color:white;padding:10px 15px;text-decoration:none;border-radius:5px}}
pre{{white-space:pre-wrap;overflow-wrap:anywhere;background:#edf2f7;padding:16px;font-size:12px}}
@media print{{body{{background:white}}main{{margin:0;border:0;padding:0}}.download{{display:none}}}}
</style></head><body><main><h1>{title}</h1>
<p class="warning"><strong>Acceptance tools only — not a source update, native installer,
signed release, or authorization to alter your working Hub.</strong>
Private source access must be restored before the update handoff can be pinned.</p>
<p><a class="download" download="cmmc-hub-acceptance-kit.zip"
href="data:application/zip;base64,{encoded}">Download the offline acceptance kit (ZIP)</a></p>
<p>ZIP SHA-256: <code>{digest(archive_bytes)}</code><br>
Verifier SHA-256: <code>{digest(files['verify-cmmc-hub-exports.mjs'])}</code></p>
<p>These pins detect byte changes. They are not independent release signatures.
This document embeds the exact ZIP; downloading a folder as another ZIP does not
preserve this container checksum. Do not rename an archive to make a pin match.</p>
<h2>Local application base — not verified on GitHub</h2>
<p>Commit: <code>{commit}</code><br>Tree: <code>{tree}</code><br>
New acceptance-tool files are inventoried separately; do not assume they exist in this base commit.</p>
<h2>ZIP member checksums</h2><pre>{html.escape(sums)}</pre>
{''.join(sections)}</main></body></html>"""
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.mkdir(mode=0o700)
    for name, content in {
        "cmmc-hub-acceptance-kit.zip": archive_bytes,
        "mac-hub-cmmc-preparation-and-acceptance.html": document.encode(),
        "source-status.json": files["source-status.json"],
        "SHA256SUMS": (
            f"{digest(archive_bytes)}  cmmc-hub-acceptance-kit.zip\n"
            f"{digest(document.encode())}  mac-hub-cmmc-preparation-and-acceptance.html\n"
        ).encode(),
    }.items():
        fd = os.open(destination / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as out:
            out.write(content)
    return {"status": status["status"], "zipSha256": digest(archive_bytes),
            "verifierSha256": digest(files["verify-cmmc-hub-exports.mjs"]),
            "productionReady": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--local-base-commit", required=True)
    parser.add_argument("--local-base-tree", required=True)
    args = parser.parse_args()
    print(json.dumps(package(args.output_dir, args.local_base_commit, args.local_base_tree)))
