"""Software-inclusive scenario, retaining the prior service forecast as a baseline."""
import json, zipfile
from pathlib import Path
from datetime import datetime,timedelta
import xlsxwriter
import pymupdf as fitz

OUT=Path("generated-artifacts/gp-software-forecast");OUT.mkdir(parents=True,exist_ok=True)
base=json.loads(Path("generated-artifacts/gp-forecast/forecast-calculation-check.json").read_text())
oldret=[0,0,0,1,1,2,2,3,3,4,5,6]
ret=[min(x,2) for x in oldret]
active=[0,0,0,4,5,6,7,8,9,10,11,12]
new=[active[i]-(active[i-1] if i else 0) for i in range(12)]
prices=[2500,3000,6000,5000,6500,5000,7500,6000,6500,5000,7500,6500]
projects=["Readiness discovery","M365 baseline review","Security risk roadmap","External network pentest","IR plan / tabletop","External network pentest","CMMC/NIST readiness sprint","Security risk roadmap","IR plan / tabletop","External network pentest","CMMC/NIST readiness sprint","IR plan / tabletop"]
starts=[datetime(2026+(10+i)//12,(10+i)%12+1,22) for i in range(12)]
ends=[datetime(2026+(11+i)//12,(11+i)%12+1,22)-timedelta(days=1) for i in range(12)]
inputs=[
("Software license / site / month",749,"Proposed price; one qualified local Hub plus up to two approved Pi nodes, one customer site."),
("Maintenance and support / site / month",250,"Proposed price; 1.5 hours planned average handling per month; package includes up to 1 hour scheduled assistance. No unlimited support."),
("Setup fee / site",1500,"4 hours standard onboarding; milestones include tested install, restore demonstration and customer acceptance."),
("Support labor hours / active site",1.5,"Plan includes tickets, upgrade help and minor triage; do not also bill these hours to advisory retainer."),
("Setup hours / site",4,"Existing compatible customer hardware and completed site prerequisites only."),
("Shared release / upgrade hours / month",12,"After launch: patch testing, packaging, documentation. Not a budget for unlimited new features."),
("Shared release tools / month",350,"Incremental allowance on top of the original tools budget."),
("Direct software servicing cost / site",50,"License/signing/admin/download allowances; no customer cloud inference included."),
("Software legal review at prelaunch",1500,"One-time expense assumption: licensing, support terms and vendor/model redistribution review."),
("Independent release QA at prelaunch",3000,"One-time outside specialist allowance, not a second customer-delivery employee or an obtained quote."),
("GP hub electricity / operations / month",100,"From commissioning; modeled allowance, not measured consumption."),
("GP hub warranty allowance",300,"One-time operating allowance at commissioning; obtain actual coverage quote."),
("Tax allowance on equipment",.075,"7.5% planning placeholder only; replace with actual ship-to sales tax."),
("Depreciation months",36,"Management straight-line estimate, zero residual; accountant determines tax treatment."),
("Opening cash",0,"Unknown: zero placeholder. Funding shown separately from operating profit."),
("Monthly consulting retainer price",1500,"Separate 8-hour governance advice engagement; maximum two clients in this scenario."),
("Monthly consulting retainer hours",8,"No software troubleshooting double-billed here."),
("Cash buffer above modeled minimum",5000,"Suggested reserve for delays; not a guarantee."),
]
hardware=[
("Mac Studio Ultra / 512GB / 4TB",23799,"Apple configurator: $29,799 for 512GB/16TB less $6,000 for 4TB. Retrieved Nov 22 2026; re-quote before ordering."),
("External backup storage",1200,"Budget allowance; separate encrypted backup with tested restore. Not redundant live compute."),
("UPS / surge protection",500,"Budget allowance."),
("10Gb networking and cables",800,"Budget allowance; verify switches, ports and actual local throughput."),
("Display / keyboard / accessories",800,"Budget allowance; reuse existing items if appropriate."),
("Two Pi test kits / storage / spares",600,"GP lab-only allowance; not customer hardware included in subscriptions."),
]
capex=sum(x[1] for x in hardware)*1.075
dep=capex/36
rows=[];cum=0
for i,b in enumerate(base["periods"]):
 r={}
 r["project"]=prices[i];r["retainer"]=ret[i]*1500;r["license"]=active[i]*749;r["support"]=active[i]*250;r["setup"]=new[i]*1500
 r["revenue"]=sum(r.values())
 r["baseline_cost"]=b["cost"]
 r["release_tools"]=350;r["direct"]=active[i]*50;r["legal"]=1500 if i==2 else 0;r["qa"]=3000 if i==2 else 0
 r["operations"]=100 if i>=3 else 0;r["warranty"]=300 if i==3 else 0
 r["cashcost"]=r["baseline_cost"]+sum(r[k] for k in ["release_tools","direct","legal","qa","operations","warranty"])
 r["dep"]=dep if i>=3 else 0;r["cost"]=r["cashcost"]+r["dep"];r["profit"]=r["revenue"]-r["cost"]
 r["cash"]=b["cash"]-(oldret[i]-ret[i])*1500+r["license"]+r["support"]+r["setup"]
 r["capex"]=capex if i==0 else 0;r["netcash"]=r["cash"]-r["cashcost"]-r["capex"];cum+=r["netcash"];r["cum"]=cum
 r["hours"]=b["hours"]-(oldret[i]-ret[i])*8+active[i]*1.5+new[i]*4+([8,8,24][i] if i<3 else 12)
 r["mrr"]=r["license"]+r["support"]
 rows.append(r)
assert max(r["hours"] for r in rows)<=160
wb=xlsxwriter.Workbook(OUT/"GP_Local_Software_Recurring_Revenue_Forecast.xlsx")
title=wb.add_format({"bold":True,"font_size":18,"font_color":"#14384A"})
head=wb.add_format({"bold":True,"bg_color":"#14384A","font_color":"white","text_wrap":True,"valign":"vcenter"})
wrap=wb.add_format({"text_wrap":True,"valign":"top"})
inp=wb.add_format({"bg_color":"#FFF2CC","num_format":'#,##0.00;[Red](#,##0.00);–'})
num=wb.add_format({"num_format":'#,##0;[Red](#,##0);–'})
tot=wb.add_format({"bold":True,"num_format":'#,##0;[Red](#,##0);–',"bg_color":"#E2EFED","bottom":6})
sec=wb.add_format({"bold":True,"bg_color":"#DCECF0"})
pct=wb.add_format({"bg_color":"#FFF2CC","num_format":"0.0%"})
def sheet(name):
 w=wb.add_worksheet(name);w.hide_gridlines(2);w.freeze_panes(4,1);w.set_column(0,0,43);w.set_column(1,13,14)
 w.set_landscape();w.set_paper(3);w.fit_to_pages(1,1);w.set_margins(.3,.3,.4,.4);w.set_footer("&LGuardian Posse | Conditional forecast, not booked sales&RPage &P")
 return w
a=sheet("Inputs");a.merge_range("A1:F1","Software assumptions | yellow cells are editable",title)
a.write_row(3,0,["Input","Value","Basis"],head)
for i,(n,v,note) in enumerate(inputs,4):
 a.write(i,0,n,wrap);a.write(i,1,v,pct if i==16 else inp);a.merge_range(i,2,i,7,note,wrap);a.set_row(i,44)
h=sheet("Hardware");h.merge_range("A1:H1","GP lab / support hub | not customer hardware",title)
h.write_row(3,0,["Item","Budget ($)","Basis"],head)
for i,(n,v,note) in enumerate(hardware,4):
 h.write(i,0,n,wrap);h.write(i,1,v,inp);h.merge_range(i,2,i,8,note,wrap);h.set_row(i,42)
h.write(11,0,"Equipment subtotal");h.write_formula(11,1,"=SUM(B5:B10)",num,sum(x[1] for x in hardware))
h.write(12,0,"Sales tax allowance");h.write_formula(12,1,"=B12*Inputs!B17",num,capex-sum(x[1] for x in hardware))
h.write(13,0,"512GB installed lab cash budget");h.write_formula(13,1,"=SUM(B12:B13)",tot,capex)
h.write(14,0,"Monthly depreciation");h.write_formula(14,1,"=B14/Inputs!B18",num,dep)
h.write(16,0,"256GB / 4TB Mac alternative");h.write(16,1,12299,inp)
h.write(17,0,"256GB complete lab / tax budget");h.write_formula(17,1,"=(B17+SUM(B6:B10))*(1+Inputs!B17)",num,(12299+3900)*1.075)
h.write(18,0,"Cash saved by 256GB choice");h.write_formula(18,1,"=B14-B18",tot,11500*1.075)
h.merge_range("A21:I23","512GB is a capacity option for larger local models and concurrency, not stronger encryption or guaranteed speed. Start with 256GB unless measured model memory, context size and concurrency justify the extra $11,500 before tax. Compression should generally precede encryption; compression ratios and cryptographic performance must be benchmarked on actual workloads. RAM is not evidence retention or key protection.",wrap)
h.merge_range("A25:I27","Assume order/payment in period 1 and commissioning at start of period 4 (Feb 22, 2027). The fetched Apple page showed a 9–10-week lead estimate, not an Ohio delivery promise. This machine is for GP release qualification and sanitized support; customers retain their own local data and hardware. Do not centralize client CUI on this hub. One Mac remains a single point of failure.",wrap)
h.merge_range("A29:I31","Hardware cash is capital expenditure, not a full immediate P&L expense. Depreciation starts at commissioning; warranty/operating costs are separate. No financing, tax depreciation election or resale revenue assumed. Customer Mac/Pi purchases are paid directly by customers and excluded from GP revenue and cost; compatible hardware must be quoted before onboarding.",wrap)
b=sheet("Prior Service Baseline");b.merge_range("A1:H1","Prior forecast inputs | kept for reconciliation",title)
b.write_row(3,0,["Period","Project fee","Old active retainers","Old costs","Old cash receipts","Old all-in hours","Project"],head)
for i,x in enumerate(base["periods"],4):
 j=i-4;b.write_row(i,0,[f"M{j+1}",prices[j],oldret[j],x["cost"],x["cash"],x["hours"],projects[j]],inp);b.set_row(i,30)
b.set_column(6,6,35)
detail=sheet("Original Cost Detail")
detail.merge_range("A1:N1","Carried-forward operating costs | retained from prior forecast",title)
detail.write(3,0,"Cost item",head)
for j in range(12):detail.write(3,j+1,f"M{j+1}",head)
detail.write(3,13,"Total",head)
costlines=[
("Training",[4260,3500]+[0]*10),
("Exam / certification reserve",[0,0,1500]+[0]*9),
("Owner compensation",[4736]*12),
("Payroll / benefits allowance",[473.6]*12),
("Original software / testing tools",[350,350]+[550]*10),
("Insurance",[250]*12),
("Marketing",[400]*12),
("Legal / accounting",[250]*12),
("Phone / internet",[100]*12),
("Travel",[300]*12),
("Original contingency reserve",[.05*(t+e+1650+(200 if j>=2 else 0)) for j,(t,e) in enumerate(zip([4260,3500]+[0]*10,[0,0,1500]+[0]*9))]),
]
for rr,(name,values) in enumerate(costlines,4):
 detail.write(rr,0,name,wrap)
 for j,v in enumerate(values):detail.write(rr,j+1,v,inp)
 detail.write_formula(rr,13,f"=SUM(B{rr+1}:M{rr+1})",tot,sum(values))
detail.write(16,0,"Original operating cost budget",sec)
for j in range(12):
 c=xlsxwriter.utility.xl_col_to_name(j+1)
 detail.write_formula(16,j+1,f"=SUM({c}5:{c}15)",tot,base["periods"][j]["cost"])
 b.write_formula(j+4,3,f"='Original Cost Detail'!{c}17",num,base["periods"][j]["cost"])
detail.write_formula(16,13,"=SUM(B17:M17)",tot,base["costs"])
detail.merge_range("A20:N22","These are the original budget assumptions, not actual invoices. Training may already be paid; the exam reserve may overlap vouchers. Owner compensation is modeled as wage-like cost, not a sole-proprietor draw. Yellow monthly inputs can be revised; totals flow into the software-inclusive P&L. Cash collection and capacity assumptions are separate.",wrap)
m=sheet("Monthly Plan");m.merge_range("A1:N1","Software rollout and single-operator calendar",title)
m.write_row(3,0,["Period / dates","New consulting clients","Active advisory clients","New software installs","Active software sites","Software MRR","Setup revenue","Support hours","Install hours","Release / study hours","Total hours","Capacity","Software cohort"],head)
for i,r in enumerate(rows,4):
 j=i-4;er=i+1
 m.write(i,0,f"M{j+1}: {starts[j]:%b %d}–{ends[j]:%b %d}",wrap);m.write(i,1,1,inp);m.write(i,2,ret[j],inp);m.write(i,3,new[j],inp)
 m.write_formula(i,4,f"=SUM($D$5:D{er})",num,active[j])
 for col,f,v in [(5,f"=E{er}*SUM(Inputs!B5:B6)",r["mrr"]),(6,f"=D{er}*Inputs!B7",r["setup"]),(7,f"=E{er}*Inputs!B8",active[j]*1.5),(8,f"=D{er}*Inputs!B9",new[j]*4)]:
  m.write_formula(i,col,f,num,v)
 if j<3:m.write(i,9,[8,8,24][j],inp)
 else:m.write_formula(i,9,"=Inputs!B10",num,12)
 m.write_formula(i,10,f"='Prior Service Baseline'!F{er}-('Prior Service Baseline'!C{er}-C{er})*Inputs!B21+SUM(H{er}:J{er})",num,r["hours"])
 m.write_formula(i,11,f'=IF(K{er}<=160,"WITHIN PLAN","OVER CAPACITY")',None,"WITHIN PLAN")
 m.write(i,12,"No billing / qualification" if j<3 else ("C01–C04" if j==3 else f"C{j+1:02}"));m.set_row(i,35)
m.set_column(0,0,30);m.set_column(12,12,28)
m.merge_range("A19:M21","Conditional launch Feb 22, 2027. The four initial installs use existing customers, then one new site/month. Assumes all 12 consulting customers buy software and no churn: this is the user's software-demand scenario, not an observed attach rate. No software billing before installation acceptance. Signed annual agreements, monthly invoicing; first-period activations are assumed at period start. Actual partial periods must be prorated.",wrap)
m.merge_range("A23:M25","Two advisory clients maximum. This removes $16,500 of the prior consulting-retainer forecast to make room for software work. Peak workload is 158.5/160 hours: very little spare capacity. New module development, major migrations and 24/7 support do not fit. Plan assumes substantial existing product development is available; 40 prelaunch hours and a QA allowance do not prove completion.",wrap)
p=sheet("P&L and Cash");p.merge_range("A1:N1","Guardian Posse — Services + local software P&L",title)
p.merge_range("A2:N2","Nov 22, 2026–Nov 21, 2027 | One operator | Conditional launch period 4 | USD",wrap)
p.write(3,0,"Line item",head)
for j in range(12):p.write(3,j+1,f"M{j+1}\n{starts[j]:%b %d}",head)
p.write(3,13,"12-month total",head);p.set_row(3,32)
labels={4:"REVENUE",5:"Consulting / testing projects",6:"Governance advisory retainers (max 2)",7:"Local software license",8:"Software maintenance / support",9:"One-time onboarding",10:"Total Revenue",12:"COSTS",13:"Prior cost budget incl. owner pay",14:"Release tooling / maintenance",15:"Direct software servicing",16:"Software licensing/legal review",17:"Independent release QA",18:"Hub power / operations",19:"Hub warranty allowance",20:"Hub depreciation (noncash)",21:"Total Costs",23:"Net Profit / (Loss), before income tax",25:"CASH FLOW",26:"Customer cash receipts",27:"Cash operating costs",28:"Equipment purchase incl. tax",29:"Net cash before funding",30:"Cumulative cash before funding",31:"Ending accounts receivable",33:"SOFTWARE RUN RATE",34:"Software MRR (license + support)"}
for rr,l in labels.items():p.write(rr,0,l,sec if rr in [4,12,25,33] else wrap)
rowkeys={5:"project",6:"retainer",7:"license",8:"support",9:"setup",10:"revenue",13:"baseline_cost",14:"release_tools",15:"direct",16:"legal",17:"qa",18:"operations",19:"warranty",20:"dep",21:"cost",23:"profit",26:"cash",27:"cashcost",28:"capex",29:"netcash",30:"cum",34:"mrr"}
for j,r in enumerate(rows):
 c=xlsxwriter.utility.xl_col_to_name(j+1);er=j+5
 forms={
 5:f"='Prior Service Baseline'!B{er}",6:f"='Monthly Plan'!C{er}*Inputs!B20",7:f"='Monthly Plan'!E{er}*Inputs!B5",8:f"='Monthly Plan'!E{er}*Inputs!B6",9:f"='Monthly Plan'!G{er}",10:f"=SUM({c}6:{c}10)",
 13:f"='Prior Service Baseline'!D{er}",14:"=Inputs!B11",15:f"='Monthly Plan'!E{er}*Inputs!B12",
 16:"=Inputs!B13" if j==2 else "=0",17:"=Inputs!B14" if j==2 else "=0",18:"=Inputs!B15" if j>=3 else "=0",19:"=Inputs!B16" if j==3 else "=0",20:"=Hardware!B15" if j>=3 else "=0",
 21:f"=SUM({c}14:{c}21)",23:f"={c}11-{c}22",
 26:f"='Prior Service Baseline'!E{er}-('Prior Service Baseline'!C{er}-'Monthly Plan'!C{er})*Inputs!B20+SUM({c}8:{c}10)",
 27:f"={c}22-{c}21",28:"=Hardware!B14" if j==0 else "=0",29:f"={c}27-{c}28-{c}29",30:f"=Inputs!B19+SUM($B30:{c}30)",34:f"=SUM({c}8:{c}9)"
 }
 for rr,key in rowkeys.items():p.write_formula(rr,j+1,forms[rr],tot if rr in [10,21,23,30] else num,r[key])
 p.write_formula(31,j+1,f"=SUM($B11:{c}11)-SUM($B27:{c}27)",num,prices[j]/2)
for rr,key in rowkeys.items():
 val=rows[-1][key] if rr in [30,34] else sum(r[key] for r in rows)
 f=f"=M{rr+1}" if rr in [30,34] else f"=SUM(B{rr+1}:M{rr+1})"
 p.write_formula(rr,13,f,tot,val)
p.write_formula(31,13,"=M32",tot,3250)
p.merge_range("A37:N39","Cash purchase is charged in period 1. Depreciation begins period 4; it is added back when calculating cash operating costs. Software subscriptions are earned monthly; onboarding assumed delivered and collected in the same period; consulting collections preserve the prior 50%/50% timing. Sales tax charged to customers, income tax, debt and distributions are excluded; confirm Ohio software tax treatment. Prior budget includes contingency reserve, not necessarily incurred expense.",wrap)

offer=sheet("Offer and Positioning");offer.merge_range("A1:F1","What customers buy | plain-language positioning",title)
offer.write_row(3,0,["Offer","Proposed price","What it includes / does not include"],head)
offers=[
("Local Guide","$499/month + $1,000 setup","Entry proposal: $399 license + $100 maintenance. One qualified local agent, one site, cited CMMC guidance and approved evidence checklist; 30 minutes scheduled help/month. Not modeled in the base forecast."),
("Local Governance Fleet — base","$999/month + $1,500 setup","$749 license + $250 maintenance/support. One qualified local Hub + up to two approved Pi nodes; local guidance and evidence workflows, versioned update packages, restore checks and release-qualified receipts. One scheduled support hour/month; budget 1.5 actual handling hours. No unlimited support."),
("Hands-on governance advisory","$1,500/month, optional","Separate 8-hour consulting scope: risk/evidence review, leadership advice and remediation prioritization. Limited to two clients in this forecast. Software help is not charged again here."),
("Extra implementation/support","$175/hour, preapproved","Proposed rate, excluded from base revenue. Major upgrades, custom integrations, migrations and extra nodes require a separate quote and spare capacity."),
("Governance Pi / Pi2 user interface","Roadmap; no extra base revenue","Proposed Jacob-style guided interface. Sell only qualified functions. Governance Pi can project status/evidence; Pi2 passive observation and separately authorized testing remain different roles. No always-on offensive testing or claims of equivalent large-model performance on a Pi."),
]
for i,(n,pr,desc) in enumerate(offers,4):offer.write(i,0,n,wrap);offer.write(i,1,pr,wrap);offer.merge_range(i,2,i,7,desc,wrap);offer.set_row(i,86)
offer.set_column(1,1,30)
offer.merge_range("A11:H13","Suggested customer language: 'Keep a local CMMC helper and evidence workspace on your equipment. We set up the approved tools, help keep them current, and provide a clear support contact. You keep control of your records; our agent helps you prepare and organize, but it does not certify compliance or replace your assessor.'",wrap)
offer.merge_range("A15:H17","Proposed terms: 12-month software term billed monthly; support during stated business hours with a two-business-day initial-response target, not a resolution guarantee. Supported maintenance/security releases included; major custom work excluded. Updates are staged, verified and customer-approved, with rollback/restore checks. No silent remote administration or mandatory cloud upload.",wrap)
offer.merge_range("A19:H21","Offline license policy proposal: an issued local term entitlement verified without a cloud heartbeat. No remote deletion or disabling of existing evidence access/export. Renewal controls new-term use/support under signed terms; actual entitlement enforcement, module compatibility and redistribution rights must be verified before selling. A forecast price is not implemented billing.",wrap)
offer.merge_range("A23:H25","GP hub is a lab/support machine, not a multi-customer evidence vault. Models and source documents stay under approved local custody. Model licences, security updates, approved reference versions, customer identity, key storage, backups and native installation acceptance must be reviewed. Hardware capacity alone cannot establish FIPS validation, CMMC compliance or tamper-proof receipts.",wrap)

metrics={k:sum(r[k] for r in rows) for k in ["revenue","license","support","setup","cost","profit","cash","cashcost"]}
metrics.update(capex=capex,ending_cash=cum,min_funding=-min(r["cum"] for r in rows),software_mrr=rows[-1]["mrr"],software_arr=rows[-1]["mrr"]*12,max_hours=max(r["hours"] for r in rows))
s=sheet("Summary");s.merge_range("A1:F1","Software-inclusive business outlook",title)
s.write_row(3,0,["Measure","USD","Meaning"],head)
items=[
("Total earned revenue",metrics["revenue"],"='P&L and Cash'!N11"),
("Software recurring revenue earned",metrics["license"]+metrics["support"],"=SUM('P&L and Cash'!N8:N9)"),
("One-time setup revenue",metrics["setup"],"='P&L and Cash'!N10"),
("Total P&L cost",metrics["cost"],"='P&L and Cash'!N22"),
("Profit before income tax",metrics["profit"],"='P&L and Cash'!N24"),
("Cash collected",metrics["cash"],"='P&L and Cash'!N27"),
("Equipment cash outlay",capex,"=Hardware!B14"),
("Ending cash before funding",cum,"='P&L and Cash'!N31"),
("Minimum modeled funding",metrics["min_funding"],"=MAX(0,-MIN('P&L and Cash'!B31:M31))"),
("Funding with $5,000 buffer",metrics["min_funding"]+5000,"=B13+Inputs!B22"),
("Exit software MRR",metrics["software_mrr"],"='P&L and Cash'!N35"),
("Exit software ARR run rate",metrics["software_arr"],"=B15*12"),
]
for i,(n,v,f) in enumerate(items,4):s.write(i,0,n,wrap);s.write_formula(i,1,f,tot,v);s.set_row(i,26)
s.merge_range("C5:H16","Software launches only after qualification in period 4. All 12 clients are assumed to purchase by year-end; there is no churn. This is an intentional software-demand scenario. Recurring software ARR is a year-end run rate, not first-year revenue. The 512GB lab purchase is GP's capital cost; it does not buy customer hardware or establish live readiness.",wrap)
s.merge_range("A19:H21","Capacity tradeoff: cap consulting retainers at two (instead of six). That removes $16,500 annual advisory revenue but frees time for installs, software support and release work. Owner support labor is already included in the owner's compensation; do not expense it again as an extra employee. Independent QA is a separate purchased specialist service.",wrap)
s.merge_range("A23:H25","Go/no-go before first invoice: accepted installation, approved source and model licenses, backup restore and offline operation, exact release hashes/signatures with trusted keys, per-owner scope, useful guidance evaluated against approved sources, upgrade rollback, support terms and customer acceptance. Until then, interest is a pipeline opportunity, not software revenue.",wrap)

sc=sheet("Scenarios");sc.merge_range("A1:H1","What if launch or sales slip?",title)
sc.write_row(3,0,["Scenario","Revenue","Pre-tax profit","Cash after capex","Peak funding need","Exit software MRR","Interpretation"],head)
variants=[
("Base: 512GB, 12 sites",active,new,capex,"Conditional release period 4; full uptake, zero churn."),
("256GB instead",active,new,(12299+3900)*1.075,"Same revenue, lower hardware cash/depreciation. Performance still needs benchmark."),
("Launch delayed 3 periods",[0]*6+[7,8,9,10,11,12],[0]*6+[7,1,1,1,1,1],capex,"Financial timing stress only: 7-install catch-up exceeds solo capacity; stagger installs, which reduces revenue further."),
("Only 6 sites buy",[0,0,0,2,2,3,3,4,4,5,5,6],[0,0,0,2,0,1,0,1,0,1,0,1],capex,"50% uptake; retains same two advisory clients and fixed release costs."),
]
for rr,(name,ac,ne,capital,note) in enumerate(variants,4):
 rv=pf=cf=0;low=0
 for j,r in enumerate(rows):
  delta=(ac[j]-active[j])*999+(ne[j]-new[j])*1500
  costdelta=(ac[j]-active[j])*50
  dd=(capital-capex)/36 if j>=3 else 0
  rv+=r["revenue"]+delta;pf+=r["profit"]+delta-costdelta-dd
  cf+=r["netcash"]+delta-costdelta-((capital-capex) if j==0 else 0);low=min(low,cf)
 sc.write_row(rr,0,[name,rv,pf,cf,-low,ac[-1]*999,note],wrap)
 for c,v in enumerate([rv,pf,cf,-low,ac[-1]*999],1):sc.write(rr,c,v,num)
 sc.set_row(rr,85)
sc.set_column(6,6,60)
sc.merge_range("A11:H13","Scenarios are fixed calculated comparisons, not interactive recalculation sheets. Main forecast formulas respond to editable inputs; regeneration is required to refresh these scenario snapshots. Delay scenario is not an executable staffing plan. Customer churn, late payment, hardware failure and ongoing feature development could further reduce profit. No financing is assumed.",wrap)
sources=sheet("Sources and Notes");sources.merge_range("A1:F1","Hardware evidence and commercial assumptions",title)
sources.write_row(3,0,["Reference","URL / provenance","Use"],head)
links=[
("Apple technical specifications","https://www.apple.com/mac-studio/specs/","Retrieved Nov 22, 2026: Ultra configurations include 256GB and 512GB; 10Gb Ethernet. Specifications are vendor claims, not GP benchmarks."),
("Apple configured price","https://www.apple.com/shop/buy-mac/mac-studio/m5-ultra-chip-36-core-cpu-80-core-gpu-512gb-memory-16tb-storage","Retrieved Nov 22, 2026: $29,799 at 512GB/16TB. 4TB reduction $6,000 => $23,799. 256GB reduction $11,500 => $12,299 at 4TB. US list, tax excluded."),
("Original consulting forecast","Guardian_Posse_12_Month_Forecast.xlsx supplied earlier","Prior service fees, collection timing, owner pay and expenses retained; consulting retainers reduced for capacity."),
("Proposed GP prices","Management planning assumptions, not signed customer contracts","$999 software/maintenance, $1,500 setup, other tiers and support hours are proposed commercial terms. Not implemented subscriptions."),
("No customer equipment margin","Hardware is customer-owned / purchased directly","Each customer's local Mac/Pi suitability must be scoped. No pooled model inference or automatic customer-data upload to GP hub."),
("Tax and cash assumptions","Accountant review required","Hardware tax 7.5% estimate; sales-tax pass-through on software/services not included in revenue. Confirm applicable Ohio sourcing/taxability. No income tax, debt or owner distributions."),
]
for i,(n,url,note) in enumerate(links,4):sources.write(i,0,n,wrap);sources.write(i,1,url,wrap);sources.merge_range(i,2,i,7,note,wrap);sources.set_row(i,87)
sources.set_column(1,1,68)
wb.close()
assert abs(metrics["revenue"]-metrics["cash"]-3250)<.01
assert abs(metrics["profit"]+9*dep-capex-3250-cum)<.01
(OUT/"software-forecast-check.json").write_text(json.dumps(dict(metrics=metrics,periods=rows),indent=2))

doc=fitz.open()
def page(t,sub):
 q=doc.new_page(width=842,height=595);q.draw_rect(fitz.Rect(0,0,842,70),fill=(.07,.2,.29),color=None)
 q.insert_text((30,32),t,fontsize=20,color=(1,1,1));q.insert_text((30,54),sub,fontsize=10,color=(.82,.94,.95))
 q.insert_text((30,579),"Guardian Posse | Proposed commercial model, not released capabilities or booked sales | 22 Nov 2026",fontsize=8)
 return q
def text(q,box,t,size=11):
 assert q.insert_textbox(fitz.Rect(*box),t,fontsize=size,color=(.1,.16,.2))>=0,t[:60]
def table(q,headers,data,widths,y=90,rh=29,size=9):
 for j,row in enumerate([headers]+data):
  x=30
  for cell,w in zip(row,widths):
   top=y+j*rh;q.draw_rect(fitz.Rect(x,top,x+w,top+rh),fill=(.86,.93,.94) if j==0 else (.98,.98,.98),color=(.85,.88,.89))
   text(q,(x+5,top+5,x+w-4,top+rh-2),str(cell),size);x+=w
q=page("Keep it local. Keep it supported.","A recurring software business alongside your consulting work")
text(q,(30,90,810,165),"The simple offer: your customer gets a local CMMC helper and evidence workspace, and you stay responsible for keeping the supported software current. They keep control of their records. You charge for the software, a bounded support service and installation—not a promise that an AI certifies compliance.",14)
table(q,["Main package","Price","What customers get"],[
["Local Governance Fleet","$999 / month","One qualified local Hub + up to two approved Pi nodes"],
["Standard setup","$1,500 once","Install, configuration, restore check and acceptance"],
["Optional governance advice","$1,500 / month","Separate 8-hour consulting package; max 2 clients"],
],[190,160,430],y=190,rh=39,size=10)
text(q,(30,365,408,545),"Support is not unlimited\n\nThe $999 includes $749 software and $250 maintenance/support. Include one scheduled assistance hour monthly; plan 1.5 hours handling time. Offer business-hours support with a two-business-day initial-response target. Extra work: proposed $175/hour, approved in advance. Security/maintenance releases included; major integrations quoted.",11)
text(q,(435,365,810,545),"Sell the working release, not the roadmap\n\nA Jacob-style Pi interface is a useful product direction. Keep the Governance Pi evidence role distinct from Pi2 testing authority. Do not bill for unqualified integrations. No always-on offensive testing, 24/7 SOC, automatic compliance decision or guarantee of FIPS validation is included.",11)
q=page("What this does to the business","12-month conditional scenario | Software starts Feb 22, 2027 after acceptance")
table(q,["Measure","Forecast"],[
["Total earned revenue",f"${metrics['revenue']:,.0f}"],
["Recurring software earned in year",f"${metrics['license']+metrics['support']:,.0f}"],
["One-time software setup",f"${metrics['setup']:,.0f}"],
["Pre-tax profit after depreciation",f"${metrics['profit']:,.0f}"],
["Year-end software MRR",f"${metrics['software_mrr']:,.0f}"],
["Year-end software ARR run rate",f"${metrics['software_arr']:,.0f}"],
["512GB GP lab cash purchase",f"${capex:,.0f}"],
["Minimum modeled funding",f"${metrics['min_funding']:,.0f}"],
["Ending cash before funding",f"${cum:,.0f}"],
],[500,280],rh=31)
text(q,(30,425,810,550),"Assumes all 12 new consulting clients buy software and none churn. First four existing clients onboard in period 4, then one per period. Software ARR is a year-end run rate, not cash already earned. We reduced advisory retainers from six to two, giving up $16,500 to keep one-person capacity credible. Owner pay remains $4,736/month, with the original payroll allowance. Support labor is included in that pay, not charged as a second employee.",11)
q=page("The Ultra hub budget","GP development / qualification / support lab; customer systems remain local")
table(q,["Item","512GB plan ($)"],[[x[0],f"{x[1]:,.0f}"] for x in hardware]+[
["Tax allowance at 7.5%",f"{capex-sum(x[1] for x in hardware):,.0f}"],
["Total equipment cash",f"{capex:,.0f}"],
["256GB alternative, same accessories/tax",f"{(12299+3900)*1.075:,.0f}"],
],[600,180],rh=30)
text(q,(30,410,408,551),"512GB lets larger models and more context fit. It does not make receipts trustworthy or encryption stronger. Compare 256GB first: it saves $12,362.50 including assumed tax. Buy 512GB only when measured models and concurrency need it. No specific throughput or compression gain is assumed.",11)
text(q,(435,410,810,551),"Apple pricing: $29,799 for 512GB/16TB less $6,000 for 4TB. The 256GB option is $11,500 less. Re-quote before ordering. Model cash payment now and commissioning in period 4; actual delivery is unknown. Equipment is depreciated over 36 months; monthly power/operations and warranty are separate.",11)
q=page("The calendar stays within one person's week","Consulting delivery + software support + release work + administration")
data=[]
for i,r in enumerate(rows):data.append([f"M{i+1} {starts[i]:%b %d}",new[i],active[i],ret[i],f"${r['revenue']:,.0f}",f"{r['hours']:.1f}",f"${r['cum']:,.0f}"])
table(q,["Period","Installs","Sites","Advisory","Revenue","All hours","Cum. cash"],data,[140,75,75,80,135,110,165],rh=30)
text(q,(30,495,810,552),"Peak is 158.5 of 160 planned hours. There is little room for custom work. Release engineering gets 12 hours/month after launch; 40 additional prelaunch hours do not represent a complete new product build. If qualification slips, postpone billing and stagger installs. New versions need tested upgrade/rollback, trusted signing, scoped identity and customer-approved access.",10)
q=page("Keep the recurring offer honest and manageable","What is included, what is separate, and what can change the forecast")
text(q,(30,90,410,340),"Included economics\n\n$350/month additional release tools, $50/site/month servicing costs, $1,500 licensing/legal review and $3,000 independent release QA. The outside QA allowance is not a second employee serving customers.\n\n$100/month lab operations starts at commissioning, plus $300 warranty allowance. Hardware is capital expenditure, not a full day-one P&L expense.\n\nNo customer-hardware margin, data-hosting fee or software tax collection is included. Ohio sales-tax treatment needs accountant review.",11)
text(q,(435,90,810,340),"Recommended selling approach\n\nStart with the readiness engagement. Demonstrate a useful local workflow on the customer's approved hardware, then offer the software subscription. Keep consulting advice optional and separately scoped.\n\nSell an annual term billed monthly, supported maintenance and agreed response times. No cloud heartbeat required to open existing evidence. Cancellation must not delete customer records.\n\nRun a 256GB benchmark before spending extra on 512GB. Customer privacy, key custody and qualified releases matter more than the RAM headline.",11)
text(q,(30,355,810,460),"The workbook includes a 50%-uptake case and a three-period launch-delay stress case. The delayed case's seven-install catch-up is explicitly over capacity; it is a financial stress illustration, not an executable delivery promise. Deferred features and active testing need separate acceptance and authorization. Proposed pricing does not mean software billing or licensing enforcement has been implemented.",11)
for j,url in enumerate(["https://www.apple.com/mac-studio/specs/","https://www.apple.com/shop/buy-mac/mac-studio/m5-ultra-chip-36-core-cpu-80-core-gpu-512gb-memory-16tb-storage"]):
 y=480+j*29;text(q,(30,y,810,y+28),url,8);q.insert_link({"kind":fitz.LINK_URI,"from":fitz.Rect(30,y,810,y+28),"uri":url})
doc.save(OUT/"GP_Local_Software_Business_Plan.pdf")
doc[1].get_pixmap(matrix=fitz.Matrix(1.4,1.4)).save(OUT/"summary-preview.png")
print(json.dumps(metrics,indent=2))
