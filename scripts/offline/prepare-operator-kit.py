#!/usr/bin/env python3
"""Build release-local documentation and launcher overlay; never activate a host."""
import hashlib
import importlib.util
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts/guardian-posse-operator-kit"
FILES = [
    "scripts/offline/SHARED-SHUTDOWN-QUALIFICATION.md",
    "scripts/offline/operator-entrypoints.mjs",
    "scripts/offline/windows-hub-control.mjs",
    "scripts/offline/lifecycle/windows-native.ps1",
    "scripts/offline/lifecycle/windows-session.mjs",
    "scripts/offline/lifecycle/windows-shutdown-hook.mjs",
    "scripts/offline/lifecycle/managed-frontend.mjs",
    "scripts/offline/lifecycle/windows-job-admission.ps1",
    "scripts/offline/prepare-windows-frontend.ps1",
    "scripts/lib/pi-web-build-provenance.mjs",
    "scripts/lib/file-digest.mjs",
    "scripts/offline/lifecycle/windows-shortcut.ps1",
    "scripts/offline/guardian-posse-pi-launcher.svg",
]

def build():
    spec = importlib.util.spec_from_file_location("operator_manual", ROOT / "scripts/offline/build-operator-manual.py")
    manual = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(manual)
    html = manual.build()
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / "Guardian-Posse-Operator-Manual.html"
    shutil.copyfile(html, target)
    for source in FILES:
        destination = OUT / source
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / source, destination)
    digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()
    manifest = {
        "schema": "gp-operator-kit/v1",
        "status": "CANDIDATE_PHYSICAL_ACCEPTANCE_PENDING",
        "manual": {"path": target.name, "sha256": digest(target)},
        "files": {source: digest(OUT / source) for source in FILES},
        "scope": "Overlay for the SAME approved full source release, not a standalone Hub installer.",
        "trust": "Checksums identify bytes, not publisher approval or signatures.",
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    return OUT

if __name__ == "__main__":
    print(build().relative_to(ROOT))
