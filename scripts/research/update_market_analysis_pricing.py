from copy import copy
from pathlib import Path
import os

from openpyxl import load_workbook
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo


WORKBOOK = Path("research/Guardian_Posse_Sovereign_Software_Market_Analysis_2026.xlsx")

NAVY = "14213D"
BLUE = "1F4E78"
TEAL = "0F6B78"
GOLD = "D4A72C"
LIGHT_BLUE = "DCE6F1"
LIGHT_TEAL = "DDEBF7"
LIGHT_GOLD = "FFF2CC"
LIGHT_GREEN = "E2F0D9"
LIGHT_RED = "FCE4D6"
WHITE = "FFFFFF"
GRAY = "666666"
THIN_GRAY = Side(style="thin", color="B7C9D6")


def copy_row_style(ws, source_row: int, target_row: int, max_col: int) -> None:
    ws.row_dimensions[target_row].height = ws.row_dimensions[source_row].height
    for col in range(1, max_col + 1):
        source = ws.cell(source_row, col)
        target = ws.cell(target_row, col)
        if source.has_style:
            target._style = copy(source._style)
        if source.number_format:
            target.number_format = source.number_format
        if source.alignment:
            target.alignment = copy(source.alignment)


def set_row(ws, row: int, values: list) -> None:
    for col, value in enumerate(values, start=1):
        ws.cell(row, col, value)


def update_table_ref(ws, table_name: str, ref: str) -> None:
    ws.tables[table_name].ref = ref


def section_title(ws, row: int, text: str, end_col: int = 5) -> None:
    ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=end_col)
    cell = ws.cell(row, 2, text)
    cell.font = Font(name="Aptos Display", size=14, bold=True, color=WHITE)
    cell.fill = PatternFill("solid", fgColor=TEAL)
    cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[row].height = 24
    for col in range(2, end_col + 1):
        ws.cell(row, col).fill = PatternFill("solid", fgColor=TEAL)


def header_row(ws, row: int, labels: list[str]) -> None:
    for offset, label in enumerate(labels, start=2):
        cell = ws.cell(row, offset, label)
        cell.font = Font(bold=True, color=WHITE)
        cell.fill = PatternFill("solid", fgColor=BLUE)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = Border(bottom=THIN_GRAY)
    ws.row_dimensions[row].height = 34


def style_body(ws, min_row: int, max_row: int, min_col: int = 2, max_col: int = 5) -> None:
    for row in range(min_row, max_row + 1):
        for col in range(min_col, max_col + 1):
            cell = ws.cell(row, col)
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.border = Border(bottom=THIN_GRAY)


