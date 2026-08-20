"""Render patent drawing PDFs for visual house-style review.

This uses the workspace's MuPDF binary because the optional PyMuPDF package
installer is unavailable in this environment. It does not modify patent files.
"""

from pathlib import Path
import subprocess
import sys


def render(pdf_path: Path, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    pattern = output_dir / "sheet-%02d.png"
    subprocess.run(
        ["mutool", "draw", "-r", "144", "-o", str(pattern), str(pdf_path)],
        check=True,
    )
    subprocess.run(["pdfinfo", str(pdf_path)], check=True)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: render_patent_reference.py INPUT.pdf OUTPUT_DIR")
    render(Path(sys.argv[1]), Path(sys.argv[2]))