"""
rebuild_mastery_downloads.py
─────────────────────────────────────────────────────────────────────────────
Step 1 — Inject LSOA section into artifacts/gp-mastery/public/study-guide.html
Step 2 — Generate a complete GP_Mastery_Study_Guide.docx from the HTML
Step 3 — Write DOCX to artifacts/gp-mastery/public/ and attached_assets/
"""

from bs4 import BeautifulSoup, NavigableString, Tag
from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
import copy, re

PUBLIC_HTML  = "artifacts/gp-mastery/public/study-guide.html"
DL_HTML      = "downloads/GP_Mastery_Study_Guide.html"
OUT_DOCX_PUB = "artifacts/gp-mastery/public/GP_Mastery_Study_Guide.docx"
OUT_DOCX_AST = "attached_assets/GP_Mastery_Study_Guide_2026.docx"

# ═══════════════════════════════════════════════════════════════════════════
# STEP 1 — Inject LSOA
# ═══════════════════════════════════════════════════════════════════════════
with open(PUBLIC_HTML) as f: pub_html = f.read()
with open(DL_HTML)     as f: dl_html  = f.read()

pub_soup = BeautifulSoup(pub_html, "html.parser")
dl_soup  = BeautifulSoup(dl_html,  "html.parser")

already_has_lsoa = any(
    "LSOA" in h.get_text() and "Sovereign Desktop Agent" in h.get_text()
    for h in pub_soup.find_all("h3")
)

if not already_has_lsoa:
    lsoa_h3s = [h for h in dl_soup.find_all("h3")
                if "GP Sovereign Desktop Agent" in h.get_text() and "LSOA" in h.get_text()]
    if len(lsoa_h3s) >= 2:
        h3 = lsoa_h3s[1]
        lsoa_block = [copy.copy(h3)]
        for sib in h3.find_next_siblings():
            if sib.name in ("h2", "h3"): break
            lsoa_block.append(copy.copy(sib))
        # Insert before Infrastructure h2
        infra_h2 = next((h for h in pub_soup.find_all("h2") if "Infrastructure" in h.get_text()), None)
        if infra_h2:
            for el in reversed(lsoa_block):
                infra_h2.insert_before(el)
            print(f"✓ Injected {len(lsoa_block)} LSOA elements")
    with open(PUBLIC_HTML, "w") as f:
        f.write(str(pub_soup))
    print("✓ study-guide.html updated with LSOA")
else:
    print("✓ LSOA already present — skipping injection")

with open(PUBLIC_HTML) as f:
    pub_soup = BeautifulSoup(f.read(), "html.parser")

# ═══════════════════════════════════════════════════════════════════════════
# STEP 2 — HTML → DOCX
# ═══════════════════════════════════════════════════════════════════════════

def clean(text):
    return re.sub(r"\s+", " ", (text or "")).strip()

def classes_of(el):
    return set(el.get("class") or []) if isinstance(el, Tag) else set()

# ── XML helpers ──────────────────────────────────────────────────────────

def shd(fill):
    el = OxmlElement("w:shd")
    el.set(qn("w:val"), "clear")
    el.set(qn("w:color"), "auto")
    el.set(qn("w:fill"), fill)
    return el

def para_shade(para, fill):
    pPr = para._p.get_or_add_pPr()
    for old in pPr.findall(qn("w:shd")): pPr.remove(old)
    pPr.append(shd(fill))

