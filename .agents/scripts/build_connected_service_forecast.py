"""Private, additive forecast. Never overwrite either retained source directory.

Run build, recalculate a temporary copy with LibreOffice, then run --export.
Outputs remain ignored; source preservation and reconciliation are machine checked.
"""
from pathlib import Path
from datetime import datetime
import argparse
import hashlib
import json
import shutil
import zipfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter as col
from openpyxl.worksheet.datavalidation import DataValidation
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, KeepTogether, PageBreak
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, A4
from docx import Document
from docx.shared import RGBColor

OUT = Path("generated-artifacts/gp-connected-forecast")
SOURCE = Path("generated-artifacts/gp-excel-companion")
NAME = "Guardian_Posse_Connected_December_Forecast.xlsx"
DATE = "2026-11-23"
GREEN, YELLOW = "174D38", "FFF2B3"
SOURCES = [
    ("NRC MARSSIM", "https://www.nrc.gov/regulations-legislation/nureg-series-publications/publications-prepared-by-nrc-staff/nureg-1575/v1", "Revision 2, July 2026 final; statistical survey guidance, not release authority."),
    ("NRC MARSAME", "https://www.nrc.gov/reading-rm/doc-collections/nuregs/staff/sr1575/supplement1/sr1575s1.pdf", "January 2009 final; materials/equipment scope, not universal clearance limits."),
    ("DFARS 252.204-7012", "https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.", "Applies when incorporated in covered DoD contracts; external CDI cloud requires Moderate-equivalent security and incident obligations. Not a blanket household/DOE rule."),
    ("DOE-STD-1241-2023", "https://www.energy.gov/documents/doe-std-1241-2023", "Supports DOE O 458.1 property clearance. Site contract, authorized limits and DOE responsible officials govern applicability."),
    ("Apple Mac mini", "https://www.apple.com/shop/buy-mac/mac-mini", "$899 starting price observed; tax/peripherals excluded. Model availability is not runtime qualification."),
    ("System76 Meerkat", "https://system76.com/mini/meerkat", "$949 sale / $999 regular observed; use $999 budget because sale ends Nov 23. Base 16GB/500GB; Linux qualification pending."),
    ("Dell Slim", "https://www.dell.com/en-us/shop/desktops/spd/dellslimecs1250", "$979.99 observed: Ultra 5 225, Windows 11 Pro,16GB/512GB. Page also says Sold Out; refresh quote before purchase."),
    ("Raspberry Pi 5", "https://www.raspberrypi.com/products/raspberry-pi-5/", "$305 16GB board observed; kit extras separately estimated, not a reseller quote or installation acceptance."),
    ("Box pricing", "https://www.box.com/pricing", "Business $15/user/month annual, minimum 3 = $540/year; Enterprise $35 minimum 3 = $1260/year. High is extra; Government package quote unknown. API limits/add-ons separate."),
    ("Box government scope", "https://www.box.com/fedramp", "Provider claims High/Class D scope; obtain exact tenant, package and responsibility matrix. Does not authorize GP hosting."),
    ("Azure Government", "https://azure.microsoft.com/en-us/explore/global-infrastructure/government/how-to-buy", "Microsoft validates eligibility. Region, VM, database, backup, egress and support quote required; not included in household rates."),
]

