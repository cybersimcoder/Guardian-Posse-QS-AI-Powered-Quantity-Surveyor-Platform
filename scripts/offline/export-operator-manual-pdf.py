#!/usr/bin/env python3
"""Render the current maintained operator manual locally; never run its commands."""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts/guardian-posse-operator-manual"


def export_pdf():
    browser = shutil.which("chromium") or shutil.which("chromium-browser")
    if not browser:
        raise RuntimeError("A locally installed Chromium is required; no browser is downloaded.")
    subprocess.run([sys.executable, str(ROOT / "scripts/offline/build-operator-manual.py")],
                   cwd=ROOT, check=True, timeout=60, capture_output=True)
    source = OUT / "Guardian-Posse-Operator-Manual.html"
    destination = OUT / "Guardian-Posse-Operator-Manual.pdf"
    with tempfile.TemporaryDirectory(prefix="pdf-render-", dir=OUT) as temp:
        staged = Path(temp) / "manual.pdf"
        subprocess.run([
            browser, "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
            "--disable-background-networking", "--disable-component-update",
            "--no-first-run", "--no-default-browser-check", "--disable-extensions",
            "--host-resolver-rules=MAP * ~NOTFOUND",
            "--user-data-dir=" + str(Path(temp) / "browser-profile"),
            "--no-pdf-header-footer", "--print-to-pdf=" + str(staged), source.as_uri(),
        ], cwd=ROOT, check=True, timeout=180, capture_output=True)
        if not staged.is_file() or not staged.read_bytes().startswith(b"%PDF-") or staged.stat().st_size < 10000:
            raise RuntimeError("Chromium did not produce a nonempty PDF.")
        staged.replace(destination)
    digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()
    record = {
        "scope": "Local document conversion and unsigned byte checksums only; not publisher authentication or release acceptance.",
        "markdownSha256": digest(OUT / "Guardian-Posse-Operator-Manual.md"),
        "htmlSha256": digest(source),
        "pdfSha256": digest(destination),
    }
    (OUT / "manual-pdf-export.json").write_text(json.dumps(record, indent=2) + "\n")
    print(destination.relative_to(ROOT))
    return destination


if __name__ == "__main__":
    export_pdf()
