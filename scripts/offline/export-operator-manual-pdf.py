#!/usr/bin/env python3
"""Render the current maintained operator manual locally; never run its commands."""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts/guardian-posse-operator-manual"


def bind_bookmarks(source, destination, contents):
    """Bind the outline to Chromium's actual printed link destinations."""
    with pymupdf.open(source) as pdf:
        names = pdf.resolve_names()
        linked = set()
        for page in pdf:
            for link in page.get_links():
                if name := link.get("nameddest"):
                    if name not in names or not 0 <= names[name]["page"] < len(pdf):
                        raise ValueError(f"Broken printed destination: {name}")
                    linked.add(name)
        outline, sections, stack = [], {}, []
        for depth, anchor, title in contents:
            if anchor not in linked:
                raise ValueError(f"Contents link missing from PDF: {anchor}")
            name = names[anchor]
            while stack and stack[-1] >= depth:
                stack.pop()
            stack.append(depth)
            page = name["page"] + 1
            outline.append([len(stack), title, page, pdf[page - 1].rect.height - name["to"][1]])
            sections[anchor] = {"title": title, "page": page}
        pdf.set_toc(outline, collapse=1)
        pdf.set_pagemode("UseOutlines")
        pdf.save(destination, garbage=3, deflate=True)
    return sections


def export_pdf():
    browser = shutil.which("chromium") or shutil.which("chromium-browser")
    if not browser:
        raise RuntimeError("A locally installed Chromium is required; no browser is downloaded.")
    subprocess.run([sys.executable, str(ROOT / "scripts/offline/build-operator-manual.py")],
                   cwd=ROOT, check=True, timeout=60, capture_output=True)
    source = OUT / "Guardian-Posse-Operator-Manual.html"
    contents = json.loads((OUT / "manual-contents.json").read_text())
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
        outlined = Path(temp) / "outlined.pdf"
        sections = bind_bookmarks(staged, outlined, contents["contents"])
        outlined.replace(destination)
    digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()
    record = {
        "scope": "Local document conversion and unsigned byte checksums only; not publisher authentication or release acceptance.",
        "markdownSha256": digest(OUT / "Guardian-Posse-Operator-Manual.md"),
        "htmlSha256": digest(source),
        "pdfSha256": digest(destination),
        "edition": contents["edition"],
        "assembly": contents["assembly"],
        "pdf": destination.name,
        "sections": sections,
    }
    (OUT / "manual-pdf-export.json").write_text(json.dumps(record, indent=2) + "\n")
    print(destination.relative_to(ROOT))
    return destination


if __name__ == "__main__":
    export_pdf()
