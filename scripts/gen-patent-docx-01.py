#!/usr/bin/env python3
"""Generate the Patent 1 CRTA filing DOCX from its Part A Markdown source.

The output intentionally mirrors the filing presentation used by the
VeriGate DOCX: letter paper, USPTO-style margins, Times New Roman, double
spacing, a filing cover, numbered specification paragraphs, claims, abstract,
and an inventor declaration.  Checklist, drawing, ADS, IDS, and fee notes are
not included in the uploaded specification document.
"""

from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt


SOURCE = Path("patent-filing/applications/01-crta.md")
OUTPUT = Path("patent-filing/applications/01-crta.docx")

TITLE = (
    "KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING "
    "DECODER CODEBOOK IDENTITY TO CONSUMED CODEWORD BITS"
)

SECTION_HEADINGS = {
    "CROSS-REFERENCE TO RELATED APPLICATIONS",
    "STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT",
    "BACKGROUND OF THE INVENTION",
    "BRIEF SUMMARY OF THE INVENTION",
    "BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING",
    "DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS",
    "CLAIMS",
    "ABSTRACT",
}


def set_font(run, *, bold: bool = False, italic: bool = False, size: int = 12) -> None:
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic


def add_inline_runs(paragraph, text: str, *, bold: bool = False, size: int = 12) -> None:
    """Render the small Markdown emphasis subset used by the patent source."""
    text = re.sub(r"^\*\*(\d+)\.\*\*", r"\1.", text)
    for part in re.split(r"(\*\*.*?\*\*|\*.*?\*)", text):
        if not part:
            continue
        is_bold = part.startswith("**") and part.endswith("**")
        is_italic = not is_bold and part.startswith("*") and part.endswith("*")
        content = part[2:-2] if is_bold else part[1:-1] if is_italic else part
        run = paragraph.add_run(content.replace("`", ""))
        set_font(run, bold=bold or is_bold, italic=is_italic, size=size)


def paragraph(
    doc: Document,
    text: str = "",
    *,
    bold: bool = False,
    center: bool = False,
    indent: float = 0,
    before: int = 0,
    after: int = 6,
    size: int = 12,
) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = Pt(24)
    p.paragraph_format.left_indent = Inches(indent)
    p.paragraph_format.keep_together = True
    if center:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if text:
        add_inline_runs(p, text, bold=bold, size=size)


def blank(doc: Document) -> None:
    paragraph(doc, "")