def cell_shade(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    for old in tcPr.findall(qn("w:shd")): tcPr.remove(old)
    tcPr.append(shd(fill))

def no_borders(tbl_obj):
    tbl = tbl_obj._tbl
    tblPr = tbl.find(qn("w:tblPr"))
    if tblPr is None:
        tblPr = OxmlElement("w:tblPr"); tbl.insert(0, tblPr)
    bdr = OxmlElement("w:tblBorders")
    for side in ("top","left","bottom","right","insideH","insideV"):
        s = OxmlElement(f"w:{side}")
        s.set(qn("w:val"), "none"); s.set(qn("w:sz"), "0")
        s.set(qn("w:space"), "0"); s.set(qn("w:color"), "auto")
        bdr.append(s)
    for old in tblPr.findall(qn("w:tblBorders")): tblPr.remove(old)
    tblPr.append(bdr)

# ── Run builder ───────────────────────────────────────────────────────────

def add_runs(para, node):
    if isinstance(node, NavigableString):
        txt = str(node)
        if txt.strip(): para.add_run(txt)
        return
    tag = node.name or ""
    if tag in ("strong", "b"):
        r = para.add_run(node.get_text())
        r.bold = True
    elif tag in ("em", "i"):
        r = para.add_run(node.get_text())
        r.italic = True
    elif tag == "code":
        r = para.add_run(node.get_text())
        r.font.name = "Courier New"; r.font.size = Pt(9)
    elif tag in ("br",):
        para.add_run("\n")
    else:
        for child in node.children:
            add_runs(para, child)

def rich_para(doc, node, style="Normal", indent=0.0, sa=4, sb=0, shade_fill=None):
    p = doc.add_paragraph(style=style)
    if indent: p.paragraph_format.left_indent = Inches(indent)
    p.paragraph_format.space_after  = Pt(sa)
    p.paragraph_format.space_before = Pt(sb)
    if shade_fill: para_shade(p, shade_fill)
    for child in node.children:
        add_runs(p, child)
    if not p.text.strip():
        p._p.getparent().remove(p._p)
        return None
    return p

# ── Code block ────────────────────────────────────────────────────────────

def code_block(doc, text):
    lines = text.rstrip("\n").split("\n")
    for line in lines:
        p = doc.add_paragraph()
        para_shade(p, "0D1B2A")
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after  = Pt(0)
        p.paragraph_format.left_indent  = Inches(0.15)
        r = p.add_run(line)
        r.font.name = "Courier New"; r.font.size = Pt(9)
        r.font.color.rgb = RGBColor(0x7D, 0xFF, 0xD6)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)

# ── List ─────────────────────────────────────────────────────────────────

def html_list(doc, node, lvl=0):
    for li in node.find_all("li", recursive=False):
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.left_indent = Inches(0.25 + lvl * 0.2)
        p.paragraph_format.space_after = Pt(2)
        for child in li.children:
            if isinstance(child, Tag) and child.name in ("ul","ol"):
                html_list(doc, child, lvl+1)
            else:
                add_runs(p, child)
        if not p.text.strip():
            p._p.getparent().remove(p._p)

# ── Callout ────────────────────────────────────────────────────────────────

CALLOUT_MAP = {
    "callout-navy":  ("0D1B2A", "7DFFD6"),
    "callout-blue":  ("EFF6FF", "1E40AF"),
    "callout-green": ("F0FDF4", "166534"),
    "callout-gold":  ("FFFBEB", "92400E"),
}

def callout(doc, node):
    cls = classes_of(node)
    bg, fg_hex = "F8FAFC", "334155"
    for k, (b, f) in CALLOUT_MAP.items():
        if k in cls:
            bg, fg_hex = b, f; break
    fg = tuple(int(fg_hex[i:i+2], 16) for i in (0,2,4))

    tag_el = node.find(class_="callout-tag")
    if tag_el:
        p = doc.add_paragraph()
        para_shade(p, bg)
        p.paragraph_format.left_indent  = Inches(0.15)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after  = Pt(1)
        r = p.add_run(clean(tag_el.get_text()))
        r.bold = True; r.font.size = Pt(9)
        r.font.color.rgb = RGBColor(*fg)

    for child in node.children:
        if not isinstance(child, Tag): continue
        if "callout-tag" in classes_of(child): continue
        if child.name == "p":
            p = doc.add_paragraph()
            para_shade(p, bg)
            p.paragraph_format.left_indent  = Inches(0.2)
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after  = Pt(2)
            for c in child.children: add_runs(p, c)
            if not p.text.strip(): p._p.getparent().remove(p._p)
        elif child.name in ("ul","ol"):
            for li in child.find_all("li", recursive=False):
                p = doc.add_paragraph(style="List Bullet")
                para_shade(p, bg)
                p.paragraph_format.left_indent = Inches(0.35)
                p.paragraph_format.space_after = Pt(1)
                for c in li.children: add_runs(p, c)

    sp = doc.add_paragraph()
    para_shade(sp, bg)
    sp.paragraph_format.space_after = Pt(4)

# ── Plain English box ──────────────────────────────────────────────────────

def plain_english(doc, text):
    if not text.strip(): return
    p = doc.add_paragraph()
    para_shade(p, "EFF6FF")
    p.paragraph_format.left_indent  = Inches(0.15)
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after  = Pt(4)
    r = p.add_run(text.strip())
    r.italic = True; r.font.size = Pt(9)
    r.font.color.rgb = RGBColor(0x1D, 0x4E, 0xD8)

# ── HTML table ────────────────────────────────────────────────────────────

