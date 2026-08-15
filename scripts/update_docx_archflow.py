"""
Insert the System Architecture Flow diagram into the DOCX under Module 4.
Rendered as a single-row table: node | arrow | node | arrow … (6 nodes, 5 arrows).
"""

from docx import Document
from docx.shared import RGBColor, Pt, Inches
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT

SRC = DST = "attached_assets/GP_Mastery_Study_Guide_2026.docx"

NODES = [
    ("Pi Node",         "SpiderClaw + Nucleus"),
    ("mTLS Relay",      "SpiderClaw Gate"),
    ("Mac Hub",         "Ollama + Postgres"),
    ("VeriGate A+B",    "13 Layers"),
    ("AI Governer",     "Gov^rnd Chain"),
    ("Evidence Vault",  "HMAC Sealed"),
]

# ── XML helpers ──────────────────────────────────────────────────────────────

def _shd(fill, val="clear", color="auto"):
    el = OxmlElement("w:shd")
    el.set(qn("w:val"), val)
    el.set(qn("w:color"), color)
    el.set(qn("w:fill"), fill)
    return el


def _tcW(width_dxa):
    el = OxmlElement("w:tcW")
    el.set(qn("w:w"), str(width_dxa))
    el.set(qn("w:type"), "dxa")
    return el


def _vAlign(val="center"):
    el = OxmlElement("w:vAlign")
    el.set(qn("w:val"), val)
    return el


def set_cell_shading(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    for old in tcPr.findall(qn("w:shd")):
        tcPr.remove(old)
    tcPr.append(_shd(fill))


def set_cell_width(cell, width_dxa):
    tcPr = cell._tc.get_or_add_tcPr()
    for old in tcPr.findall(qn("w:tcW")):
        tcPr.remove(old)
    tcPr.append(_tcW(width_dxa))
    tcPr.append(_vAlign("center"))


def set_no_border(table):
    """Remove all cell borders for a clean look."""
    tbl = table._tbl
    tblPr = tbl.find(qn("w:tblPr"))
    if tblPr is None:
        tblPr = OxmlElement("w:tblPr")
        tbl.insert(0, tblPr)
    tblBorders = OxmlElement("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{side}")
        el.set(qn("w:val"), "none")
        el.set(qn("w:sz"), "0")
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), "auto")
        tblBorders.append(el)
    for old in tblPr.findall(qn("w:tblBorders")):
        tblPr.remove(old)
    tblPr.append(tblBorders)


def add_para_to_cell(cell, text, bold=False, font_size_pt=9,
                     color_rgb=None, align=WD_ALIGN_PARAGRAPH.CENTER,
                     space_before=0, space_after=0):
    """Clear cell, add a paragraph with a run."""
    p = cell.paragraphs[0] if cell.paragraphs else cell.add_paragraph()
    p.clear()
    p.alignment = align
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after  = Pt(space_after)
    run = p.add_run(text)
    run.bold = bold
    run.font.size = Pt(font_size_pt)
    if color_rgb:
        run.font.color.rgb = RGBColor(*color_rgb)
    return p


def insert_table_after(anchor_p_el, tbl_el):
    anchor_p_el.addnext(tbl_el)


# ── Build architecture flow table ─────────────────────────────────────────────

def build_arch_flow_table(doc):
    # Columns: node(6) + arrow(5) = 11 total
    # Node cell width ~780 dxa (~0.54"), arrow cell ~220 dxa (~0.15")
    NODE_W  = 780
    ARROW_W = 260
    cols    = len(NODES) * 2 - 1   # 11

    tbl = doc.add_table(rows=2, cols=cols)  # row 0 = node names, row 1 = subtitles
    set_no_border(tbl)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER

    # Colors
    NODE_BG    = "0D1B2A"   # dark navy
    NODE_NAME  = (0xFF, 0xFF, 0xFF)   # white
    NODE_SUB   = (0x7D, 0xFF, 0xD6)   # teal
    ARROW_COL  = (0x4A, 0x9E, 0xD6)   # medium blue

    # Build column layout: node, arrow, node, arrow … node
    col_types = []
    for i in range(len(NODES)):
        col_types.append(("node", i))
        if i < len(NODES) - 1:
            col_types.append(("arrow", i))

    for col_idx, (kind, node_idx) in enumerate(col_types):
        for row_idx in range(2):
            cell = tbl.rows[row_idx].cells[col_idx]
            if kind == "node":
                set_cell_shading(cell, NODE_BG)
                set_cell_width(cell, NODE_W)
                if row_idx == 0:
                    add_para_to_cell(cell, NODES[node_idx][0],
                                     bold=True, font_size_pt=9,
                                     color_rgb=NODE_NAME,
                                     space_before=4, space_after=1)
                else:
                    add_para_to_cell(cell, NODES[node_idx][1],
                                     bold=False, font_size_pt=8,
                                     color_rgb=NODE_SUB,
                                     space_before=1, space_after=4)
            else:
                # Arrow cell — transparent bg, vertical merge-like look
                set_cell_width(cell, ARROW_W)
                if row_idx == 0:
                    add_para_to_cell(cell, "→",
                                     bold=True, font_size_pt=11,
                                     color_rgb=ARROW_COL,
                                     space_before=4, space_after=0)
                else:
                    add_para_to_cell(cell, "",
                                     font_size_pt=8,
                                     space_before=0, space_after=4)

    return tbl._tbl


# ── Add a blank paragraph (spacer) ──────────────────────────────────────────

def make_blank_p():
    p = OxmlElement("w:p")
    pPr = OxmlElement("w:pPr")
    sp = OxmlElement("w:spacing")
    sp.set(qn("w:before"), "0")
    sp.set(qn("w:after"), "60")
    pPr.append(sp)
    p.append(pPr)
    return p


# ── Main ─────────────────────────────────────────────────────────────────────

doc = Document(SRC)

# Find the "System Architecture Flow" heading paragraph
arch_heading = None
for p in doc.paragraphs:
    if "System Architecture Flow" in p.text:
        arch_heading = p
        break

if arch_heading is None:
    print("✗ 'System Architecture Flow' heading not found")
    exit(1)

print(f"✓ Found 'System Architecture Flow' at para style={arch_heading.style.name}")
nxt_el = arch_heading._p.getnext()
print(f"  Next sibling tag: {nxt_el.tag.split('}')[-1] if nxt_el is not None else 'None'}")

# Check what currently follows the heading
nxt = arch_heading._p.getnext()
if nxt is not None:
    tag = nxt.tag.split("}")[-1]
    print(f"  Next sibling tag: {tag}")

# Build and insert the arch-flow table AFTER the heading
tbl_el = build_arch_flow_table(doc)
spacer  = make_blank_p()
arch_heading._p.addnext(spacer)
arch_heading._p.addnext(tbl_el)

doc.save(DST)
print(f"✓ Arch-flow table inserted and saved to {DST}")

# Verify
doc2 = Document(DST)
total = len(doc2.tables)
print(f"✓ DOCX now has {total} tables")
