#!/usr/bin/env python3
"""Generate the GP-MEZA regulatory/IP boundary memo as DOCX and PDF.

This is an internal planning document generator, not a USPTO filing generator.
The Markdown source remains authoritative so counsel can redline it before any
candidate is promoted into an actual provisional packet.
"""

from __future__ import annotations

import html
import re
import shutil
import subprocess
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "patent-filing/portfolio/GP-MEZA-00_REGULATORY_IP_BOUNDARY_MEMO.md"
OUT_DOCX = ROOT / "patent-filing/portfolio/GP-MEZA-00_REGULATORY_IP_BOUNDARY_MEMO.docx"
OUT_HTML = ROOT / "patent-filing/portfolio/GP-MEZA-00_REGULATORY_IP_BOUNDARY_MEMO.html"
OUT_PDF = ROOT / "patent-filing/portfolio/GP-MEZA-00_REGULATORY_IP_BOUNDARY_MEMO.pdf"
DOC_TITLE = "GUARDIAN POSSE REGULATORY-TO-INVENTION PORTFOLIO BOUNDARY MEMO"


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_text(cell, text: str, bold: bool = False, color: str | None = None) -> None:
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_after = Pt(3)
    run = paragraph.add_run(text)
    run.bold = bold
    run.font.name = "Arial"
    run.font.size = Pt(8.5)
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def apply_default_styles(doc: Document) -> None:
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Arial"
    normal.font.size = Pt(10.25)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.16
    for level, size, color in [(1, 15, "0B3954"), (2, 12, "087E8B"), (3, 10.5, "0B3954")]:
        style = styles[f"Heading {level}"]
        style.font.name = "Arial"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)
        style.paragraph_format.space_before = Pt(14 if level == 1 else 10)
        style.paragraph_format.space_after = Pt(6)
    if "Memo Quote" not in styles:
        quote = styles.add_style("Memo Quote", WD_STYLE_TYPE.PARAGRAPH)
        quote.font.name = "Arial"
        quote.font.size = Pt(10)
        quote.font.italic = True
        quote.font.color.rgb = RGBColor.from_string("334E68")
        quote.paragraph_format.left_indent = Inches(0.25)
        quote.paragraph_format.right_indent = Inches(0.25)
        quote.paragraph_format.space_before = Pt(6)
        quote.paragraph_format.space_after = Pt(8)


def add_header_footer(section) -> None:
    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = header.add_run("GP-MEZA-00  |  INTERNAL PLANNING — NOT FILED")
    run.font.name = "Arial"
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string("5C6B73")
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer.add_run("Guardian Posse · Regulatory-to-Invention Portfolio Boundary Memo")
    run.font.name = "Arial"
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string("5C6B73")


def clean_inline(text: str) -> str:
    return re.sub(r"[*_`]", "", text).strip()


def parse_table(lines: list[str], index: int) -> tuple[list[list[str]], int]:
    rows: list[list[str]] = []
    while index < len(lines) and lines[index].lstrip().startswith("|"):
        raw = [clean_inline(part) for part in lines[index].strip().strip("|").split("|")]
        if not all(re.fullmatch(r"[-:\s]+", part) for part in raw):
            rows.append(raw)
        index += 1
    return rows, index