def html_table(doc, node):
    rows_el = node.find_all("tr")
    if not rows_el: return
    cols = max(len(r.find_all(["th","td"])) for r in rows_el)
    if not cols: return
    tbl = doc.add_table(rows=len(rows_el), cols=cols)
    tbl.style = "Table Grid"
    for r_i, tr in enumerate(rows_el):
        cells_el = tr.find_all(["th","td"])
        is_hdr = bool(tr.find("th")) or r_i == 0
        for c_i, td in enumerate(cells_el[:cols]):
            cell = tbl.rows[r_i].cells[c_i]
            if is_hdr: cell_shade(cell, "0D1B2A")
            elif r_i % 2 == 0: cell_shade(cell, "F0F4F8")
            p = cell.paragraphs[0]; p.clear()
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after  = Pt(2)
            r = p.add_run(clean(td.get_text()))
            r.font.size = Pt(9)
            if is_hdr:
                r.bold = True; r.font.color.rgb = RGBColor(0xFF,0xFF,0xFF)
            elif c_i == 0:
                r.bold = True
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

# ── Arch-flow diagram ─────────────────────────────────────────────────────

def arch_flow(doc, node):
    nodes_el = node.find_all("div", class_="arch-node")
    if not nodes_el: return
    cols = len(nodes_el)*2 - 1
    tbl = doc.add_table(rows=2, cols=cols)
    no_borders(tbl); tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, an in enumerate(nodes_el):
        ci = i*2
        nm = clean(an.find(class_="arch-node-name").get_text()) if an.find(class_="arch-node-name") else ""
        sb = clean(an.find(class_="arch-node-sub").get_text())  if an.find(class_="arch-node-sub") else ""
        for ri in range(2):
            cell = tbl.rows[ri].cells[ci]
            cell_shade(cell, "0D1B2A")
            p = cell.paragraphs[0]; p.clear()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(nm if ri==0 else sb)
            r.font.size = Pt(9 if ri==0 else 8)
            r.bold = (ri==0)
            r.font.color.rgb = RGBColor(0xFF,0xFF,0xFF) if ri==0 else RGBColor(0x7D,0xFF,0xD6)
        if i < len(nodes_el)-1:
            for ri in range(2):
                cell = tbl.rows[ri].cells[ci+1]
                p = cell.paragraphs[0]; p.clear()
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                if ri == 0:
                    r = p.add_run("→"); r.bold=True; r.font.size=Pt(11)
                    r.font.color.rgb = RGBColor(0x4A,0x9E,0xD6)
    doc.add_paragraph()

# ── Layer items ───────────────────────────────────────────────────────────

def layer_items(doc, container):
    for item in container.find_all(class_="layer-item"):
        num  = clean(item.find(class_="layer-num").get_text())  if item.find(class_="layer-num")  else ""
        name = clean(item.find(class_="layer-name").get_text()) if item.find(class_="layer-name") else ""
        desc = clean(item.find(class_="layer-desc").get_text()) if item.find(class_="layer-desc") else ""
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(f"{num}  {name}  — "); r.bold=True; r.font.size=Pt(9)
        r.font.color.rgb = RGBColor(0x1E,0x4D,0x8C)
        p.add_run(desc).font.size = Pt(9)
        # Plain English in layer
        pe_el = item.find(style=re.compile(r"italic"))
        if pe_el and "Plain English" in pe_el.get_text():
            plain_english(doc, pe_el.get_text())

# ── Stage cards ───────────────────────────────────────────────────────────

def stage_cards(doc, container):
    for card in container.find_all(class_="stage-card"):
        num   = clean(card.find(class_="stage-num").get_text())   if card.find(class_="stage-num")   else ""
        title = clean(card.find(class_="stage-title").get_text()) if card.find(class_="stage-title") else ""
        desc  = clean(card.find(class_="stage-desc").get_text())  if card.find(class_="stage-desc")  else ""
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        r = p.add_run(f"Stage {num}: {title}  "); r.bold=True; r.font.size=Pt(10)
        r.font.color.rgb = RGBColor(0x1E,0x4D,0x8C)
        p.add_run(desc).font.size = Pt(9)

# ── Demo steps ────────────────────────────────────────────────────────────

def demo_steps(doc, container):
    for step in container.find_all(class_="demo-step"):
        num   = clean(step.find(class_="demo-num").get_text())   if step.find(class_="demo-num")   else ""
        title = clean(step.find(class_="demo-title").get_text()) if step.find(class_="demo-title") else ""
        p = doc.add_paragraph()
        r = p.add_run(f"Step {num}: {title}"); r.bold=True; r.font.size=Pt(10)
        r.font.color.rgb = RGBColor(0x0A,0x16,0x28)
        body = step.find(class_="demo-content") or step
        for child in body.children:
            if not isinstance(child, Tag): continue
            ccls = classes_of(child)
            if "demo-title" in ccls or "demo-num" in ccls: continue
            process_node(doc, child)

