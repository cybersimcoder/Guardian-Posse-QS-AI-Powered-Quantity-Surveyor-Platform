from copy import copy
from pathlib import Path
import os

from openpyxl import load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side


WORKBOOK = Path("research/Guardian_Posse_Sovereign_Software_Market_Analysis_2026.xlsx")

NAVY = "14213D"
BLUE = "1F4E78"
TEAL = "0F6B78"
GOLD = "D4A72C"
GREEN = "38761D"
PURPLE = "674EA7"
WHITE = "FFFFFF"
GRAY = "666666"
LIGHT_BLUE = "DCE6F1"
LIGHT_GREEN = "E2F0D9"
LIGHT_GOLD = "FFF2CC"
LIGHT_PURPLE = "E4DFEC"
LIGHT_RED = "FCE4D6"
THIN_GRAY = Side(style="thin", color="B7C9D6")
MEDIUM_NAVY = Side(style="medium", color=NAVY)


def fill_merged(ws, row: int, start_col: int, end_col: int, color: str) -> None:
    for col in range(start_col, end_col + 1):
        ws.cell(row, col).fill = PatternFill("solid", fgColor=color)


def title_bar(ws, row: int, text: str, start_col: int = 2, end_col: int = 8) -> None:
    ws.merge_cells(start_row=row, start_column=start_col, end_row=row, end_column=end_col)
    cell = ws.cell(row, start_col, text)
    cell.font = Font(name="Aptos Display", size=14, bold=True, color=WHITE)
    cell.alignment = Alignment(vertical="center")
    fill_merged(ws, row, start_col, end_col, TEAL)
    ws.row_dimensions[row].height = 25


def header(ws, row: int, labels: list[str], start_col: int = 2) -> None:
    for index, label in enumerate(labels, start=start_col):
        cell = ws.cell(row, index, label)
        cell.font = Font(bold=True, color=WHITE)
        cell.fill = PatternFill("solid", fgColor=BLUE)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = Border(bottom=MEDIUM_NAVY)
    ws.row_dimensions[row].height = 38


def body_style(ws, start_row: int, end_row: int, start_col: int = 2, end_col: int = 8) -> None:
    for row in range(start_row, end_row + 1):
        for col in range(start_col, end_col + 1):
            cell = ws.cell(row, col)
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.border = Border(bottom=THIN_GRAY)


def status_cell(cell, status: str) -> None:
    colors = {
        "BUILT": (GREEN, LIGHT_GREEN),
        "MEASURED": (BLUE, LIGHT_BLUE),
        "PROPOSED": (PURPLE, LIGHT_PURPLE),
        "CONDITIONAL": (GOLD, LIGHT_GOLD),
    }
    font_color, fill_color = colors[status]
    cell.value = status
    cell.font = Font(bold=True, color=font_color)
    cell.fill = PatternFill("solid", fgColor=fill_color)
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def literal_text(cell, value: str) -> None:
    """Store leading-equals explanatory text as text, never as an Excel formula."""
    cell.value = value
    cell.data_type = "s"


def normalize_table_filters(wb) -> None:
    """Keep each table's embedded AutoFilter identical to its table range."""
    for ws in wb.worksheets:
        if ws.tables:
            ws.auto_filter.ref = None
        for table in ws.tables.values():
            if table.autoFilter is not None:
                table.autoFilter.ref = table.ref


def validate_excel_compatibility(path: Path) -> None:
    """Fail the build on the Excel repair conditions encountered in this workbook."""
    wb = load_workbook(path, data_only=False)
    for ws in wb.worksheets:
        for table in ws.tables.values():
            if table.autoFilter is None or table.autoFilter.ref != table.ref:
                raise ValueError(
                    f"{ws.title}/{table.displayName}: table range {table.ref} "
                    f"does not match AutoFilter range {table.autoFilter.ref if table.autoFilter else 'missing'}"
                )
    pricing_model = wb["Pricing Model"]
    for row in range(5, 14):
        cell = pricing_model.cell(row, 4)
        if cell.data_type != "s":
            raise ValueError(f"Pricing Model!{cell.coordinate} must be explanatory text, not a formula")


