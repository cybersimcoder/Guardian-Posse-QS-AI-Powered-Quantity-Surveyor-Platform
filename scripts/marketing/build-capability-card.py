#!/usr/bin/env python3
"""Generate a self-contained capability card and one-page PDF using Chromium."""
import base64
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts" / "guardian-posse-capability-card"
SOURCE = ROOT / "docs/marketing/guardian-posse-capability-card.html"
LOGO = ROOT / "artifacts/guardian-qs/public/guardian-posse-logo.png"


def main():
    chromium = shutil.which("chromium") or shutil.which("chromium-browser")
    if not chromium:
        raise SystemExit("Chromium is required; no PDF was generated.")
    OUT.mkdir(parents=True, exist_ok=True)
    markup = SOURCE.read_text()
    logo_ref = "../../artifacts/guardian-qs/public/guardian-posse-logo.png"
    if markup.count(logo_ref) != 1:
        raise SystemExit("Expected exactly one local brand logo.")
    image = "data:image/png;base64," + base64.b64encode(LOGO.read_bytes()).decode()
    html = OUT / "Guardian-Posse-Capability-Card.html"
    pdf = OUT / "Guardian-Posse-Capability-Card.pdf"
    html.write_text(markup.replace(logo_ref, image))
    subprocess.run([
        chromium, "--headless", "--no-sandbox", "--disable-gpu",
        "--no-pdf-header-footer", f"--print-to-pdf={pdf}", html.as_uri(),
    ], check=True, timeout=60, capture_output=True)
    if not pdf.is_file() or pdf.stat().st_size < 1000:
        raise SystemExit("PDF generation failed.")
    print(pdf.relative_to(ROOT))
    print(html.relative_to(ROOT))


if __name__ == "__main__":
    main()