# ── Stat row ──────────────────────────────────────────────────────────────

def stat_row(doc, node):
    cards = node.find_all(class_="stat-card")
    if not cards: return
    tbl = doc.add_table(rows=1, cols=len(cards)); no_borders(tbl)
    for i, card in enumerate(cards):
        num = clean(card.find(class_="stat-num").get_text())   if card.find(class_="stat-num")   else ""
        lbl = clean(card.find(class_="stat-label").get_text()) if card.find(class_="stat-label") else ""
        sub = clean(card.find(class_="stat-sub").get_text())   if card.find(class_="stat-sub")   else ""
        cell = tbl.rows[0].cells[i]; p = cell.paragraphs[0]; p.clear()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(num+"\n"); r.bold=True; r.font.size=Pt(16)
        r.font.color.rgb = RGBColor(0x22,0x63,0xEB)
        p.add_run(lbl+"\n").font.size = Pt(9)
        r3 = p.add_run(sub); r3.font.size=Pt(8)
        r3.font.color.rgb = RGBColor(0x64,0x74,0x8B)
    doc.add_paragraph()

# ── Def grid / def items ──────────────────────────────────────────────────

def def_grid(doc, node):
    items = node.find_all(class_="def-item")
    if not items: return
    tbl = doc.add_table(rows=len(items), cols=2); tbl.style="Table Grid"
    for i, item in enumerate(items):
        term    = clean(item.find(class_="def-term").get_text())    if item.find(class_="def-term")    else ""
        meaning = clean(item.find(class_="def-meaning").get_text()) if item.find(class_="def-meaning") else clean(item.get_text())
        if i%2==0:
            cell_shade(tbl.rows[i].cells[0], "F0F4F8")
            cell_shade(tbl.rows[i].cells[1], "F0F4F8")
        c0 = tbl.rows[i].cells[0].paragraphs[0]; c0.clear()
        r0 = c0.add_run(term); r0.bold=True; r0.font.size=Pt(9)
        c1 = tbl.rows[i].cells[1].paragraphs[0]; c1.clear()
        c1.add_run(meaning).font.size = Pt(9)
    doc.add_paragraph()

# ── Domain items (CMMC domains) ───────────────────────────────────────────

def domain_items(doc, container):
    items = container.find_all(class_="domain-item")
    if not items: return
    tbl = doc.add_table(rows=len(items), cols=2); tbl.style="Table Grid"
    tbl.rows[0].cells[0].paragraphs[0].add_run("Domain").bold = True
    tbl.rows[0].cells[1].paragraphs[0].add_run("Practices").bold = True
    cell_shade(tbl.rows[0].cells[0], "0D1B2A")
    cell_shade(tbl.rows[0].cells[1], "0D1B2A")
    for i, item in enumerate(items):
        c0 = tbl.rows[i].cells[0].paragraphs[0]; c0.clear()
        c1 = tbl.rows[i].cells[1].paragraphs[0]; c1.clear()
        c0.add_run(clean(item.get_text()[:50])).font.size = Pt(9)
    doc.add_paragraph()

# ── Progress items ────────────────────────────────────────────────────────

def progress_items(doc, container):
    for item in container.find_all(class_="progress-item"):
        hdr = item.find(class_="progress-header")
        if hdr:
            p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(2)
            p.add_run(clean(hdr.get_text())).bold = True

# ── Generic paragraph with Plain English detection ────────────────────────

def para_node(doc, node):
    # Detect plain-english inline div inside paragraph
    pe = node.find(style=re.compile(r"italic"))
    if pe and "Plain English" in pe.get_text():
        # Normal text first
        before = clean("".join(
            str(c) if isinstance(c, NavigableString) else
            (c.get_text() if "Plain English" not in c.get_text() else "")
            for c in node.children
        ))
        if before.strip():
            p = doc.add_paragraph()
            for child in node.children:
                if isinstance(child, Tag) and "Plain English" in child.get_text():
                    break
                add_runs(p, child)
        plain_english(doc, pe.get_text())
        return
    rich_para(doc, node)

# ═══════════════════════════════════════════════════════════════════════════
# Core dispatch — process a single HTML element
# ═══════════════════════════════════════════════════════════════════════════