def labeled(doc: Document, label: str, value: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = Pt(24)
    add_inline_runs(p, label)
    add_inline_runs(p, value)


def heading(doc: Document, text: str) -> None:
    paragraph(doc, text, bold=True, before=12, after=6)


def read_part_a() -> list[str]:
    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    start = next(i for i, line in enumerate(lines) if line.strip() == "## PART A — SPECIFICATION")
    end = next(
        (i for i in range(start + 1, len(lines)) if lines[i].startswith("## PART B")),
        len(lines),
    )
    part_a = lines[start + 1 : end]
    cross_reference = next(
        i for i, line in enumerate(part_a) if line.strip() == "### CROSS-REFERENCE TO RELATED APPLICATIONS"
    )
    return part_a[cross_reference:]


def write_cover(doc: Document) -> None:
    blank(doc)
    paragraph(
        doc,
        "IN THE UNITED STATES PATENT AND TRADEMARK OFFICE",
        center=True,
        after=24,
    )
    blank(doc)
    labeled(doc, "Title of Invention:  ", TITLE)
    blank(doc)
    paragraph(doc, "Inventor 1:")
    paragraph(doc, "Full Legal Name:  James Michael Collins", indent=0.5)
    paragraph(doc, "Mailing Address:  3509 E. 4th St., Russellville, AR  72802", indent=0.5)
    paragraph(doc, "Citizenship:  United States of America", indent=0.5)
    blank(doc)
    labeled(doc, "Correspondence Address:  ", "[ATTORNEY/AGENT ADDRESS OR PRO SE MAILING ADDRESS]")
    labeled(doc, "Application Type:  ", "Nonprovisional Utility Patent Application (AIA)")
    labeled(doc, "Filing Basis:  ", "35 U.S.C. § 111(a)")
    blank(doc)
    paragraph(doc, "SPECIFICATION", bold=True, center=True, before=12)
    paragraph(doc, TITLE, bold=True, center=True)


def write_part_a(doc: Document, lines: list[str]) -> None:
    pending: list[str] = []
    paragraph_number = 1
    numbered_specification = True
    in_abstract = False

    def flush() -> None:
        nonlocal paragraph_number
        if not pending:
            return
        text = " ".join(line.strip() for line in pending).strip()
        pending.clear()
        if not text:
            return
        if numbered_specification and not in_abstract:
            text = f"[{paragraph_number:04d}]  {text}"
            paragraph_number += 1
        paragraph(doc, text)

    for raw in lines:
        stripped = raw.strip()

        if not stripped or stripped == "---":
            flush()
            continue

        if stripped.startswith("### "):
            flush()
            heading_text = stripped[4:].strip().upper()
            if heading_text == "TITLE OF THE INVENTION":
                continue
            if heading_text == "CLAIMS":
                numbered_specification = False
            if heading_text == "ABSTRACT":
                numbered_specification = False
                in_abstract = True
            heading(doc, heading_text)
            continue

        # These are filing-workflow annotations in the Markdown packet, not
        # part of the specification presentation used by the VeriGate DOCX.
        if stripped.startswith("*(Upload this section") or stripped.startswith("*(Total claims:"):
            flush()
            continue
        if stripped.startswith("*(Word count:"):
            flush()
            continue
        if stripped.startswith("What is claimed is:"):
            flush()
            paragraph(doc, stripped)
            continue

        if stripped.startswith("- "):
            flush()
            bullet = stripped[2:].strip()
            if numbered_specification and not in_abstract:
                bullet = f"[{paragraph_number:04d}]  • {bullet}"
                paragraph_number += 1
            else:
                bullet = "• " + bullet
            paragraph(doc, bullet, indent=0.25)
            continue

        pending.append(stripped)

    flush()


def write_declaration(doc: Document) -> None:
    blank(doc)
    paragraph(doc, "OATH OR DECLARATION OF INVENTOR(S)", bold=True, center=True, before=12)
    paragraph(doc, "(37 C.F.R. § 1.63 — America Invents Act)", center=True)
    blank(doc)
    paragraph(doc, "The below-named inventor(s) hereby declare(s) that:")
    blank(doc)
    paragraph(doc, "(1)  The application was made or authorized to be made by me/us.")
    paragraph(
        doc,
        "(2)  I/we believe myself/ourselves to be the original inventor(s) of a claimed invention "
        "in the application.",
    )
    paragraph(
        doc,
        "(3)  I/we have reviewed and understand the contents of the above-identified application, "
        "including the claims, as amended by any amendment specifically referred to in this "
        "declaration.",
    )
    paragraph(
        doc,
        "(4)  I/we acknowledge the duty to disclose to the Office all information known to me/us "
        "to be material to patentability as defined in 37 C.F.R. § 1.56.",
    )
    paragraph(
        doc,
        "(5)  Each inventor's residence, mailing address, and citizenship are as stated below.",
    )
    blank(doc)
    paragraph(doc, "Inventor 1:")
    blank(doc)
    paragraph(doc, "Full Legal Name:  James Michael Collins", indent=0.5)
    paragraph(doc, "Mailing Address:  3509 E. 4th St., Russellville, AR  72802", indent=0.5)
    paragraph(doc, "Citizenship:  United States of America", indent=0.5)
    blank(doc)
    paragraph(doc, "Signature: _______________________________________   Date: _____________________", indent=0.5)
    paragraph(doc, "Print Name: _____________________________________", indent=0.5)
    blank(doc)
    paragraph(
        doc,
        "WARNING: Petitioner/applicant is cautioned to avoid submitting personal information in "
        "documents filed in a patent application that may contribute to identity theft.  Personal "
        "information such as social security numbers, bank account numbers, or credit card numbers "
        "(other than a deposit account number) should not be included in a patent application.  "
        "If such personal information is inadvertently submitted, applicant or petitioner may "
        "petition the USPTO to expunge the information from the patent application pursuant to "
        "37 C.F.R. § 1.59.",
        size=11,
    )


def generate() -> None:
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

    write_cover(doc)
    write_part_a(doc, read_part_a())
    write_declaration(doc)

    doc.core_properties.title = TITLE
    doc.core_properties.subject = "Non-provisional utility application specification"
    doc.core_properties.author = "James Michael Collins"
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUTPUT)
    print(f"Saved: {OUTPUT}")


if __name__ == "__main__":
    generate()