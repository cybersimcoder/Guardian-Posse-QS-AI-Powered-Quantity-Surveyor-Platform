"""
Update GP_Mastery_Study_Guide_2026.docx to add visual elements that match the HTML:
  1. Dark code-block styling on 3 command paragraphs + split/style pre formula block
  2. LSOA Two-Perspective table (after "the core invention" paragraph) — both occurrences
  3. LSOA 10-module capability table (after "Ten Capability Modules" heading) — both occurrences
     and remove the bullet-list paragraphs that the table replaces
"""

from docx import Document
from docx.shared import RGBColor, Pt, Inches
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
import copy

SRC = "attached_assets/GP_Mastery_Study_Guide_2026.docx"
DST = "attached_assets/GP_Mastery_Study_Guide_2026.docx"

# ─────────────────────────────────────────────
# Colour constants
# ─────────────────────────────────────────────
CODE_BG     = "0D1B2A"   # dark navy
CODE_FG     = "7DFFD6"   # teal/mint
HEADER_BG   = "1A2F4A"   # slightly lighter navy for table headers
HEADER_FG   = "FFFFFF"
ROW_BG_ALT  = "F0F4F8"   # alternating row tint
ACCENT      = "1E4D8C"   # GP navy blue

# ─────────────────────────────────────────────
# XML helpers
# ─────────────────────────────────────────────

def _shd(fill, color="auto", val="clear"):
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), val)
    shd.set(qn("w:color"), color)
    shd.set(qn("w:fill"), fill)
    return shd


def _color_el(hex_val):
    c = OxmlElement("w:color")
    c.set(qn("w:val"), hex_val)
    return c


def _sz(half_pts):
    s = OxmlElement("w:sz")
    s.set(qn("w:val"), str(half_pts))
    sz2 = OxmlElement("w:szCs")
    sz2.set(qn("w:val"), str(half_pts))
    return s, sz2


def _rFonts(name):
    rf = OxmlElement("w:rFonts")
    rf.set(qn("w:ascii"), name)
    rf.set(qn("w:hAnsi"), name)
    rf.set(qn("w:cs"), name)
    return rf


def set_para_shading(para, fill):
    pPr = para._p.get_or_add_pPr()
    for old in pPr.findall(qn("w:shd")):
        pPr.remove(old)
    pPr.append(_shd(fill))


def set_cell_shading(cell, fill):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    for old in tcPr.findall(qn("w:shd")):
        tcPr.remove(old)
    tcPr.append(_shd(fill))


def make_code_p(text, bold=False):
    """Create a standalone <w:p> XML element styled as a code block line."""
    p = OxmlElement("w:p")

    pPr = OxmlElement("w:pPr")
    pPr.append(_shd(CODE_BG))
    # tight spacing
    spacing = OxmlElement("w:spacing")
    spacing.set(qn("w:before"), "0")
    spacing.set(qn("w:after"), "0")
    pPr.append(spacing)
    # left indent
    ind = OxmlElement("w:ind")
    ind.set(qn("w:left"), "180")   # ~0.125 inch
    pPr.append(ind)
    p.append(pPr)

    r = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    rPr.append(_rFonts("Courier New"))
    s, scs = _sz(18)           # 9 pt
    rPr.append(s)
    rPr.append(scs)
    rPr.append(_color_el(CODE_FG))
    if bold:
        b = OxmlElement("w:b"); rPr.append(b)
    r.append(rPr)

    t = OxmlElement("w:t")
    t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    t.text = text
    r.append(t)
    p.append(r)
    return p


def style_existing_as_code(para):
    """Apply code-block shading + font to an existing paragraph."""
    set_para_shading(para, CODE_BG)
    para.paragraph_format.space_before = Pt(0)
    para.paragraph_format.space_after  = Pt(0)
    para.paragraph_format.left_indent  = Inches(0.125)
    for run in para.runs:
        run.font.name  = "Courier New"
        run.font.size  = Pt(9)
        run.font.color.rgb = RGBColor(0x7D, 0xFF, 0xD6)
        run.font.bold  = False


def insert_p_after(anchor_p_el, new_p_el):
    """Insert new_p_el immediately after anchor_p_el in the XML tree."""
    anchor_p_el.addnext(new_p_el)


# ─────────────────────────────────────────────
# Table builders
# ─────────────────────────────────────────────

