#!/usr/bin/env python3
"""Render a non-provisional Part A specification from an application Markdown packet.

This is a derived-document generator. It reads only the PART A — SPECIFICATION
section and never rewrites the Markdown packet, filing status, or drawings.
"""

from __future__ import annotations

import argparse
import re
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt


SECTION_NAMES = {
    "Cross-Reference to Related Applications": "CROSS-REFERENCE TO RELATED APPLICATIONS",
    "Statement Regarding Federally Sponsored Research or Development": (
        "STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT"
    ),
    "Background": "BACKGROUND OF THE INVENTION",
    "Brief Summary of the Invention": "SUMMARY OF THE INVENTION",
    "Brief Description of the Several Views of the Drawing": (
        "BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING"
    ),
    "Detailed Description of the Invention": "DETAILED DESCRIPTION OF THE INVENTION",
    "Claims": "CLAIMS",
    "Abstract": "ABSTRACT",
    "Abstract of the Disclosure": "ABSTRACT",
}


def set_run_font(run, *, bold: bool = False, italic: bool = False, size: int = 12) -> None:
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic


def add_inline_runs(paragraph, text: str, *, bold: bool = False, size: int = 12) -> None:
    """Retain simple Markdown emphasis without trying to reinterpret identifiers."""
    for part in re.split(r"(\*\*.*?\*\*|\*.*?\*)", text):
        if not part:
            continue
        is_bold = part.startswith("**") and part.endswith("**")
        is_italic = not is_bold and part.startswith("*") and part.endswith("*")
        content = part[2:-2] if is_bold else part[1:-1] if is_italic else part
        run = paragraph.add_run(content.replace("`", ""))
        set_run_font(run, bold=bold or is_bold, italic=is_italic, size=size)


def add_paragraph(
    doc: Document,
    text: str = "",
    *,
    bold: bool = False,
    centered: bool = False,
    space_before: int = 0,
    space_after: int = 6,
    indent: float = 0,
) -> None:
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.space_before = Pt(space_before)
    paragraph.paragraph_format.space_after = Pt(space_after)
    paragraph.paragraph_format.line_spacing = Pt(24)
    paragraph.paragraph_format.left_indent = Inches(indent)
    paragraph.paragraph_format.keep_together = True
    if centered:
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if text:
        add_inline_runs(paragraph, text, bold=bold)


def read_part_a(path: Path) -> tuple[str, list[str]]:
    lines = path.read_text(encoding="utf-8").splitlines()
    try:
        start = next(i for i, line in enumerate(lines) if line.strip() == "## PART A — SPECIFICATION")
    except StopIteration as error:
        raise ValueError(f"{path} has no PART A — SPECIFICATION section") from error
    end = next(
        (i for i in range(start + 1, len(lines)) if lines[i].startswith("## PART B")),
        len(lines),
    )
    part_a = lines[start + 1 : end]
    title_index = next(
        (i for i, line in enumerate(part_a) if line.strip() == "### Title of the Invention"),
        None,
    )
    title_line_index = (
        next((i for i in range(title_index + 1, len(part_a)) if part_a[i].strip()), None)
        if title_index is not None
        else None
    )
    title = part_a[title_line_index].strip() if title_line_index is not None else ""
    if not title:
        preamble_titles = [
            line[2:].strip()
            for line in lines[:start]
            if line.startswith("# ") and not line.startswith("# Non-Provisional")
        ]
        title = preamble_titles[-1] if preamble_titles else ""
    if not title:
        raise ValueError(f"{path} has an empty title")
    specification_lines = part_a[title_line_index + 1 :] if title_line_index is not None else part_a
    return title, specification_lines


def write_cover(doc: Document, title: str, docket: str) -> None:
    add_paragraph(doc, "")
    add_paragraph(
        doc,
        "IN THE UNITED STATES PATENT AND TRADEMARK OFFICE",
        centered=True,
        space_after=24,
    )
    add_paragraph(doc, f"Title of Invention:  {title}", space_after=12)
    add_paragraph(doc, "Inventor 1:", space_after=0)
    add_paragraph(doc, "Full Legal Name:  James Michael Collins", indent=0.5)
    add_paragraph(doc, "Mailing Address:  [TO BE CONFIRMED BEFORE FILING]", indent=0.5)
    add_paragraph(doc, "Citizenship:  United States of America", indent=0.5, space_after=12)
    add_paragraph(doc, "Correspondence Address:  [ATTORNEY/AGENT ADDRESS OR PRO SE MAILING ADDRESS]")
    add_paragraph(doc, "Application Type:  Nonprovisional Utility Patent Application (AIA)")
    add_paragraph(doc, "Filing Basis:  35 U.S.C. § 111(a)")
    add_paragraph(doc, f"Attorney Docket:  {docket}", space_after=12)
    add_paragraph(doc, "SPECIFICATION", bold=True, centered=True, space_before=12)
    add_paragraph(doc, title, bold=True, centered=True, space_after=12)


def write_specification(doc: Document, lines: list[str]) -> None:
    paragraph_lines: list[str] = []

    def flush() -> None:
        if paragraph_lines:
            text = " ".join(line.strip() for line in paragraph_lines).strip()
            if text:
                add_paragraph(doc, text)
            paragraph_lines.clear()

    for raw in lines:
        stripped = raw.strip()
        if stripped == "### Title of the Invention":
            flush()
            continue
        if stripped.startswith("### "):
            flush()
            heading = stripped[4:]
            add_paragraph(
                doc,
                SECTION_NAMES.get(heading, heading.upper()),
                bold=True,
                space_before=12,
                space_after=6,
            )
            continue
        if stripped.startswith("## "):
            flush()
            continue
        if not stripped or stripped == "---":
            flush()
            continue
        if stripped.startswith("- "):
            flush()
            add_paragraph(doc, "• " + stripped[2:], indent=0.25)
            continue
        if re.match(r"^\d+\.\s+", stripped):
            flush()
            add_paragraph(doc, stripped, indent=0.25)
            continue
        paragraph_lines.append(stripped)
    flush()


def generate(input_path: Path, output_path: Path, docket: str) -> None:
    title, part_a = read_part_a(input_path)
    doc = Document()
    for section in doc.sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.left_margin = Inches(1.25)
        section.right_margin = Inches(1.25)
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.paragraph_format.line_spacing = Pt(24)

    write_cover(doc, title, docket)
    write_specification(doc, part_a)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    # Word core-property titles are limited to 255 characters. The cover and
    # specification retain the complete invention title; only this hidden
    # metadata field needs a safe display-length form.
    doc.core_properties.title = title if len(title) <= 255 else title[:252] + "..."
    doc.core_properties.subject = "Non-provisional utility application specification"
    doc.core_properties.author = "James Michael Collins"
    doc.save(output_path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--docket", required=True)
    args = parser.parse_args()
    generate(args.input, args.output, args.docket)