"""
Generate GP_Mastery_Study_Guide_2026.docx from downloads/GP_Mastery_Study_Guide.html
Preserves all content: headings, paragraphs, tables, lists, callouts, code blocks.
"""

import re
from docx import Document
from docx.shared import Pt, RGBColor, Inches, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from bs4 import BeautifulSoup, NavigableString, Tag
import html

HTML_PATH = "downloads/GP_Mastery_Study_Guide.html"
OUTPUT_PATH = "attached_assets/GP_Mastery_Study_Guide_2026.docx"

# ── colour palette ──────────────────────────────────────────────────────────
NAVY   = RGBColor(0x0a, 0x16, 0x28)
BLUE   = RGBColor(0x1e, 0x40, 0xaf)
ACCENT = RGBColor(0x25, 0x63, 0xeb)
GREEN  = RGBColor(0x05, 0x96, 0x69)
GOLD   = RGBColor(0xd9, 0x77, 0x06)
RED    = RGBColor(0xdc, 0x26, 0x26)
SLATE  = RGBColor(0x47, 0x55, 0x69)
WHITE  = RGBColor(0xff, 0xff, 0xff)
BLACK  = RGBColor(0x0f, 0x17, 0x2a)

def set_cell_bg(cell, hex_color):
    tc   = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd  = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hex_color.replace('#', ''))
    tcPr.append(shd)

def clean(text):
    """Strip HTML entities and excess whitespace."""
    text = html.unescape(text or '')
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def get_text(el):
    return clean(el.get_text(separator=' '))

def add_heading(doc, text, level, color=None):
    style_map = {1: 'Heading 1', 2: 'Heading 2', 3: 'Heading 3', 4: 'Heading 4'}
    p = doc.add_paragraph(style=style_map.get(level, 'Heading 3'))
    run = p.add_run(clean(text))
    run.bold = True
    size_map = {1: 28, 2: 22, 3: 16, 4: 13}
    run.font.size = Pt(size_map.get(level, 13))
    run.font.color.rgb = color or NAVY
    return p

def add_para(doc, text, bold=False, italic=False, color=None, size=11, indent=None):
    if not text.strip():
        return None
    p = doc.add_paragraph(style='Normal')
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size)
    run.font.color.rgb = color or BLACK
    if indent:
        p.paragraph_format.left_indent = Inches(indent)
    return p

def add_callout(doc, tag_text, body_text, border_color_hex='2563eb'):
    """Render a callout box as a shaded paragraph."""
    doc.add_paragraph()  # spacer
    tbl = doc.add_table(rows=1, cols=1)
    tbl.style = 'Table Grid'
    cell = tbl.rows[0].cells[0]
    set_cell_bg(cell, 'EFF6FF')
    # tag line
    tag_p = cell.add_paragraph()
    tag_run = tag_p.add_run(clean(tag_text))
    tag_run.bold = True
    tag_run.font.size = Pt(9)
    tag_run.font.color.rgb = ACCENT
    # body
    body_p = cell.add_paragraph()
    body_run = body_p.add_run(clean(body_text))
    body_run.font.size = Pt(10.5)
    body_run.font.color.rgb = BLACK
    doc.add_paragraph()  # spacer

def add_table_from_soup(doc, soup_table):
    """Convert an HTML <table> element to a Word table."""
    rows = soup_table.find_all('tr')
    if not rows:
        return
    # count cols
    max_cols = max(
        sum(int(td.get('colspan', 1)) for td in row.find_all(['td', 'th']))
        for row in rows
    )
    if max_cols == 0:
        return

    tbl = doc.add_table(rows=len(rows), cols=max_cols)
    tbl.style = 'Table Grid'

    for r_idx, row in enumerate(rows):
        cells = row.find_all(['td', 'th'])
        c_idx = 0
        for cell_el in cells:
            if c_idx >= max_cols:
                break
            word_cell = tbl.rows[r_idx].cells[c_idx]
            text = clean(cell_el.get_text(separator=' '))
            p = word_cell.paragraphs[0]
            run = p.add_run(text)
            run.font.size = Pt(10)
            is_th = cell_el.name == 'th'
            run.bold = is_th
            if is_th:
                set_cell_bg(word_cell, '0a1628')
                run.font.color.rgb = WHITE
            colspan = int(cell_el.get('colspan', 1))
            c_idx += colspan

def add_list_items(doc, ul_el, ordered=False, indent=0.3):
    for i, li in enumerate(ul_el.find_all('li', recursive=False), 1):
        text = clean(li.get_text(separator=' '))
        prefix = f'{i}. ' if ordered else '• '
        p = doc.add_paragraph(style='Normal')
        p.paragraph_format.left_indent = Inches(indent)
        run = p.add_run(prefix + text)
        run.font.size = Pt(10.5)
        run.font.color.rgb = BLACK