TWO_PERSP_DATA = [
    ("Traditional Approach", "GP Two-Perspective (Hub + LSOA)"),
    ("Single perimeter view — no inside-LAN visibility",
     "Cloud Hub (outside) + Desktop Agent (inside LAN) running simultaneously"),
    ("SIEM logs reviewed after breach — no pre-execution sealing",
     "Every action sealed before execution — legally defensible from Day 1"),
    ("Cloud AI only — data leaves the machine",
     "Local AI (Ollama / LM Studio / GPT4All) — cloud is opt-in, never required"),
    ("M365 governed only at the perimeter",
     "Outlook, Teams, SharePoint, OneDrive, Calendar all governed at the workstation"),
]

MODULE_DATA = [
    ("Module", "What It Does"),
    ("Local AI Engine",         "Ollama, LM Studio, GPT4All — cloud is opt-in only. Your data never leaves the device."),
    ("Microsoft 365 Sovereignty","Complete governance of Outlook, Teams, SharePoint, OneDrive, Calendar via Graph API."),
    ("Zapier Automation Relay", "Natural language to Zap creation. Every trigger and action is CRTA-sealed before firing."),
    ("MCP Command Bridge",      "Acts as both MCP server and client. mDNS autodiscovery. Cryptographically attested."),
    ("Pi Network Scanner",      "Inside-LAN radar: ARP presence, inside-facing ports, subnet topology — from the workstation."),
    ("Local Machine Governance","Filesystem, processes, clipboard, scripts — all sealed before execution."),
    ("Sovereign Desktop Console","Dedicated sidebar showing every action step-by-step with raw receipt hashes."),
    ("Attestation Chain",       "NIST SP 800-53 AU-compliant SHA-256 linked chain. Legally defensible audit trail."),
    ("Platform Relay Bridge",   "Syncs inside-LAN view to Cluster Control Center. Dormant until you enable cloud relay."),
    ("Agent Qualification Receipt","CRTA-signed self-proving posture. Verifies model provenance, tool catalog, risk score."),
]


def build_table_xml(doc, data, is_module=False):
    """Build a styled table, return its _tbl XML element (appended at end then we'll move it)."""
    cols = 2
    tbl = doc.add_table(rows=len(data), cols=cols)
    tbl.style = "Table Grid"
    tbl.alignment = WD_TABLE_ALIGNMENT.LEFT

    for r_idx, row_data in enumerate(data):
        row = tbl.rows[r_idx]
        is_header = (r_idx == 0)
        for c_idx, cell_text in enumerate(row_data):
            cell = row.cells[c_idx]
            # shading
            if is_header:
                set_cell_shading(cell, HEADER_BG)
            elif r_idx % 2 == 0:
                set_cell_shading(cell, ROW_BG_ALT)

            # width: col 0 = 30%, col 1 = 70% (roughly)
            tc = cell._tc
            tcPr = tc.get_or_add_tcPr()
            tcW = OxmlElement("w:tcW")
            w_val = "1700" if (c_idx == 0 and is_module) else ("1700" if c_idx == 0 else "3900")
            tcW.set(qn("w:w"), w_val)
            tcW.set(qn("w:type"), "dxa")
            # remove existing
            for old in tcPr.findall(qn("w:tcW")):
                tcPr.remove(old)
            tcPr.append(tcW)

            # text
            p = cell.paragraphs[0]
            p.clear()
            run = p.add_run(cell_text)
            run.font.size = Pt(9)
            if is_header:
                run.font.bold = True
                run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            elif c_idx == 0:
                run.font.bold = True
                run.font.color.rgb = RGBColor(0x1E, 0x4D, 0x8C)
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after  = Pt(2)

    return tbl._tbl


def insert_table_after(anchor_p_el, tbl_el):
    """Move an already-created tbl_el to sit after anchor_p_el."""
    anchor_p_el.addnext(tbl_el)


# ─────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────

doc = Document(SRC)
paras = doc.paragraphs   # live list — indices shift as we manipulate XML, so capture elements first

# ── 1. Style 3 command paragraphs as code blocks ──────────────────────────
CODE_ANCHORS = [
    "bash scripts/offline/install-mac-hub.sh",
    "bash install-field-agent.sh --hub-url=http://",
    "HUB_URL=http://<MAC_IP>:8080 bash scripts/arc/certify-pi-node.sh",
]

for para in list(doc.paragraphs):
    for anchor in CODE_ANCHORS:
        if anchor in para.text:
            style_existing_as_code(para)
            break