def build_savings_sheet(wb) -> None:
    name = "Savings Share Guidance"
    if name in wb.sheetnames:
        del wb[name]
    ws = wb.create_sheet(name, wb.sheetnames.index("Calculator Value Scenarios") + 1)
    ws.sheet_view.showGridLines = False
    ws.freeze_panes = "B4"
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 39
    ws.column_dimensions["C"].width = 22
    ws.column_dimensions["D"].width = 24
    ws.column_dimensions["E"].width = 70

    ws.merge_cells("B1:E1")
    ws["B1"] = "VALUE-BASED & SHARED-SAVINGS PRICING GUIDANCE"
    ws["B1"].font = Font(name="Aptos Display", size=18, bold=True, color=WHITE)
    ws["B1"].fill = PatternFill("solid", fgColor=NAVY)
    ws["B1"].alignment = Alignment(horizontal="center", vertical="center")
    for col in range(2, 6):
        ws.cell(1, col).fill = PatternFill("solid", fgColor=NAVY)
    ws.row_dimensions[1].height = 32
    ws.merge_cells("B2:E2")
    ws["B2"] = (
        "Strategy model—not a universal industry tariff. Use only with a contractually approved baseline, "
        "counterfactual, attribution method, exclusions, verification period, finance acceptance and fee cap."
    )
    ws["B2"].font = Font(italic=True, color=GRAY)
    ws["B2"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[2].height = 36

    section_title(ws, 4, "Recommended commercial parameters")
    header_row(ws, 5, ["Parameter", "Recommended default", "Permitted range / formula", "Commercial rationale"])
    parameters = [
        ["Verified net realized savings", 20_000_000, "Customer-approved input", "Use realized, incremental, attributable savings net of implementation and measurement costs. Keep forecast avoidance separate."],
        ["Annual fixed license", 750_000, "Selected package/tier", "Access, support and deployment rights remain payable even when no outcome component is used."],
        ["Conservative outcome share", 0.025, "2.5%", "Useful public-sector/fixed-fee posture when Guardian Posse bears limited performance risk."],
        ["Recommended standard outcome share", 0.05, "5.0%", "Most defensible default for independently verified net savings. It is a negotiation recommendation, not a published universal standard."],
        ["Risk-bearing outcome share", 0.075, "7.5%", "Use only when substantial fees are at risk and Guardian Posse materially controls implementation and measurement."],
        ["Outcome-share ceiling", 0.10, "10.0%", "Upper negotiation ceiling for ordinary software-enabled savings; do not automatically apply it to very large outcomes."],
        ["Annual-license credit", 0.50, "50% of annual license", "Credit half the fixed license against the outcome component to reduce perceived double charging."],
        ["Minimum savings threshold", 500_000, "Contract-specific hurdle", "No outcome fee below the agreed materiality threshold or before customer finance acceptance."],
    ]
    for row, values in enumerate(parameters, start=6):
        set_row(ws, row, [None, *values])
    for row in range(6, 14):
        ws.cell(row, 3).fill = PatternFill("solid", fgColor=LIGHT_GOLD)
    for row in [6, 7, 13]:
        ws.cell(row, 3).number_format = '$#,##0'
    for row in [8, 9, 10, 11, 12]:
        ws.cell(row, 3).number_format = "0.0%"
    style_body(ws, 6, 13)

    section_title(ws, 15, "$20M calculator savings example")
    header_row(ws, 16, ["Scenario", "Formula", "Outcome component", "Interpretation"])
    examples = [
        ["Conservative", "=$C$6*$C$8", "=$C$6*$C$8", "2.5% of verified net savings; suitable when the fixed license is the principal compensation."],
        ["Recommended standard", "=$C$6*$C$9", "=$C$6*$C$9", "5% default: $1M outcome component on $20M verified net savings."],
        ["Risk-bearing", "=$C$6*$C$10", "=$C$6*$C$10", "7.5% only when meaningful payment is contingent and Guardian Posse materially shares delivery risk."],
        ["Negotiation ceiling", "=$C$6*$C$11", "=$C$6*$C$11", "10% is an upper ceiling, not the recommended default for large savings."],
    ]
    for row, values in enumerate(examples, start=17):
        set_row(ws, row, [None, *values])
        ws.cell(row, 3).number_format = '$#,##0'
        ws.cell(row, 4).number_format = '$#,##0'
    style_body(ws, 17, 20)

    section_title(ws, 22, "Declining marginal share for larger savings")
    header_row(ws, 23, ["Savings band", "Marginal share", "Amount on current input", "Why this is more acceptable"])
    bands = [
        ["First $5M", 0.075, "=MIN($C$6,5000000)*C24", "Rewards measurable initial value while avoiding a flat high percentage across very large outcomes."],
        ["Next $15M", 0.05, "=MAX(MIN($C$6-5000000,15000000),0)*C25", "Applies the recommended 5% rate to the next savings band."],
        ["Above $20M", 0.025, "=MAX($C$6-20000000,0)*C26", "Reduces the marginal rate as savings scale into larger program/portfolio amounts."],
    ]
    for row, values in enumerate(bands, start=24):
        set_row(ws, row, [None, *values])
        ws.cell(row, 3).number_format = "0.0%"
        ws.cell(row, 4).number_format = '$#,##0'
    style_body(ws, 24, 26)
    summaries = [
        ["Tiered outcome component", None, "=SUM(D24:D26)", "At $20M: $1.125M, an effective 5.625% before the fixed-license credit."],
        ["Less annual-license credit", None, "=MIN(D27,$C$7*$C$12)", "Credits 50% of the annual license against the outcome component."],
        ["Net outcome component", None, "=MAX(D27-D28,0)", "Add this amount to the annual fixed license only after verification and acceptance."],
        ["Hybrid total compensation", None, "=$C$7+D29", "Illustrative total before implementation/services; always subject to the negotiated absolute cap."],
        ["Effective total rate", None, "=D30/$C$6", "Total fixed license plus net outcome component as a percentage of verified net savings."],
    ]
    for row, values in enumerate(summaries, start=27):
        set_row(ws, row, [None, *values])
        ws.cell(row, 2).font = Font(bold=True)
        ws.cell(row, 4).fill = PatternFill("solid", fgColor=LIGHT_GREEN)
        ws.cell(row, 4).number_format = "0.00%" if row == 31 else '$#,##0'
    style_body(ws, 27, 31)

    section_title(ws, 33, "DataCenter Package value scenario")
    header_row(ws, 34, ["Input / output", "Value", "Formula / status", "Guardrail"])
    datacenter = [
        ["Illustrative verified annual savings", 100_000_000, "Negotiable input", "Could include independently accepted energy, cooling, capacity-deferral and avoided-capex savings; do not combine incompatible categories."],
        ["Program annual license", 1_250_000, "Provisional strategic price", "Dedicated DataCenter package boundary and live integrations remain to be accepted."],
        ["Tiered outcome component", "=MIN(C35,5000000)*7.5%+MAX(MIN(C35-5000000,15000000),0)*5%+MAX(C35-20000000,0)*2.5%", "Declining marginal schedule", "At $100M the outcome component is $3.125M before the fixed-license credit."],
        ["License credit", "=MIN(C37,C36*$C$12)", "50% of annual license", "Reduces overlap between access pricing and success compensation."],
        ["Hybrid total compensation", "=C36+MAX(C37-C38,0)", "License + net outcome component", "At $100M: $3.75M, or 3.75% of verified savings, before separately scoped implementation."],
        ["Effective total rate", "=C39/C35", "Calculated", "Large outcomes produce a lower effective rate under the declining schedule."],
    ]
    for row, values in enumerate(datacenter, start=35):
        set_row(ws, row, [None, *values])
        ws.cell(row, 3).fill = PatternFill("solid", fgColor=LIGHT_GOLD if row in (35, 36) else LIGHT_GREEN)
        ws.cell(row, 3).number_format = "0.00%" if row == 40 else '$#,##0'
    style_body(ws, 35, 40)

    section_title(ws, 42, "Required savings-definition and procurement controls")
    controls = [
        "1. Baseline: approved scope, estimate class, period, inflation treatment and data sources.",
        "2. Counterfactual: documented expected cost without the accepted recommendation.",
        "3. Eligible savings: realized cash savings separated from forecast cost avoidance, risk reduction and revenue effects.",
        "4. Attribution: remove savings caused by scope deletion, unrelated contractor actions, market movement or customer decisions.",
        "5. Verification: customer finance or an independent verifier signs the calculation and acceptance date.",
        "6. Payment: apply a materiality hurdle, declining marginal rates, fixed-license credit, verification period and absolute dollar cap.",
        "7. Federal work: structure any share through the applicable solicitation/contract and contracting officer. FAR Part 48 VE shares are analogues, not default software fees.",
        "8. FAR contingent-fee clauses concern compensation for securing a Government contract; they do not create blanket approval for performance-based software fees. Obtain procurement/legal review.",
    ]
    for row, text in enumerate(controls, start=43):
        ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=5)
        ws.cell(row, 2, text)
        ws.cell(row, 2).alignment = Alignment(wrap_text=True, vertical="top")
        ws.cell(row, 2).border = Border(bottom=THIN_GRAY)
        ws.row_dimensions[row].height = 28

    section_title(ws, 52, "Key sources")
    sources = [
        ["Sunbird DCIM public pricing", "Current page", "https://www.sunbirddcim.com/pricing", "$66/node/year monitoring; $234/cabinet/year operations; $333/cabinet/year suite. Commodity DCIM floor, not package equivalence."],
        ["FAR Part 48 — Value Engineering", "Current regulation", "https://www.acquisition.gov/far/part-48", "Specified VE arrangements may share accepted savings; rates and eligibility depend on contract type and clause."],
        ["FAR 48.104-2", "Current regulation", "https://www.ecfr.gov/current/title-48/chapter-1/subchapter-G/part-48/subpart-48.1/section-48.104-2", "Published Government/contractor sharing tables are regulatory analogues, not ordinary software benchmarks."],
        ["FAR 52.203-5", "Current regulation", "https://www.acquisition.gov/far/52.203-5", "Contingent-fee covenant defines prohibited fees tied to securing Government contracts, subject to stated exceptions."],
    ]
    header_row(ws, 53, ["Source", "Date/type", "URL", "Use and limitation"])
    for row, values in enumerate(sources, start=54):
        set_row(ws, row, [None, *values])
        ws.cell(row, 4).hyperlink = ws.cell(row, 4).value
        ws.cell(row, 4).style = "Hyperlink"
    style_body(ws, 54, 57)
    ws.auto_filter.ref = "B53:E57"
    ws.print_title_rows = "1:5"
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_setup.orientation = "landscape"
    ws.page_margins.left = 0.25
    ws.page_margins.right = 0.25
    ws.page_margins.top = 0.5
    ws.page_margins.bottom = 0.5
    ws.conditional_formatting.add(
        "D17:D20",
        ColorScaleRule(start_type="min", start_color="E2F0D9", end_type="max", end_color="F8CBAD"),
    )