def process_node(doc, el):
    if not isinstance(el, Tag): return
    tag    = el.name
    cls    = classes_of(el)

    # Skip non-content
    if tag in ("script","style","svg","meta","link","noscript","nav"): return
    if "sidebar" in cls or "nav" in cls: return

    # Headings
    if tag == "h1":
        p = doc.add_heading(clean(el.get_text()), 0)
        p.paragraph_format.space_after = Pt(10); return
    if tag == "h2":
        doc.add_heading(clean(el.get_text()), 1); return
    if tag == "h3":
        doc.add_heading(clean(el.get_text()), 2); return
    if tag == "h4":
        doc.add_heading(clean(el.get_text()), 3); return

    # Pre
    if tag == "pre":
        code_block(doc, el.get_text()); return

    # HR — spacer
    if tag == "hr": return

    # Table
    if tag == "table":
        html_table(doc, el); return

    # Blockquote
    if tag == "blockquote":
        p = doc.add_paragraph()
        para_shade(p, "EFF6FF")
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after  = Pt(4)
        r = p.add_run(clean(el.get_text()))
        r.italic = True; r.font.color.rgb = RGBColor(0x1E,0x40,0xAF)
        return

    # UL/OL
    if tag in ("ul","ol"):
        html_list(doc, el); return

    # Paragraph
    if tag == "p":
        para_node(doc, el); return

    # ── DIV dispatch by class ──────────────────────────────────────────
    if tag in ("div","section","article"):

        # Module header — emit label + recurse for inner h2/p
        if "module-header" in cls:
            lbl = el.find(class_="module-label")
            if lbl:
                p = doc.add_paragraph()
                p.paragraph_format.space_before = Pt(16)
                p.paragraph_format.space_after  = Pt(2)
                r = p.add_run(clean(lbl.get_text()))
                r.bold=True; r.font.size=Pt(9)
                r.font.color.rgb = RGBColor(0x22,0x63,0xEB)
            for child in el.children:
                if not isinstance(child, Tag): continue
                if child.name in ("h1","h2","h3","h4","p","ul","ol","table","blockquote","pre","div"):
                    if "module-label" in classes_of(child): continue
                    if "module-desc"  in classes_of(child): continue
                    process_node(doc, child)
            return

        # Callout
        if "callout" in cls:
            callout(doc, el); return

        # Code block
        if "code" in cls:
            code_block(doc, clean(el.get_text())); return

        # Arch flow
        if "arch-flow" in cls:
            arch_flow(doc, el); return

        # Stat row
        if "stat-row" in cls:
            stat_row(doc, el); return

        # Stage cards container
        if "stages" in cls:
            stage_cards(doc, el); return

        # Demo steps container
        if el.find(class_="demo-step"):
            demo_steps(doc, el); return

        # Layer items container
        if el.find(class_="layer-item"):
            layer_items(doc, el); return

        # Def grid
        if "def-grid" in cls or el.find(class_="def-item"):
            def_grid(doc, el); return

        # Domain items
        if el.find(class_="domain-item"):
            domain_items(doc, el); return

        # Progress items
        if el.find(class_="progress-item"):
            progress_items(doc, el); return

        # ROI hero number
        if "roi-hero" in cls:
            txt = clean(el.get_text())
            if txt:
                p = doc.add_paragraph()
                p.paragraph_format.space_before = Pt(8)
                p.paragraph_format.space_after  = Pt(4)
                r = p.add_run(txt); r.bold=True; r.font.size=Pt(13)
                r.font.color.rgb = RGBColor(0x22,0x63,0xEB)
            return

        # Chip row (small labels)
        if "chip" in cls:
            return  # already covered by parent context

        # Default: recurse
        for child in el.children:
            process_node(doc, child)
        return


def build_docx(soup):
    doc = Document()
    for sec in doc.sections:
        sec.top_margin    = Inches(0.9)
        sec.bottom_margin = Inches(0.9)
        sec.left_margin   = Inches(1.0)
        sec.right_margin  = Inches(1.0)

    content = soup.find("div", class_="content")
    if content is None:
        # Fallback: use body
        content = soup.find("body") or soup

    for child in content.children:
        process_node(doc, child)

    return doc

print("\nGenerating DOCX from complete study-guide.html …")
docx = build_docx(pub_soup)
docx.save(OUT_DOCX_PUB)
docx.save(OUT_DOCX_AST)
print(f"✓ Saved: {OUT_DOCX_PUB}")
print(f"✓ Saved: {OUT_DOCX_AST}")

d2 = Document(OUT_DOCX_PUB)
headings = [p for p in d2.paragraphs if p.style.name.startswith("Heading")]
print(f"✓ Paragraphs: {len(d2.paragraphs)}   Tables: {len(d2.tables)}   Headings: {len(headings)}")
# Show heading tree
for h in headings[:30]:
    lvl = h.style.name
    ind = {"Heading 1":0,"Heading 2":2,"Heading 3":4,"Heading 4":6}.get(lvl,8)
    print(" "*ind + f"[{lvl}] {h.text[:70]}")
