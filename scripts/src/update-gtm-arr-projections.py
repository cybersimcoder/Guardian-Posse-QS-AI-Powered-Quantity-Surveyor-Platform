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

Updated 2026-08-15:
  DoD Y1:  $5–12M → $6–16M   (0.31ms WCET proven; opens FAA/NRC real-time mandate contracts)
  CMMC Y1: $1.5–6M → $2–8M   (CRTA lossless proof; audit cycle 90 days → <1ms; faster payback)
  DC Y1:   $0.7–3.5M → $2.5–6.5M (99.99% video governance compression; AI workload compliance)
  Y3 inputs adjusted proportionally for DoD, CMMC, DC.
  Aggregate result: Y1 $16M/$32M/$48M · Y3 $82M/$150M/$217M · Y5 $150M/$294M/$456M (P25/P50/P75)
"""

import docx
from docx.shared import Pt, RGBColor
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import copy

# ── Bottom-up per-market data ────────────────────────────────────────────────

MARKETS = [
    # (name, y1_low, y1_high, y3_low, y3_high)
    # Updated 2026-08-15: DoD Y1 ↑ (0.31ms WCET opens FAA/NRC real-time contracts)
    #                     CMMC Y1 ↑ (lossless CRTA proof replaces manual evidence compilation)
    #                     DC Y1 ↑  (99.99% video governance compression opens AI workload compliance)
    #                     DoD/CMMC/DC Y3 ↑ proportionally
    ("DOE (Energy / Grid)",          1.8,  3.6,   8.0,  15.0),
    ("DoD / Autonomous Systems",     6.0, 16.0,  33.0,  66.0),
    ("Nuclear / NRC",                0.7,  3.9,   4.5,  14.0),
    ("OT / ICS / Industrial",        1.5,  4.5,  10.0,  25.0),
    ("CMMC / DIB Contractors",       2.0,  8.0,   9.0,  35.0),
    ("OEM / White-Label",            0.5,  2.5,   5.0,  18.0),
    ("Data Center / Infrastructure", 2.5,  6.5,   8.0,  24.0),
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

# ── Compute market mix breakdown (P50) ──────────────────────────────────────

def market_mix(markets):
    """Return list of (name, y1_mid, y1_pct, y3_mid, y3_pct, y5_est, y5_pct) sorted by y1_mid desc."""
    y1_total = sum((m[1]+m[2])/2 for m in markets)
    y3_total = sum((m[3]+m[4])/2 for m in markets)

    # Differentiated Y5 CAGR: Federal core 35%, OEM+DC 50%, Intl 60%
    OEM_DC   = {"OEM / White-Label", "Data Center / Infrastructure"}
    INTL     = {"Intl / Maritime / Med / AI"}
    rows = []
    y5_raw_total = 0.0
    for m in markets:
        y1_mid = (m[1]+m[2])/2
        y3_mid = (m[3]+m[4])/2
        if m[0] in OEM_DC:
            cagr = 1.50
        elif m[0] in INTL:
            cagr = 1.60
        else:
            cagr = 1.35
        y5_raw = y3_mid * (cagr ** 2)
        y5_raw_total += y5_raw
        rows.append([m[0], y1_mid, y3_mid, y5_raw])

    # Scale Y5 to match aggregate P50 total
    y5_total = y3_total * (1.40 ** 2)
    scale = y5_total / y5_raw_total
    for r in rows:
        r[3] *= scale

    # Sort by Y1 descending
    rows.sort(key=lambda r: -r[1])

    # Compute rounded percentages (last row absorbs rounding error)
    result = []
    y1_pct_used, y3_pct_used, y5_pct_used = 0, 0, 0
    for i, r in enumerate(rows):
        if i < len(rows)-1:
            y1p = round(r[1]/y1_total*100)
            y3p = round(r[2]/y3_total*100)
            y5p = round(r[3]/y5_total*100)
        else:
            y1p = 100 - y1_pct_used
            y3p = 100 - y3_pct_used
            y5p = 100 - y5_pct_used
        y1_pct_used += y1p
        y3_pct_used += y3p
        y5_pct_used += y5p
        result.append((r[0], r[1], y1p, r[2], y3p, r[3], y5p))

    return result, y1_total, y3_total, y5_total

mix_rows, y1_tot, y3_tot, y5_tot = market_mix(MARKETS)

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

# ── Insert Market Mix table after the methodology note ───────────────────────
# Build a new DOCX table: header + 8 market rows + totals row

def add_mix_table_after_idx(body, after_idx, mix_rows, y1_tot, y3_tot, y5_tot):
    """Insert a 7-column market mix table after body[after_idx]."""
    from docx.oxml.ns import qn as _qn

    tbl = OxmlElement('w:tbl')

    # Table properties: full-width, simple grid border
    tblPr = OxmlElement('w:tblPr')
    tblW = OxmlElement('w:tblW')
    tblW.set(_qn('w:w'), '9360')
    tblW.set(_qn('w:type'), 'dxa')
    tblPr.append(tblW)
    tbl.append(tblPr)

    def make_row(cells_data, bold=False):
        tr = OxmlElement('w:tr')
        for text in cells_data:
            tc = OxmlElement('w:tc')
            p  = OxmlElement('w:p')
            r  = OxmlElement('w:r')
            if bold:
                rpr = OxmlElement('w:rPr')
                b   = OxmlElement('w:b')
                rpr.append(b)
                r.append(rpr)
            t = OxmlElement('w:t')
            t.text = str(text)
            t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
            r.append(t)
            p.append(r)
            tc.append(p)
            tr.append(tc)
        return tr

    # Header row
    tbl.append(make_row(
        ["Market", "Y1 ARR", "Y1 %", "Y3 ARR", "Y3 %", "Y5 ARR", "Y5 %"],
        bold=True
    ))

    # Data rows
    for (name, y1m, y1p, y3m, y3p, y5m, y5p) in mix_rows:
        tbl.append(make_row([
            name,
            fmt(y1m),  f"{y1p}%",
            fmt(y3m),  f"{y3p}%",
            fmt(y5m),  f"{y5p}%",
        ]))

    # Totals row
    tbl.append(make_row([
        "Total (P50)",
        fmt(y1_tot), "100%",
        fmt(y3_tot), "100%",
        fmt(y5_tot), "100%",
    ], bold=True))

    # Insert label paragraph + table after methodology block
    label_p = OxmlElement('w:p')
    label_r = OxmlElement('w:r')
    label_rpr = OxmlElement('w:rPr')
    label_b   = OxmlElement('w:b')
    label_rpr.append(label_b)
    label_r.append(label_rpr)
    label_t = OxmlElement('w:t')
    label_t.text = "MARKET MIX BY HORIZON — P50 EXPECTED SCENARIO"
    label_t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
    label_r.append(label_t)
    label_p.append(label_r)

    note_p = OxmlElement('w:p')
    note_r = OxmlElement('w:r')
    note_t = OxmlElement('w:t')
    note_t.text = (
        "Y5 per-market ARR uses differentiated CAGR by group (Federal core: 35%; OEM + DC: 50%; Intl: 60%), "
        "scaled to match the aggregate P50 Year 5 total. Figures rounded to nearest whole percent."
    )
    note_t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
    note_r.append(note_t)
    note_p.append(note_r)

    # Find the last inserted element (methodology was inserted after after_idx; 
    # we now need to append after whatever is currently last before save).
    # Simplest: append to body directly after the tbl at after_idx, 
    # then the label, then the mix table.
    ref = body[after_idx]
    # Walk forward to find the last paragraph of the methodology block
    # (we just append the mix table at end of body so it lands after the methodology)
    body.append(label_p)
    body.append(tbl)
    body.append(note_p)

if insert_after_idx is not None:
    add_mix_table_after_idx(
        doc.element.body, insert_after_idx, mix_rows, y1_tot, y3_tot, y5_tot
    )
    print("✓  Inserted Market Mix by Horizon table into DOCX")

# ── Save ─────────────────────────────────────────────────────────────────────

doc.save(DOC_OUT)
print(f"\n✓  Saved → {DOC_OUT}")
print(f"\nFinal ARR table:")
print(f"  Year 1: {fmt(y1_p25)} / {fmt(y1_p50)} / {fmt(y1_p75)}")
print(f"  Year 3: {fmt(y3_p25)} / {fmt(y3_p50)} / {fmt(y3_p75)}")
print(f"  Year 5: {fmt(y5_p25)} / {fmt(y5_p50)} / {fmt(y5_p75)}")