CAPABILITY = [
("Private capability statement | connected white-label offering",
 "Guardian Posse | Jacob-facing review edition | 23 November 2026. Not approved for public distribution. This statement updates the connected-service scope without changing the public SBIR or SAP briefs. Those specialized pages are not evidence that the full connected offering is qualified."),
("What is offered",
 "Custom technical applications, managed local-agent software and white-label software delivery for DOE contractors, utilities, MARSSIM/MARSAME practitioners, cybersecurity businesses and households. Start with one customer-owned project, approved inputs and one acceptance-tested workflow. No automatic cross-application ingestion, broad network access or autonomous remediation is included."),
("BUILT | inspectable implementation, not field acceptance",
 "Repository inspection identified project MARSSIM and MARSAME survey interfaces and the Sovereign Site Composer. Evidence pointers: artifacts/guardian-qs/src/pages/project/marssim.tsx, project/marsame.tsx and pages/SovereignSiteComposer.tsx. Built here means source implementation exists; this financial task did not run or qualify these applications. Composer explicitly requires independent runtime payload hashes before deployment. A generated manifest is not an accepted installation."),
("MEASURED | bounded evidence only",
 "This release measures source-workbook equality, recalculated financial identities and scenario capacity. It makes no measured claim about customer savings, protection efficacy, platform latency or clean-hardware acceptance. Future evidence records must include release hash, target hardware/OS, test date, method, result, responsible reviewer and unresolved failures."),
("PROPOSED | exact deployment scope",
 "One customer-owned compatible host and one owner workspace per initial engagement; only explicitly licensed modules and named users in the signed scope. Local Hub execution and retained project data stay local by default. Customer-approved, metadata-only cloud relay is optional and separately scoped; no CUI, classified data or raw nuclear records enter the pilot cloud. A branded page is not tenant isolation. Windows and Linux hardware are procurement alternatives, not evidence of parity with the Mac Hub. Optional Pi roles require separate enrollment and acceptance. Home/Pi2 launcher and connected secure communications work remain prospective until their independent acceptance evidence is attached."),
("SYNTHETIC | demonstrations and forecasts",
 "Synthetic/redacted datasets may demonstrate a workflow; all adoption, prices, margin and timing in this forecast are planning scenarios, not orders or booked revenue. A synthetic receipt is never an installed-device, customer-acceptance or regulatory-compliance result."),
("Nuclear process automation boundary",
 "Potential value: approved measurement import, unit and provenance checks, survey planning, repeatable calculations, exception queues and human-reviewed evidence exports. MARSSIM Revision 2 (July 2026 final) addresses survey/site investigation; MARSAME (January 2009) addresses materials/equipment. DOE property clearance uses the applicable contract, DOE O 458.1 and authorized limits, with DOE-STD-1241-2023 guidance. NRC utility sites retain their license basis and regulator-approved criteria. Software does not establish calibration, representativeness, dose, approved DCGLs, clearance, release or safety-control authority. Legacy preset labels must be reviewed against the actual site basis before use; there is no automated process-control/OT actuation in this offer."),
("Cybersecurity and professional credentials",
 "Offer bounded preparation, read-only configuration review, evidence organization and incident exercises within demonstrated competence and insurance. Future CCA, CISSP and pentesting credentials are prospective, not earned in this statement; no award date is promised. Existing training dates remain planning inputs only. Active testing requires verified competence, written rules of engagement, target ownership, exclusions, time window and stop conditions. No formal CMMC assessment, certification guarantee, SAP/classified authorization or full CUI hosting authorization is claimed."),
("When a household would use it",
 "A homeowner with recurring local documents, device inventories or backup-review tasks may benefit after a paid scoped trial shows usefulness: find approved household records, prepare a maintenance checklist, summarize explicitly approved device status and export an understandable history. First forecast household start is May 1, 2027, conditional on release and installation acceptance, not a promised launch. Start on an existing qualified computer when possible. A Pi is optional; the package is not a replacement for antivirus, backups, emergency response or a 24/7 SOC. No surveillance, credential collection or active scanning is authorized by subscribing."),
("Small-business and enterprise use",
 "First incremental small-business white-label start is June 1, 2027: one branded workspace and one bounded workflow, with customer-owned hardware. Initial household $299 setup/$69 monthly; small-business $1500 setup/$249 monthly are proposed, not approved tariffs. DOE, utilities and cybersecurity firms need a separately scoped discovery/SOW and quote; existing $999/site software and consulting forecast remain separate, not replaced or double-counted. Third-party resale rights and license terms must be confirmed before white-label delivery."),
("Government cloud and Box",
 "DFARS 252.204-7012 is contract-specific, not universal. Covered defense information in an external cloud triggers contractual Moderate-equivalent and reporting duties. Azure Government eligibility is provider-validated; exact service pricing remains unknown. Box publishes commercial tier prices and additional-cost High scope, but neither a commercial subscription nor the provider's status confers GP authorization. Obtain exact package boundary, residency, key custody, retention, incident responsibilities and agency/contractor approval before any regulated-data transfer."),
("Responsible parties and release gates",
 "GP delivery owner: scope, source-to-export checks, qualified build, support staffing and evidence. Customer data owner: allowed inputs, consent, retention and acceptance. Site RSO/qualified reviewer and DOE/NRC authority: measurement basis, limits and release decisions. Customer security lead/contracting authority: CUI classification and hosting approval. Accountant: actual ledger, tax and wage/draw treatment. Before public release: attach signed-off technical acceptance, source hashes, credential verification if claimed, firm procurement quotes, license rights and customer-safe evidence; unresolved gaps remain visible."),
]

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()

def style(ws, widths=None):
    ws.freeze_panes = "B2"
    ws.sheet_view.showGridLines = False
    ws.auto_filter.ref = ws.dimensions
    for row in ws:
        for c in row:
            c.font = Font(name="Calibri", size=11, color=GREEN)
            c.alignment = Alignment(vertical="top", wrap_text=True)
            if c.row == 1:
                c.fill = PatternFill("solid", fgColor=GREEN)
                c.font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
            elif c.data_type == "f":
                c.fill = PatternFill("solid", fgColor="E5F1E8")
                c.number_format = '#,##0.00;[Red](#,##0.00)'
            elif isinstance(c.value, (int, float)):
                c.fill = PatternFill("solid", fgColor=YELLOW)
    for i in range(1, ws.max_column + 1):
        ws.column_dimensions[col(i)].width = (widths or {}).get(i, 18)
    for i in range(2, ws.max_row + 1):
        ws.row_dimensions[i].height = 34
    ws.row_dimensions[1].height = 42
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.orientation = "landscape"
    ws.page_setup.paperSize = ws.PAPERSIZE_A3
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.print_title_rows = "1:1"