def build_justification_sheet(wb) -> None:
    name = "Commercial Justification"
    if name in wb.sheetnames:
        del wb[name]
    ws = wb.create_sheet(name, wb.sheetnames.index("GP Package Pricing") + 1)
    ws.sheet_view.showGridLines = False
    ws.freeze_panes = "B12"
    widths = {
        "A": 3,
        "B": 27,
        "C": 21,
        "D": 30,
        "E": 34,
        "F": 34,
        "G": 34,
        "H": 42,
    }
    for col, width in widths.items():
        ws.column_dimensions[col].width = width

    ws.merge_cells("B1:H1")
    ws["B1"] = "GUARDIAN POSSE, LLC · SOVEREIGN SOFTWARE COMMERCIAL JUSTIFICATION"
    ws["B1"].font = Font(name="Aptos Display", size=17, bold=True, color=WHITE)
    ws["B1"].fill = PatternFill("solid", fgColor=NAVY)
    ws["B1"].alignment = Alignment(horizontal="center", vertical="center")
    fill_merged(ws, 1, 2, 8, NAVY)
    ws.row_dimensions[1].height = 31

    ws.merge_cells("B2:H2")
    ws["B2"] = "Technical Specification & Disclosure of Pricing Rationale"
    ws["B2"].font = Font(name="Aptos Display", size=15, italic=True, color=NAVY)
    ws["B2"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 25

    metadata = [
        ("Document No.", "GP-COMM-PRICE-001"),
        ("Revision", "2.0"),
        ("Issued", "September 5, 2026"),
        ("Status", "Decision Support · Strict-Honesty"),
    ]
    for offset, (label, value) in enumerate(metadata):
        col = 2 + offset * 2
        ws.cell(4, col, label)
        ws.cell(4, col).font = Font(size=9, bold=True, color=GRAY)
        ws.cell(5, col, value)
        ws.cell(5, col).font = Font(bold=True, color=NAVY)
        ws.cell(5, col).alignment = Alignment(wrap_text=True, vertical="top")
        if col + 1 <= 8:
            ws.merge_cells(start_row=5, start_column=col, end_row=5, end_column=col + 1)
    ws.row_dimensions[5].height = 35

    ws.merge_cells("B7:H7")
    ws["B7"] = (
        "RECITAL. The purpose of this instrument is to explain why the stated prices may be commercially "
        "reasonable when the contracted package governs high-consequence decisions, sovereign deployment, "
        "verification, support and defined usage rights. It is binding only as a statement of the pricing method "
        "and current package evidence—not as a guarantee of field savings, customer adoption or future performance."
    )
    ws["B7"].alignment = Alignment(wrap_text=True, vertical="top")
    ws["B7"].font = Font(name="Georgia", size=11, color=NAVY)
    ws["B7"].fill = PatternFill("solid", fgColor=LIGHT_BLUE)
    ws["B7"].border = Border(left=MEDIUM_NAVY, right=MEDIUM_NAVY, top=MEDIUM_NAVY, bottom=MEDIUM_NAVY)
    ws.row_dimensions[7].height = 79

    ws.merge_cells("B9:H9")
    ws["B9"] = (
        "DECISIVE VALUE LINE — Guardian Posse is not pricing isolated arithmetic. It is pricing governed "
        "decision infrastructure: bounded tools, deployment rights, evidence, verification, integration, "
        "support and—only when separately accepted—measured economic outcomes."
    )
    ws["B9"].font = Font(name="Aptos Display", size=12, bold=True, color=WHITE)
    ws["B9"].fill = PatternFill("solid", fgColor=TEAL)
    fill_merged(ws, 9, 2, 8, TEAL)
    ws["B9"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[9].height = 53

    title_bar(ws, 11, "§1 · The chargeable units are distinct—there is no single undifferentiated software fee")
    header(ws, 12, ["Charge", "Customer receives", "Why separately chargeable", "Acceptance basis", "Not included / no implied claim", "Typical basis", "Status"])
    charges = [
        [
            "Annual license",
            "Contracted access, updates, support and defined project/site/portfolio/OEM rights",
            "The customer obtains continuing capability and availability whether or not a particular savings event occurs",
            "Package identity, term, users/sites/projects, version, support and deployment rights stated in the order form",
            "No guaranteed savings, implementation labor or certification unless expressly stated",
            "Entry / Program / Enterprise annual tier",
            "BUILT",
        ],
        [
            "Implementation & integration",
            "Configuration, data preparation, policy mapping, interfaces, deployment and acceptance work",
            "Effort and delivery risk vary by environment and are not created by the license alone",
            "Statement of work, milestones, target systems, customer dependencies and acceptance tests",
            "No assumption that public list prices include customer-specific implementation",
            "Normally 20–35% of first-year license; quote actual scope",
            "CONDITIONAL",
        ],
        [
            "Sovereign/offline delivery",
            "Release sealing, offline media, controlled updates, local operations procedures and specialized support",
            "Air-gapped delivery adds release, verification, lifecycle and support burden beyond hosted SaaS",
            "Signed package, installation evidence, supported platform, update procedure and readiness contract",
            "No security certification merely because deployment is offline",
            "Normally up to 20% premium when actually delivered",
            "BUILT",
        ],
        [
            "Outcome component",
            "Guardian Posse shares measurement and performance risk for accepted incremental value",
            "Payment is earned only when the contractual baseline, counterfactual, attribution and verification conditions are satisfied",
            "Customer-finance or independent approval of net realized savings and payment calculation",
            "No fee on unsupported forecasts, labels, gross savings or unrelated customer action",
            "5% standard starting point; declining marginal rates for large outcomes",
            "CONDITIONAL",
        ],
        [
            "Enterprise/OEM rights",
            "Broader portfolio use, redistribution or embedding rights and corresponding support obligations",
            "Rights breadth and downstream exposure are materially greater than one project or one facility",
            "Named products, affiliates, destinations, deployment count and redistribution rights",
            "No ambiguous unlimited-use grant",
            "Enterprise/OEM annual tier plus negotiated minimums",
            "CONDITIONAL",
        ],
    ]
    for row, values in enumerate(charges, start=13):
        for col, value in enumerate(values, start=2):
            ws.cell(row, col, value)
        status_cell(ws.cell(row, 8), values[-1])
        ws.row_dimensions[row].height = 77
    body_style(ws, 13, 17)

    title_bar(ws, 19, "§2 · Six independent drivers support a premium above visible SaaS or calculator prices")
    header(ws, 20, ["Driver", "What increases value", "What must be defined", "Commercial effect", "Proof required", "Failure condition", "State"])
    drivers = [
        [
            "Economic exposure",
            "A decision affects a material project phase, program, facility or portfolio",
            "Approved exposure, phase and decision boundary",
            "Supports value-based tier selection; does not itself prove savings",
            "Customer baseline and authorized scope",
            "Exposure is merely asserted or unrelated to the package",
            "CONDITIONAL",
        ],
        [
            "Breadth & lifecycle",
            "Project Controls governs schedule, cost, variance, change, risk and evidence across more decisions than one calculator",
            "Included workflows, phases and integrations",
            "Supports Project Controls pricing above Calculator Runtime",
            "Contracted scope and package acceptance",
            "The broader workflows are not delivered or used",
            "BUILT",
        ],
        [
            "Sovereign deployment",
            "Customer-controlled operation, offline verification and explicit connected/offline boundaries",
            "Supported platform, update, support and readiness model",
            "Supports a delivery premium over ordinary hosted SaaS",
            "Signed release and installation/readiness evidence",
            "Offline is marketed without accepted package evidence",
            "BUILT",
        ],
        [
            "Evidence & verification",
            "Exact manifests, receipts, provenance and independent verification reduce dispute and audit burden",
            "Custody, retention, signer and verification authority",
            "Supports premium assurance positioning",
            "Verifier outputs and accepted evidence bundle",
            "A checksum or label is substituted for authoritative evidence",
            "BUILT",
        ],
        [
            "Integration & field burden",
            "Customer data, systems, policies, telemetry and regulated acceptance require material work",
            "Interfaces, responsibilities, data quality and acceptance tests",
            "Supports a separately scoped implementation fee",
            "SOW milestones and accepted deliverables",
            "Hidden effort is silently embedded in a misleading license comparison",
            "CONDITIONAL",
        ],
        [
            "Rights & support risk",
            "More sites, projects, cabinets, destinations or OEM redistribution create greater support and liability exposure",
            "Entitlement units and support levels",
            "Supports Program and Enterprise price progression",
            "Order-form limits and support obligations",
            "Enterprise rights are granted without corresponding price or boundaries",
            "CONDITIONAL",
        ],
    ]
    for row, values in enumerate(drivers, start=21):
        for col, value in enumerate(values, start=2):
            ws.cell(row, col, value)
        status_cell(ws.cell(row, 8), values[-1])
        ws.row_dimensions[row].height = 77
    body_style(ws, 21, 26)

    title_bar(ws, 28, "§3 · Package-specific commercial justification")
    header(ws, 29, ["Package", "Current evidence state", "What the buyer is paying for", "Economic rationale", "Market-floor relationship", "Why higher tiers cost more", "Required sales disclosure"])
    bespoke = {
        "Calculator Runtime": [
            "BUILT",
            "Bounded engineering tools, offline/connected runtime, governed use and phase/program/portfolio entitlements",
            "A validated calculation may influence high-consequence estimating, field or project decisions; the license price is independent of an unverified savings claim",
            "Generic calculators and per-user software omit governed deployment, portfolio rights, support and evidence",
            "More phases, users and portfolio/OEM rights increase economic scope and support burden",
            "The $20M example remains a scenario until the baseline, counterfactual, attribution and finance validation are accepted",
        ],
        "Project Controls Package": [
            "BUILT",
            "Forward planning, schedule/cost variance, change/risk control, governed evidence and broader program workflows",
            "It governs more decisions across more phases than Calculator Runtime; therefore its strategic price should normally exceed the point-tool package",
            "Visible Primavera/Unifier prices are license floors and exclude much implementation, integration, governance, evidence and sovereign-delivery scope",
            "Project → major program → enterprise portfolio rights expand exposure, data, integrations, governance and support",
            "Do not claim ERP parity, causal savings or forecast accuracy without accepted field evidence",
        ],
        "DataCenter Package": [
            "PROPOSED",
            "Proposed governed power, cooling, capacity and project-decision calculators with evidence and sovereign delivery",
            "Energy, cooling and capacity decisions can govern substantial operating and capital exposure, but the package must be accepted before premium claims mature",
            "Sunbird's $66/node, $234/cabinet and $333/cabinet annual prices are commodity DCIM floors—not proof of GP feature parity or total deployment cost",
            "Facility → multi-facility program → enterprise/OEM rights expand cabinet count, telemetry, integration and portfolio decision exposure",
            "Dedicated installer, telemetry coverage, acceptance evidence and exact package boundary remain proposed and may require revision as operational data arrives",
        ],
    }
    packages = []
    pricing = wb["GP Package Pricing"]
    for pricing_row in range(2, pricing.max_row + 1):
        name = str(pricing.cell(pricing_row, 1).value or "").strip()
        if not name:
            continue
        entry = str(pricing.cell(pricing_row, 5).value or "").replace("$", "$")
        program = str(pricing.cell(pricing_row, 6).value or "").replace("$", "$")
        enterprise = str(pricing.cell(pricing_row, 7).value or "").replace("$", "$")
        if name in bespoke:
            details = bespoke[name]
        else:
            confidence = str(pricing.cell(pricing_row, 14).value or "")
            state = "CONDITIONAL" if confidence.lower().startswith("low") else "BUILT"
            scope = str(pricing.cell(pricing_row, 2).value or "")
            boundary = str(pricing.cell(pricing_row, 3).value or "")
            buyers = str(pricing.cell(pricing_row, 4).value or "")
            entitlement = str(pricing.cell(pricing_row, 8).value or "")
            guardrail = str(pricing.cell(pricing_row, 13).value or "")
            details = [
                state,
                f"{scope}; contracted delivery boundary: {boundary}",
                f"The package addresses a bounded operational need for {buyers}. Price reflects governed delivery, support and defined usage rights—not feature count alone.",
                "Visible software, hardware or services prices are comparison floors only unless scope, deployment, evidence, rights, implementation and support are demonstrably equivalent.",
                f"Entry, Program and Enterprise progression follows the contracted entitlement unit: {entitlement}. Larger scope increases deployment, governance and support exposure.",
                guardrail,
            ]
        packages.append([f"{name}\n{entry} / {program} / {enterprise}", *details])
    for row, values in enumerate(packages, start=30):
        for col, value in enumerate(values, start=2):
            ws.cell(row, col, value)
        status_cell(ws.cell(row, 3), values[1])
        ws.row_dimensions[row].height = 103
    package_end_row = 29 + len(packages)
    body_style(ws, 30, package_end_row)

    value_title_row = package_end_row + 2
    value_header_row = value_title_row + 1
    value_start_row = value_header_row + 1
    title_bar(ws, value_title_row, "§4 · Buyer-value tests: the price must leave a compelling majority of accepted value with the customer")
    header(ws, value_header_row, ["Package / scenario", "Fixed annual price", "Verified savings input", "Illustrative hybrid total", "Effective total %", "Customer-retained value", "Disclosure"])
    value_rows = [
        [
            "Calculator Runtime — Program",
            750_000,
            20_000_000,
            1_500_000,
            f"=E{value_start_row}/D{value_start_row}",
            f"=D{value_start_row}-E{value_start_row}",
            "Uses the declining schedule and 50% license credit; savings input remains unverified until accepted",
        ],
        [
            "Project Controls — Program",
            1_250_000,
            20_000_000,
            1_750_000,
            f"=E{value_start_row + 1}/D{value_start_row + 1}",
            f"=D{value_start_row + 1}-E{value_start_row + 1}",
            "Illustrates why broader Project Controls can cost more while the customer still retains over 90% of value",
        ],
        [
            "DataCenter — Program",
            1_250_000,
            100_000_000,
            3_750_000,
            f"=E{value_start_row + 2}/D{value_start_row + 2}",
            f"=D{value_start_row + 2}-E{value_start_row + 2}",
            "Proposed scenario; savings categories must not be combined without an approved measurement plan",
        ],
    ]
    for row, values in enumerate(value_rows, start=value_start_row):
        for col, value in enumerate(values, start=2):
            ws.cell(row, col, value)
        for col in [3, 4, 5, 7]:
            ws.cell(row, col).number_format = '$#,##0'
        ws.cell(row, 6).number_format = "0.00%"
        ws.cell(row, 7).fill = PatternFill("solid", fgColor=LIGHT_GREEN)
        ws.row_dimensions[row].height = 67
    value_end_row = value_start_row + len(value_rows) - 1
    body_style(ws, value_start_row, value_end_row)

    break_even_title_row = value_end_row + 2
    break_even_header_row = break_even_title_row + 1
    break_even_start_row = break_even_header_row + 1
    title_bar(ws, break_even_title_row, "§5 · Break-even proof: savings required to deliver 5×, 10× and 20× gross value-to-license")
    header(ws, break_even_header_row, ["Package tier", "Annual license", "5× value threshold", "10× value threshold", "20× value threshold", "How to use", "Limitation"])
    break_even = [
        ["Calculator — Entry", 250_000],
        ["Calculator — Program", 750_000],
        ["Calculator — Enterprise", 2_000_000],
        ["Project Controls — Entry", 350_000],
        ["Project Controls — Program", 1_250_000],
        ["Project Controls — Enterprise", 3_500_000],
        ["DataCenter — Entry", 300_000],
        ["DataCenter — Program", 1_250_000],
        ["DataCenter — Enterprise", 4_000_000],
    ]
    for row, (tier, price) in enumerate(break_even, start=break_even_start_row):
        ws.cell(row, 2, tier)
        ws.cell(row, 3, price)
        ws.cell(row, 4, f"=C{row}*5")
        ws.cell(row, 5, f"=C{row}*10")
        ws.cell(row, 6, f"=C{row}*20")
        ws.cell(row, 7, "Compare the conservative customer-authorized benefit case with the desired value-to-price threshold")
        ws.cell(row, 8, "A threshold is a negotiation test, not proof that the package will create this value")
        for col in range(3, 7):
            ws.cell(row, col).number_format = '$#,##0'
        ws.row_dimensions[row].height = 44
    break_even_end_row = break_even_start_row + len(break_even) - 1
    body_style(ws, break_even_start_row, break_even_end_row)

    gates_title_row = break_even_end_row + 2
    gates_header_row = gates_title_row + 1
    gates_start_row = gates_header_row + 1
    title_bar(ws, gates_title_row, "§6 · Premium chargeability gate")
    header(ws, gates_header_row, ["Gate", "Required answer", "Evidence", "If YES", "If NO", "Owner", "State"])
    gates = [
        ["Package definition", "Are included capabilities, exclusions and entitlements exact?", "Order form + package specification", "Price the defined tier", "Do not quote an enterprise premium", "Product + Commercial", "CONDITIONAL"],
        ["Installation/readiness", "Has the contracted deployment path passed acceptance?", "Signed installation and readiness receipts", "Charge delivered deployment rights", "Remain pilot/proposed", "Installer + Evidence", "CONDITIONAL"],
        ["Economic baseline", "Is the affected cost/exposure approved by the customer?", "Dated baseline with scope and source", "Use it in the value model", "Use fixed pricing only", "Customer finance", "CONDITIONAL"],
        ["Causal attribution", "Can package-influenced value be separated from other actions?", "Counterfactual and attribution analysis", "Calculate eligible net savings", "No outcome fee", "Independent reviewer", "CONDITIONAL"],
        ["Savings acceptance", "Has customer finance or an independent verifier accepted realized net savings?", "Signed acceptance statement", "Outcome component becomes earned", "Forecast only; no fee", "Customer finance", "CONDITIONAL"],
        ["Procurement authority", "Does the contract expressly authorize the compensation structure?", "Executed clause/order form and approvals", "Invoice under the contract", "Do not rely on generic FAR analogies", "Contracting/legal", "CONDITIONAL"],
    ]
    for row, values in enumerate(gates, start=gates_start_row):
        for col, value in enumerate(values, start=2):
            ws.cell(row, col, value)
        status_cell(ws.cell(row, 8), values[-1])
        ws.row_dimensions[row].height = 60
    gates_end_row = gates_start_row + len(gates) - 1
    body_style(ws, gates_start_row, gates_end_row)

    negotiation_title_row = gates_end_row + 2
    negotiation_start_row = negotiation_title_row + 1
    title_bar(ws, negotiation_title_row, "§7 · Negotiation posture")
    negotiation = [
        ("1.", "Lead with the annual tier that matches the contracted project/site/portfolio rights—not the largest imaginable savings number."),
        ("2.", "Show visible competitor prices as floors for narrower license scope, never as proof that competitors lack equivalent private capabilities."),
        ("3.", "Defend Project Controls above Calculator Runtime by enumerating the additional governed decisions, phases, workflows, integrations and evidence obligations."),
        ("4.", "Offer the outcome component as risk-sharing: 5% standard, declining to 2.5% above $20M, with a 50% fixed-license credit and absolute cap."),
        ("5.", "If the buyer rejects outcome pricing, preserve the annual license and separately scoped implementation; do not discount away delivered rights and support."),
        ("6.", "Do not publish the $20M or $100M examples as realized results until customer authorization and independent/customer-finance verification exist."),
    ]
    for row, (number, text) in enumerate(negotiation, start=negotiation_start_row):
        ws.cell(row, 2, number)
        ws.cell(row, 2).font = Font(name="Aptos Display", size=12, bold=True, color=TEAL)
        ws.merge_cells(start_row=row, start_column=3, end_row=row, end_column=8)
        ws.cell(row, 3, text)
        ws.cell(row, 3).alignment = Alignment(wrap_text=True, vertical="top")
        ws.cell(row, 3).border = Border(bottom=THIN_GRAY)
        ws.row_dimensions[row].height = 37

    attestation_title_row = negotiation_start_row + len(negotiation) + 1
    attestation_start_row = attestation_title_row + 1
    attestation_end_row = attestation_start_row + 2
    title_bar(ws, attestation_title_row, "Attestation & revision boundary")
    ws.merge_cells(
        start_row=attestation_start_row,
        start_column=2,
        end_row=attestation_end_row,
        end_column=8,
    )
    attestation_cell = ws.cell(attestation_start_row, 2)
    attestation_cell.value = (
        "Guardian Posse, LLC attests that this instrument distinguishes current package capability, measured or "
        "illustrative scenarios, proposed DataCenter scope and conditional outcome compensation. Pricing is justified "
        "by contracted scope, rights, deployment burden, evidence and accepted value—not by unsupported claims. "
        "Tunable, proposed and pre-fielded assumptions may or may not require updates or revision as operational data "
        "arrives. Document GP-COMM-PRICE-001 · Revision 2.0 · 2026."
    )
    attestation_cell.font = Font(name="Georgia", size=10, italic=True, color=NAVY)
    attestation_cell.alignment = Alignment(wrap_text=True, vertical="center")
    attestation_cell.fill = PatternFill("solid", fgColor=LIGHT_BLUE)
    attestation_cell.border = Border(left=MEDIUM_NAVY, right=MEDIUM_NAVY, top=MEDIUM_NAVY, bottom=MEDIUM_NAVY)
    for row in range(attestation_start_row, attestation_end_row + 1):
        ws.row_dimensions[row].height = 35

    ws.print_title_rows = "1:11"
    ws.print_area = f"B1:H{attestation_end_row}"
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_margins.left = 0.25
    ws.page_margins.right = 0.25
    ws.page_margins.top = 0.4
    ws.page_margins.bottom = 0.4


def strengthen_existing_sheets(wb) -> None:
    executive = wb["Executive Summary"]
    executive["B9"] = (
        "The commercial case rests on five separately chargeable elements: annual capability and usage rights; "
        "implementation/integration; sovereign delivery burden; enterprise/OEM rights; and a conditional outcome "
        "component earned only after accepted verification. This prevents both commodity-price anchoring and double charging."
    )
    executive["B10"] = (
        "Visible competitor prices are floors for narrower advertised units—not ceilings on governed program value. "
        "A defensible comparison must add minimum licenses, implementation, integration, training, support, offline release "
        "management, evidence obligations and rights breadth before comparing total scope."
    )
    executive["B11"] = (
        "A customer-authorized $20M one-phase benefit could support a premium Calculator Runtime price because a $750K "
        "Program license equals 3.75% of that value; the recommended hybrid example totals $1.5M and leaves 92.5% with the customer. "
        "Until verified, this remains an internal scenario—not a public result."
    )
    executive["B12"] = (
        "Project Controls should normally price above Calculator Runtime because it governs more decisions across more phases: "
        "forward planning, schedule/cost variance, change, risk, evidence and portfolio workflows. Its $1.25M Program hybrid "
        "example totals $1.75M on $20M verified savings and still leaves 91.25% with the customer."
    )
    executive["B16"] = (
        "Recommended annual tiers are defended by exact entitlement units and break-even tests, not arbitrary labels. "
        "The new Commercial Justification schedule shows 5×, 10× and 20× value thresholds for Calculator Runtime, "
        "Project Controls and the proposed DataCenter Package."
    )
    for row in [9, 10, 11, 12, 16]:
        executive[f"B{row}"].alignment = Alignment(wrap_text=True, vertical="top")
        executive.row_dimensions[row].height = 55

    pricing = wb["GP Package Pricing"]
    pricing["I3"] = "Annual phase/program/portfolio rights; implementation separate; optional verified outcome fee with 50% license credit"
    pricing["M3"] = (
        "Program license is 3.75% of the illustrative $20M benefit. Under the declining outcome schedule and license credit, "
        "the hybrid total is $1.5M (7.5%), leaving 92.5% with the customer. The $20M input remains unverified."
    )
    pricing["I6"] = "Annual project/program/portfolio rights; implementation separate; optional verified outcome fee with 50% license credit"
    pricing["M6"] = (
        "Price above Calculator Runtime because Project Controls governs additional phases, decisions, variance/change/risk "
        "workflows, integrations and evidence. The $1.75M hybrid illustration leaves 91.25% of a verified $20M outcome with the customer."
    )
    pricing["I18"] = "Proposed annual facility/program/portfolio rights; integration separate; optional verified outcome fee"
    pricing["M18"] = (
        "Provisional premium over Sunbird's per-node/per-cabinet floor assumes governed calculations, sovereign delivery, evidence "
        "and broader rights. Dedicated package acceptance and live telemetry remain proposed and may require revision."
    )
    pricing["N18"] = "Low — Proposed"
    for row in [3, 6, 18]:
        for col in [9, 13, 14]:
            pricing.cell(row, col).alignment = Alignment(wrap_text=True, vertical="top")
        pricing.row_dimensions[row].height = max(pricing.row_dimensions[row].height or 15, 76)

    pricing_model = wb["Pricing Model"]
    pricing_model["B12"] = "Recommended outcome-share starting point"
    pricing_model["C12"] = 0.05
    pricing_model["C12"].number_format = "0.0%"
    literal_text(pricing_model["D12"], "= independently verified net realized savings × rate")
    pricing_model["E12"] = "Use declining marginal rates for large outcomes; 10% is a ceiling, not the standard."
    pricing_model["B13"] = "Fixed-license credit against outcome component"
    pricing_model["C13"] = 0.50
    pricing_model["C13"].number_format = "0.0%"
    literal_text(pricing_model["D13"], "= outcome component − MIN(outcome component, annual license × credit)")
    pricing_model["E13"] = "Reduces double-charging concerns while preserving the separately earned annual license."
    for row in range(5, 12):
        cell = pricing_model.cell(row, 4)
        if isinstance(cell.value, str) and cell.value.startswith("="):
            literal_text(cell, cell.value)
    for row in [12, 13]:
        for col in range(2, 6):
            pricing_model.cell(row, col).alignment = Alignment(wrap_text=True, vertical="top")
            pricing_model.cell(row, col).border = Border(bottom=THIN_GRAY)
        pricing_model.cell(row, 3).fill = PatternFill("solid", fgColor=LIGHT_GOLD)
        pricing_model.row_dimensions[row].height = 43

    savings = wb["Savings Share Guidance"]
    savings["B2"] = (
        "Commercial rule: fixed license prices continuing capability, support and defined rights; implementation prices customer-specific "
        "delivery; the outcome component prices accepted performance risk. The same value is not charged twice because 50% of the annual "
        "license is credited against the outcome component."
    )
    savings.row_dimensions[2].height = 48

    market = wb["Package-to-Market Map"]
    market["F3"] = (
        "Phase/program/portfolio rights plus governed deployment and evidence. At the Program tier, fixed price is 3.75% of the "
        "illustrative $20M benefit; the claim remains unverified."
    )
    market["F6"] = (
        "Broader governed decisions and portfolio exposure justify pricing above point-tool floors; show 5×/10×/20× break-even thresholds "
        "and customer-retained value rather than claiming guaranteed savings."
    )
    market["F18"] = (
        "Provisional facility/portfolio price above $66/node and $333/cabinet public DCIM floors because proposed scope adds governed "
        "calculations, sovereign delivery and evidence; premium remains conditional on package acceptance."
    )
    for row in [3, 6, 18]:
        market[f"F{row}"].alignment = Alignment(wrap_text=True, vertical="top")
        market.row_dimensions[row].height = max(market.row_dimensions[row].height or 15, 72)


def update_markdown() -> None:
    path = Path("research/competitive-pricing-deep-dive.md")
    text = path.read_text()
    marker = "## Evidence needed to turn the $20M example into a premium sales asset"
    section = """## Why the prices are commercially defensible

The price is not justified by saying the software is innovative or by multiplying the largest imaginable project number by a percentage. It is justified by tying each charge to a distinct contracted obligation:

1. **Annual license:** continuing package access, updates, support and exact project/site/portfolio/OEM usage rights.
2. **Implementation:** customer-specific configuration, data preparation, integrations, policy mapping, deployment and acceptance work.
3. **Sovereign delivery:** signed releases, offline media, controlled update procedures, local lifecycle operations and specialized support.
4. **Enterprise/OEM rights:** broader deployment and redistribution rights with correspondingly greater support and downstream exposure.
5. **Outcome component:** separately earned compensation for accepted incremental value only after the baseline, counterfactual, attribution and verification conditions pass.

This separation prevents double charging. The annual license remains consideration for capability and rights; the outcome component prices performance risk. Crediting 50% of the annual license against the outcome component further protects the buyer.

### Package-specific justification

- **Calculator Runtime:** The buyer is purchasing bounded engineering tools, governed deployment, evidence and phase/program/portfolio rights—not isolated arithmetic. At the $750,000 Program tier, the fixed license equals 3.75% of the illustrative $20 million value. The recommended hybrid model totals $1.5 million and leaves 92.5% of accepted value with the customer.
- **Project Controls:** It should normally price above Calculator Runtime because it governs additional decisions and obligations across forward planning, schedule/cost variance, change, risk, evidence and portfolio workflows. The $1.75 million hybrid illustration leaves 91.25% of a verified $20 million outcome with the customer.
- **DataCenter Package:** The provisional premium over public per-node/per-cabinet DCIM pricing assumes a broader governed-calculation, sovereign-delivery and evidence scope. It remains proposed until its dedicated package, installer, telemetry integrations and acceptance evidence exist.

The $20 million and $100 million inputs remain internal scenarios until customer-authorized evidence exists. Tunable, proposed and pre-fielded assumptions may or may not require updates or revision as operational data arrives.

### Break-even defense

For each annual tier, show the conservative savings required to provide the buyer 5×, 10× and 20× gross value-to-license. This converts an abstract price into a testable negotiation question: whether the customer believes the authorized scope can conservatively support the threshold. It does not assert that the package will create that result.

### Premium chargeability gate

Do not charge a premium merely because the affected project is large. A premium becomes defensible only when the package scope and entitlements are exact, the contracted deployment path has passed acceptance, the economic baseline is customer-approved, attribution can be separated from unrelated actions, savings are independently or customer-finance verified, and the executed contract authorizes the compensation structure.

"""
    if "## Why the prices are commercially defensible" not in text:
        text = text.replace(marker, section + marker)
    path.write_text(text)


def main() -> None:
    wb = load_workbook(WORKBOOK)
    build_justification_sheet(wb)
    strengthen_existing_sheets(wb)
    normalize_table_filters(wb)
    wb.calculation.fullCalcOnLoad = True
    wb.calculation.forceFullCalc = True
    wb.calculation.calcMode = "auto"
    temporary = WORKBOOK.with_suffix(".strengthened.xlsx")
    wb.save(temporary)
    os.replace(temporary, WORKBOOK)
    validate_excel_compatibility(WORKBOOK)
    update_markdown()


if __name__ == "__main__":
    main()