def markdown_to_docx(markdown: str) -> None:
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.72)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.72)
    section.right_margin = Inches(0.72)
    apply_default_styles(doc)
    add_header_footer(section)

    lines = markdown.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            i += 1
            continue
        if stripped == "---":
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(4)
            border = OxmlElement("w:pBdr")
            bottom = OxmlElement("w:bottom")
            bottom.set(qn("w:val"), "single")
            bottom.set(qn("w:sz"), "6")
            bottom.set(qn("w:color"), "80CBC4")
            border.append(bottom)
            paragraph._p.get_or_add_pPr().append(border)
            i += 1
            continue
        if stripped.startswith("#"):
            match = re.match(r"^(#{1,3})\s+(.*)$", stripped)
            if match:
                level = min(len(match.group(1)), 3)
                title = clean_inline(match.group(2))
                p = doc.add_paragraph(style=f"Heading {level}")
                p.add_run(title)
                if level == 1:
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                i += 1
                continue
        if stripped.startswith(">"):
            quote_lines = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote_lines.append(clean_inline(lines[i].strip().lstrip(">").strip()))
                i += 1
            p = doc.add_paragraph(style="Memo Quote")
            p.add_run(" ".join(quote_lines))
            continue
        if stripped.startswith("|"):
            rows, i = parse_table(lines, i)
            if rows:
                table = doc.add_table(rows=len(rows), cols=len(rows[0]))
                table.style = "Table Grid"
                table.autofit = True
                for row_index, row in enumerate(rows):
                    for col_index, value in enumerate(row):
                        cell = table.cell(row_index, col_index)
                        if row_index == 0:
                            set_cell_shading(cell, "0B3954")
                            set_cell_text(cell, value, bold=True, color="FFFFFF")
                        else:
                            if row_index % 2 == 0:
                                set_cell_shading(cell, "EAF4F4")
                            set_cell_text(cell, value)
                doc.add_paragraph()
            continue
        if re.match(r"^[-*]\s+", stripped):
            p = doc.add_paragraph(style="List Bullet")
            item_parts = [clean_inline(re.sub(r"^[-*]\s+", "", stripped))]
            i += 1
            while i < len(lines):
                continuation = lines[i].strip()
                if (
                    not continuation or continuation == "---" or continuation.startswith("#")
                    or continuation.startswith("|") or re.match(r"^[-*]\s+", continuation)
                    or re.match(r"^\d+\.\s+", continuation)
                ):
                    break
                item_parts.append(clean_inline(continuation))
                i += 1
            p.add_run(" ".join(item_parts))
            continue
        if re.match(r"^\d+\.\s+", stripped):
            p = doc.add_paragraph(style="List Number")
            item_parts = [clean_inline(re.sub(r"^\d+\.\s+", "", stripped))]
            i += 1
            while i < len(lines):
                continuation = lines[i].strip()
                if (
                    not continuation or continuation == "---" or continuation.startswith("#")
                    or continuation.startswith("|") or re.match(r"^[-*]\s+", continuation)
                    or re.match(r"^\d+\.\s+", continuation)
                ):
                    break
                item_parts.append(clean_inline(continuation))
                i += 1
            p.add_run(" ".join(item_parts))
            continue
        p = doc.add_paragraph()
        p.add_run(clean_inline(stripped))
        i += 1

    doc.save(OUT_DOCX)


