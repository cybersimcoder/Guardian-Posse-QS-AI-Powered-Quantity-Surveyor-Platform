#!/usr/bin/env python3
"""
Update the KEY FINANCIAL PROJECTIONS table in the DOCX executive summary
with a bottom-up ARR model anchored to per-market SOM data.

Per-market SOM data sourced from the DOCX expanded market analysis sections:
  DOE:         Y1 $1.8–$3.6M  | Y3 $8.0–$15.0M  | ASP $600K
  DoD:         Y1 $5.0–$12.0M | Y3 $30.0–$60.0M | ASP $2.5M–$3.5M
  Nuclear/NRC: Y1 $0.7–$3.9M  | Y3 $4.5–$14.0M  | ASP $650K
  OT/ICS:      Y1 $1.5–$4.5M  | Y3 $10.0–$25.0M | ASP $650K
  CMMC/DIB:    Y1 $1.5–$6.0M  | Y3 $7.5–$30.0M  | ASP $120K
  OEM/WL:      Y1 $0.5–$2.5M  | Y3 $5.0–$18.0M  (estimated: ICS/drone/maritime OEM)
  Data Center: Y1 $0.7–$3.5M  | Y3 $6.0–$20.0M  (DC Starter→Enterprise tiers)
  Intl/Other:  Y1 $0.5–$2.5M  | Y3 $5.0–$20.0M  (Maritime, Medical, AI Gov, Drones)

Aggregation method:
  P25 (Conservative) = sum of each market's low-end SOM Year N
  P50 (Expected)     = sum of each market's midpoint SOM Year N
  P75 (Aggressive)   = sum of each market's high-end SOM Year N

Year 5 extrapolated at 35% CAGR (P25), 40% CAGR (P50), 45% CAGR (P75) from Year 3.
"""

import docx
from docx.shared import Pt, RGBColor
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import copy

# ── Bottom-up per-market data ────────────────────────────────────────────────

MARKETS = [
    # (name, y1_low, y1_high, y3_low, y3_high)
    ("DOE (Energy / Grid)",          1.8,  3.6,   8.0,  15.0),
    ("DoD / Autonomous Systems",     5.0, 12.0,  30.0,  60.0),
    ("Nuclear / NRC",                0.7,  3.9,   4.5,  14.0),
    ("OT / ICS / Industrial",        1.5,  4.5,  10.0,  25.0),
    ("CMMC / DIB Contractors",       1.5,  6.0,   7.5,  30.0),
    ("OEM / White-Label",            0.5,  2.5,   5.0,  18.0),
    ("Data Center / Infrastructure", 0.7,  3.5,   6.0,  20.0),
    ("Intl / Maritime / Med / AI",   0.5,  2.5,   5.0,  20.0),
]

def calc_scenarios(markets, year):
    if year == 1:
        lows  = sum(m[1] for m in markets)
        mids  = sum((m[1]+m[2])/2 for m in markets)
        highs = sum(m[2] for m in markets)
    else:  # year == 3
        lows  = sum(m[3] for m in markets)
        mids  = sum((m[3]+m[4])/2 for m in markets)
        highs = sum(m[4] for m in markets)
    return lows, mids, highs

y1_p25, y1_p50, y1_p75 = calc_scenarios(MARKETS, 1)
y3_p25, y3_p50, y3_p75 = calc_scenarios(MARKETS, 3)

# Year 5: extrapolate from Year 3 at tier-specific CAGR (2 years)
y5_p25 = y3_p25 * (1.35 ** 2)
y5_p50 = y3_p50 * (1.40 ** 2)
y5_p75 = y3_p75 * (1.45 ** 2)

def fmt(v):
    """Format $XM or $X.XM cleanly."""
    if v >= 100:
        return f"${round(v):,}M"
    elif v >= 10:
        return f"${v:.0f}M"
    else:
        return f"${v:.1f}M"