def process_element(doc, el):
    """Recursively process a BeautifulSoup element into the Word doc."""
    if isinstance(el, NavigableString):
        return

    tag = el.name if el.name else ''

    # ── Cover / module header ───────────────────────────────────────────────
    if 'cover' in el.get('class', []):
        h1 = el.find('h1')
        if h1:
            add_heading(doc, h1.get_text(' '), 1, NAVY)
        subtitle = el.find(class_='subtitle')
        if subtitle:
            add_para(doc, get_text(subtitle), italic=True, color=SLATE)
        doc.add_paragraph()
        return

    if 'module-header' in el.get('class', []):
        label = el.find(class_='module-label')
        h2    = el.find('h2')
        desc  = el.find(class_='module-desc')
        if label:
            add_para(doc, get_text(label), bold=True, color=ACCENT, size=9)
        if h2:
            add_heading(doc, get_text(h2), 2, NAVY)
        if desc:
            add_para(doc, get_text(desc), italic=True, color=SLATE)
        doc.add_paragraph()
        return

    # ── Headings ────────────────────────────────────────────────────────────
    if tag in ('h1', 'h2', 'h3', 'h4', 'h5'):
        level = int(tag[1])
        add_heading(doc, get_text(el), level)
        return

    # ── Paragraphs ──────────────────────────────────────────────────────────
    if tag == 'p':
        text = clean(el.get_text(separator=' '))
        if text:
            add_para(doc, text)
        return

    # ── Callout boxes ───────────────────────────────────────────────────────
    if 'callout' in el.get('class', []):
        tag_el  = el.find(class_='callout-tag')
        tag_txt = get_text(tag_el) if tag_el else ''
        body_parts = [c for c in el.children
                      if not (isinstance(c, Tag) and 'callout-tag' in c.get('class', []))]
        body_txt = clean(' '.join(
            c.get_text(' ') if isinstance(c, Tag) else str(c)
            for c in body_parts
        ))
        add_callout(doc, tag_txt, body_txt)
        return

    # ── Stage cards ─────────────────────────────────────────────────────────
    if 'stage-card' in el.get('class', []):
        num   = el.find(class_='stage-num')
        title = el.find(class_='stage-title')
        rcpt  = el.find(class_='stage-receipt')
        desc  = el.find(class_='stage-desc')
        header = f"Stage {get_text(num)}: {get_text(title)}" if num and title else get_text(title or el)
        add_heading(doc, header, 4, NAVY)
        if rcpt:
            add_para(doc, get_text(rcpt), bold=True, color=ACCENT)
        if desc:
            add_para(doc, get_text(desc), color=SLATE)
        return

    # ── Tables ──────────────────────────────────────────────────────────────
    if tag == 'table':
        add_table_from_soup(doc, el)
        doc.add_paragraph()
        return

    # ── Lists ───────────────────────────────────────────────────────────────
    if tag == 'ul':
        add_list_items(doc, el, ordered=False)
        return
    if tag == 'ol':
        add_list_items(doc, el, ordered=True)
        return

    # ── Code blocks ─────────────────────────────────────────────────────────
    if tag in ('code', 'pre'):
        text = clean(el.get_text())
        if text:
            p = doc.add_paragraph(style='Normal')
            p.paragraph_format.left_indent = Inches(0.2)
            run = p.add_run(text)
            run.font.name = 'Courier New'
            run.font.size = Pt(9)
            run.font.color.rgb = BLUE
        return

    # ── Dividers ────────────────────────────────────────────────────────────
    if tag == 'hr':
        doc.add_paragraph('─' * 60)
        return

    # ── Layer / definition items ─────────────────────────────────────────────
    if 'layer-item' in el.get('class', []):
        num  = el.find(class_='layer-num')
        name = el.find(class_='layer-name')
        desc = el.find(class_='layer-desc')
        if name:
            add_heading(doc, (get_text(num) + ' — ' if num else '') + get_text(name), 4, ACCENT)
        if desc:
            add_para(doc, get_text(desc), color=SLATE, indent=0.2)
        return

    # ── Def items ───────────────────────────────────────────────────────────
    if 'def-item' in el.get('class', []):
        term    = el.find(class_='def-term')
        meaning = el.find(class_='def-meaning')
        if term:
            add_para(doc, get_text(term), bold=True, color=ACCENT)
        if meaning:
            add_para(doc, get_text(meaning), color=BLACK, indent=0.25)
        return

    # ── Audience cards ───────────────────────────────────────────────────────
    if 'audience-card' in el.get('class', []):
        role = el.find(class_='audience-role')
        hook = el.find(class_='audience-hook')
        body = el.find(class_='audience-body')
        if role:
            add_heading(doc, get_text(role), 3, NAVY)
        if hook:
            add_para(doc, get_text(hook), italic=True, color=SLATE)
        if body:
            lead = body.find(class_='lead')
            if lead:
                add_para(doc, get_text(lead), bold=True)
            ul = body.find('ul')
            if ul:
                add_list_items(doc, ul)
        return

    # ── Demo steps ───────────────────────────────────────────────────────────
    if 'demo-step' in el.get('class', []):
        num   = el.find(class_='demo-num')
        title = el.find(class_='demo-title')
        cmd   = el.find(class_='demo-cmd')
        say   = el.find(class_='demo-say')
        header = f"Step {get_text(num)}: {get_text(title)}" if num and title else get_text(title or el)
        add_heading(doc, header, 4, NAVY)
        if cmd:
            p = doc.add_paragraph(style='Normal')
            p.paragraph_format.left_indent = Inches(0.2)
            run = p.add_run(get_text(cmd))
            run.font.name = 'Courier New'
            run.font.size = Pt(9)
            run.font.color.rgb = BLUE
        if say:
            add_para(doc, get_text(say), italic=True, color=SLATE, indent=0.2)
        return

    # ── Stat cards ───────────────────────────────────────────────────────────
    if 'stat-card' in el.get('class', []):
        num  = el.find(class_='stat-num')
        lbl  = el.find(class_='stat-label')
        sub  = el.find(class_='stat-sub')
        text = (get_text(num) + ' — ' if num else '') + (get_text(lbl) if lbl else '')
        if text.strip():
            add_para(doc, text, bold=True, color=ACCENT)
        if sub:
            add_para(doc, get_text(sub), color=SLATE, size=9, indent=0.2)
        return

    # ── Chip receipts ────────────────────────────────────────────────────────
    if 'chip' in el.get('class', []):
        add_para(doc, get_text(el), bold=True, color=ACCENT)
        return

    # ── Pill tags ────────────────────────────────────────────────────────────
    if 'pill' in ' '.join(el.get('class', [])):
        add_para(doc, '• ' + get_text(el), color=BLUE, size=10)
        return

    # ── Sidebar: skip ───────────────────────────────────────────────────────
    if el.name == 'nav' or 'sidebar' in el.get('class', []):
        return

    # ── Generic: recurse into children ──────────────────────────────────────
    skip_tags = {'script', 'style', 'head', 'meta', 'link'}
    if tag not in skip_tags:
        for child in el.children:
            process_element(doc, child)


