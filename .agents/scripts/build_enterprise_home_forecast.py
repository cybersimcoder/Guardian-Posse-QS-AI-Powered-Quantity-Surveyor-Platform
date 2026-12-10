"""Additive commercial scenario; preserves all retained baseline sheets.

Run with PYTHONPATH=.pythonlibs/lib/python3.11/site-packages python this_file.
Requires LibreOffice to calculate actual Excel formulas before exporting PDFs.
"""
from pathlib import Path
import hashlib
import json
import shutil
import subprocess
import zipfile
import xml.etree.ElementTree as ET
import openpyxl
import fitz
from openpyxl.utils import get_column_letter as col
from openpyxl.worksheet.datavalidation import DataValidation
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
from build_connected_service_forecast import build as build_connected, style

OUT = Path("generated-artifacts/gp-enterprise-home")
NAME = "Guardian_Posse_Enterprise_Home_Forecast.xlsx"
DATE = "2026-11-23"
I = "'Enterprise Inputs'!"

def inp(n):
    return f"{I}$B${n}"

def pdf(path, pages):
    styles = getSampleStyleSheet()
    styles["Heading1"].textColor = colors.HexColor("#174D38")
    story = []
    for j, (title, sections) in enumerate(pages):
        if j: story.append(PageBreak())
        story.append(Paragraph(title, styles["Heading1"]))
        story.append(Paragraph("GUARDIAN POSSE | PRIVATE PLANNING SCENARIO | 23 NOVEMBER 2026", styles["Normal"]))
        story.append(Spacer(1, 16))
        for heading, text in sections:
            story.append(Paragraph(heading, styles["Heading2"]))
            story.append(Paragraph(text, styles["BodyText"]))
            story.append(Spacer(1, 10))
    SimpleDocTemplate(str(path), rightMargin=40, leftMargin=40, topMargin=35, bottomMargin=35).build(story)