print("── Bottom-up ARR Scenarios ──────────────────────────────")
print(f"Year 1  P25={fmt(y1_p25)}  P50={fmt(y1_p50)}  P75={fmt(y1_p75)}")
print(f"Year 3  P25={fmt(y3_p25)}  P50={fmt(y3_p50)}  P75={fmt(y3_p75)}")
print(f"Year 5  P25={fmt(y5_p25)}  P50={fmt(y5_p50)}  P75={fmt(y5_p75)}")
print()

# ── Load and patch the DOCX ──────────────────────────────────────────────────

DOC_IN  = "attached_assets/GP_AI_Governor_Executive_GTM_Plan_EXPANDED_2026.docx"
DOC_OUT = "attached_assets/GP_AI_Governor_Executive_GTM_Plan_EXPANDED_2026.docx"

doc = docx.Document(DOC_IN)

# ── Helper: set cell text with bold option ───────────────────────────────────

def set_cell(cell, text, bold=False, font_size=None):
    cell.text = ""
    p = cell.paragraphs[0]
    run = p.add_run(text)
    run.bold = bold
    if font_size:
        run.font.size = Pt(font_size)

# ── Update Table 0: KEY FINANCIAL PROJECTIONS ────────────────────────────────
# Existing cols: Horizon | ARR Target | Federal Mix | DC Mix | Key Milestone
# New layout:    Horizon | P25 (Conservative) | P50 (Expected) | P75 (Aggressive) | Federal Mix* | Key Milestone

table0 = doc.tables[0]

# Row 0 = header
header_cells = table0.rows[0].cells
set_cell(header_cells[0], "Horizon", bold=True)
set_cell(header_cells[1], "P25 — Conservative", bold=True)
set_cell(header_cells[2], "P50 — Expected", bold=True)
set_cell(header_cells[3], "P75 — Aggressive", bold=True)
set_cell(header_cells[4], "Key Milestone", bold=True)

# Row 1 = Year 1
r1 = table0.rows[1].cells
set_cell(r1[0], "Year 1", bold=True)
set_cell(r1[1], fmt(y1_p25))
set_cell(r1[2], fmt(y1_p50))
set_cell(r1[3], fmt(y1_p75))
set_cell(r1[4], (
    "First DoD OTA awarded; DOE lab pilot live; "
    "3–5 nuclear facility deployments; "
    "DC Starter pilots at 5–8 facilities; "
    "FedRAMP In Progress"
))

# Row 2 = Year 3
r2 = table0.rows[2].cells
set_cell(r2[0], "Year 3", bold=True)
set_cell(r2[1], fmt(y3_p25))
set_cell(r2[2], fmt(y3_p50))
set_cell(r2[3], fmt(y3_p75))
set_cell(r2[4], (
    "DoD ELA; 3+ OEM white-label partnerships (ICS/maritime/drone); "
    "DC Professional at 40+ hyperscale zones; "
    "EU AI Act deployments live; "
    "CMMC C3PAO channel at scale"
))

# Row 3 = Year 5
r3 = table0.rows[3].cells
set_cell(r3[0], "Year 5", bold=True)
set_cell(r3[1], fmt(y5_p25))
set_cell(r3[2], fmt(y5_p50))
set_cell(r3[3], fmt(y5_p75))
set_cell(r3[4], (
    "Market leadership across 8 verticals; "
    "DC Enterprise at top-10 global operators; "
    "International OEM royalty stream; "
    "IPO / strategic exit optionality"
))

print("✓  Updated Table 0 (KEY FINANCIAL PROJECTIONS)")

# ── Update Table 65: KPI ARR target ─────────────────────────────────────────
table65 = doc.tables[65]
for row in table65.rows:
    if row.cells[0].text.strip() == "Annual Recurring Revenue (ARR)":
        set_cell(row.cells[1],
                 f"{fmt(y1_p25)} – {fmt(y1_p75)} (P25–P75 scenarios; see bottom-up model)")
        print("✓  Updated Table 65 (KPI ARR target)")
        break