# ── 2. Split pre formula block into 6 styled lines ────────────────────────
PRE_TEXT = (
    "bytes_per_month = payload_bytes × hz × 60 × 60 × 24 × 30\n"
    "mb_per_month    = bytes_per_month ÷ (1,024 × 1,024)\n"
    "total_raw_mb    = mb_per_month × device_count\n"
    "total_comp_mb   = total_raw_mb ÷ compression_ratio\n"
    "monthly_savings = (total_raw_mb − total_comp_mb) × cost_per_mb\n"
    "annual_savings  = monthly_savings × 12"
)

pre_para = None
for para in list(doc.paragraphs):
    if "bytes_per_month" in para.text and "payload_bytes" in para.text:
        pre_para = para
        break

if pre_para:
    lines = PRE_TEXT.split("\n")
    # Style the existing paragraph as line 1
    # Replace its text with line 1 only
    for run in pre_para.runs:
        run.text = ""
    # Clear runs and set first line
    pre_para._p.clear()
    first_p = make_code_p(lines[0])
    # Copy children from first_p into pre_para._p
    import copy as _copy
    for child in list(first_p):
        pre_para._p.append(_copy.deepcopy(child))

    # Insert remaining lines after pre_para (in reverse order so they end up in order)
    anchor_el = pre_para._p
    for line in reversed(lines[1:]):
        new_el = make_code_p(line)
        anchor_el.addnext(new_el)

    print(f"✓ PRE formula block: split into {len(lines)} code lines")
else:
    print("✗ PRE formula block not found")

# ── 3. LSOA tables — find both occurrences ────────────────────────────────

def find_para_elements_by_text(doc, search_text, max_results=10):
    """Return list of (paragraph_element, paragraph_object) matching search_text."""
    results = []
    for p in doc.paragraphs:
        if search_text in p.text:
            results.append(p)
            if len(results) >= max_results:
                break
    return results

def process_lsoa_section(core_inv_para, cap_heading_para, bullet_end_idx, doc):
    """
    Insert Two-Perspective table after core_inv_para.
    Insert Module table after cap_heading_para.
    Delete bullet paragraphs.
    """
    # Collect bullet elements to delete (paras between cap_heading_para and bullet_end_idx)
    # We find them by walking siblings
    bullet_els = []
    sibling = cap_heading_para._p.getnext()
    while sibling is not None:
        tag = sibling.tag.split("}")[-1] if "}" in sibling.tag else sibling.tag
        if tag != "p":
            break
        # Check if it's a bullet-style paragraph (starts with •)
        text = "".join(t.text or "" for t in sibling.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t"))
        if text.strip().startswith("•"):
            bullet_els.append(sibling)
            sibling = sibling.getnext()
        else:
            break

    # Build and insert Module table AFTER cap_heading_para
    mod_tbl_el = build_table_xml(doc, MODULE_DATA, is_module=True)
    insert_table_after(cap_heading_para._p, mod_tbl_el)

    # Build and insert Two-Perspective table AFTER core_inv_para
    tp_tbl_el = build_table_xml(doc, TWO_PERSP_DATA)
    insert_table_after(core_inv_para._p, tp_tbl_el)

    # Delete bullet paragraphs
    parent = None
    for bel in bullet_els:
        parent = bel.getparent()
        if parent is not None:
            parent.remove(bel)

    print(f"  ✓ Inserted Two-Perspective table ({len(TWO_PERSP_DATA)} rows)")
    print(f"  ✓ Inserted Module table ({len(MODULE_DATA)} rows)")
    print(f"  ✓ Removed {len(bullet_els)} bullet paragraphs")


# Find core-invention paragraphs (both occurrences)
core_inv_paras = find_para_elements_by_text(doc, "The core invention is two-perspective security")
cap_heading_paras = find_para_elements_by_text(doc, "Ten Capability Modules")

print(f"\nFound {len(core_inv_paras)} 'core invention' paragraphs")
print(f"Found {len(cap_heading_paras)} 'Ten Capability Modules' headings")

# Process each pair
for i, (ci_para, ch_para) in enumerate(zip(core_inv_paras, cap_heading_paras)):
    print(f"\nProcessing LSOA section {i+1}:")
    process_lsoa_section(ci_para, ch_para, None, doc)

# ── Save ──────────────────────────────────────────────────────────────────
doc.save(DST)
print(f"\n✓ Saved: {DST}")