def main():
    print("Reading HTML …")
    with open(HTML_PATH, 'r', encoding='utf-8') as f:
        raw = f.read()

    soup = BeautifulSoup(raw, 'html.parser')

    # Extract main content area only
    main_div = soup.find('div', class_='main')
    if not main_div:
        main_div = soup.find('body')

    print("Building DOCX …")
    doc = Document()

    # ── Page layout ─────────────────────────────────────────────────────────
    section = doc.sections[0]
    section.page_width  = Inches(8.5)
    section.page_height = Inches(11)
    section.left_margin   = Inches(1)
    section.right_margin  = Inches(1)
    section.top_margin    = Inches(1)
    section.bottom_margin = Inches(1)

    # ── Default style ────────────────────────────────────────────────────────
    style = doc.styles['Normal']
    style.font.name = 'Calibri'
    style.font.size = Pt(11)
    style.font.color.rgb = BLACK

    # ── Title page ───────────────────────────────────────────────────────────
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run('GUARDIAN POSSE')
    run.bold = True
    run.font.size = Pt(18)
    run.font.color.rgb = NAVY

    doc.add_paragraph()

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run('GP Mastery — President / CIO Certification Program')
    run.bold = True
    run.font.size = Pt(14)
    run.font.color.rgb = ACCENT

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run('Technical Mastery Study Guide — 2026')
    run.bold = True
    run.font.size = Pt(13)
    run.font.color.rgb = SLATE

    doc.add_paragraph()
    doc.add_paragraph()

    # ── Intro stats table ────────────────────────────────────────────────────
    stats = [
        ('Chain Stages',      '14 — each receipted with a cryptographic CRTA'),
        ('VeriGate Layers',   '13 (Gate A: 7 structural + Gate B: 6 semantic)'),
        ('CMMC L2 Coverage',  '95.5% — auto-maintained'),
        ('Hardware Cost',     '$1,280 for a full 16-Pi sovereign mesh'),
        ('Annual Savings',    '$1.87M infrastructure savings (bandwidth + storage + compute)'),
        ('ROI Timeline',      '< 1 business day on hardware cost'),
        ('Patents Filed',     '504 submitted (stage: submitted)'),
    ]
    tbl = doc.add_table(rows=1 + len(stats), cols=2)
    tbl.style = 'Table Grid'
    hdr_cells = tbl.rows[0].cells
    for i, hdr in enumerate(['Stat', 'Value']):
        set_cell_bg(hdr_cells[i], '0a1628')
        hdr_cells[i].paragraphs[0].add_run(hdr).font.color.rgb = WHITE
        hdr_cells[i].paragraphs[0].runs[0].bold = True
        hdr_cells[i].paragraphs[0].runs[0].font.size = Pt(10)
    for r, (stat, val) in enumerate(stats, 1):
        row = tbl.rows[r].cells
        row[0].paragraphs[0].add_run(stat).font.size = Pt(10)
        row[0].paragraphs[0].runs[0].bold = True
        row[1].paragraphs[0].add_run(val).font.size = Pt(10)

    doc.add_paragraph()
    doc.add_page_break()

    # ── Process each top-level section ───────────────────────────────────────
    if main_div:
        for child in main_div.children:
            if isinstance(child, NavigableString):
                continue
            process_element(doc, child)

    doc.save(OUTPUT_PATH)
    print(f"✓ Saved → {OUTPUT_PATH}")


if __name__ == '__main__':
    main()
