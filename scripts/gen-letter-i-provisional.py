#!/usr/bin/env python3
"""Generate Letter I's provisional-specification DOCX and PDF.

The Markdown disclosure remains the source of truth. This script creates a
derived filing-style presentation only; it does not change filing status,
inventorship, priority, claims, or drawing records.

The PDF is rendered from a self-contained HTML file with the system Chromium
binary so the DOCX and PDF use the same Letter-paper typography and margins.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = ROOT / (
    "patent-filing/portfolio/"
    "LETTER-I-CYBERSECURITY-BY-DESIGN-GOVERNED-MULTI-AGENT-EVIDENCE-"
    "INSTALLER-ENFORCED-CONTINUOUS-POSTURE.md"
)
DEFAULT_DOCX = ROOT / (
    "patent-filing/applications/"
    "letter-i-cybersecurity-by-design-governed-multi-agent-evidence-"
    "installer-enforced-continuous-posture-provisional-specification.docx"
)
DEFAULT_PDF = DEFAULT_DOCX.with_suffix(".pdf")

TITLE = (
    "CYBERSECURITY-BY-DESIGN SYSTEM FOR INSTALLER-ENFORCED CONTINUOUS POSTURE "
    "USING GOVERNED MULTI-AGENT EVIDENCE, EXPLICIT TRUST-BOUNDARY GATES, AND "
    "RECEIPT-CHAINED NON-ACCEPTANCE STATES"
)
SOURCE_TITLE = (
    "Letter I — Cybersecurity-by-Design, Governed Multi-Agent Evidence, and "
    "Installer-Enforced Continuous Posture"
)


def inline_text(value: str) -> str:
    """Remove Markdown presentation markers while retaining technical text."""
    value = re.sub(r"\*\*(.*?)\*\*", r"\1", value)
    value = re.sub(r"\*(.*?)\*", r"\1", value)
    return value.replace("`", "")


def inline_html(value: str) -> str:
    escaped = html.escape(value, quote=False)
    escaped = re.sub(r"`([^`]+)`", r"<code>\1</code>", escaped)
    escaped = re.sub(r"\*\*(.*?)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"\*(.*?)\*", r"<em>\1</em>", escaped)
    return escaped


def is_table_separator(line: str) -> bool:
    cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
    return bool(cells) and all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells)


def table_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def strip_list_marker(value: str) -> str:
    return re.sub(r"^(?:[-*]|\d+\.)\s+", "", value)


def read_source(path: Path) -> tuple[str, list[str]]:
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines or not lines[0].startswith("# "):
        raise ValueError("Letter I source must begin with a level-one title")
    source_title = lines[0][2:].strip()
    if source_title != SOURCE_TITLE:
        raise ValueError(f"unexpected Letter I source title: {source_title}")
    return source_title, lines[1:]


def set_run_font(run, *, bold: bool = False, italic: bool = False, size: int = 12) -> None:
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic


def add_inline_runs(paragraph, value: str, *, size: int = 12, bold: bool = False, italic: bool = False) -> None:
    for part in re.split(r"(\*\*.*?\*\*|\*.*?\*)", value):
        if not part:
            continue
        is_bold = part.startswith("**") and part.endswith("**")
        is_italic = not is_bold and part.startswith("*") and part.endswith("*")
        content = part[2:-2] if is_bold else part[1:-1] if is_italic else part
        run = paragraph.add_run(content.replace("`", ""))
        set_run_font(run, bold=bold or is_bold, italic=italic or is_italic, size=size)


def set_cell_shading(cell, fill: str) -> None:
    properties = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), fill)
    properties.append(shading)


def configure_doc(doc: Document) -> None:
    for section in doc.sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.left_margin = Inches(1.25)
        section.right_margin = Inches(1.25)
        section.header_distance = Inches(0.5)
        section.footer_distance = Inches(0.5)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.paragraph_format.line_spacing = Pt(24)
    normal.paragraph_format.space_after = Pt(6)

    header = doc.sections[0].header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.CENTER
    header_run = header.add_run("LETTER I — PROVISIONAL SPECIFICATION DRAFT — NOT FILED")
    set_run_font(header_run, italic=True, size=9)

    footer = doc.sections[0].footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer_run = footer.add_run("Page ")
    set_run_font(footer_run, size=9)
    field_begin = OxmlElement("w:fldChar")
    field_begin.set(qn("w:fldCharType"), "begin")
    field_code = OxmlElement("w:instrText")
    field_code.set(qn("xml:space"), "preserve")
    field_code.text = "PAGE"
    field_end = OxmlElement("w:fldChar")
    field_end.set(qn("w:fldCharType"), "end")
    footer_run._r.append(field_begin)
    footer_run._r.append(field_code)
    footer_run._r.append(field_end)


def add_doc_paragraph(
    doc: Document,
    value: str,
    *,
    number: int | None = None,
    bold: bool = False,
    italic: bool = False,
    centered: bool = False,
    indent: float = 0,
    size: int = 12,
    before: int = 0,
    after: int = 6,
) -> None:
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.space_before = Pt(before)
    paragraph.paragraph_format.space_after = Pt(after)
    paragraph.paragraph_format.line_spacing = Pt(24)
    paragraph.paragraph_format.left_indent = Inches(indent)
    paragraph.paragraph_format.keep_together = True
    if centered:
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    prefix = f"[{number:04d}]  " if number is not None else ""
    add_inline_runs(paragraph, prefix + value, size=size, bold=bold, italic=italic)


def write_cover(doc: Document, source_hash: str) -> None:
    add_doc_paragraph(doc, "", after=24)
    add_doc_paragraph(
        doc, "IN THE UNITED STATES PATENT AND TRADEMARK OFFICE",
        centered=True, bold=True, after=18,
    )
    add_doc_paragraph(doc, "PROVISIONAL PATENT APPLICATION", centered=True, bold=True, after=24)
    add_doc_paragraph(doc, f"Title of Invention:  {TITLE}", after=12)
    add_doc_paragraph(doc, "Inventor(s):  [TO BE CONFIRMED BY COUNSEL BEFORE FILING]")
    add_doc_paragraph(doc, "Applicant / Assignee:  [TO BE CONFIRMED BY COUNSEL BEFORE FILING]")
    add_doc_paragraph(doc, "Correspondence Address:  [TO BE COMPLETED BEFORE FILING]")
    add_doc_paragraph(doc, "Internal Reference:  Letter I (unnumbered portfolio candidate)")
    add_doc_paragraph(doc, "Attorney Docket:  [TO BE ASSIGNED OR CONFIRMED]")
    add_doc_paragraph(doc, "Application Type:  Provisional patent application")
    add_doc_paragraph(doc, "Filing Basis:  35 U.S.C. § 111(b)")
    add_doc_paragraph(doc, "Status:  Patent application in preparation — not filed", bold=True, after=12)
    add_doc_paragraph(
        doc,
        "This derived specification was formatted from the Letter I counsel-review "
        "portfolio disclosure. It is not a USPTO filing, filing receipt, claim set, "
        "priority assertion, patentability opinion, or legal advice. Counsel must confirm "
        "inventorship, ownership, disclosure history, priority strategy, entity status, "
        "and the final title before submission. USPTO cover sheet, fees, and any drawings "
        "are separate filing items.",
        italic=True, size=11, after=12,
    )
    add_doc_paragraph(doc, f"Source disclosure SHA-256:  {source_hash}", size=9, after=6)
    doc.add_page_break()
    add_doc_paragraph(doc, "SPECIFICATION", centered=True, bold=True, after=6)
    add_doc_paragraph(doc, TITLE, centered=True, bold=True, after=12)
    add_doc_paragraph(doc, f"Source disclosure: {SOURCE_TITLE}", centered=True, italic=True, size=10, after=14)


def write_doc_body(doc: Document, lines: list[str]) -> None:
    paragraph_number = 1
    pending: list[str] = []

    def flush() -> None:
        nonlocal paragraph_number
        if pending:
            value = " ".join(part.strip() for part in pending).strip()
            if value:
                add_doc_paragraph(doc, value, number=paragraph_number)
                paragraph_number += 1
            pending.clear()

    i = 0
    while i < len(lines):
        raw = lines[i]
        stripped = raw.strip()
        if not stripped:
            flush()
            i += 1
            continue
        if stripped == "---":
            flush()
            i += 1
            continue
        if stripped.startswith("|") and i + 1 < len(lines) and is_table_separator(lines[i + 1]):
            flush()
            headers = table_cells(stripped)
            rows: list[list[str]] = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(table_cells(lines[i]))
                i += 1
            table = doc.add_table(rows=1, cols=len(headers))
            table.style = "Table Grid"
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            for col, value in enumerate(headers):
                cell = table.rows[0].cells[col]
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                set_cell_shading(cell, "D9EAF7")
                add_inline_runs(cell.paragraphs[0], value, bold=True, size=9)
            for row in rows:
                cells = table.add_row().cells
                for col, value in enumerate(row[: len(headers)]):
                    cells[col].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
                    add_inline_runs(cells[col].paragraphs[0], value, size=9)
            doc.add_paragraph().paragraph_format.space_after = Pt(4)
            continue
        if stripped.startswith(">"):
            flush()
            value = stripped[1:].strip()
            add_doc_paragraph(
                doc, value, number=paragraph_number, italic=True, size=11,
                indent=0.25, after=3,
            )
            paragraph_number += 1
            i += 1
            continue
        heading_match = re.match(r"^(#{2,4})\s+(.*)$", stripped)
        if heading_match:
            flush()
            value = inline_text(heading_match.group(2))
            add_doc_paragraph(
                doc, value.upper(), bold=True,
                before=14 if len(heading_match.group(1)) == 2 else 8,
                after=6,
            )
            i += 1
            continue
        if re.match(r"^(?:[-*]|\d+\.)\s+", stripped):
            flush()
            add_doc_paragraph(doc, stripped, number=paragraph_number, indent=0.25)
            paragraph_number += 1
            i += 1
            continue
        pending.append(stripped)
        i += 1
    flush()


def parse_html_blocks(lines: list[str]) -> list[str]:
    """Convert the simple Markdown subset used by the disclosure into HTML."""
    blocks: list[str] = []
    pending: list[str] = []

    def flush() -> None:
        if pending:
            value = " ".join(part.strip() for part in pending).strip()
            if value:
                blocks.append(f"<p>{inline_html(value)}</p>")
            pending.clear()

    i = 0
    paragraph_number = 1
    while i < len(lines):
        stripped = lines[i].strip()
        if not stripped:
            flush()
            i += 1
            continue
        if stripped == "---":
            flush()
            i += 1
            continue
        if stripped.startswith("|") and i + 1 < len(lines) and is_table_separator(lines[i + 1]):
            flush()
            headers = table_cells(stripped)
            rows: list[list[str]] = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(table_cells(lines[i]))
                i += 1
            head = "".join(f"<th>{inline_html(v)}</th>" for v in headers)
            body = "".join(
                "<tr>" + "".join(f"<td>{inline_html(v)}</td>" for v in row[: len(headers)]) + "</tr>"
                for row in rows
            )
            blocks.append(f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>")
            continue
        if stripped.startswith(">"):
            flush()
            blocks.append(f'<p class="note"><span>[{paragraph_number:04d}]</span> {inline_html(stripped[1:].strip())}</p>')
            paragraph_number += 1
            i += 1
            continue
        heading_match = re.match(r"^(#{2,4})\s+(.*)$", stripped)
        if heading_match:
            flush()
            level = len(heading_match.group(1))
            blocks.append(f"<h{level - 1}>{inline_html(inline_text(heading_match.group(2)).upper())}</h{level - 1}>")
            i += 1
            continue
        if re.match(r"^(?:[-*]|\d+\.)\s+", stripped):
            flush()
            tag = "ol" if re.match(r"^\d+\.", stripped) else "ul"
            items = [stripped]
            i += 1
            while i < len(lines) and re.match(r"^(?:[-*]|\d+\.)\s+", lines[i].strip()):
                items.append(lines[i].strip())
                i += 1
            rendered = "".join(
                f"<li><span>[{paragraph_number + n:04d}]</span> "
                f"{inline_html(strip_list_marker(item))}</li>"
                for n, item in enumerate(items)
            )
            blocks.append(f"<{tag}>{rendered}</{tag}>")
            paragraph_number += len(items)
            continue
        pending.append(stripped)
        i += 1
    flush()
    return blocks


def html_document(source_title: str, lines: list[str], source_hash: str) -> str:
    blocks = parse_html_blocks(lines)
    cover = f"""
      <section class="cover">
        <div class="agency">IN THE UNITED STATES PATENT AND TRADEMARK OFFICE</div>
        <div class="app-type">PROVISIONAL PATENT APPLICATION</div>
        <p><b>Title of Invention:</b> {html.escape(TITLE)}</p>
        <p>Inventor(s): [TO BE CONFIRMED BY COUNSEL BEFORE FILING]</p>
        <p>Applicant / Assignee: [TO BE CONFIRMED BY COUNSEL BEFORE FILING]</p>
        <p>Correspondence Address: [TO BE COMPLETED BEFORE FILING]</p>
        <p>Internal Reference: Letter I (unnumbered portfolio candidate)</p>
        <p>Attorney Docket: [TO BE ASSIGNED OR CONFIRMED]</p>
        <p>Application Type: Provisional patent application</p>
        <p>Filing Basis: 35 U.S.C. § 111(b)</p>
        <p><b>Status: Patent application in preparation — not filed</b></p>
        <p class="note">This derived specification was formatted from the Letter I counsel-review portfolio disclosure. It is not a USPTO filing, filing receipt, claim set, priority assertion, patentability opinion, or legal advice. Counsel must confirm inventorship, ownership, disclosure history, priority strategy, entity status, and the final title before submission. USPTO cover sheet, fees, and any drawings are separate filing items.</p>
        <p class="hash">Source disclosure SHA-256: <span>{source_hash}</span></p>
      </section>
    """
    body = "\n".join(blocks)
    return f"""<!doctype html>