def update_workbook() -> None:
    wb = load_workbook(WORKBOOK)

    pricing = wb["GP Package Pricing"]
    pricing_row = pricing.max_row + 1
    copy_row_style(pricing, pricing.max_row, pricing_row, 14)
    set_row(
        pricing,
        pricing_row,
        [
            "DataCenter Package",
            "Governed data-center power, cooling, capacity and project-decision calculators with evidence handoff",
            "Commercial package concept; calculator modules exist, but dedicated installer, live telemetry integrations and package acceptance remain pending",
            "Data-center owners/operators, hyperscale/colo programs, utilities, EPCs and federal facilities",
            "$300,000",
            "$1,250,000",
            "$4,000,000",
            "1 facility ≤250 cabinets / up to 5 facilities or 1,500 cabinets / enterprise portfolio or OEM",
            "Annual facility/portfolio license; integration and independently verified outcome fee separate",
            300_000,
            1_250_000,
            4_000_000,
            "Public DCIM list pricing is a commodity floor: Sunbird publishes $66/node/year, $234/cabinet/year and $333/cabinet/year for its suite. GP pricing assumes governed calculators, sovereign delivery and evidence—not proven DCIM feature parity. Use 5% verified net savings as the standard outcome-share starting point with declining marginal rates for large outcomes.",
            "Low",
        ],
    )
    for col in range(1, 15):
        pricing.cell(pricing_row, col).alignment = Alignment(vertical="top", wrap_text=True)
    update_table_ref(pricing, "PackagePricing", f"A1:N{pricing_row}")

    market = wb["Package-to-Market Map"]
    market_row = market.max_row + 1
    copy_row_style(market, market.max_row, market_row, 8)
    set_row(
        market,
        market_row,
        [
            "DataCenter Package",
            "DCIM-adjacent engineering analytics; energy/cooling optimization; capacity planning; capital project controls",
            "Sunbird Power IQ, dcTrack and DCIM Suite; Schneider Electric and Nlyte quote-based categories",
            "Governed calculator decisions, sovereign deployment option and portable evidence handoff",
            "Full DCIM/BMS replacement, live device coverage, certified energy savings or causal savings before field acceptance",
            "Facility/portfolio annual license above per-cabinet DCIM floor; optional audited 5% net-savings share with declining marginal rates",
            "Data-center owners/operators; utilities; federal facilities; EPCs; hyperscale and colocation programs",
            "Paid facility baseline → accepted measurement plan → program license → independently verified outcome component",
        ],
    )
    for col in range(1, 9):
        market.cell(market_row, col).alignment = Alignment(vertical="top", wrap_text=True)
    update_table_ref(market, "PackageMarketMap", f"A1:H{market_row}")

    evidence = wb["Public Price Evidence"]
    public_rows = [
        [
            "Sunbird Software",
            "Power IQ DCIM Monitoring",
            "Current public pricing page",
            "$5.50/node/month; $66/node/year",
            "Monitoring node",
            "Published subscription list price",
            "Tier 1",
            "Software floor; implementation, telemetry hardware and GP governed-calculator scope are not equivalent",
            "https://www.sunbirddcim.com/pricing",
        ],
        [
            "Sunbird Software",
            "dcTrack DCIM Operations",
            "Current public pricing page",
            "$19.50/cabinet/month; $234/cabinet/year",
            "Cabinet",
            "Published subscription list price",
            "Tier 1",
            "Unlimited users/sites on published terms; not evidence of total deployment cost or GP package equivalence",
            "https://www.sunbirddcim.com/pricing",
        ],
        [
            "Sunbird Software",
            "DCIM Suite Bundle",
            "Current public pricing page",
            "$27.50/cabinet/month; $333/cabinet/year",
            "Cabinet",
            "Published subscription list price",
            "Tier 1",
            "Useful scalable DCIM software floor; excludes Guardian Posse sovereign delivery, governed calculations, project controls and verified savings",
            "https://www.sunbirddcim.com/pricing",
        ],
    ]
    for values in public_rows:
        row = evidence.max_row + 1
        copy_row_style(evidence, 11, row, 9)
        set_row(evidence, row, values)
        evidence.cell(row, 9).hyperlink = values[8]
        evidence.cell(row, 9).style = "Hyperlink"
        for col in range(1, 10):
            evidence.cell(row, col).alignment = Alignment(vertical="top", wrap_text=True)
    update_table_ref(evidence, "PublicPriceEvidence", f"A1:I{evidence.max_row}")

    executive = wb["Executive Summary"]
    executive["D5"] = 17
    executive["F5"] = 8
    executive["B18"] = (
        "DataCenter Package provisional strategic asks are $300k / $1.25M / $4M annually. "
        "Public Sunbird DCIM prices establish a per-node/per-cabinet software floor, not feature or outcome equivalence. "
        "Use 5% of independently verified net savings as the standard outcome-share starting point, with declining marginal rates for larger outcomes."
    )
    executive["B18"].alignment = Alignment(wrap_text=True, vertical="top")
    executive.row_dimensions[18].height = 58

    scenarios = wb["Calculator Value Scenarios"]
    scenarios["B14"] = "Recommended standard outcome component"
    scenarios["E14"] = (
        "Recommended starting point: 5% of independently verified net realized savings. "
        "For large outcomes use declining marginal rates and credit 50% of the annual license against the outcome component."
    )
    scenarios["B15"] = "Risk-bearing / ceiling outcome component"
    scenarios["C15"] = 0.075
    scenarios["D15"] = "=C4*C15"
    scenarios["E15"] = (
        "7.5% when meaningful compensation is at risk; 10% remains an upper negotiation ceiling, "
        "not the default for very large outcomes."
    )
    scenarios["D13"] = "=C4*C13"
    scenarios["D14"] = "=C4*C14"
    scenarios["D16"] = "=C4*C16"
    scenarios["D17"] = "=C4*C17"
    scenarios["D18"] = "=C4*C18"

    methodology = wb["Sources & Methodology"]
    source_rows = [
        [
            methodology.max_row + 1,
            "Sunbird Software",
            "https://www.sunbirddcim.com/pricing",
            "Tier 1",
            "DataCenter Package — public DCIM node/cabinet subscription floors",
            "Official current pricing page. Published list price does not establish total deployment cost, feature parity or independently verified savings.",
        ],
        [
            methodology.max_row + 2,
            "Federal Acquisition Regulation Part 48",
            "https://www.acquisition.gov/far/part-48",
            "Tier 1",
            "Savings-share analogues and contractual value engineering",
            "Official regulation. VE sharing applies only through applicable contract structures; it is not a default enterprise-software pricing standard.",
        ],
        [
            methodology.max_row + 3,
            "Federal Acquisition Regulation 52.203-5",
            "https://www.acquisition.gov/far/52.203-5",
            "Tier 1",
            "Federal contingent-fee definition and caution",
            "Official clause concerning fees contingent on securing a Government contract. Performance pricing still requires contracting and legal review.",
        ],
    ]
    for row_values in source_rows:
        row = methodology.max_row + 1
        copy_row_style(methodology, methodology.max_row, row, 6)
        set_row(methodology, row, row_values)
        methodology.cell(row, 3).hyperlink = row_values[2]
        methodology.cell(row, 3).style = "Hyperlink"
        for col in range(1, 7):
            methodology.cell(row, col).alignment = Alignment(vertical="top", wrap_text=True)

    build_savings_sheet(wb)

    pricing.auto_filter.ref = f"A1:N{pricing.max_row}"
    market.auto_filter.ref = f"A1:H{market.max_row}"
    evidence.auto_filter.ref = f"A1:I{evidence.max_row}"
    for ws in [pricing, market, evidence]:
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.page_setup.orientation = "landscape"

    wb.calculation.fullCalcOnLoad = True
    wb.calculation.forceFullCalc = True
    wb.calculation.calcMode = "auto"

    temporary = WORKBOOK.with_suffix(".updated.xlsx")
    wb.save(temporary)
    os.replace(temporary, WORKBOOK)


if __name__ == "__main__":
    update_workbook()