"""Shared reportlab helpers for professional PDF output."""

from __future__ import annotations

from pathlib import Path
from typing import Sequence

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.graphics.shapes import Drawing
from reportlab.graphics.charts.barcharts import VerticalBarChart

INK = colors.HexColor("#0f172a")
ACCENT = colors.HexColor("#1d4ed8")
MUTED = colors.HexColor("#64748b")
LINE = colors.HexColor("#cbd5e1")
WARN_BG = colors.HexColor("#fef3c7")
WARN_BORDER = colors.HexColor("#d97706")
HEAD_BG = colors.HexColor("#1e293b")
ROW_ALT = colors.HexColor("#f1f5f9")


def styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    s = {
        "title": ParagraphStyle("t", parent=base["Title"], textColor=INK, fontSize=24, leading=28),
        "subtitle": ParagraphStyle("st", parent=base["Normal"], textColor=MUTED, fontSize=11, leading=15),
        "h2": ParagraphStyle("h2", parent=base["Heading2"], textColor=ACCENT, fontSize=14, spaceBefore=14, spaceAfter=6),
        "h3": ParagraphStyle("h3", parent=base["Heading3"], textColor=INK, fontSize=11.5, spaceBefore=8, spaceAfter=4),
        "body": ParagraphStyle("b", parent=base["Normal"], textColor=INK, fontSize=9.5, leading=14),
        "small": ParagraphStyle("sm", parent=base["Normal"], textColor=MUTED, fontSize=8, leading=11),
        "warn": ParagraphStyle("w", parent=base["Normal"], textColor=colors.HexColor("#92400e"), fontSize=9, leading=13),
        "cell": ParagraphStyle("c", parent=base["Normal"], textColor=INK, fontSize=8.5, leading=11),
        "cellhead": ParagraphStyle("ch", parent=base["Normal"], textColor=colors.white, fontSize=8.5, leading=11, alignment=TA_LEFT),
    }
    return s


def banner(text: str, st: dict[str, ParagraphStyle]) -> Table:
    p = Paragraph(text, st["warn"])
    t = Table([[p]], colWidths=[6.7 * inch])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), WARN_BG),
        ("BOX", (0, 0), (-1, -1), 1, WARN_BORDER),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    return t


def data_table(rows: Sequence[dict], st: dict[str, ParagraphStyle], col_widths=None) -> Table:
    if not rows:
        return Paragraph("(no data)", st["small"])
    headers = list(rows[0].keys())
    header_cells = [Paragraph(str(h).replace("_", " "), st["cellhead"]) for h in headers]
    body = [header_cells]
    for r in rows:
        body.append([Paragraph(str(r.get(h, "")), st["cell"]) for h in headers])
    t = Table(body, colWidths=col_widths, repeatRows=1)
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), HEAD_BG),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    for i in range(1, len(body)):
        if i % 2 == 0:
            style.append(("BACKGROUND", (0, i), (-1, i), ROW_ALT))
    t.setStyle(TableStyle(style))
    return t


def bar_chart(labels: list[str], values: list[float], title: str = "") -> Drawing:
    d = Drawing(460, 180)
    bc = VerticalBarChart()
    bc.x, bc.y, bc.width, bc.height = 35, 20, 400, 135
    bc.data = [values]
    bc.categoryAxis.categoryNames = labels
    bc.categoryAxis.labels.angle = 20
    bc.categoryAxis.labels.fontSize = 7
    bc.categoryAxis.labels.dy = -4
    bc.valueAxis.valueMin = 0
    bc.valueAxis.labels.fontSize = 7
    bc.bars[0].fillColor = ACCENT
    bc.barWidth = 6
    d.add(bc)
    return d


def _footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7)
    canvas.setFillColor(MUTED)
    canvas.drawString(0.9 * inch, 0.5 * inch, doc.title_text)
    canvas.drawRightString(7.6 * inch, 0.5 * inch, f"Page {doc.page}")
    canvas.setStrokeColor(LINE)
    canvas.line(0.9 * inch, 0.62 * inch, 7.6 * inch, 0.62 * inch)
    canvas.restoreState()


def build_pdf(path: Path, title_text: str, story: list) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(path), pagesize=letter,
        leftMargin=0.9 * inch, rightMargin=0.9 * inch,
        topMargin=0.8 * inch, bottomMargin=0.8 * inch,
        title=title_text,
    )
    doc.title_text = title_text
    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return path


def title_block(title: str, subtitle: str, st: dict[str, ParagraphStyle]) -> list:
    return [
        Paragraph(title, st["title"]),
        Spacer(1, 4),
        Paragraph(subtitle, st["subtitle"]),
        Spacer(1, 12),
    ]
