from pathlib import Path
from datetime import datetime, timedelta
import json, calendar, zipfile
import xlsxwriter
import pymupdf as fitz

OUT=Path("generated-artifacts/gp-forecast")
OUT.mkdir(parents=True,exist_ok=True)
sources=[
("S1","SecurityInspect published pricing","https://securityinspect.com/pricing","External test $6k–$12k; risk review $7.5k–$18k; advisory $4k–$6k/month. National provider prices, not Ohio averages."),
("S2","Atlant published pricing","https://atlantsecurity.com/pricing","Network test from $4k; M365 review from $1,450; NIST readiness from $5,700; vCISO from $3,300/month. Starting prices, not like-for-like quotes."),
("S3","TRNSFRM Central Ohio manufacturer guide","https://trnsfrm.tech/resources/cmmc-columbus-manufacturers","Vendor planning ranges: L1 gap/readiness $5k–$12k; L2 $15k–$35k. Full programs cost substantially more. Not an independent market survey."),
("S4","ISC2 CISSP experience requirements","https://www.isc2.org/certifications/cissp/cissp-experience-requirements","Five years in two domains, with eligible one-year waiver. Training/exam alone is not CISSP certification."),
("S5","Cyber AB assessment roles","https://cyberab.org/CMMC-Ecosystem/Ecosystem-Roles/Assessing-and-Certification","CCA and organization authorization are separate; readiness consulting is not an authorized assessment. Page points to ISACA as current CAICO; verify current requirements there."),
("U1","User P&L PDF","User attachment","Historical figures retained as reference; not opening cash. Original revenue totals were zero despite revenue entries."),
("U2","User certification journey image","User attachment","Proposed price ladder, not independently verified market prices or existing credentials."),
]
services=[
("CCP readiness discovery","2500–4000",2500,20,"1–2 weeks","1–3 weeks","Dec 2026","One site, <=25 staff; interviews, scope map, sampled evidence and prioritized gap list. NOT a complete L2 assessment or certification.","CCP","S2/S3/U2"),
("M365 security baseline review","2000–4000",3000,20,"1–2 weeks","1–3 weeks","Jan 2027","One tenant, <=25 users; read-only configuration review and prioritized report; no migration, remediation or pentest.","CISSP-informed","S2"),
("Security risk/program roadmap","5000–8500",6000,40,"2–3 weeks","2–6 weeks","Feb 2027","One small office, <=50 users; scoped risk register, architecture review, governance roadmap and leadership readout. Not full enterprise transformation.","CISSP-informed","S1/S2"),
("External network penetration test","4000–7000",5000,40,"2–3 weeks","3–6 weeks","Mar 2027","<=5 public IPs, no web apps, OT, phishing, internal network or destructive testing. Includes scoping, manual validation, report and one bounded retest. Written rules of engagement required.","CEH / PenTest+ informed","S1/S2"),
("IR plan and tabletop","5000–7500",6500,36,"2–3 weeks","2–6 weeks","Apr 2027","One office; incident plan, one tabletop, findings and readout; not incident response on call or forensics.","CISSP-informed","S1"),
("CMMC / NIST scoped readiness sprint","6500–10000",7500,48,"3–4 weeks","3–8 weeks","Jun 2027","One defined enclave; boundary workshop, sampled gap/evidence review and prioritized remediation roadmap. No full 110-requirement validation, full SSP authoring or implementations.","CCP / CISSP-informed","S2/S3"),
("Governance advisory retainer","1000–2000/month",1500,8,"8 hours/month","After delivered project","Feb 22 2027 onward","Existing clients only; monthly risk/evidence review and advisory call. Capped hours; no unlimited support, 24/7 SOC/MDR, hands-on remediation or full vCISO accountability.","CISSP-informed","S1/S2; deliberately narrower scope"),
]
names=["Readiness discovery","M365 baseline review","Security risk roadmap","External network pentest","IR plan + tabletop","External network pentest","CMMC/NIST readiness sprint","Security risk roadmap","IR plan + tabletop","External network pentest","CMMC/NIST readiness sprint","IR plan + tabletop"]
service_ids=[0,1,2,3,4,3,5,2,4,3,5,4]
prices=[services[i][2] for i in service_ids]
hours=[services[i][3] for i in service_ids]
retainers=[0,0,0,1,1,2,2,3,3,4,5,6]
conversions=["—","—","—","C01","—","C03","—","C05","—","C07","C08","C09"]
training=[64,48,24,8,8,8,8,8,8,8,8,8]
holidays=[8,24,8,0,0,0,0,0,0,0,0,0]
training_cost=[4260,3500]+[0]*10
exam_cost=[0,0,1500]+[0]*9
starts=[datetime(2026+(10+i)//12,(10+i)%12+1,22) for i in range(12)]
ends=[datetime(2026+(11+i)//12,(11+i)%12+1,22)-timedelta(days=1) for i in range(12)]
acquired=["2026-11-30","2026-12-28","2027-01-25","2027-02-24","2027-03-24","2027-04-26","2027-05-24","2027-06-24","2027-07-26","2027-08-24","2027-09-24","2027-10-25"]
delivered=["2026-12-18","2027-01-08","2027-02-12","2027-03-12","2027-04-16","2027-05-14","2027-06-18","2027-07-16","2027-08-13","2027-09-10","2027-10-15","2027-11-12"]
wb=xlsxwriter.Workbook(OUT/"Guardian_Posse_12_Month_Forecast.xlsx")
navy="#12344A"; teal="#087E8B"
title=wb.add_format({"bold":True,"font_size":18,"font_color":navy})
head=wb.add_format({"bold":True,"bg_color":navy,"font_color":"white","text_wrap":True,"valign":"vcenter"})
section=wb.add_format({"bold":True,"bg_color":"#DCEEF1","top":1})
inp=wb.add_format({"bg_color":"#FFF2CC","num_format":'#,##0.00;[Red](#,##0.00);–'})
money=wb.add_format({"num_format":'#,##0;[Red](#,##0);–'})
total=wb.add_format({"bold":True,"num_format":'#,##0;[Red](#,##0);–',"bottom":6,"bg_color":"#E4F2EF"})
wrap=wb.add_format({"text_wrap":True,"valign":"top"})
datefmt=wb.add_format({"num_format":"mmm d, yyyy"})
pct=wb.add_format({"bg_color":"#FFF2CC","num_format":"0%"})
def sheet(name,width=22):
 w=wb.add_worksheet(name); w.hide_gridlines(2); w.set_column(0,0,38); w.set_column(1,14,width); w.freeze_panes(4,1)
 w.set_landscape(); w.set_paper(3); w.fit_to_pages(1,1); w.set_margins(.3,.3,.4,.4); w.set_footer("&LGuardian Posse | Planning assumptions, not booked revenue&RPage &P")
 return w
a=sheet("Assumptions")
inputs=[
("Owner compensation / month",4736,"Assumption using recurring PDF amount; treated as wage-like expense, not owner draw."),
("Payroll/benefits allowance",.10,"Budget assumption, not a tax calculation; remove/reclassify if sole-proprietor draws."),
("Base software / month",350,"CRM, accounting, secure collaboration and labs; budget, not vendor quote."),
("Additional testing tools / month",200,"From period 3; tools already owned could reduce this."),
("Insurance / month",250,"E&O/cyber/general liability allowance; obtain coverage for testing."),
("Sales and marketing / month",400,"Targeted outreach and referrals; not Discovery Media renewal."),
("Legal and accounting / month",250,"Operating allowance, not historical KMK invoice."),
("Phone / internet / month",100,"Incremental business allocation."),
("Travel / month",300,"Budget: 2 Waverly–Columbus trips x 180 miles x $0.70 + $48 parking = $300. Mileage/rate are assumptions, not IRS rate or verified routing."),
("Contingency on non-payroll costs",.05,"Budget reserve expensed conservatively in this management forecast; actual P&L recognizes actual expenses."),
("Retainer price / month",1500,"Narrow 8-hour governance advisory package; not full vCISO."),
("Retainer hours / month",8,"Includes call, preparation, review and follow-up."),
("Gross available hours / period",160,"Planning ceiling for one person; no second delivery employee."),
("Sales/admin hours / period",40,"Includes prospecting, proposals, billing and non-client administration."),
("Travel hours / period",6,"Two trips; included in operator capacity, separate from delivery."),
("Delivery buffer hours / period",8,"Rework and scheduling; retest labor also included in pentest estimate."),
("Project collection current period",.5,"50% at kickoff; completion in same period. Remaining 50% collected next period."),
("Opening cash",0,"Unknown: zero placeholder to show required new funding. Historical losses are not opening cash."),
("Retainer collection current period",1,"Billed monthly and assumed collected in current period; no churn in base case."),
("Qualified opportunities / period",4,"Planning funnel: 4 scoped opportunities at 25% win rate -> 1 client; not observed demand."),
("Win rate",.25,"Illustrative conversion; assumes pipeline exists for first November client."),
]
a.merge_range("A1:D1","Forecast assumptions | editable yellow cells",title)
a.write_row(3,0,["Input","Value","Basis / uncertainty"],head)
for r,(n,v,note) in enumerate(inputs,4):
 a.write(r,0,n,wrap); a.write(r,1,v,pct if r in [5,13,20,22,24] else inp); a.merge_range(r,2,r,5,note,wrap); a.set_row(r,36)
a.set_column(0,0,40); a.set_column(1,1,16)
cat=sheet("Services")
cat.merge_range("A1:J1","Service scope, prices and time to revenue",title)
cat.write_row(3,0,["Service","Planning price band ($)","Base fee ($)","Delivery hours","Delivery elapsed","Sales cycle assumption","Earliest base completion","Included scope / exclusions","Training relevance","Price basis"],head)
for r,item in enumerate(services,4):
 cat.write_row(r,0,item,wrap); cat.write(r,2,item[2],inp); cat.write(r,3,item[3],inp); cat.set_row(r,95)
cat.set_column(7,7,68); cat.set_column(0,0,32)
cal=sheet("Calendar")
cal.merge_range("A1:O1","One operator | one new client per rolling month",title)
cal.write_row(3,0,["Period","Start","End","New client","Signed target","Delivered target","Project","Fee","Project hours","Active retainers","New retainer cohort","Training/study hours","Holiday/PTO hours","Operator hours","Capacity check"],head)
for i in range(12):
 r=i+4; er=r+1; sr=service_ids[i]+5
 cal.write(r,0,f"M{i+1}");cal.write_datetime(r,1,starts[i],datefmt);cal.write_datetime(r,2,ends[i],datefmt)
 cal.write(r,3,f"C{i+1:02}");cal.write(r,4,acquired[i]);cal.write(r,5,delivered[i]);cal.write(r,6,names[i])
 cal.write_formula(r,7,f"=Services!C{sr}",money,prices[i]);cal.write_formula(r,8,f"=Services!D{sr}",money,hours[i])
 cal.write(r,9,retainers[i],inp);cal.write(r,10,conversions[i]);cal.write(r,11,training[i],inp);cal.write(r,12,holidays[i],inp)
 used=hours[i]+8*retainers[i]+training[i]+holidays[i]+54
 cal.write_formula(r,13,f"=I{er}+J{er}*Assumptions!B16+L{er}+M{er}+SUM(Assumptions!B18:B20)",money,used)
 cal.write_formula(r,14,f'=IF(N{er}<=Assumptions!B17,"WITHIN PLAN","OVER CAPACITY")',None,"WITHIN PLAN" if used<=160 else "OVER CAPACITY")
 cal.set_row(r,38)
cal.set_column(6,6,32)
cal.merge_range("A19:O20","Training: CCP target complete Nov 30, 2026; CISSP class Nov 30–Dec 5, 2026; combined PenTest+/CEH class Jan 11–16, 2027. Nov 30 overlaps: finish CCP beforehand. Class dates are operator supplied; exam/endorsement dates are not known. Period 3 reserves 24 study/lab hours; readiness for paid testing is a condition, not an outcome of this forecast.",wrap)
cal.merge_range("A22:O23","Client counts are unique project wins, not 12 recurring subscriptions. Retainers convert existing C01/C03/C05/C07/C08/C09 clients; no double-counted new clients. Base assumes no churn. First close requires an existing warm prospect. All delivery dates depend on evidence access, competence and signed scope; slip projects rather than overbook.",wrap)
p=sheet("P&L",12)
p.merge_range("A1:N1","Guardian Posse — Forecast Profit & Loss",title)
p.merge_range("A2:N2","Nov 22, 2026–Nov 21, 2027 | 12 rolling monthly periods | USD | one delivery person | management forecast",wrap)
p.write(3,0,"Line item",head)
for i in range(12):p.write(3,i+1,f"M{i+1}\n{starts[i]:%b %d}–\n{ends[i]:%b %d}",head)
p.write(3,13,"12 months",head);p.set_row(3,44)
labels={4:"REVENUE",5:"CCP / CMMC readiness discovery",6:"CISSP-informed risk / M365 reviews",7:"CISSP-informed IR plan / tabletop",8:"Scoped external penetration testing",9:"CMMC / NIST readiness sprint",10:"Monthly governance advisory",11:"CCA / Lead CCA / C3PAO assessments",12:"MSP / FedRAMP / software sales",13:"Total Revenue",15:"COSTS",16:"Training (remaining-cost assumption)",17:"Exam / certification allowance",18:"Owner compensation",19:"Payroll / benefits allowance",20:"Software and testing tools",21:"Insurance",22:"Marketing / business development",23:"Legal and accounting",24:"Phone / internet",25:"Regional travel",26:"Contingency budget",27:"Total Costs",29:"Net Profit / (Loss), before income tax",31:"CASH TIMING — separate from profit",32:"Customer cash receipts",33:"Cash expenses (same-period assumption)",34:"Net cash flow before funding",35:"Cumulative cash before funding",36:"Ending accounts receivable"}
for r,l in labels.items():p.write(r,0,l,section if r in [4,15,31] else wrap)
results=[];cum=0
for i in range(12):
 col=i+1;c=xlsxwriter.utility.xl_col_to_name(col);cr=i+5
 revenue=prices[i]+retainers[i]*1500
 for r in range(5,10):
  match={5:[0],6:[1,2],7:[4],8:[3],9:[5]}[r]
  p.write_formula(r,col,f"=Calendar!H{cr}" if service_ids[i] in match else "=0",money,prices[i] if service_ids[i] in match else 0)
 p.write_formula(10,col,f"=Calendar!J{cr}*Assumptions!B15",money,retainers[i]*1500)
 p.write_number(11,col,0,money);p.write_number(12,col,0,money)
 p.write_formula(13,col,f"=SUM({c}6:{c}13)",total,revenue)
 p.write(16,col,training_cost[i],inp);p.write(17,col,exam_cost[i],inp)
 vals={18:4736,19:473.6,20:350+(200 if i>=2 else 0),21:250,22:400,23:250,24:100,25:300}
 forms={18:"Assumptions!B5",19:f"{c}19*Assumptions!B6",20:"Assumptions!B7"+("+Assumptions!B8" if i>=2 else ""),21:"Assumptions!B9",22:"Assumptions!B10",23:"Assumptions!B11",24:"Assumptions!B12",25:"Assumptions!B13"}
 for r,v in vals.items():p.write_formula(r,col,"="+forms[r],money,v)
 reserve=.05*(training_cost[i]+exam_cost[i]+sum(v for r,v in vals.items() if r>=20))
 cost=sum(vals.values())+training_cost[i]+exam_cost[i]+reserve
 p.write_formula(26,col,f"=(SUM({c}17:{c}18)+SUM({c}21:{c}26))*Assumptions!B14",money,reserve)
 p.write_formula(27,col,f"=SUM({c}17:{c}27)",total,cost)
 profit=revenue-cost;p.write_formula(29,col,f"={c}14-{c}28",total,profit)
 cash=prices[i]*.5+(prices[i-1]*.5 if i else 0)+retainers[i]*1500
 prev=f"Calendar!H{cr-1}*(1-Assumptions!B21)" if i else "0"
 p.write_formula(32,col,f"=Calendar!H{cr}*Assumptions!B21+{prev}+{c}11*Assumptions!B23",money,cash)
 p.write_formula(33,col,f"={c}28",money,cost)
 p.write_formula(34,col,f"={c}33-{c}34",money,cash-cost)
 cum+=cash-cost
 p.write_formula(35,col,f"=Assumptions!B22+SUM($B35:{c}35)",total,cum)
 ar=prices[i]*.5
 p.write_formula(36,col,f"=SUM($B14:{c}14)-SUM($B33:{c}33)",money,ar)
 results.append(dict(revenue=revenue,cost=cost,profit=profit,cash=cash,netcash=cash-cost,cumulative=cum,ar=ar,hours=hours[i]+8*retainers[i]+training[i]+holidays[i]+54))
for r in list(range(5,14))+list(range(16,28))+[29,32,33,34]:
 vals=[]
 for i in range(12):
  if r==13:v=results[i]["revenue"]
  elif r==27:v=results[i]["cost"]
  elif r==29:v=results[i]["profit"]
  elif r in [32,33,34]:v=results[i][{32:"cash",33:"cost",34:"netcash"}[r]]
  elif r in [11,12]:v=0
  elif r==10:v=retainers[i]*1500
  elif r<10:v=prices[i] if service_ids[i] in {5:[0],6:[1,2],7:[4],8:[3],9:[5]}[r] else 0
  elif r==16:v=training_cost[i]
  elif r==17:v=exam_cost[i]
  elif r==18:v=4736
  elif r==19:v=473.6
  elif r==20:v=350+(200 if i>=2 else 0)
  elif r in [21,22,23,24,25]:v={21:250,22:400,23:250,24:100,25:300}[r]
  else:v=.05*(training_cost[i]+exam_cost[i]+1650+(200 if i>=2 else 0))
  vals.append(v)
 p.write_formula(r,13,f"=SUM(B{r+1}:M{r+1})",total,sum(vals))
for r,k in [(35,"cumulative"),(36,"ar")]:p.write_formula(r,13,f"=M{r+1}",total,results[-1][k])
p.merge_range("A39:N40","P&L recognizes project fees on completed deliverables. Cash assumes 50% at kickoff and 50% in the following period; retainers earned/collected monthly. No tax, debt service, distributions or capital spending modeled. Contingency is a budgeting reserve, not an incurred accounting expense. Owner-pay treatment requires accountant review.",wrap)
p.set_column(0,0,42);p.print_area(0,0,39,13)
s=sheet("Summary")
s.merge_range("A1:F1","First-year operating outlook",title)
annual=sum(x["revenue"] for x in results); costs=sum(x["cost"] for x in results)
metrics=[("Earned revenue",annual,"='P&L'!N14"),("Budgeted costs",costs,"='P&L'!N28"),("Profit before income tax",annual-costs,"='P&L'!N30"),("Cash receipts",sum(x["cash"] for x in results),"='P&L'!N33"),("Ending cash before funding",cum,"='P&L'!N36"),("Receivable after horizon",results[-1]["ar"],"='P&L'!N37"),("Minimum modeled funding",max(0,-min(x["cumulative"] for x in results)),"=MAX(0,-MIN('P&L'!B36:M36))"),("Suggested cash cushion",25000,None)]
s.write_row(3,0,["Metric","USD","Interpretation"],head)
for r,(n,v,f) in enumerate(metrics,4):
 s.write(r,0,n,wrap)
 if f:s.write_formula(r,1,f,money,v)
 else:s.write(r,1,v,inp)
 s.set_row(r,24)
s.merge_range("C5:F12","Conditional planning case, not a sales forecast backed by a pipeline. Twelve distinct new customers; six convert to narrow retainers, with no churn. Project delivery fee includes reporting/retest time. Early training and payroll create funding needs before profitability. A $25k cushion is a rounded planning recommendation, not a loan offer.",wrap)
notes=[
"Period 1 starts Nov 22, 2026; period 12 ends Nov 21, 2027. Dates are rolling months, not calendar-month tax periods.",
"CCP is targeted for Nov 30. CISSP class Nov 30–Dec 5. The overlapping Nov 30 date needs resolution before attendance.",
"CISSP-informed M365/risk work first produces earned revenue in Jan/Feb 2027 (roughly 5–10 weeks after class); do not market CISSP status until certification is awarded.",
"Combined PenTest+/CEH class Jan 11–16. Earliest modeled paid pentest is Feb 24–Mar 12 (about 6–8 weeks after class), subject to practical competence and written authorization.",
"Deposits are cash, not immediately earned revenue. Balance collection targets are the next rolling period; last $3,250 remains receivable beyond Nov 21.",
"One client/month is a target, not a certification benefit. Budget 40 hours/month for sales/admin; illustrative funnel is four qualified opportunities and 25% wins.",
"No formal CCA, Lead CCA, C3PAO or FedRAMP authorization revenue. No 24/7 MSP/MDR, red-team campaign, full CUI implementation or unsupported software subscription income.",
"Prices are deliberately scoped small-business offers for Waverly–Columbus, not claimed local market averages. Larger CMMC programs exceed this solo calendar.",
"Training payment status is unknown. $7,760 is carried forward conservatively; remove already-paid amounts. Extra $1,500 exam reserve is NOT a vendor quote and may overlap bundled exam vouchers.",
"Historical spending is not recovered automatically: source PDF shows $64,628 total costs but mixes past and future dates. Do not book that as opening cash or new forecast expenses.",
"One-person workload peaks at 150 hours/period including admin, travel, study and buffer. Client evidence delays or retests may still cause slippage.",
"Consulting competence may predate certification, but courses alone do not establish delivery competence. Pause testing revenue if validation, insurance or client authorization is missing.",
]
for r,n in enumerate(notes,14):s.merge_range(r,0,r,5,n,wrap);s.set_row(r,43)
s.print_area(0,0,26,5)
sc=sheet("Sensitivity")
sc.merge_range("A1:F1","Revenue sensitivity | same fixed-cost budget",title)
sc.write_row(3,0,["Scenario","Project price factor","Retainer factor","Revenue","Profit","Meaning"],head)
for r,(n,f,rf,note) in enumerate([
("Downside",.75,0,"12 wins, prices 25% lower, no retainer conversion. Not a worst case; missing wins hurts further."),
("Base",1,1,"12 wins and six conversions over year; no churn."),
("Price upside",1.15,1,"Same volume/hours, 15% higher project prices only; no extra delivery staff."),
],4):
 sc.write(r,0,n);sc.write(r,1,f,pct);sc.write(r,2,rf,pct);v=sum(prices)*f+sum(retainers)*1500*rf
 sc.write_formula(r,3,f"=SUM('P&L'!N6:N10)*B{r+1}+'P&L'!N11*C{r+1}",money,v)
 sc.write_formula(r,4,f"=D{r+1}-'P&L'!N28",money,v-costs);sc.write(r,5,note,wrap);sc.set_row(r,60)
sc.set_column(5,5,70)
ref=sheet("Sources and Changes")
ref.merge_range("A1:F1","Sources and original-template reconciliation",title)
ref.write_row(3,0,["ID","Source","URL / reference","Use and limitations"],head)
for r,row in enumerate(sources,4):ref.write_row(r,0,row,wrap);ref.set_row(r,76)
ref.set_column(1,1,32);ref.set_column(2,2,65);ref.set_column(3,3,85)
future=sheet("Deferred Services")
future.merge_range("A1:F1","Larger services | not counted in base revenue",title)
future.write_row(3,0,["Service","Price context","Solo labor planning range","Elapsed planning range","Why deferred / release condition","Revenue treatment"],head)
deferred=[
("Full CMMC L2 readiness","Ohio provider gap/readiness $15k–$35k; full program far higher (S3)","120–240+ hours for assessment/evidence review; remediation additional","2–4+ months at 60–80 project hours/month","Not equivalent to the limited $7,500 sprint. Evidence maturity and boundary determine effort. Cannot add on top of full calendar.","$0; replace scheduled jobs if sold"),
("CCA formal assessment / advisory","Image $5k–$15k is supplied positioning, not verified formal-assessment price","Formal assessment effort must be estimated by authorized team","Team and customer scheduling; no reliable solo duration","No CCA award date supplied. Consultancy pricing is not assessment authority. Separate consulting from independent assessment.","$0"),
("Lead CCA assessment management","Image $15k–$50k+; not a verified standalone consulting fee","Team effort, not one-person delivery","Authorization, team and evidence dependent","No Lead CCA status or date supplied; not a course-only upgrade.","$0"),
("C3PAO assessment","Ohio provider cites $35k–$110k assessment fee (S3); scope dependent","Multi-person authorized organization; not solo plan","Authorization lead time plus assessment scheduling","C3PAO is an organization authorization, not the next individual certification. Do not treat all levels as one C3PAO offering.","$0"),
("Internal / web app / multi-discipline pentest","S1: internal $9k–$20k; web/API $12k–$30k; separate scopes","60–120+ hours per bounded scope; 120–240+ combined","3–8+ weeks; remediation waits extra","Training alone does not qualify broad red-team, OT or exploit work. Pilot competence before offering; replace other jobs for capacity.","$0"),
("Enterprise security program design","Image $7.5k–$25k; S1 risk review $7.5k–$18k is narrower","60–160+ hours","1–3+ months","Sell a scoped roadmap first; full architecture/implementation is a separate SOW, not the 40-hour package.","$0 beyond scoped roadmap"),
("MSP / cloud implementation","Quote required; no verified GP margin or licensing inputs","40–120+ onboarding hours plus ongoing support","1–3 months onboarding; continuous service","One operator cannot promise 24/7 coverage; price pass-through licenses and secure support independently.","$0"),
("FedRAMP readiness / authorization support","Quote required; do not use original $7,500 as full authorization price","Hundreds to thousands of specialist team hours; scope unknown","Multi-month program; no defensible solo completion date","Separate readiness consultancy, independent assessment and authorization; not unlocked by CISSP training.","$0"),
("Compliance software","No confirmed license/support price","Product onboarding/support hours unknown","Only after product/customer readiness","No automatic cross-sell or repeated service revenue assumed.","$0"),
]
for r,row in enumerate(deferred,4):future.write_row(r,0,row,wrap);future.set_row(r,95)
future.set_column(1,1,40);future.set_column(2,3,32);future.set_column(4,4,60)
changes=[
("Original dates Sep 2026–Aug 2027","Replaced with Nov 22 2026–Nov 21 2027 rolling horizon."),
("Original X marks and zero revenue totals","Replaced with dated contracts, deliverable fees and working sum formulas."),
("CCA / CCA pre-assessment lines","Zero formal-assessment revenue; renamed permissible advisory scope separately."),
("MSP cloud / FedRAMP / generic CMMC / NIST","Avoided duplicate billing; scoped NIST/CMMC sprint retained, hosting and authorization excluded."),
("Compliance software","Zero until actual sale/support scope is established."),
("Training $760 + $3,500 + $3,500","$7,760 retained as conservative unpaid assumption; $4,260 period 1 and $3,500 period 2."),
("Owner pay varying in PDF","Normalized $4,736/month plus 10% payroll/benefits allowance; not a tax opinion."),
("Walmart $73, KMK $2,775, Printex $27, booth $1,636, media $29,700","Historical reference only, no repeat expenditure assumed. Check any unpaid obligations separately."),
("Cumulative cash flow","Now derived from customer collections minus cash spending, separate from P&L; opening balance unknown, modeled zero."),
("Price interpretation","Provider-published examples fetched Nov 22 2026; not binding quotes, completed-sale data or proof of local demand."),
]
for r,(x,y) in enumerate(changes,13):ref.write(r,0,x,wrap);ref.merge_range(r,1,r,3,y,wrap);ref.set_row(r,60)
wb.close()
assert all(r["hours"]<=160 for r in results),results
assert abs(annual-costs-sum(x["profit"] for x in results))<.01
assert abs(annual-sum(x["cash"] for x in results)-results[-1]["ar"])<.01
with zipfile.ZipFile(OUT/"Guardian_Posse_12_Month_Forecast.xlsx") as z:
 assert z.testzip() is None
summary={"revenue":annual,"costs":costs,"profit":annual-costs,"cash":sum(x["cash"] for x in results),"ending_cash":cum,"required_funding":-min(x["cumulative"] for x in results),"max_hours":max(x["hours"] for x in results),"periods":results}
(OUT/"forecast-calculation-check.json").write_text(json.dumps(summary,indent=2))

# Companion PDF, independently typeset from the same calculated inputs.
doc=fitz.open()
def page(title_text,sub):
 q=doc.new_page(width=842,height=595)
 q.draw_rect(fitz.Rect(0,0,842,70),color=None,fill=(.07,.20,.29))
 q.insert_text((30,31),title_text,fontsize=20,color=(1,1,1))
 q.insert_text((30,53),sub,fontsize=10,color=(.8,.93,.95))
 q.insert_text((30,578),"Guardian Posse | Planning forecast; not booked sales or certification evidence | 22 Nov 2026",fontsize=8,color=(.35,.35,.35))
 return q
def text(q,rect,t,size=10):
 result=q.insert_textbox(fitz.Rect(*rect),t,fontsize=size,fontname="helv",color=(.1,.16,.2))
 assert result>=0,(t[:60],result)
def table(q,headers,rows,widths,y=90,rowh=29,size=9):
 x=30
 for h,w in zip(headers,widths):
  q.draw_rect(fitz.Rect(x,y,x+w,y+rowh),fill=(.86,.93,.94),color=(.8,.85,.86));text(q,(x+5,y+5,x+w-4,y+rowh-2),h,size);x+=w
 for j,row in enumerate(rows):
  x=30;top=y+(j+1)*rowh
  for v,w in zip(row,widths):
   q.draw_rect(fitz.Rect(x,top,x+w,top+rowh),fill=(.97,.98,.98) if j%2==0 else (1,1,1),color=(.87,.89,.9))
   text(q,(x+5,top+5,x+w-4,top+rowh-2),str(v),size);x+=w
 return y+(len(rows)+1)*rowh
q=page("Guardian Posse | 12-month outlook","November 22, 2026 - November 21, 2027 | Waverly to Columbus, Ohio | One operator")
table(q,["Earned revenue","Budgeted costs","Pre-tax profit","Cash collected"],[[f"${annual:,.0f}",f"${costs:,.0f}",f"${annual-costs:,.0f}",f"${sum(x['cash'] for x in results):,.0f}"]],[195]*4,rowh=34,size=12)
text(q,(30,175,810,255),f"Base case: 12 distinct new clients, with six converting to capped $1,500/month governance advisory retainers over the year. This is a conditional planning case, not a pipeline-backed sales prediction. Modeled minimum funding is ${summary['required_funding']:,.0f}; keep approximately $25,000 available for timing uncertainty. Ending cash before funding is ${cum:,.0f}, plus ${results[-1]['ar']:,.0f} receivable outside the forecast.",12)
text(q,(30,275,408,540),"WHEN TRAINING CAN PRODUCE REVENUE\n\nCCP target: Nov 30, 2026. First small readiness discovery delivered Dec 18: $2,500. Requires a warm prospect now and relevant existing competence.\n\nCISSP class: Nov 30-Dec 5. First related M365 review Jan 8: $3,000; risk roadmap Feb 12: $6,000. Allow roughly 5-10 weeks from class to these deliverables, plus final payment lag.\n\nCISSP is not awarded by attending class: experience, examination and the certification process remain separate.",11)
text(q,(435,275,810,540),"PENTESTING AND AUTHORITY\n\nPenTest+/CEH class: Jan 11-16, 2027. Reserve late January/February for labs, reporting practice, sales and scope. First paid external test: Feb 24-Mar 12, $5,000; final balance collected next period.\n\nNo automated jump to CCA, Lead CCA or C3PAO revenue. No full enterprise red team, FedRAMP authorization, SOC or 24/7 MSP promise.\n\nCCP completion on Nov 30 overlaps the CISSP start: finish CCP beforehand.",11)
q=page("Forecast P&L and cash timing","Same revenue / costs / profit structure as supplied; detailed expense lines and formulas are in Excel")
rows=[]
for i,r in enumerate(results):
 rows.append([f"M{i+1}: {starts[i]:%b %d}-{ends[i]:%b %d}",f"{r['revenue']:,.0f}",f"{r['cost']:,.0f}",f"{r['profit']:,.0f}",f"{r['cash']:,.0f}",f"{r['cumulative']:,.0f}"])
rows.append(["12 MONTHS",f"{annual:,.0f}",f"{costs:,.0f}",f"{annual-costs:,.0f}",f"{summary['cash']:,.0f}",f"{cum:,.0f}"])
table(q,["Rolling period","Revenue $","Costs $","Profit $","Receipts $","Cum. cash $"],rows,[205,115,115,115,115,115],rowh=27)
text(q,(30,485,810,554),"Includes $56,832 owner pay, $5,683 payroll/benefits allowance, $7,760 training and a $1,500 exam reserve. Training payment status is unconfirmed; remove amounts already paid. Cash: 50% project deposit in delivery period, 50% next period; retainers current. Contingency is a budget reserve. Excludes income taxes, debt service and capital purchases; opening cash is a zero placeholder.",10)
q=page("One-person delivery calendar","Each row is a new client; retainers are conversions of existing clients, not extra new customers")
rows=[]
for i,r in enumerate(results):
 rows.append([f"C{i+1:02}",f"{acquired[i][5:]} / {delivered[i][5:]}",names[i],f"${prices[i]:,}",str(retainers[i]),str(r["hours"])])
table(q,["Client","Sign / finish","Project","Fee","Retainers","All hours"],rows,[50,100,310,100,110,110],rowh=31,size=9)
text(q,(30,510,810,556),"Hours include delivery, retainer work, sales/admin, travel, study, PTO and buffer. Ceiling: 160 per rolling month. Recurring advisory = 8 hours/client/month; no unlimited support. Practical competence, client evidence and signed authorization are prerequisites; if delayed, move delivery and revenue rather than overbook.",10)
q=page("Service menu | scope before price","Planning fees for deliberately bounded small-business work; not full-program market averages")
rows=[]
for s0 in services:rows.append([s0[0],"$"+str(s0[2]),str(s0[3]),s0[4],s0[7]])
table(q,["Service","Base fee","Hours","Elapsed","Scope"],rows,[170,75,50,85,400],rowh=57,size=8)
q=page("Assumptions, exclusions and evidence","Sources accessed November 22, 2026 | Editable workbook is the model of record")
text(q,(30,90,410,330),"BASE-CASE RISKS\n\nOne new client per month requires selling while studying and delivering. Budget four qualified opportunities/month at a 25% win rate; this is an assumption, not evidence of demand. No churn is optimistic.\n\nA downside with project prices 25% lower and no retainer conversions produces $"+f"{sum(prices)*.75:,.0f}"+" revenue and $"+f"{sum(prices)*.75-costs:,.0f}"+" pre-tax profit/loss under the same cost budget.\n\nCISSP, PenTest+ and CEH support credibility; they do not create customer demand, prove practical readiness or authorize client testing.",11)
text(q,(435,90,810,330),"WHAT CHANGED FROM YOUR TEMPLATE\n\nRemoved double-counted / unqualified CCA, MSP, FedRAMP and generic service revenue. Kept software revenue at zero until a supportable sale exists.\n\nPast Walmart, KMK Law, Printex, booth and Discovery Media spending is not repeated. Added operating tools, insurance, marketing, travel, payroll allowance and contingency.\n\nOwner pay is modeled as an expense. A sole proprietor may need it shown as a draw instead; accountant review is required. No tax advice or guarantee of profit.",11)
for j,(sid,n,url,note) in enumerate(sources[:5]):
 y=345+j*39
 text(q,(30,y,810,y+36),f"{sid} | {n}\n{url}",8)
 q.insert_link({"kind":fitz.LINK_URI,"from":fitz.Rect(30,y,810,y+36),"uri":url})
doc.save(OUT/"Guardian_Posse_Forecast_and_Calendar.pdf")
doc[1].get_pixmap(matrix=fitz.Matrix(1.4,1.4)).save(OUT/"pnl-preview.png")
print(json.dumps(summary,indent=2))