def build():
    OUT.mkdir(parents=True, exist_ok=True)
    a = openpyxl.load_workbook(Path("generated-artifacts/gp-calendar-forecast")/"Guardian_Posse_December_Start_PnL.xlsx")
    w = openpyxl.load_workbook(SOURCE/"Guardian_Posse_December_Start_PnL.xlsx")
    common = set(a.sheetnames) & set(w.sheetnames)
    differences = []
    for name in common:
        for row in a[name]:
            for c in row:
                if c.value != w[name][c.coordinate].value:
                    differences.append([name, c.coordinate])
    assert not differences, differences
    manifest = {"as_of": DATE, "baseline": str(SOURCE), "common_sheets_identical": sorted(common),
                "reason": "Companion contains identical model plus Start Here, Forecast Summary and Original PDF Notes. Approval provenance is retained from prior context, not newly attested.", "files": {}}
    for folder in ["gp-calendar-forecast", "gp-excel-companion"]:
        for p in Path("generated-artifacts", folder).glob("*"):
            if p.suffix in [".xlsx", ".pdf", ".json"]:
                dest = OUT/"originals"/folder/p.name
                dest.parent.mkdir(parents=True, exist_ok=True)
                if dest.exists():
                    assert sha(dest) == sha(p), "Refuse to overwrite a changed original"
                else:
                    shutil.copy2(p, dest)
                manifest["files"][str(p)] = sha(p)
    (OUT/"source-reconciliation.json").write_text(json.dumps(manifest, indent=2))
    guide = w.create_sheet("Connected Guide", 0)
    for row in [
        ["Private forecast | 23 November 2026", "How to use"],
        ["Status", "All new revenue is proposed. No actual accounting records changed. Existing tabs remain byte-for-cell identical; Connected P&L is the additive forecast."],
        ["Source reconciliation", manifest["reason"]],
        ["Scenario selector", "Connected Inputs B2: 1=downside, 2=base, 3=upside. These select explicit new-customer counts, not market probabilities. Prices/support hours remain editable."],
        ["Scope", "New cohorts are additional named household/SMB customers, not existing $999 sites. No customer is counted in both. No churn in base; downside halves home acquisitions and delays SMB. This is a narrow pilot pipeline, not a market study."],
        ["Capacity", "Paid contractor delivery/support/maintenance is new COGS at $60/hour, not another owner salary. Owner QA is added to retained hours. Capacity breaches are flagged, not silently accommodated. Contractor availability is unconfirmed."],
        ["Hardware", "Customer buys host/Pi directly: not GP revenue or COGS. Budget and cash burden appear in Hardware Budget. Existing GP lab capex unchanged. No equipment order is authorized."],
        ["Cash", "New setup and prorated recurring service assumed accepted/paid in same month; no new receivables/deferred balance. Sensitivity shows one-month payment lag. Failed acceptance delays both receipts and earnings. No collections guarantee."],
        ["Cloud", "Shared optional Enterprise budget $25,000/year is user-supplied, not vendor quote. B16 toggle defaults off to avoid silently adopting it. Incremental cost only; compute inclusion/payment terms unknown. Government/Box options not silently included."],
        ["Tax", "USD, before income tax. Sales tax/shipping are hardware allowances, not verified tax rates. Contingencies are budget reserves, not actual expenses."],
        ["Publication", "Private review only. The capability statement is a separate editable DOCX/PDF. Existing public SBIR/SAP pages are not expanded by this task."],
        ["Re-export", "PDFs are versioned narrative snapshots, not a live Excel export. After changing assumptions, revise this authoring script's narrative and rerun validation before issuing replacement PDFs. Recalculate the workbook copy in recalculated/ before --export."],
    ]: guide.append(row)
    style(guide, {1:32,2:115})
    for r in range(2,guide.max_row+1): guide.row_dimensions[r].height=65
    s=w.create_sheet("Connected Inputs")
    inputs=[
        ["Input", "Value", "Basis / classification"],
        ["Scenario: 1 downside / 2 base / 3 upside",2,"Proposed. Calendar gates apply to every case."],
        ["Home setup",299,"One local host, one workflow; no hardware sale."],
        ["Home recurring / month",69,"$49 license + $15 support + $5 maintenance; proposed split."],
        ["SMB setup",1500,"One workspace, bounded white-label configuration."],
        ["SMB recurring / month",249,"$149 license + $75 support + $25 maintenance; proposed."],
        ["Contractor loaded hourly cost",60,"Planning allowance, not staffing quote."],
        ["Home setup hours",3,"Contractor; acceptance test included."],
        ["Home support hours/month",0.5,"Business-hours allowance, not unlimited."],
        ["Home maintenance hours/month",0.25,"Updates and recovery checks."],
        ["SMB setup hours",8,"Contractor; no custom integration included."],
        ["SMB support hours/month",2,"Business hours; excess work separately scoped."],
        ["SMB maintenance hours/month",0.5,"Updates and recovery checks."],
        ["Home third-party/cloud/license cost/month",3,"Planning allowance; local-first. Paid model/API overage not included."],
        ["SMB third-party/cloud/license cost/month",20,"Planning allowance; Box/Gov cloud excluded."],
        ["Include incremental Enterprise budget (0/1)",0,"User budget, not purchase decision. Downstream hosting analysis separate."],
        ["Incremental Enterprise budget/year",25000,"User supplied; no verified service inclusions."],
        ["Contractor capacity hours/full month",40,"Unconfirmed staffing reservation; no benefit claimed if unavailable."],
        ["Owner QA hours/new home",0.25,"Separate from contractor execution."],
        ["Owner QA hours/new SMB",1,"Separate from existing baseline service hours."],
        ["Owner QA hours/active home/month",0.05,"Budget estimate."],
        ["Owner QA hours/active SMB/month",0.25,"Budget estimate."],
        ["Refund/contingency fraction of new revenue",0.05,"Cash reserve modeled as budget COGS, not incurred expense."],
        ["Enterprise payment upfront (1), monthly (0)",1,"If enabled: November startup payment; expense prorated across horizon."],
    ]
    for row in inputs:s.append(row)
    style(s,{1:50,2:18,3:85})
    for r in range(2,25):s.row_dimensions[r].height=34
    dv=DataValidation(type="whole",operator="between",formula1=1,formula2=3);s.add_data_validation(dv);dv.add(s["B2"])
    for cell in ["B16","B24"]:
        v=DataValidation(type="whole",operator="between",formula1=0,formula2=1);s.add_data_validation(v);v.add(s[cell])
    adopt=w.create_sheet("Adoption")
    adopt.append(["Month","Fraction","Home low new","Home base new","Home high new","SMB low new","SMB base new","SMB high new","Selected home new","Selected SMB new","Active home","Active SMB","Earliest start / gate"])
    low=[0]*7+[1,0,1,0,1,0]
    base=[0]*6+[1,1,1,1,1,1,0]
    high=[0]*6+[2,2,2,2,2,2,0]
    sl=[0]*10+[1,0,0]; sb=[0]*7+[1,0,0,1,0,0]; sh=[0]*7+[1,0,1,1,0,0]
    for i in range(13):
        r=i+2; old=i+5
        adopt.append([f"='Monthly Inputs'!A{old}",f"='Monthly Inputs'!B{old}",low[i],base[i],high[i],sl[i],sb[i],sh[i],
                      f"=CHOOSE('Connected Inputs'!$B$2,C{r},D{r},E{r})",f"=CHOOSE('Connected Inputs'!$B$2,F{r},G{r},H{r})",
                      f"=SUM(I$2:I{r})",f"=SUM(J$2:J{r})",
                      "No new cohort before May 1 2027 home / June 1 2027 SMB. Qualified release, consent, staffing and acceptance required."])
    style(adopt,{1:23,13:65})
    m=w.create_sheet("Connected Monthly")
    headers=["Month","Home revenue","SMB revenue","Total new revenue","Contractor hours","Labor COGS","Cloud/license COGS","Reserve","Total COGS","Contribution","Margin","Owner QA hours","Total owner hours","Owner capacity","Owner status","Contractor capacity","Contractor status","New cash in","New cash out"]
    m.append(headers)
    for i in range(13):
        r=i+2; old=i+5
        I="'Connected Inputs'!"
        m.append([f"=Adoption!A{r}",
          f"=Adoption!I{r}*{I}$B$3+Adoption!K{r}*{I}$B$4*Adoption!B{r}",
          f"=Adoption!J{r}*{I}$B$5+Adoption!L{r}*{I}$B$6*Adoption!B{r}",
          f"=B{r}+C{r}",
          f"=Adoption!I{r}*{I}$B$8+Adoption!J{r}*{I}$B$11+(Adoption!K{r}*({I}$B$9+{I}$B$10)+Adoption!L{r}*({I}$B$12+{I}$B$13))*Adoption!B{r}",
          f"=E{r}*{I}$B$7",
          f"=(Adoption!K{r}*{I}$B$14+Adoption!L{r}*{I}$B$15)*Adoption!B{r}",
          f"=D{r}*{I}$B$23",f"=SUM(F{r}:H{r})",f"=D{r}-I{r}",f'=IF(D{r}=0,0,J{r}/D{r})',
          f"=Adoption!I{r}*{I}$B$19+Adoption!J{r}*{I}$B$20+(Adoption!K{r}*{I}$B$21+Adoption!L{r}*{I}$B$22)*Adoption!B{r}",
          f"='Calendar and Value'!J{old}+L{r}", f"='Calendar and Value'!K{old}", f'=IF(M{r}>N{r},"OVER CAPACITY","WITHIN PLAN")',
          f"={I}$B$18*Adoption!B{r}",f'=IF(E{r}>P{r},"STAFFING GAP","WITHIN PLAN")', f"=D{r}",f"=I{r}"])
    style(m,{1:23})
    for r in range(2,15):m[f"K{r}"].number_format="0.0%"
    p=w.create_sheet("Connected P&L",1)
    p.append(["Line item"]+[f"=Adoption!A{i+2}" for i in range(13)]+["Total / ending"])
    labels={2:"Retained baseline revenue",3:"New household revenue",4:"New SMB revenue",5:"Combined forecast revenue",
      6:"Retained baseline costs",7:"Incremental COGS",8:"Optional Enterprise expense",9:"Combined forecast costs",
      10:"Budget profit before tax",11:"Baseline cash in",12:"New cash in",13:"Total cash in",14:"Baseline cash costs",
      15:"New cash costs",16:"Optional Enterprise cash",17:"Retained capital purchases",18:"Net cash before funding",
      19:"Cumulative cash before funding",20:"Ending receivables",21:"Ending deferred revenue",22:"Minimum funding need"}
    for r,label in labels.items():p.cell(r,1,label)
    for i in range(13):
        c=col(i+2);r=i+2;I="'Connected Inputs'!"
        formulas={2:f"='P&L'!{c}13",3:f"='Connected Monthly'!B{r}",4:f"='Connected Monthly'!C{r}",5:f"=SUM({c}2:{c}4)",
          6:f"='P&L'!{c}15",7:f"='Connected Monthly'!I{r}",8:f"={I}$B$16*{I}$B$17/12*Adoption!B{r}",
          9:f"=SUM({c}6:{c}8)",10:f"={c}5-{c}9",11:f"='P&L'!{c}24",12:f"='Connected Monthly'!R{r}",13:f"={c}11+{c}12",
          14:f"='P&L'!{c}25",15:f"='Connected Monthly'!S{r}",
          16:f"=IF({I}$B$24=1,{I}$B$16*{I}$B$17*{1 if i==0 else 0},{c}8)",
          17:f"='P&L'!{c}26",18:f"={c}13-SUM({c}14:{c}17)",19:f"=SUM($B18:{c}18)",
          20:f"='P&L'!{c}29",21:f"='P&L'!{c}30",22:f"=MAX(0,-MIN($B19:{c}19))"}
        for row,f in formulas.items():p[f"{c}{row}"]=f
    for r in labels:p[f"O{r}"]=f"=N{r}" if r in [19,20,21,22] else f"=SUM(B{r}:N{r})"
    style(p,{1:37})
    h=w.create_sheet("Hardware Budget")
    for row in [
      ["Customer-paid component","USD budget","Basis / scope"],
      ["Windows Dell Slim host",979.99,"Official displayed offer; sold-out warning; Windows Pro included. Not qualified."],
      ["Linux System76 Meerkat host",999,"Regular price, not expiring $949 sale; Linux included. Not qualified."],
      ["Mac mini host",899,"Official starting price; verify required memory and exact release compatibility."],
      ["Pi 5 16GB board (optional)",305,"Official board price only; not complete kit."],
      ["Pi power/case/cooling/storage",100,"Unquoted planning allowance; get itemized distributor quote."],
      ["Host display/input/peripherals",200,"Unquoted allowance; use existing peripherals if suitable."],
      ["Tax and shipping reserve fraction",0.1,"Planning sensitivity, not jurisdiction-specific tax advice."],
      ["Optional Pi kit including reserve","=SUM(B5:B6)*(1+B8)","Customer purchase; no GP markup or revenue."],
      ["Windows new-host cash","=(B2+B7)*(1+B8)","Hardware only."],
      ["Linux new-host cash","=(B3+B7)*(1+B8)","Hardware only."],
      ["Mac new-host cash","=(B4+B7)*(1+B8)","Hardware only."],
      ["Existing compatible host incremental purchase",0,"Only after qualification; existing power/internet remain household costs."],
      ["Home first-year service","='Connected Inputs'!B3+12*'Connected Inputs'!B4","Setup plus 12 monthly payments; proposed."],
      ["Home year-one Windows total","=B10+B14","Excludes optional Pi."],
      ["Home year-one Linux total","=B11+B14","Excludes optional Pi."],
      ["Home year-one Mac total","=B12+B14","Excludes optional Pi."],
      ["Home year-one existing host","=B13+B14","Excludes optional Pi."],
      ["SMB first-year service","='Connected Inputs'!B5+12*'Connected Inputs'!B6","Hardware/cloud option extra."],
      ["Home license/month",49,"Included in $69, not additive."],
      ["Home support/month",15,"Included; 0.5-hour handling assumption."],
      ["Home maintenance/month",5,"Included; 0.25-hour allowance."],
      ["SMB license/month",149,"Included in $249."],
      ["SMB support/month",75,"Included; 2-hour allowance."],
      ["SMB maintenance/month",25,"Included; 0.5-hour allowance."],
    ]:h.append(row)
    style(h,{1:49,2:20,3:91})
    for r in range(2,h.max_row+1):h.row_dimensions[r].height=33
    sens=w.create_sheet("Sensitivity")
    sens.append(["Variation on selected adoption","New revenue","New COGS","New contribution","Combined profit","Ending cash","Explanation"])
    for r,(label,price,support) in enumerate([("Base selected adoption",1,1),("Price -20%",.8,1),("Support +50%",1,1.5),("Price -20%, support +50%",.8,1.5)],2):
        sens.append([label,f"=SUM('Connected Monthly'!D2:D14)*{price}",f"=SUM('Connected Monthly'!F2:F14)*{support}+SUM('Connected Monthly'!G2:G14)+B{r}*'Connected Inputs'!B23",
                     f"=B{r}-C{r}",f"='P&L'!O17+D{r}-'Connected P&L'!O8",f"='P&L'!O28+D{r}-'Connected P&L'!O16","Labor stress includes setup as well as support; no change to retained baseline."])
    sens.append(["New cash one month late","=B2","=C2","=D2","=E2","=F2-'Connected Monthly'!R14","Last new monthly receipts remain receivable; earlier cash shifts one month."])
    sens.append(["No new cohort",0,0,0,"='P&L'!O17-'Connected P&L'!O8","='P&L'!O28-'Connected P&L'!O16","Preserves retained forecast; not a zero-sales downside for the whole business."])
    sens.append(["Enterprise annual budget on","=B2","=C2","=D2","='P&L'!O17+D2-'Connected Inputs'!B17","='P&L'!O28+D2-'Connected Inputs'!B17","$25k user budget; no provider quote."])
    style(sens,{1:38,7:75})
    refs=w.create_sheet("Dated Sources")
    refs.append(["Source","URL","Observed / applicability","Checked"])
    for name,url,note in SOURCES:refs.append([name,url,note,DATE])
    style(refs,{1:25,2:80,3:95,4:16})
    for r in range(2,refs.max_row+1):refs.row_dimensions[r].height=70
    evidence=w.create_sheet("Evidence Register")
    evidence.append(["Claim / track","Class","Current evidence","Responsible role","Missing acceptance / next evidence","Release / target / test date","Reviewer / decision"])
    for row in [
      ["MARSSIM/MARSAME workflows","Built","Source interfaces inspected; see private capability document.","GP technical owner + site RSO","Site-basis review, calibrated input provenance, exact-release test and independent acceptance.","Not provided","Not provided"],
      ["Connected white-label deployment","Proposed","Composer source exists; integrated installation not accepted by this task.","GP release owner + customer","Exact module list, tenant boundary, release hash, target OS/hardware, consent and recovery test.","Not provided","Not provided"],
      ["Household/Pi2 launcher","Proposed","Separate implementation track; no completion inferred.","GP release owner","Clean target install, enrollment, consent, task replay and support timing.","Not provided","Not provided"],
      ["Secure communications","Proposed","Separate implementation track; no completion inferred.","Customer security lead","Scope-specific keys, isolation, enrollment, revocation and recovery evidence.","Not provided","Not provided"],
      ["Forecast arithmetic","Measured","validation.json and scenario-validation.json beside export.","Financial model author","Customer/owner approval of prices and staffing remains missing.",DATE,"Arithmetic checks only"],
      ["Adoption and workload","Synthetic","Planning assumptions; six base households and two base SMB customers.","Sales/delivery owner","Signed orders and measured support time; never infer from generated receipts.","Not provided","Not provided"],
      ["CCA/CISSP/pentest credentials","Proposed","No credential issuance verified in this statement.","Credential holder","Verify issuer record before any earned-credential claim; no promised date.","Not provided","Not provided"],
      ["Government cloud / Box","Proposed","Dated provider and DFARS references only.","Customer contracting/security authority","Exact tenant/service quote, shared responsibility and applicable data approval.","Not provided","Not provided"],
    ]:evidence.append(row)
    style(evidence,{1:34,2:17,3:65,4:36,5:75,6:28,7:30})
    for r in range(2,evidence.max_row+1):evidence.row_dimensions[r].height=75
    w.save(OUT/NAME)
    # Every original cell and formula is unchanged, including guidance.
    check=openpyxl.load_workbook(OUT/NAME)
    original=openpyxl.load_workbook(SOURCE/"Guardian_Posse_December_Start_PnL.xlsx")
    assert all(c.value==check[s.title][c.coordinate].value for s in original for row in s for c in row)
    print("Built private additive model; original cells/formulas preserved.")