# ── Insert methodology note after Table 0 ───────────────────────────────────
# Find the paragraph that contains "KEY FINANCIAL PROJECTIONS" and insert after the table

methodology_lines = [
    "ARR METHODOLOGY NOTE",
    (
        "The above projections are derived bottom-up from per-market Serviceable "
        "Obtainable Market (SOM) Year 1 and Year 3 figures in Sections 4.1–4.8. "
        "Three scenarios are presented: P25 Conservative (sum of each market's low-end "
        "SOM estimate), P50 Expected (sum of midpoints), and P75 Aggressive (sum of "
        "high-end estimates). Year 5 is extrapolated at 35% / 40% / 45% CAGR respectively "
        "from the Year 3 baseline, reflecting platform-scale revenue and OEM royalty compounding."
    ),
    "Market Horizon Drivers",
    (
        "Year 1 — Federal: DOE, DoD, and Nuclear/NRC markets drive near-term ARR. These "
        "buyers have funded mandates (DoDI 5000.89, 10 CFR 73.54, DOE Order 414.1), "
        "air-gap requirements no SaaS competitor meets, and active procurement vehicles "
        "(OTA, SBIR Phase III, DISA STOOLS). CMMC/DIB and OT/ICS compliance markets "
        "add volume in Year 1 via C3PAO channel and NERC CIP urgency."
    ),
    (
        "Year 3 — OEM / Data Center: White-label partnerships with ICS, maritime, and "
        "drone OEMs convert per-deployment revenue into recurring SDK license and royalty "
        "streams. Data Center Professional and Enterprise tiers reach hyperscale operators "
        "as carbon/change-management evidence requirements mature."
    ),
    (
        "Year 5 — International / Platform Scale: EU AI Act enforcement, IMO/MARPOL "
        "digital evidence requirements, and NATO contractor mandates drive international "
        "expansion. OEM royalties and platform subscription compound with a growing "
        "installed Pi fleet under WUP-managed updates."
    ),
]

# Find table 0 paragraph position and insert after it
found_table = False
insert_after_idx = None
for i, block in enumerate(doc.element.body):
    tag = block.tag.split('}')[-1] if '}' in block.tag else block.tag
    if tag == 'tbl' and not found_table:
        # Check if this is table 0 by checking it's the first table
        found_table = True
        insert_after_idx = i

if insert_after_idx is not None:
    # Insert methodology paragraphs after table 0
    ref_element = doc.element.body[insert_after_idx]
    
    def make_paragraph(text, bold_title=False):
        p = OxmlElement('w:p')
        r_elem = OxmlElement('w:r')
        if bold_title:
            rpr = OxmlElement('w:rPr')
            b = OxmlElement('w:b')
            rpr.append(b)
            r_elem.append(rpr)
        t = OxmlElement('w:t')
        t.text = text
        t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
        r_elem.append(t)
        p.append(r_elem)
        return p

    # Insert in reverse order so they end up in correct order after the table
    for line in reversed(methodology_lines):
        is_title = line in ["ARR METHODOLOGY NOTE", "Market Horizon Drivers"]
        new_p = make_paragraph(line, bold_title=is_title)
        ref_element.addnext(new_p)
    
    print("✓  Inserted methodology note after KEY FINANCIAL PROJECTIONS table")

# ── Save ─────────────────────────────────────────────────────────────────────

doc.save(DOC_OUT)
print(f"\n✓  Saved → {DOC_OUT}")
print(f"\nFinal ARR table:")
print(f"  Year 1: {fmt(y1_p25)} / {fmt(y1_p50)} / {fmt(y1_p75)}")
print(f"  Year 3: {fmt(y3_p25)} / {fmt(y3_p50)} / {fmt(y3_p75)}")
print(f"  Year 5: {fmt(y5_p25)} / {fmt(y5_p50)} / {fmt(y5_p75)}")