<html><head><meta charset="utf-8"><title>Letter I Provisional Specification</title>
<style>
@page {{ size: Letter; margin: 1in 1.25in; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; color: #111; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 2; }}
.cover {{ page-break-after: always; min-height: 8.75in; }}
.agency, .app-type, .spec-heading, .cover-title {{ text-align: center; font-weight: bold; }}
.agency {{ margin: 0.35in 0 0.28in; }}
.app-type {{ margin-bottom: 0.38in; }}
.cover-title {{ margin-top: 0.16in; }}
.note {{ font-style: italic; font-size: 11pt; line-height: 1.65; }}
.hash {{ font-size: 8pt; line-height: 1.4; }}
.hash span {{ white-space: nowrap; font-size: 7.5pt; }}
h1, h2, h3 {{ font-size: 12pt; line-height: 2; margin: 14pt 0 6pt; font-weight: bold; }}
h2, h3 {{ margin-top: 8pt; }}
p {{ margin: 0 0 6pt; break-inside: avoid; }}
ul, ol {{ margin: 0 0 6pt 0.25in; padding-left: 0.25in; }}
li {{ margin: 0 0 6pt; padding-left: 0.05in; break-inside: avoid; }}
code {{ font-family: "Courier New", monospace; font-size: 10.5pt; }}
table {{ width: 100%; border-collapse: collapse; margin: 8pt 0 12pt; font-size: 8.5pt; line-height: 1.35; break-inside: avoid; }}
th, td {{ border: 0.6pt solid #555; padding: 4pt 5pt; vertical-align: top; }}
th {{ background: #d9eaf7; font-weight: bold; }}
.note span, li span {{ font-size: 9pt; }}
@media print {{
  header, footer {{ display: none; }}
}}
</style></head><body>
{cover}
<div class="spec-heading">SPECIFICATION</div>
<div class="cover-title">{html.escape(TITLE)}</div>
<p class="source-title">Source disclosure: {html.escape(source_title)}</p>
{body}
</body></html>"""


def find_chromium() -> str:
    candidates = [
        shutil.which("chromium"),
        shutil.which("chromium-browser"),
        "/nix/store/qa9cnw4v5xkxyip6mb9kxqfq1z4x2dx1-chromium-138.0.7204.100/bin/chromium",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return candidate
    raise RuntimeError("Chromium is required to render the PDF")


def generate(source: Path, docx_path: Path, pdf_path: Path) -> None:
    source_title, lines = read_source(source)
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()

    doc = Document()
    configure_doc(doc)
    write_cover(doc, source_hash)
    write_doc_body(doc, lines)
    doc.core_properties.title = TITLE if len(TITLE) <= 255 else TITLE[:252] + "..."
    doc.core_properties.subject = "Provisional patent application specification draft — Letter I"
    doc.core_properties.author = "Counsel review placeholder"
    doc.core_properties.comments = f"Derived from {source.name}; not filed."
    docx_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(docx_path)

    rendered_html = html_document(source_title, lines, source_hash)
    with tempfile.TemporaryDirectory(prefix="letter-i-pdf-") as temp_dir:
        html_path = Path(temp_dir) / "letter-i.html"
        html_path.write_text(rendered_html, encoding="utf-8")
        pdf_path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                find_chromium(),
                "--headless",
                "--no-sandbox",
                "--disable-gpu",
                "--no-pdf-header-footer",
                f"--print-to-pdf={pdf_path}",
                str(html_path),
            ],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
    print(f"Source: {source}")
    print(f"Source SHA-256: {source_hash}")
    print(f"DOCX: {docx_path}")
    print(f"PDF:  {pdf_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate Letter I provisional DOCX and PDF.")
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--docx", type=Path, default=DEFAULT_DOCX)
    parser.add_argument("--pdf", type=Path, default=DEFAULT_PDF)
    args = parser.parse_args()
    generate(args.source.resolve(), args.docx.resolve(), args.pdf.resolve())