def paragraph(t,style):
    return Paragraph(escape(str(t)).replace("\n","<br/>"),style)

def pdf(path, sections):
    styles=getSampleStyleSheet()
    styles["Title"].textColor=colors.HexColor("#"+GREEN)
    styles["Heading2"].textColor=colors.HexColor("#"+GREEN)
    styles["BodyText"].fontSize=10
    styles["BodyText"].leading=14
    flow=[]
    for title,body in sections:
        if title=="PAGE":flow.append(PageBreak());continue
        if len(body) < 2200:
            flow.append(KeepTogether([paragraph(title,styles["Heading2"]),paragraph(body,styles["BodyText"]),Spacer(1,10)]))
        else:
            flow.extend([paragraph(title,styles["Heading2"]),paragraph(body,styles["BodyText"]),Spacer(1,10)])
    def footer(canvas,doc):
        canvas.setFillColor(colors.HexColor("#"+GREEN));canvas.rect(0,0,A4[0],28,fill=1,stroke=0)
        canvas.setFillColor(colors.HexColor("#"+YELLOW));canvas.setFont("Helvetica",8)
        canvas.drawString(34,10,f"GUARDIAN POSSE | PRIVATE FORECAST | {DATE} | Page {doc.page}")
    SimpleDocTemplate(str(path),pagesize=A4,rightMargin=38,leftMargin=38,topMargin=28,bottomMargin=42).build(flow,onFirstPage=footer,onLaterPages=footer)