def build():
    OUT.mkdir(parents=True, exist_ok=True)
    source = Path("generated-artifacts/gp-connected-forecast/Guardian_Posse_Connected_December_Forecast.xlsx")
    if not source.exists(): build_connected()
    w = openpyxl.load_workbook(source)
    original_sheets = w.sheetnames[:]
    manifest = {"date": DATE, "source": str(source), "hashes": {}}
    for folder in ["gp-calendar-forecast", "gp-excel-companion", "gp-connected-forecast"]:
        for p in Path("generated-artifacts", folder).glob("*"):
            if p.suffix not in [".xlsx", ".pdf"]: continue
            dest = OUT/"originals"/folder/p.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            digest = hashlib.sha256(p.read_bytes()).hexdigest()
            if dest.exists(): assert hashlib.sha256(dest.read_bytes()).hexdigest() == digest
            else: shutil.copy2(p, dest)
            manifest["hashes"][str(p)] = digest
    s = w.create_sheet("Enterprise Inputs")
    rows = [
        ["Editable assumption", "Value", "Basis; all new inputs proposed unless stated"],
        ["Annual incremental Enterprise",25000,"User supplied, NOT vendor quote. Coverage Nov 22 2026-Nov 21 2027 assumed."],
        ["Enterprise annual upfront = 1; monthly = 0",1,"Assumed Nov 30 first payment. Monthly alternative pays prorated stub, then monthly; contract unknown."],
        ["Reserved VM monthly",100,"Illustrative sizing allowance, not quote; measure CPU/RAM and confirm configuration."],
        ["Storage monthly",10,"Unverified allowance; no inclusion assumed."],
        ["Bandwidth monthly",10,"Unverified allowance."],
        ["Database monthly",25,"Unverified allowance."],
        ["Fixed AI usage monthly",0,"No fixed usage committed; variable home cost below. Paid overages require separate budget."],
        ["Confirmed monthly credits",0,"Unknown; zero credit applied until contracted; cannot exceed gross usage."],
        ["Existing hosting offset monthly",0,"No separable hosting line in retained costs. Software/testing $350 and release tools $350 are NOT automatically hosting. Set only after invoice mapping."],
        ["Implementation cost, opening stub",2000,"One-time incremental contractor allowance; not measured."],
        ["Opening scenario cash",100000,"Illustrative funding, NOT bank balance; combined forecast and dedicated incremental runway shown separately."],
        ["Pi kit allowance",250,"Round allowance; Vilros public listing $249.99 on 2026-11-23, not binding quote."],
        ["Preparation labor per device",50,"Illustrative assembly/image/test, distinct from customer installation."],
        ["Outbound freight per device",25,"Illustrative; reseller inbound freight separately below."],
        ["Warranty reserve per device",25,"Planning provision, not vendor warranty charge; cash prudently ring-fenced at delivery."],
        ["Network accessories per device",10,"Ethernet cable allowance; Wi-Fi built in. Not a vendor price."],
        ["Acquisition tax rate",0.08,"Illustrative on kit+network only; resale exemption/jurisdiction unknown."],
        ["Inbound freight per device",0,"Reseller advertises free contiguous-US shipping over $10; confirm destination."],
        ["Hardware selling price per device",499,"Proposed, not approved customer offer; customer sales tax excluded."],
        ["Device count per new home",1,"1 default; optional 2; qualified BYOD=0. Two Pis are not universally required."],
        ["Home installation price","='Connected Inputs'!B3","Preserves $299 baseline; customer installation separate from kit preparation."],
        ["Home monthly subscription","='Connected Inputs'!B4","Preserves $69: $49 license + $15 support + $5 maintenance."],
        ["Installation hours","='Connected Inputs'!B8","Preserves 3 hours; second device increment below."],
        ["Support hours/month","='Connected Inputs'!B9","Preserves 0.5 hours; not unlimited."],
        ["Maintenance hours/month","='Connected Inputs'!B10","Preserves 0.25 hours."],
        ["Loaded labor hourly","='Connected Inputs'!B7","Preserves $60 contractor assumption; not owner salary."],
        ["Variable cloud/API per account/month","='Connected Inputs'!B14","Preserves $3 allowance, not mandatory cloud relay for offline-only use."],
        ["Payment fee rate",0.03,"Illustrative 3%, not provider quote."],
        ["Payment fee per transaction",0.30,"One setup+hardware transaction/new home plus one recurring/account-month."],
        ["Selected low/base/high",2,"1/2/3; same home acquisition schedule as retained Adoption sheet."],
        ["Low monthly churn",0.04,"Planning sensitivity, no measured retention history."],
        ["Base monthly churn",0.02,"Planning sensitivity; expected accounts can be fractional."],
        ["High monthly churn",0.01,"Planning sensitivity."],
        ["Low support multiplier",1.5,"Low demand/high workload downside."],
        ["Base support multiplier",1,"Preserved support utilization."],
        ["High support multiplier",0.75,"Unproven efficiency assumption."],
        ["Extra installation hours for second device",1,"Proposed additional labor."],
        ["Extra installation price for second device",99,"Proposed, not approved offer."],
        ["Initial inventory device count",2,"Purchase in opening November stub; later buy one month ahead of forecast deliveries."],
        ["Monthly contractor capacity","='Connected Inputs'!B18","40 hours; includes SMB work and Pi preparation, not just home calls."],
        ["Comparison monthly contribution",50,"Illustrative contribution AFTER variable costs; not $69 gross revenue."],
    ]
    for r in rows: s.append(r)
    style(s,{1:49,2:22,3:100})
    for row in range(2,43): s.row_dimensions[row].height=45
    for cell,lo,hi in [("B3",0,1),("B21",0,2),("B31",1,3)]:
        dv=DataValidation(type="whole",operator="between",formula1=lo,formula2=hi)
        s.add_data_validation(dv);dv.add(cell)
    u=w.create_sheet("Unit Economics")
    unit=[
        ["Metric","Amount","Interpretation"],
        ["Illustrative delivered allowance",f"=SUM({inp(13)}:{I}$B$16)","$250+$50+$25+$25=$350 before separately identified network/tax."],
        ["Kit power supply",0,"Included 27W supply; zero ADDITIONAL charge, not free component."],
        ["Kit storage",0,"Included 32GB microSD; endurance/retention qualification pending; SSD upgrade not included."],
        ["Kit cooling/case",0,"Included active/passive aluminum case; no duplicate cost."],
        ["Inventory acquisition unit",f"={inp(13)}+{inp(17)}+({inp(13)}+{inp(17)})*{inp(18)}+{inp(19)}","Kit+network+tax+inbound freight. Inventory on purchase, COGS on delivery."],
        ["Fully burdened device COGS",f"=B6+SUM({inp(14)}:{I}$B$16)","$380.80 default; warranty planning reserve included."],
        ["Hardware margin before fees",f"={inp(20)}-B7","Per device."],
        ["Monthly contribution",f"={inp(23)}-({inp(25)}*CHOOSE({inp(31)},{inp(35)},{inp(36)},{inp(37)})+{inp(26)})*{inp(27)}-{inp(28)}-{inp(23)}*{inp(29)}-{inp(30)}","After support, maintenance, variable cloud and payment fees; before shared fixed costs."],
        ["One-device initial invoice",f"={inp(20)}+{inp(22)}","Hardware plus installation; subscription separate."],
        ["Two-device initial invoice",f"=2*{inp(20)}+{inp(22)}+{inp(39)}","Optional second device, no forced second subscription."],
        ["Qualified BYOD initial invoice",f"={inp(22)}","No hardware sale/preparation; compatible existing hardware only."],
        ["Monthly net fixed usage",f"=MAX(0,SUM({inp(4)}:{I}$B$8)-{inp(9)})","Separate compute/storage/bandwidth/database/AI; credits capped at usage."],
        ["Incremental fixed usage",f"=B13-{inp(10)}","Offset only confirmed replaced baseline hosting, default zero."],
        ["Enterprise-only customer-months at $50",f"={inp(2)}/{inp(42)}","500; excludes implementation and fixed usage."],
        ["Enterprise-only full-year average customers","=ROUNDUP(B15/12,0)","42 full-year average, NOT 42 acquired late in year."],
        ["All-in fixed hurdle at $50",f"=({inp(2)}+12*B14+{inp(11)})/{inp(42)}","Includes fixed usage and implementation; excludes hardware contribution."],
        ["All-in average customers at modeled contribution",f'=IF(B9>0,({inp(2)}+12*B14+{inp(11)})/B9/12,"NO BREAK-EVEN")',"Recurring-only hurdle, no setup or hardware subsidy."],
    ]
    for r in unit:u.append(r)
    style(u,{1:51,2:23,3:100})
    for r in range(2,19):u.row_dimensions[r].height=40
    # Three independent formula-linked ramps; retains original baseline cohorts.
    for case in range(1,4):
        m=w.create_sheet(f"Home {case}")
        m.append(["Month","Fraction","New homes","Opening active","Churn","Closing active","Avg active","Account-months","Devices delivered","Device purchases","Closing inventory","Inventory cash","Hardware revenue","Install revenue","Recurring revenue","Delivery COGS","Service labor","Variable cloud","Payment fees","Contribution","Fixed costs","Enterprise expense","Implementation","Incremental profit","Enterprise payment","Net incremental cash","Cumulative cash delta","Dedicated cash","Contractor hours","Capacity","Status","Inventory value"])
        for i in range(13):
            r=i+2; prev=r-1
            f={
                1:f"=Adoption!A{r}",2:f"=Adoption!B{r}",3:f"=Adoption!{col(case+2)}{r}",
                4:"=0" if i==0 else f"=F{prev}",
                5:f"=D{r}*{inp(31+case)}*B{r}",6:f"=D{r}-E{r}+C{r}",
                7:f"=(D{r}+F{r})/2",8:f"=G{r}*B{r}",9:f"=C{r}*{inp(21)}",
                10:f"=MAX(0,I{r}"+(f"+Adoption!{col(case+2)}{r+1}*{inp(21)}" if i<12 else "")+f"-{f'K{prev}' if i else '0'}"+(f",IF({inp(21)}>0,{inp(40)},0)" if i==0 else "")+")",
                11:f"={f'K{prev}' if i else '0'}+J{r}-I{r}",12:f"=J{r}*'Unit Economics'!B6",
                13:f"=I{r}*{inp(20)}",14:f"=C{r}*({inp(22)}+MAX(0,{inp(21)}-1)*{inp(39)})",
                15:f"=H{r}*{inp(23)}",16:f"=I{r}*'Unit Economics'!B7",
                17:f"=(C{r}*({inp(24)}+MAX(0,{inp(21)}-1)*{inp(38)})+H{r}*({inp(25)}*{inp(34+case)}+{inp(26)}))*{inp(27)}",
                18:f"=H{r}*{inp(28)}",19:f"=SUM(M{r}:O{r})*{inp(29)}+(C{r}+H{r})*{inp(30)}",
                20:f"=SUM(M{r}:O{r})-SUM(P{r}:S{r})",
                21:f"='Unit Economics'!B14*B{r}",22:f"={inp(2)}/12*B{r}",
                23:f"={inp(11)}" if i==0 else "=0",24:f"=T{r}-SUM(U{r}:W{r})",
                25:f"=IF({inp(3)}=1,{inp(2)}*{1 if i==0 else 0},V{r})",
                26:f"=X{r}+V{r}-Y{r}+I{r}*'Unit Economics'!B6-L{r}",
                27:f"=SUM(Z$2:Z{r})",28:f"={inp(12)}+AA{r}",
                29:f"=Q{r}/{inp(27)}+I{r}*{inp(14)}/{inp(27)}+(Adoption!J{r}*'Connected Inputs'!B11+Adoption!L{r}*('Connected Inputs'!B12+'Connected Inputs'!B13)*B{r})",
                30:f"={inp(41)}*B{r}",31:f'=IF(AC{r}>AD{r},"STAFFING GAP","WITHIN PLAN")',
                32:f"=K{r}*'Unit Economics'!B6",
            }
            for c,v in f.items():m.cell(r,c,v)
        style(m,{1:25})
    p=w.create_sheet("Enterprise P&L",0)
    labels=["Metric"]+[f"=Adoption!A{r}" for r in range(2,15)]+["Total / ending"]
    p.append(labels)
    names={2:"Retained company revenue",3:"Retained SMB cohort revenue",4:"Revised home revenue",5:"Total revenue",6:"Retained company costs",7:"Retained SMB cohort COGS",8:"Revised home variable COGS",9:"Incremental fixed usage",10:"Enterprise expense",11:"Implementation",12:"Total costs",13:"Revised budget profit",14:"Original company profit",15:"Incremental home + hosting profit",16:"Baseline company net cash",17:"SMB net cash",18:"Home + hosting net cash",19:"Combined net cash",20:"Cash including assumed funding",21:"Home account-months",22:"Home devices delivered",23:"Enterprise payment",24:"Inventory asset",25:"Enterprise prepaid balance"}
    for r,label in names.items():p.cell(r,1,label)
    for i in range(13):
        c=col(i+2);r=i+2
        def home(field):
            return f"CHOOSE({inp(31)},'Home 1'!{field}{r},'Home 2'!{field}{r},'Home 3'!{field}{r})"
        F={
            2:f"='P&L'!{c}13",3:f"='Connected Monthly'!C{r}",
            4:f"={home('M')}+{home('N')}+{home('O')}",5:f"=SUM({c}2:{c}4)",
            6:f"='P&L'!{c}15",
            7:f"=(Adoption!J{r}*'Connected Inputs'!$B$11+Adoption!L{r}*('Connected Inputs'!$B$12+'Connected Inputs'!$B$13)*Adoption!B{r})*'Connected Inputs'!$B$7+Adoption!L{r}*'Connected Inputs'!$B$15*Adoption!B{r}+{c}3*'Connected Inputs'!$B$23",
            8:f"={home('P')}+{home('Q')}+{home('R')}+{home('S')}",
            9:f"={home('U')}",10:f"={home('V')}",11:f"={home('W')}",
            12:f"=SUM({c}6:{c}11)",13:f"={c}5-{c}12",14:f"='P&L'!{c}17",
            15:f"={home('X')}",16:f"='P&L'!{c}27",17:f"={c}3-{c}7",18:f"={home('Z')}",
            19:f"=SUM({c}16:{c}18)",20:f"={inp(12)}+SUM($B19:{c}19)",
            21:f"={home('H')}",22:f"={home('I')}",23:f"={home('Y')}",24:f"={home('AF')}",
            25:f"=SUM($B23:{c}23)-SUM($B10:{c}10)",
        }
        for row,v in F.items():p[f"{c}{row}"]=v
    for r in names:p[f"O{r}"]=f"=N{r}" if r in [20,24,25] else f"=SUM(B{r}:N{r})"
    style(p,{1:39})
    comp=w.create_sheet("Hosting and ROI")
    for row in [
        ["Metric","Baseline hosting","Always-on without Enterprise","Enterprise + always-on"],
        ["Retained company profit","='P&L'!O17","=B2","=B2"],
        ["New home contribution","=0", "=SUM('Home 2'!T2:T14)","=C3"],
        ["New annual fixed usage","=0","=12*'Unit Economics'!B14","=C4"],
        ["Implementation","=0",f"={inp(11)}","=C5"],
        ["Enterprise expense","=0","=0",f"={inp(2)}"],
        ["Incremental home + hosting profit","=0","=C3-SUM(C4:C6)","=D3-SUM(D4:D6)"],
        ["Incremental return on fixed spend","N/A",'=IF(SUM(C4:C6)>0,C7/SUM(C4:C6),"N/A")','=IF(SUM(D4:D6)>0,D7/SUM(D4:D6),"N/A")'],
        ["Basis","Retained costs; existing hosting not separately identified.","Same base home cohort, no incremental plan upgrade assumed; verify existing paid-plan eligibility.","Enterprise buys contractual/team/governance needs, NOT sole access to always-on."],
    ]:comp.append(row)
    style(comp,{1:40,2:35,3:52,4:52})
    comp.row_dimensions[9].height=100
    sens=w.create_sheet("Ramp Sensitivity")
    sens.append(["Case","Account-months","Average active / 12","Contribution","Fixed+implementation","Incremental profit","Return on fixed spend","Dedicated ending cash","First negative cash period","Combined ending cash","Recurring contribution/account-month"])
    for case in range(1,4):
        r=case+1;h=f"'Home {case}'!"
        sens.append([["Low","Base","High"][case-1],f"=SUM({h}H2:H14)",f"=B{r}/12",f"=SUM({h}T2:T14)",f"=SUM({h}U2:W14)",f"=D{r}-E{r}",f'=IF(E{r}>0,F{r}/E{r},"N/A")',f"={h}AB14",f'=IF(MIN({h}AB2:AB14)>=0,"Beyond modeled horizon",MATCH(TRUE,INDEX({h}AB2:AB14<0,0),0))',f"={inp(12)}+'P&L'!O28+SUM({h}Z2:Z14)+SUM('Enterprise P&L'!B17:N17)",f"={inp(23)}-({inp(25)}*{inp(34+case)}+{inp(26)})*{inp(27)}-{inp(28)}-{inp(23)}*{inp(29)}-{inp(30)}"])
    style(sens,{1:23})
    s=w.create_sheet("Scenario Calendar")
    events=[
        ("Nov 23-30 2026","Contract and payment assumption","Review Enterprise order form; assumed annual $25,000 payment Nov 30 for Nov 22-Nov 21 service. Dates/billing unconfirmed; monthly alternative editable. Do not sign based on forecast."),
        ("Nov 30 2026","Inventory and implementation","Assume two kits purchased and $2,000 implementation paid. Inventory not expensed until delivery; no purchase authorized."),
        ("Dec 1-4 2026","Reserved VM sizing","Benchmark RAM/CPU/concurrency and price chosen VM; verify credits, storage, egress, database and AI separately. Map old hosting invoices before applying offset."),
        ("Dec 7-11 2026","Proposed deployment and recovery qualification","Always-on deployment only after approval; test restart, backup restore and access controls. These are planned activities, not achieved evidence."),
        ("Dec 7 / Dec 21 2026","Preserved first engagement","Original $1,250 deposit Dec 7, $2,500 earned on accepted deliverables Dec 21; balance due Jan 20. No household receipts in December."),
        ("Dec 14-18 2026","Household sandbox pilot","Unpaid internal trial using purchased inventory; no customer appliance sale or formal acceptance implied. Track support and preparation hours."),
        ("Dec 21-31 2026","Cost close and capacity","Recognize $25,000/12 = $2,083.33 Enterprise expense for December, not another annual payment. Reserve 40 contractor hours/full month; reconcile platform invoices."),
        ("Jan-Apr 2027","Release and commercial gates","Keep original calendar engagements. Obtain independent device, recovery, custody and scoped security acceptance; refresh reseller and tax quotes. Failure delays sales."),
        ("May-Oct 2027","Conditional household delivery","Base one new home/month, high two/month; low one in June/August/October. New homes activate mid-period on average. Churn is an expected-value assumption."),
        ("Monthly May-Nov 2027","Recurring delivery and inventory","Buy next month forecast devices; bill support/license separately, inspect backups/updates, measure handling hours and SLA. Calendar cash assumes same-period collection."),
        ("Nov 1-21 2027","Horizon close","Final 0.7 month expense and service recognition; this window plus opening 0.3 totals 12 months. Renewal is outside horizon."),
    ]
    s.append(["Assumed date","Milestone","Action / payment / gate"])
    for row in events:s.append(row)
    style(s,{1:26,2:41,3:110})
    for r in range(2,len(events)+2):s.row_dimensions[r].height=75
    guide=w.create_sheet("Enterprise Read Me",0)
    notes=[
        ("Scenario, not approved offer","Enterprise + always-on + managed local-agent hardware option. All retained source sheets unchanged, including baseline home BYOD and $299/$69 pricing. Enterprise P&L replaces the home cohort calculation; it does NOT add both old and new home revenue."),
        ("Source precedence","Companion workbook preserves original common model sheets and adds guidance. Existing connected-document authoring source extends that workbook. Original files and hashes retained under originals; approval provenance inherited, not independently re-attested."),
        ("Contract inclusions unknown","No Enterprise order form was supplied. $25,000 is user-supplied incremental budget. VM, storage, bandwidth, database, AI and credits are separately editable. Default hosting offset zero pending invoice review; do not subtract mixed software/tool budgets wholesale."),
        ("Public hardware quote, 2026-11-23","Vilros Pi 5 8GB Basic Starter Kit $249.99 displayed; 27W PSU, 32GB microSD and active aluminum case included. URL https://vilros.com/products/raspberry-pi-5-8gb-basic-starter-kit . Public price observation, not binding landed quote. Page has conflicting stock widgets; confirm actual stock."),
        ("Alternative public quote, same date","Vilros complete 8GB kit $264.99 in comparison table, 128GB microSD and two HDMI cables; https://vilros.com/products/raspberry-pi-5-8gb-complete-kit . Refresh price/stock. Basic kit candidate is for bounded local-agent workflows, NOT evidence of large-model inference performance."),
        ("Landed cost","$350 illustrative delivered COGS = kit 250 + prep 50 + outbound shipping 25 + warranty 25. Default model adds $10 network and $20.80 acquisition tax = $380.80. Included PSU/storage/case are not counted twice; inbound freight zero for advertised contiguous-US offer. Warranty reserve is GP planning allowance, separate from vendor one-year limited warranty."),
        ("Packaging","Managed local-agent subscription separately priced from hardware and installation. Qualified BYOD is optional; one Pi is default, second optional at $499 plus $99 extra setup. Two devices not required for all homes. Shared hosting is an internal platform cost. Cloud relay required only for continuous-cloud features; local/offline features do not universally require relay or Enterprise."),
        ("Billing and timing","Forecast window preserved: Nov 22 2026-Nov 21 2027, 13 columns/12 elapsed months. Enterprise recognition 25000/12 prorated .3/1/.../.7; upfront cash in opening stub or prorated monthly option. Hardware bought one period ahead; revenue and COGS at accepted delivery. Same-period collections assumed; no customer sales tax income. Warranty reserve conservatively cash-ring-fenced, not an actual paid claim."),
        ("Capacity and adoption","Home 1/2/3 are low/base/high with 4%/2%/1% monthly churn, support multipliers 1.5/1/.75. Average active=(opening+closing)/2; customers can be fractional expected values. Setup revenue earned on acceptance; no sales until May earliest. SMB remains the retained selected cohort across comparisons; owner QA and existing engagements remain in retained capacity sheets."),
        ("ROI and runway","Incremental return=(home contribution - new fixed/implementation spend)/new fixed/implementation spend, NOT company-wide ROI or valuation. Base company profit kept separately. Dedicated cash starts with illustrative $100k; first negative period is runway indicator, not funding commitment. Unsold inventory remains cash tied up and an asset."),
        ("Enterprise decision","Reserved VM runs continuously and is available without Enterprise on paid plans. Contract only if verified requirements for team administration, governance, security terms and support justify incremental cost. Confirm each requirement and remedy in the actual contract; no assumed compliance inheritance."),
        ("Platform sources checked 2026-11-23","https://docs.replit.com/features/publishing/deployment-types ; https://docs.replit.com/billing/deployment-pricing ; https://docs.replit.com/billing/about-usage-based-billing ; https://docs.replit.com/billing/plans/replit-enterprise . Compute configuration drives price; no contracted inclusions verified."),
        ("Built / Measured / Proposed","Built: retained editable source and this linked scenario. Measured: formula recalculation/reconciliation and dated public price observation only. Proposed: pricing, dates, demand, utilization, deployment, pilots. Buying a plan does not qualify hardware, complete receipt custody, grant CUI authority or produce a release-ready product."),
        ("Editing and exports","Yellow inputs editable. Model recalculates in Excel/LibreOffice. PDFs are dated snapshots; rerun this script after changing its authored assumptions, or issue separately recalculated revised exports. Baseline narrative pages are appended unchanged and labeled by this addendum, not silently rewritten."),
    ]
    guide.append(["Read first","Scope and basis"])
    for row in notes:guide.append(row)
    style(guide,{1:35,2:135})
    for r in range(2,len(notes)+2):guide.row_dimensions[r].height=90
    w.save(OUT/NAME)
    # Recalculate in isolated output, then graft new sheets' caches into original
    # OOXML. This retains every baseline formula, style and print definition.
    calc=OUT/"recalculated";calc.mkdir(exist_ok=True)
    result=subprocess.run(["libreoffice","-env:UserInstallation=file:///tmp/gp-enterprise-calc","--headless","--convert-to","xlsx","--outdir",str(calc),str(OUT/NAME)],capture_output=True,text=True,timeout=120)
    assert result.returncode==0,result.stderr
    values=openpyxl.load_workbook(calc/NAME,data_only=True)
    assert not [(s.title,c.coordinate,c.value) for s in values for row in s for c in row if c.data_type=="e"]
    ns={"m":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    temp=OUT/"cached.xlsx"
    with zipfile.ZipFile(OUT/NAME) as src,zipfile.ZipFile(temp,"w",zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            data=src.read(info.filename)
            if info.filename.startswith("xl/worksheets/sheet") and info.filename.endswith(".xml"):
                index=int(info.filename.split("sheet")[-1].split(".")[0])-1
                title=w.sheetnames[index]
                root=ET.fromstring(data)
                for c in root.findall(".//m:c",ns):
                    if c.find("m:f",ns) is None:continue
                    value=values[title][c.attrib["r"]].value
                    v=c.find("m:v",ns)
                    if v is None:v=ET.SubElement(c,"{"+ns["m"]+"}v")
                    if isinstance(value,str):c.set("t","str")
                    else:c.attrib.pop("t",None)
                    v.text=str(value) if value is not None else ""
                data=ET.tostring(root)
            dst.writestr(info,data)
    temp.replace(OUT/NAME)
    final=openpyxl.load_workbook(OUT/NAME)
    base=openpyxl.load_workbook(source)
    for name in original_sheets:
        for row in base[name]:
            for c in row:assert final[name][c.coordinate].value==c.value,(name,c.coordinate)
    manifest["retained_sheets_unchanged"]=original_sheets
    (OUT/"source-reconciliation.json").write_text(json.dumps(manifest,indent=2))
    export(values, events, notes)

def export(v,events,notes):
    p=v["Enterprise P&L"];u=v["Unit Economics"];s=v["Ramp Sensitivity"]
    money=lambda x:f"${x:,.2f}"
    summary=[
        ("Decision","Keep the managed local-agent offer separate from the platform procurement. Always-on without Enterprise is the lower-cost comparator. Buy Enterprise only against verified contractual/team/governance/security/support requirements; no contract was supplied."),
        ("Known budget versus assumptions","User-supplied incremental Enterprise: $25,000 annually, $2,083.33 per full month. Fixed usage allowance $145/month and one-time implementation $2,000 are separate, unquoted. Credits and old-hosting offset default to zero until confirmed."),
        ("Household pricing and landed cost",f"Preserve $299 installation and $69/month ($49 license + $15 support + $5 maintenance). Proposed hardware $499/device. One-device initial invoice {money(u['B10'].value)}; optional two-device {money(u['B11'].value)}; qualified BYOD $299. Recurring fees and customer sales tax are separate. Kit listing $249.99; $350 illustrative COGS rises to {money(u['B7'].value)} after network/tax assumptions."),
        ("Contribution is not revenue",f"At preserved support utilization, modeled monthly contribution is {money(u['B9'].value)}, not $50. At $50 contribution, Enterprise alone requires 500 customer-months or 42 full-year average accounts. Fixed usage and implementation lift that to {u['B17'].value:,.1f} customer-months. Modeled-contribution all-in hurdle: {u['B18'].value:,.1f} full-year average accounts."),
        ("Base incremental versus company results",f"Base household cohort supplies {s['B3'].value:,.2f} customer-months, averaging {s['C3'].value:,.2f} active homes over the year. Household/hosting incremental profit {money(p['O15'].value)}; original company profit {money(p['O14'].value)}; revised combined profit {money(p['O13'].value)} including retained SMB cohort. This is a planning result, not booked income or measured product ROI."),
        ("Cash and capital",f"Annual Enterprise cash {money(p['O23'].value)} differs from monthly recognition. Ending combined cash {money(p['O20'].value)} includes assumed $100,000 opening funding, not a bank balance. Initial kit inventory is paid before revenue; ending inventory asset {money(p['O24'].value)}. Warranty reserves are conservatively cash-ring-fenced. See low/base/high and monthly alternatives in workbook."),
    ]
    limits=[
        ("Sensitivity", "<br/>".join(f"{s.cell(r,1).value}: {s.cell(r,2).value:.2f} customer-months; incremental profit {money(s.cell(r,6).value)}; return on fixed spend {s.cell(r,7).value:.1%}; dedicated ending cash {money(s.cell(r,8).value)}; runway: {s.cell(r,9).value}." for r in range(2,5))),
        ("Packaging and gates",notes[6][1]),
        ("Evidence limits",notes[12][1]),
        ("Quote and platform sources",notes[3][1]+"<br/><br/>"+notes[4][1]+"<br/><br/>"+notes[11][1]),
    ]
    pdf(OUT/"Enterprise_Home_Business_Case.pdf",[("Enterprise and household business case",summary),("Sensitivity, sources and release boundaries",limits)])
    pdf(OUT/"calendar-addendum.pdf",[
        ("December calendar | revised scenario",[(a+" | "+b,c) for a,b,c in events[:6]]),
        ("Service delivery and cash recognition",[(a+" | "+b,c) for a,b,c in events[6:]]+
         [("Read with retained calendar","The following seven baseline pages are retained unchanged. New scenario costs above supplement them; Enterprise P&L is the revised financial authority. Dates are assumptions, not scheduled commitments.")])
    ])
    d=fitz.open(OUT/"calendar-addendum.pdf")
    with fitz.open("generated-artifacts/gp-excel-companion/Guardian_Posse_December_Service_Calendar.pdf") as baseline:d.insert_pdf(baseline)
    d.save(OUT/"Guardian_Posse_Enterprise_December_Calendar.pdf")
    (OUT/"business-case.md").write_text("\n\n".join(f"## {h}\n{t}" for h,t in summary+limits))
    print(json.dumps({"profit":p["O13"].value,"incremental":p["O15"].value,"contribution":u["B9"].value,"customer_months":s["B3"].value},indent=2))

if __name__=="__main__":build()