def markdown_to_html(markdown: str) -> str:
    lines = markdown.splitlines()
    chunks = []
    i = 0
    in_list: str | None = None
    while i < len(lines):
        stripped = lines[i].strip()
        if not stripped:
            if in_list:
                chunks.append(f"</{in_list}>")
                in_list = None
            i += 1
            continue
        if stripped == "---":
            chunks.append("<hr>")
            i += 1
            continue
        if stripped.startswith("#"):
            match = re.match(r"^(#{1,3})\s+(.*)$", stripped)
            if match:
                if in_list:
                    chunks.append(f"</{in_list}>")
                    in_list = None
                level = len(match.group(1))
                chunks.append(f"<h{level}>{html.escape(clean_inline(match.group(2)))}</h{level}>")
                i += 1
                continue
        if stripped.startswith(">"):
            quote_lines = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote_lines.append(clean_inline(lines[i].strip().lstrip(">").strip()))
                i += 1
            chunks.append(f"<aside>{html.escape(' '.join(quote_lines))}</aside>")
            continue
        if stripped.startswith("|"):
            rows, i = parse_table(lines, i)
            chunks.append("<table>")
            for row_index, row in enumerate(rows):
                tag = "th" if row_index == 0 else "td"
                chunks.append("<tr>" + "".join(f"<{tag}>{html.escape(value)}</{tag}>" for value in row) + "</tr>")
            chunks.append("</table>")
            continue
        bullet = re.match(r"^[-*]\s+(.*)$", stripped)
        ordered = re.match(r"^\d+\.\s+(.*)$", stripped)
        if bullet or ordered:
            desired = "ul" if bullet else "ol"
            if in_list and in_list != desired:
                chunks.append(f"</{in_list}>")
                in_list = None
            if not in_list:
                chunks.append(f"<{desired}>")
                in_list = desired
            item_parts = [clean_inline((bullet or ordered).group(1))]
            i += 1
            while i < len(lines):
                continuation = lines[i].strip()
                if (
                    not continuation or continuation == "---" or continuation.startswith("#")
                    or continuation.startswith("|") or re.match(r"^[-*]\s+", continuation)
                    or re.match(r"^\d+\.\s+", continuation)
                ):
                    break
                item_parts.append(clean_inline(continuation))
                i += 1
            chunks.append(f"<li>{html.escape(' '.join(item_parts))}</li>")
            continue
        if in_list:
            chunks.append(f"</{in_list}>")
            in_list = None
        chunks.append(f"<p>{html.escape(clean_inline(stripped))}</p>")
        i += 1
    if in_list:
        chunks.append(f"</{in_list}>")
    body = "\n".join(chunks)
    return f"""<!doctype html>
<html><head><meta charset="utf-8"><title>{DOC_TITLE}</title>
<style>
@page {{ size: Letter; margin: .72in; }}
body {{ color:#172B4D; font:9.8pt/1.28 Arial, sans-serif; }}
h1 {{ color:#0B3954; font-size:18pt; text-align:center; margin:0 0 14pt; }}
h2 {{ color:#0B3954; font-size:14pt; margin:18pt 0 7pt; break-after:avoid; }}
h3 {{ color:#087E8B; font-size:11pt; margin:12pt 0 5pt; break-after:avoid; }}
p {{ margin:0 0 6pt; }} ul,ol {{ margin:0 0 7pt 19pt; padding:0; }} li {{ margin:0 0 3pt; }}
aside {{ border-left:4px solid #16BAC5; background:#EDF8F8; padding:8pt 10pt; margin:10pt 0; color:#334E68; font-style:italic; }}
hr {{ border:0; border-top:1px solid #80CBC4; margin:12pt 0; }}
table {{ border-collapse:collapse; width:100%; margin:8pt 0 12pt; font-size:7.7pt; page-break-inside:auto; }}
tr {{ page-break-inside:avoid; }} th {{ background:#0B3954; color:white; text-align:left; }}
th,td {{ border:1px solid #A7C7C7; padding:4pt; vertical-align:top; }} tr:nth-child(odd) td {{ background:#EAF4F4; }}
</style></head><body>{body}</body></html>"""


def render_pdf() -> None:
    chromium = shutil.which("chromium") or shutil.which("chromium-browser")
    if not chromium:
        nix_candidates = sorted(Path("/nix/store").glob("*chromium*/bin/chromium"))
        chromium = str(nix_candidates[-1]) if nix_candidates else None
    if not chromium:
        raise RuntimeError("Chromium is required to render the PDF but was not found.")
    subprocess.run(
        [
            chromium, "--headless", "--no-sandbox", "--disable-gpu",
            "--no-pdf-header-footer", f"--print-to-pdf={OUT_PDF}",
            OUT_HTML.as_uri(),
        ],
        check=True,
        timeout=90,
    )


if __name__ == "__main__":
    source = SOURCE.read_text(encoding="utf-8")
    markdown_to_docx(source)
    OUT_HTML.write_text(markdown_to_html(source), encoding="utf-8")
    render_pdf()
    print(f"Wrote {OUT_DOCX.relative_to(ROOT)}")
    print(f"Wrote {OUT_PDF.relative_to(ROOT)}")