def export():
    # Transfer only computed caches from LibreOffice, leaving original cell/formula definitions intact.
    recalced=OUT/"recalculated"/NAME
    assert recalced.exists(), "Recalculate workbook in LibreOffice first."
    ns={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    tag="{"+ns["s"]+"}"
    with zipfile.ZipFile(OUT/NAME) as src,zipfile.ZipFile(recalced) as calc:
        blobs={n:src.read(n) for n in src.namelist()}
        for n in src.namelist():
            if not n.startswith("xl/worksheets/sheet") or not n.endswith(".xml"):continue
            tree=ET.fromstring(blobs[n]);ct=ET.fromstring(calc.read(n))
            cc={c.attrib["r"]:c for c in ct.findall(".//s:c",ns)}
            for c in tree.findall(".//s:c",ns):
                if c.find("s:f",ns) is None:continue
                v=cc[c.attrib["r"]].find("s:v",ns)
                assert v is not None, (n,c.attrib["r"])
                old=c.find("s:v",ns)
                if old is not None:c.remove(old)
                c.append(ET.fromstring(ET.tostring(v)))
                typ=cc[c.attrib["r"]].get("t")
                # LO stores formula strings as t=str, not shared-string indices.
                if typ:c.set("t",typ)
                elif "t" in c.attrib:del c.attrib["t"]
            blobs[n]=ET.tostring(tree)
    with zipfile.ZipFile(OUT/NAME,"w",zipfile.ZIP_DEFLATED) as z:
        for n,b in blobs.items():z.writestr(n,b)
    w=openpyxl.load_workbook(OUT/NAME,data_only=True)
    errors=[(s.title,c.coordinate,c.value) for s in w for row in s for c in row if c.data_type=="e"]
    assert not errors, errors
    p=w["Connected P&L"];m=w["Connected Monthly"]
    for c in range(2,15):
        assert abs(p.cell(10,c).value-(p.cell(5,c).value-p.cell(9,c).value))<1e-6
        assert abs(p.cell(18,c).value-(p.cell(13,c).value-sum(p.cell(r,c).value for r in range(14,18))))<1e-6
    assert abs(p["O5"].value-p["O13"].value-p["O20"].value+p["O21"].value)<1e-6
    assert abs(p["O10"].value+sum(w["Monthly Costs"].cell(22,c).value for c in range(2,15))-p["O17"].value-p["O20"].value+p["O21"].value-p["O19"].value)<1e-6
    assert all(m.cell(r,15).value=="WITHIN PLAN" for r in range(2,15)), "Owner capacity exceeded in selected scenario"
    assert all(m.cell(r,17).value=="WITHIN PLAN" for r in range(2,15)), "Contractor capacity exceeded"
    report={"checked":DATE,"formula_errors":errors,"combined_revenue":p["O5"].value,"budget_cost":p["O9"].value,"budget_profit":p["O10"].value,
      "ending_cash":p["O19"].value,"minimum_funding":p["O22"].value,"new_revenue":sum(m.cell(r,4).value for r in range(2,15)),
      "new_contribution":sum(m.cell(r,10).value for r in range(2,15)),"max_owner_hours":max(m.cell(r,13).value for r in range(2,15))}
    (OUT/"validation.json").write_text(json.dumps(report,indent=2))
    # Verify snapshots still match source hashes after all transformations.
    manifest=json.loads((OUT/"source-reconciliation.json").read_text())
    assert all(sha(Path(path))==digest for path,digest in manifest["files"].items())
    wf=openpyxl.load_workbook(OUT/NAME)
    old=openpyxl.load_workbook(SOURCE/"Guardian_Posse_December_Start_PnL.xlsx")
    assert all(c.value==wf[s.title][c.coordinate].value for s in old for row in s for c in row)
    sections=list(CAPABILITY)
    sections.append(("Dated authoritative references", "\n\n".join(f"{name}: {url}\n{note} Checked {DATE}." for name,url,note in SOURCES[:4])))
    pdf(OUT/"Guardian_Posse_Private_Capabilities.pdf",sections)
    doc=Document()
    doc.styles["Normal"].font.color.rgb=RGBColor.from_string(GREEN)
    for title,body in sections:
        doc.add_heading(title,level=1);doc.add_paragraph(body)
    doc.save(OUT/"Guardian_Posse_Private_Capabilities.docx")
    (OUT/"Guardian_Posse_Private_Capabilities.md").write_text("\n\n".join(f"## {a}\n\n{b}" for a,b in sections))
    financial=[
      ("Connected service financials | private review",f"Forecast window: Nov 22, 2026 through Nov 21, 2027. USD; proposed, not booked sales. Base case: {report['combined_revenue']:,.2f} revenue; {report['budget_cost']:,.2f} budget costs; {report['budget_profit']:,.2f} pretax budget profit. Minimum funding {report['minimum_funding']:,.2f}; ending cash before financing {report['ending_cash']:,.2f}."),
      ("Preserved baseline", "The two retained exports have six identical common financial/operating sheets. The companion adds guidance and source notes, so it is the baseline. Originals and their SHA-256 hashes are retained privately. The original $182,481.60 revenue forecast and its formulas are unchanged. Connected P&L is the authoritative additive scenario, not a replacement actual ledger."),
      ("New customer assumptions", f"Six additional households acquired May through October; two additional small businesses in June and September. No churn assumed over this short horizon. New revenue ${report['new_revenue']:,.2f}; new contribution ${report['new_contribution']:,.2f}. No customer overlaps the retained $999/site cohort. All starts require qualification, staffing, consent and accepted delivery."),
      ("Pricing and service boundaries","Home: $299 setup + $69/month ($49 license, $15 support, $5 maintenance). SMB: $1,500 setup + $249/month ($149 license, $75 support, $25 maintenance). Hardware purchased directly by customer. Cloud/API overages, government hosting, Box, custom integrations, travel and emergency response are outside these offers."),
      ("Cost and support assumptions","New execution labor is a separate paid contractor at $60/hour: home 3h setup + 0.75h/month support/maintenance; SMB 8h + 2.5h/month. Third-party allowances $3/home/month and $20/SMB/month. Reserve 5% of new revenue. Owner QA adds 0.25h/home install and 1h/SMB install, plus 0.05h/home and 0.25h/SMB monthly. Existing owner pay is not duplicated. Contractor reservation 40h/full month is not confirmed."),
      ("Recurring margin and pricing floor","At the proposed $69/month, a home consumes $45 labor + $3 third-party allowance + $3.45 reserve = $51.45 recurring budget cost, leaving $17.55/month (25.4%) before shared overhead and owner QA. A $49 offer would lose $1.45/month at this load, so it is not the base price. Approximate break-even is $50.53/month before overhead. SMB recurring contribution is $66.55/month (26.7%) before shared overhead. Validate support time before approving either tariff."),
      ("PAGE",""),
      ("Customer hardware and first-year cash","Official prices checked Nov 23, 2026; taxes/peripherals are allowances, not quotes. Existing compatible host avoids a new computer purchase. Exact OS/model release qualification remains pending; prices alone do not establish compatibility."),
    ]
    for r in [9,10,11,12,14,15,16,17,18,19]:
        financial.append((w["Hardware Budget"].cell(r,1).value,f"${w['Hardware Budget'].cell(r,2).value:,.2f}. {w['Hardware Budget'].cell(r,3).value}"))
    financial += [
      ("Optional equipment and unknown costs","Pi 5 16GB: $305 board + $100 unquoted kit allowance + 10% tax/shipping reserve = $445.50. Host peripherals $200 allowance plus 10% reserve. Electricity and internet depend on customer usage and tariff; not quoted or included. Replacement equipment, extended warranty and paid third-party models require separate approval."),
      ("Government cloud and Box options","Box Business annual plan: $15/user/month, minimum three = $540/year; Enterprise: $35/user/month, minimum three = $1,260/year. High/Government configuration and API add-ons require quote confirmation. These commercial plan figures are not a government-hosting quotation. Azure Government compute, database, storage, backup, egress and support quote unknown; Microsoft eligibility required. No CUI authorization or FedRAMP inheritance claimed."),
      ("Enterprise budget","$25,000/year incremental user budget is an optional scenario, off by default. If selected, annual cash is paid at startup; expense spreads across the 12 elapsed months. Compute inclusion and payment terms are unresolved. Existing tools are not assumed replaced. This is not a verified Replit quote."),
      ("PAGE",""),
      ("Sensitivity | selected base adoption","Workbook selector also provides low and high acquisitions. High adoption may exceed owner capacity and is flagged; it is not a deliverable commitment."),
    ]
    for r in range(2,9):
        financial.append((w["Sensitivity"].cell(r,1).value, f"New contribution ${w['Sensitivity'].cell(r,4).value:,.2f}; combined budget profit ${w['Sensitivity'].cell(r,5).value:,.2f}; ending cash ${w['Sensitivity'].cell(r,6).value:,.2f}. {w['Sensitivity'].cell(r,7).value}"))
    financial += [("Cash and accounting limits","New receipts assumed collected at acceptance with prorated monthly service; baseline receivables/deferred revenue remain unchanged. One-month delay sensitivity leaves final new receipts unpaid. No opening actual cash balance, taxes, debt financing or historical transactions were invented. Accountant must reconcile actual balances and owner wage/draw treatment. Budget reserve is not an incurred expense."),
      ("Vendor evidence", "\n\n".join(f"{a}: {b}\n{c} Checked {DATE}." for a,b,c in SOURCES[4:]))]
    pdf(OUT/"Guardian_Posse_Connected_Financials.pdf",financial)
    calendar=[
      ("December service calendar | updated private plan","December 2026 remains the original first engagement, not an assumed household launch. No new cohort sales are added in December. The full model retains Nov 22, 2026-Nov 21, 2027."),
      ("December 4 | proposed customer meeting","Retained known meeting. Confirm time against the planned Nov 30-Dec 5 CISSP class. Training attendance does not establish a credential. Agree one narrow CMMC preparation and software-pilot scope; no CUI or production scanning."),
      ("December 7 | conditional kickoff","Signed scope and proposed $1,250 deposit. No booked revenue from a meeting or unsigned proposal."),
      ("December 8-18 | delivery","20h bounded preparation review ($2,000) + 6h software pilot ($500). Five source-traceable questions, reviewer unsupported-claim checks, repeatable export after restart, same-task timing and support minutes. These are acceptance targets, not measured customer benefits."),
      ("December 21 | acceptance","$2,500 earned only if both deliverables accepted. If pilot fails or is delayed, move its $500 to the actual acceptance period. Jan 20 proposed $1,250 final payment."),
      ("January-April | qualification before expansion","Retain existing consulting, training and software-site assumptions. Qualify exact release/hardware, rehearse recovery, confirm consent, license rights and support contract. No CCA/CISSP/pentest award date inferred. Household launch does not occur automatically because the calendar reaches May."),
      ("PAGE",""),
      ("May-November | incremental cohorts and combined capacity","Separate contractor execution from owner review. All amounts below come from the recalculated selected base workbook; acquisition and start dates are proposals."),
    ]
    for i in range(6,13):
        r=i+2
        calendar.append((str(w["Adoption"].cell(r,1).value).replace("\n"," "),
          f"New home/SMB: {w['Adoption'].cell(r,9).value}/{w['Adoption'].cell(r,10).value}; active {w['Adoption'].cell(r,11).value}/{w['Adoption'].cell(r,12).value}. New earned revenue ${m.cell(r,4).value:,.2f}; COGS ${m.cell(r,9).value:,.2f}; contractor {m.cell(r,5).value:.2f}/{m.cell(r,16).value:.0f}h. Combined owner {m.cell(r,13).value:.2f}/{m.cell(r,14).value:.0f}h ({m.cell(r,15).value})."))
    calendar += [("Full monthly forecast | original work retained","The following is the combined cash/cost view, not a second set of sales. Original detailed scopes and expense categories remain in the editable workbook."),
      ("PAGE","")]
    for i in range(13):
        c=i+2;r=i+5
        calendar.append((str(w["Monthly Inputs"].cell(r,1).value).replace("\n"," "),
          f"{w['Calendar and Value'].cell(r,2).value}. Combined revenue ${p.cell(5,c).value:,.2f}; costs ${p.cell(9,c).value:,.2f}; receipts ${p.cell(13,c).value:,.2f}; net cash ${p.cell(18,c).value:,.2f}."))
    calendar.append(("Review before selling","Release/OS acceptance, authorized inputs, customer acceptance and paid support staffing are gates. Active testing requires separate written authority. Home recurring pricing is proposed at $69; a $49 price would lose money at the assumed support load. Measure actual handling time before approving the tariff. No savings guarantee, credential date or production-readiness claim is made."))
    pdf(OUT/"Guardian_Posse_December_Service_Calendar.pdf",calendar)
    print(json.dumps(report,indent=2))

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--export",action="store_true")
    args=parser.parse_args()
    export() if args.export else build()
