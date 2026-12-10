"""Actual calendar months, visible expense detail, and a scoped December customer offer."""
from pathlib import Path
import json
import xlsxwriter
import pymupdf as fitz

OUT=Path("generated-artifacts/gp-excel-companion");OUT.mkdir(parents=True,exist_ok=True)
months=["Nov 22–30\n2026","December\n2026","January\n2027","February","March","April","May","June","July","August","September","October","Nov 1–21\n2027"]
short=["Nov*","Dec","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov**"]
factors=[.3]+[1]*11+[.7]
proj=[0,2500,3000,6000,5000,6500,0,0,6000,6500,5000,7500,5000]
ph=[0,26,20,40,40,36,0,0,40,36,40,48,28]
active=[0,0,0,0,4,5,6,7,8,9,10,11,12]
new=[active[i]-(active[i-1] if i else 0) for i in range(13)]
adv=[0,0,0,0,1,1,1,1,1,1,1,1,1]
dcfee=[0]*5+[5000,0,10000,0,7500,0,0,0]
dch=[0,0,0,0,16,16,32,32,20,20,8,8,5.6]
dcrec=[0]*10+[3000,3000,2100]
traininghours=[24,40,48,24]+[8]*8+[5.6]
releasehours=[2.4,8,8,24]+[12]*8+[8.4]
holidays=[0,8,8]+[0]*10
title_names=[
"Startup only; no sales","C01: CMMC starter + software pilot","C02: Microsoft 365 security review",
"C03: Security risk plan","C04: External network test","C05: Incident plan + tabletop",
"C06: Software onboarding only","C07: Software onboarding only","C08: Security risk plan",
"C09: Incident plan + tabletop","C10: External network test","C11: Scoped CMMC evidence review",
"C12: Short incident tabletop + action list"]
value=[
"Finish CCP preparation; begin CISSP class Nov 30. No booked revenue.",
"Identify preparation gaps; try one local guidance/evidence workflow and learn whether it saves useful work.",
"Find account, MFA and configuration weaknesses; deliver a prioritized fix list, not implementation.",
"Give the owner a risk register, priorities and a 90-day improvement plan.",
"Test <=5 approved public IPs; validate findings, report and bounded retest. No web apps or OT.",
"Create a usable response plan and rehearse one realistic incident.",
"Install accepted local software. No separate consulting project this month; reserve time for data-center lab.",
"Install accepted local software. No separate consulting project; finish the data-center lab report.",
"Refresh the new customer's risks and give a practical prioritized improvement plan.",
"Deliver an incident plan and one team exercise; complete the separate data-center shadow report.",
"Authorized external test, report and limited retest; data-center license starts only after acceptance.",
"One defined enclave: sampled evidence gaps and next actions. Not all 110 requirements certified.",
"One short exercise, existing-plan review and action list by Nov 19; smaller $5k/28-hour scope fits the partial month."]
dcwork=["—"]*4+["Phase 1: baseline, first half","Phase 1 accepted Apr 16","Phase 2: lab, first half","Phase 2 accepted Jun 18","Phase 3: shadow, first half","Phase 3 accepted Aug 13","Limited license begins Sep 1","License + measurements","License through Nov 21"]
capex=29776.425
costs={
"Training":[760,3500,3500]+[0]*10,
"Exam / certification reserve":[0,0,0,1500]+[0]*9,
"Owner compensation":[4736*f for f in factors],
"Payroll / benefits allowance":[473.6*f for f in factors],
"Original software / testing tools":[(350+(200 if i>=3 else 0))*f for i,f in enumerate(factors)],
"Insurance":[250*f for f in factors],
"Marketing / sales":[400*f for f in factors],
"Legal / bookkeeping":[250*f for f in factors],
"Phone / internet":[100*f for f in factors],
"Regional travel":[300*f for f in factors],
}
costs["Original contingency reserve"]=[.05*sum(costs[n][i] for n in costs if n not in ["Owner compensation","Payroll / benefits allowance"]) for i in range(13)]
costs.update({
"Release tools / maintenance":[350*f for f in factors],
"Direct software support costs":[50*active[i]*f for i,f in enumerate(factors)],
"Software licensing/legal review":[0,0,0,1500]+[0]*9,
"Independent release QA":[0,0,0,3000]+[0]*9,
"GP lab power / operations":[100*f if i>=4 else 0 for i,f in enumerate(factors)],
"GP lab warranty":[0]*4+[300]+[0]*8,
"GP lab depreciation (noncash)":[capex/36*f if i>=4 else 0 for i,f in enumerate(factors)],
"December pilot direct allowance":[0,150]+[0]*11,
"Data-center legal agreement":[0]*4+[2500]+[0]*8,
"Data-center benchmark tools":[0]*5+[1000]+[0]*7,
"Data-center cash operations":[0]*4+[200]*6+[250,250,175],
})
costs["Data-center contingency reserve"]=[.1*(costs["Data-center legal agreement"][i]+costs["Data-center benchmark tools"][i]+costs["Data-center cash operations"][i]) for i in range(13)]
rows=[];cum=0
for i,f in enumerate(factors):
 r={"project":proj[i],"advisory":adv[i]*1500*f,"software":active[i]*999*f,"setup":new[i]*1500-(500 if i==4 else 0),"dcphase":dcfee[i],"dclicense":dcrec[i]}
 r["revenue"]=sum(r.values());r["cost"]=sum(v[i] for v in costs.values());r["profit"]=r["revenue"]-r["cost"]
 # Project balances assumed due next month before the 21st, including October's Nov 14 balance.
 r["projectcash"]=.5*(proj[i]+(proj[i-1] if i else 0))
 # Monthly subscriptions billed in advance on the first: full Nov cash, only 21 days earned.
 r["recurringcash"]=active[i]*999+adv[i]*1500
 r["dccash"]=(dcfee[i-1] if i else 0)+(3000 if i==11 else 0)
 # Sep invoice paid Oct 30; Oct invoice due Nov 30 is outside the horizon.
 r["cash"]=r["projectcash"]+r["recurringcash"]+r["setup"]+r["dccash"]
 r["cashcost"]=r["cost"]-costs["GP lab depreciation (noncash)"][i]
 r["capex"]=capex if i==0 else 0;r["netcash"]=r["cash"]-r["cashcost"]-r["capex"];cum+=r["netcash"];r["cum"]=cum
 r["deferred"]=(active[i]*999+adv[i]*1500)*(1-f) if i==12 else 0
 r["ar"]=sum(x["revenue"]-x["cash"] for x in rows)+r["revenue"]-r["cash"]+r["deferred"]
 r["hours"]=ph[i]+active[i]*1.5*f+new[i]*4+adv[i]*8*f+54*f+traininghours[i]+releasehours[i]+holidays[i]+dch[i]
 r["capacity"]=160*f
 rows.append(r)
assert all(x["hours"]<=x["capacity"]+.001 for x in rows),[(i,r["hours"],r["capacity"]) for i,r in enumerate(rows)]
metrics={k:sum(r[k] for r in rows) for k in ["revenue","cost","profit","cash","cashcost","netcash"]}
metrics.update(min_funding=-min(r["cum"] for r in rows),ending_cash=cum,ar=rows[-1]["ar"],deferred=rows[-1]["deferred"])
wb=xlsxwriter.Workbook(OUT/"Guardian_Posse_December_Start_PnL.xlsx")
title=wb.add_format({"bold":True,"font_size":18,"font_color":"#14384A"})
head=wb.add_format({"bold":True,"bg_color":"#14384A","font_color":"white","text_wrap":True})
wrap=wb.add_format({"text_wrap":True,"valign":"top"})
inp=wb.add_format({"bg_color":"#FFF2CC","num_format":'#,##0.00;[Red](#,##0.00);–'})
num=wb.add_format({"num_format":'#,##0;[Red](#,##0);–'})
tot=wb.add_format({"bold":True,"num_format":'#,##0;[Red](#,##0);–',"bg_color":"#E1EFEB","bottom":6})
def sheet(n):
 w=wb.add_worksheet(n);w.hide_gridlines(2);w.freeze_panes(4,1);w.set_column(0,0,43);w.set_column(1,14,14)
 w.set_landscape();w.set_paper(3);w.fit_to_pages(1,1);w.set_margins(.3,.3,.4,.4);w.set_footer("&LGuardian Posse | Planning budget, not booked sales&RPage &P")
 return w
guide=sheet("Start Here")
guide.merge_range("A1:H1","Guardian Posse | Your service and money plan",title)
guide.merge_range("A2:H2","Start with the customer. Plan the work. See the cost. Keep earned revenue separate from cash.",wrap)
guide.write_row(3,0,["Tab","What it tells you","How to use it"],head)
tab_guide=[
("Forecast Summary","The big picture: revenue, costs, profit, cash and funding.","Read this first after the guide. Numbers come from the P&L."),
("P&L","Revenue and costs by calendar month, then cash and unpaid balances.","Read left to right. November starts at zero revenue; December starts at $2,500. Do not type over formulas."),
("Calendar and Value","What you deliver, why it helps, and whether the hours fit.","Each row is a month. Compare earned revenue, cash received, costs and work hours."),
("December 4 Customer","The first proposed $2,500 package and payment dates.","Use to discuss scope: $2,000 review plus $500 included pilot. Dates after the meeting are proposed."),
("Monthly Inputs","Customer counts, service fees, hours and unit prices.","Yellow numeric cells are assumptions. Keep sites, new installs and delivery hours consistent when changing the plan."),
("Monthly Costs","The itemized cost budget, similar to the original PDF.","Edit yellow monthly amounts. Total costs flow into the P&L. Review these independent expense inputs when changing customer counts or dates."),
("Quickest Revenue","Which offers to sell first and why.","A sales-priority guide, not additional booked revenue. Delivery timing and prices remain assumptions."),
("Original PDF Notes","How the attached original relates to this forecast.","Reference only. Historical spend and placeholder revenue are not imported as new transactions."),
]
for i,(name,meaning,how) in enumerate(tab_guide,4):
 guide.write_url(i,0,"internal:'"+name+"'!A1",wrap,name)
 guide.merge_range(i,1,i,3,meaning,wrap);guide.merge_range(i,4,i,7,how,wrap);guide.set_row(i,62)
guide.merge_range("A15:H17","COLOR KEY: yellow numeric cells are editable assumptions; teal headers explain sections; pale-green totals calculate automatically; losses appear in red parentheses. Text descriptions are planning guidance. Changing an input recalculates linked Excel totals, but does not rewrite descriptions, reschedule contracts or refresh the separately exported PDF.",wrap)
guide.merge_range("A19:H21","P&L COLUMNS: A = line item; B = Nov 22–30, 2026 startup; C = December 2026; D–M = January–October 2027; N = Nov 1–21, 2027; O = total for revenue/expenses or ending balance for cash, receivables and advance payments. This remains a 12-month elapsed forecast, not 13 full months.",wrap)
guide.merge_range("A23:H25","CALENDAR COLUMNS: Earned revenue = accepted work and service delivered. Cash received = money expected in the bank. P&L costs = budgeted expenses including depreciation. Equipment cash = capital purchases, separate from expenses. Net cash = receipts less cash expenses and equipment. Work hours / available hours = whether one person can deliver the plan.",wrap)
guide.merge_range("A27:H29","ACCOUNTING CHECK: profit is not bank cash. Equipment cash is not charged again as a full expense; depreciation spreads that cost. Receivables are earned but unpaid. Advance receipts for future service are not yet earned. Budget reserves are not proof of actual spending. Confirm tax and accounting treatment with your accountant.",wrap)
guide.activate()
inputs=sheet("Monthly Inputs");inputs.merge_range("A1:N1","Actual calendar months | editable operating assumptions",title)
inputs.write_row(3,0,["Month","Month fraction","Project fee","Project hours","Advisory clients","Software sites","New installs","DC phase fee","DC license earned","DC hours","Training hours","Release hours","PTO hours"],head)
for i,r in enumerate(rows,4):
 j=i-4;inputs.write_row(i,0,[months[j],factors[j],proj[j],ph[j],adv[j],active[j],new[j],dcfee[j],dcrec[j],dch[j],traininghours[j],releasehours[j],holidays[j]],inp);inputs.set_row(i,32)
inputs.write_row(20,0,["Unit assumptions","Value","Basis"],head)
params=[
("Software / site / month",999,"$749 license + $250 maintenance; conditional release/acceptance."),
("Software setup / site",1500,"Standard accepted onboarding."),
("C01 pilot credit on full setup",500,"Credited in March if C01 converts; do not bill the included pilot setup twice."),
("Advisory / client / month",1500,"Separate 8-hour consulting scope."),
("Software support hours / site",1.5,"Planned handling allowance."),
("Setup hours / site",4,"Standard installation; compatible hardware."),
("Advisory hours / client",8,"No double-billing software support."),
("Sales/admin/travel/buffer hours",54,"40 sales/admin + 6 travel + 8 buffer per full month."),
("Capacity hours / full month",160,"Prorated in partial November periods."),
]
for rr,(n,v,note) in enumerate(params,21):inputs.write(rr,0,n,wrap);inputs.write(rr,1,v,inp);inputs.merge_range(rr,2,rr,8,note,wrap);inputs.set_row(rr,34)
inputs.merge_range("A33:M35","Model window remains Nov 22, 2026–Nov 21, 2027: 12 elapsed months shown under 13 calendar-month headings. Partial November recurring expenses and earned subscriptions are prorated 9/30 and 21/30. Fixed project milestones are not prorated. November 2027 advance subscription cash includes revenue for Nov 22–30, shown as deferred revenue rather than extra profit.",wrap)

e=sheet("Monthly Costs");e.merge_range("A1:O1","Monthly costs | original categories plus software and pilot costs",title)
e.write(3,0,"Expense",head)
for i,n in enumerate(months):e.write(3,i+1,n,head)
e.write(3,14,"Total",head);e.set_row(3,36)
for rr,(n,vals) in enumerate(costs.items(),4):
 e.write(rr,0,n,wrap)
 for j,v in enumerate(vals):e.write(rr,j+1,v,inp)
 e.write_formula(rr,14,f"=SUM(B{rr+1}:N{rr+1})",tot,sum(vals))
last=4+len(costs)
e.write(last,0,"Total P&L costs",tot)
for j,r in enumerate(rows):
 c=xlsxwriter.utility.xl_col_to_name(j+1);e.write_formula(last,j+1,f"=SUM({c}5:{c}{last})",tot,r["cost"])
e.write_formula(last,14,f"=SUM(B{last+1}:N{last+1})",tot,metrics["cost"])
e.merge_range(last+3,0,last+5,14,"These are visible budget dollars, not claims that invoices were paid. $760 Nov + $3,500 Dec + $3,500 Jan training is retained from the PDF as an unpaid-cost assumption. Owner pay uses $4,736/full month rather than the PDF's varying later figures. Remove training already paid. Contingency reserves are conservatively treated as spent in cash planning; actual accounting records only actual costs.",wrap)
e.merge_range(last+7,0,last+9,14,"Historical Walmart $73, KMK Law $2,775, Printex $27, booth $1,636 and Discovery Media $29,700 are not repeated. They remain reference history, not opening cash or future recurring expenses. The GP lab equipment purchase is $29,776 cash in the opening November stub, separately capitalized; depreciation begins March. Customer data-center hardware is purchased directly by that customer.",wrap)

p=sheet("P&L");p.merge_range("A1:O1","Guardian Posse — December-start P&L",title)
p.merge_range("A2:O2","November startup has no revenue. December first engagement: $2,500, conditional on both accepted deliverables.",wrap)
p.write(3,0,"Line item",head)
for j,n in enumerate(months):p.write(3,j+1,n,head)
p.write(3,14,"Total / ending",head);p.set_row(3,36)
labels={4:"REVENUE",5:"Consulting / testing projects",6:"Governance advisory",7:"Local software + maintenance",8:"Software setup, after pilot credit",9:"Accepted data-center phases",10:"Data-center license/support",11:"Savings share — not budgeted",12:"Total Revenue",14:"Total Costs (see Monthly Costs)",16:"Net Profit / (Loss), before tax",18:"CASH — separate from earned revenue",19:"Project cash receipts",20:"Advance software/advisory receipts",21:"Setup cash receipts",22:"Data-center cash receipts",23:"Total cash receipts",24:"Cash operating costs",25:"Equipment purchase (capital)",26:"Net cash before funding",27:"Cumulative cash before funding",28:"Ending customer receivables",29:"Unearned advance receipts"}
for rr,n in labels.items():p.write(rr,0,n,wrap)
keys={5:"project",6:"advisory",7:"software",8:"setup",9:"dcphase",10:"dclicense",12:"revenue",14:"cost",16:"profit",19:"projectcash",20:"recurringcash",21:"setup",22:"dccash",23:"cash",24:"cashcost",25:"capex",26:"netcash",27:"cum",28:"ar",29:"deferred"}
dep_row=list(costs).index("GP lab depreciation (noncash)")+5
for j,r in enumerate(rows):
 c=xlsxwriter.utility.xl_col_to_name(j+1);er=j+5
 f={
 5:f"='Monthly Inputs'!C{er}",6:f"='Monthly Inputs'!E{er}*'Monthly Inputs'!B25*'Monthly Inputs'!B{er}",
 7:f"='Monthly Inputs'!F{er}*'Monthly Inputs'!B22*'Monthly Inputs'!B{er}",
 8:f"='Monthly Inputs'!G{er}*'Monthly Inputs'!B23"+("-'Monthly Inputs'!B24" if j==4 else ""),
 9:f"='Monthly Inputs'!H{er}",10:f"='Monthly Inputs'!I{er}",12:f"=SUM({c}6:{c}12)",
 14:f"='Monthly Costs'!{c}{last+1}",16:f"={c}13-{c}15",
 19:f"=0.5*({c}6"+(f"+{xlsxwriter.utility.xl_col_to_name(j)}6" if j else "")+")",
 20:f"='Monthly Inputs'!F{er}*'Monthly Inputs'!B22+'Monthly Inputs'!E{er}*'Monthly Inputs'!B25",
 21:f"={c}9",22:(f"={xlsxwriter.utility.xl_col_to_name(j)}10" if j else "=0")+(f"+{xlsxwriter.utility.xl_col_to_name(j)}11" if j==11 else ""),
 23:f"=SUM({c}20:{c}23)",24:f"={c}15-'Monthly Costs'!{c}{dep_row}",26:f"={c}24-{c}25-{c}26",
 27:f"=SUM($B27:{c}27)",28:f"=SUM($B13:{c}13)-SUM($B24:{c}24)+{c}30",
 29:f"={c}21-SUM({c}7:{c}8)" if j==12 else "=0"}
 p.write(11,j+1,0,num);p.write(25,j+1,r["capex"],inp)
 for rr,fo in f.items():p.write_formula(rr,j+1,fo,tot if rr in [12,14,16,27] else num,r[keys[rr]])
for rr,k in keys.items():p.write_formula(rr,14,f"=N{rr+1}" if rr in [27,28,29] else f"=SUM(B{rr+1}:N{rr+1})",tot,rows[-1][k] if rr in [27,28,29] else sum(r[k] for r in rows))
p.write(11,14,0,num)
p.merge_range("A33:O35","First customer: proposed Dec 7 deposit $1,250, accepted Dec 21 revenue $2,500, balance due Jan 20. Other projects use 50% in delivery month and 50% next month before the 21st. Data-center fees are collected after acceptance: Apr 16 -> May 16, Jun 18 -> Jul 18, Aug 13 -> Sep 12. September license invoice -> Oct 30; October/November balances remain outside this horizon. No savings fee or government award is assumed.",wrap)

cal=sheet("Calendar and Value");cal.merge_range("A1:M1","What we sell, why it helps, and what it costs each month",title)
cal.write_row(3,0,["Month","New customer / exact service","Customer value / how delivered","Data-center activity","Earned revenue","Cash received","P&L costs","Equipment cash","Net cash","All work hours","Available hours","Capacity"],head)
for i,r in enumerate(rows,4):
 j=i-4;c=xlsxwriter.utility.xl_col_to_name(j+1);er=i+1
 for col,val in [(0,months[j]),(1,title_names[j]),(2,value[j]),(3,dcwork[j])]:cal.write(i,col,val,wrap)
 for col,fo,val in [(4,f"='P&L'!{c}13",r["revenue"]),(5,f"='P&L'!{c}24",r["cash"]),(6,f"='P&L'!{c}15",r["cost"]),(7,f"='P&L'!{c}26",r["capex"]),(8,f"='P&L'!{c}27",r["netcash"])]:cal.write_formula(i,col,fo,num,val)
 cal.write_formula(i,9,f"='Monthly Inputs'!D{er}+'Monthly Inputs'!F{er}*'Monthly Inputs'!B26*'Monthly Inputs'!B{er}+'Monthly Inputs'!G{er}*'Monthly Inputs'!B27+'Monthly Inputs'!E{er}*'Monthly Inputs'!B28*'Monthly Inputs'!B{er}+'Monthly Inputs'!B29*'Monthly Inputs'!B{er}+SUM('Monthly Inputs'!J{er}:M{er})",num,r["hours"])
 cal.write_formula(i,10,f"='Monthly Inputs'!B30*'Monthly Inputs'!B{er}",num,r["capacity"])
 cal.write_formula(i,11,f'=IF(J{er}<=K{er},"WITHIN PLAN","MOVE WORK")',None,"WITHIN PLAN");cal.set_row(i,110)
cal.set_column(1,1,34);cal.set_column(2,2,65);cal.set_column(3,3,30)

eng=sheet("December 4 Customer");eng.merge_range("A1:H1","December 4 meeting | proposed CMMC starter + local software pilot",title)
eng.write_row(3,0,["When","Action / deliverable","Why the customer pays","Fee / payment"],head)
steps=[
("Dec 4 — confirmed meeting","Listen first: business size, contracts, FCI/CUI, existing IT and one useful software workflow. Confirm actual target level and approved evidence access.","Agree the small starting scope; do not diagnose compliance or guarantee an assessment result in a sales meeting.","No revenue from the meeting alone."),
("Dec 7 — proposed kickoff","Signed scope, 50% deposit; collect approved, redacted examples and existing policies. No passwords, raw CUI or uncontrolled network access.","Keeps the engagement bounded and protects customer information.","$1,250 cash; initially unearned."),
("Dec 8–18 — preparation review","20 hours: interview, scope/data-flow sketch, sample selected evidence, top 10 gaps, practical 30/60/90-day action list and owner readout.","Customer knows what to do first, who should do it and what evidence to gather. Not full 110-requirement readiness or a formal assessment.","$2,000 distinct review milestone."),
("Dec 8–18 — included software pilot","6 hours: approved test environment, one source-grounded guidance query and evidence checklist/export workflow; compare manual time and agent-assisted time.","Find the real value: useful answers, traceable sources, usable evidence export and a workflow worth keeping. No guaranteed time saving.","$500 distinct pilot milestone; included in $2,500."),
("Dec 21 — target acceptance","Customer accepts both delivered scopes; review findings and pilot scorecard. If software preflight fails, reschedule that portion instead of pretending it worked.","Payment follows actual work. A documented no-go may be informative, but cannot count as a successful promised pilot.","$2,500 earned only if both accepted."),
("Jan 20 — proposed final payment","Net-30 balance after Dec 21 acceptance.","Cash arrives later than the work; forecast reflects this.","$1,250 final cash."),
("March — optional conversion","Only after release qualification and customer choice: $999/month software/support; standard setup $1,500 less $500 C01 pilot credit.","No automatic subscription and no double charge for the pilot setup already purchased.","C01 setup cash $1,000; recurring separate."),
]
for i,row in enumerate(steps,4):
 eng.write(i,0,row[0],wrap);eng.merge_range(i,1,i,3,row[1],wrap);eng.merge_range(i,4,i,6,row[2],wrap);eng.write(i,7,row[3],wrap);eng.set_row(i,105)
eng.set_column(7,7,30)
eng.merge_range("A14:H16","Pilot scorecard: five pre-agreed questions with source traceability; reviewer checks for unsupported claims; one evidence checklist/export reproduced after restart; manual versus assisted time recorded on the same task; customer usefulness score and support minutes. These are proposed acceptance measures, not achieved results. The promised pilot is participation in this bounded exercise, not certification, savings or production protection.",wrap)
eng.merge_range("A18:H20","Important timing: Dec 4 is also inside the stated Nov 30–Dec 5 CISSP class. Confirm a compatible meeting time; no full delivery is booked that day. Start substantive work Dec 7. CCP completion by Nov 30 is a target, not verification that the credential has been issued. Use accurate current credentials in the proposal.",wrap)
eng.merge_range("A22:H24","If only the review is accepted in December: December earned revenue is $2,000, not $2,500. Move the pilot's $500 to its acceptance month; adjust the balance invoice under the agreed milestone terms. An owner-approved synthetic/redacted lab is not a substitute for customer-installed production qualification.",wrap)

rank=sheet("Quickest Revenue")
rank.merge_range("A1:H1","Which service should we sell first?",title)
rank.write_row(3,0,["Rank","Offer","First cash planning range","Delivery effort","Customer value","What to do next"],head)
ranking=[
(1,"CMMC starter + included pilot","3–7 days after Dec 4 meeting if signed/deposit paid","26 hours; about 2–3 weeks","Known warm meeting; concrete gap list + evidence of software usefulness.","Prepare a short $2,500 scope now. Do not promise certification."),
(2,"Paid focused workshop","2–5 business days after a ready buyer agrees","4 hours; $750 proposed","One focused question, practical next actions and a written summary.","Alternative small entry offer, not added on top of C01's agreed scope. $0 forecasted."),
(3,"M365 security baseline review","1–2 weeks to scope/deposit; 1–2 weeks delivery","20 hours; $3,000","Clear account/configuration findings and prioritized fixes.","Approach small offices with one tenant; obtain read-only authority."),
(4,"Local software subscription","2–4 weeks to install/accept AFTER a qualified release","4-hour install + 1.5 hours/month support","Continued local help/evidence workflow without repeated setup.","Convert satisfied pilot users; forecast starts March, not immediately."),
(5,"Incident plan + tabletop","2–4 weeks to scope/deposit; 2–3 weeks delivery","36 hours; $6,500; smaller Nov scope $5,000/28h","Team practices who does what during an incident.","Sell to customers missing a usable response plan."),
(6,"Risk / scoped CMMC evidence review","3–6 weeks to sell; 2–4 weeks delivery","40–48 hours; $6,000–$7,500","Ordered improvement plan; practical evidence gaps.","Keep boundary narrow; no formal assessment label."),
(7,"External network pentest","3–6 weeks to sell AFTER competence validation","40 hours; $5,000","Verified exploitable weaknesses and remediation advice.","After Jan class, labs, insurance and written rules of engagement."),
(8,"Data-center savings pilot","6–12+ weeks procurement; months to accepted phases","136 hours + ongoing support","Determine whether compression lowers real costs.","Keep it a gated longer-term opportunity; no savings fee in base forecast."),
]
for i,row in enumerate(ranking,4):rank.write_row(i,0,row,wrap);rank.set_row(i,105)
rank.set_column(0,0,8);rank.set_column(1,1,34);rank.set_column(2,3,34);rank.set_column(4,5,50)
rank.merge_range("A15:F17","Ranking is a practical sales priority using the known Dec 4 lead, not a guarantee or a market statistic. A workshop can pay faster in isolation, but the warm CMMC opportunity is the first action. Training alone is not selling or authorization. Do not add every offer to the calendar: one person must have hours to deliver and support it.",wrap)

summary=sheet("Forecast Summary");summary.merge_range("A1:H1","December starts the revenue | simple forecast guide",title)
summary.write_row(3,0,["Measure","USD","Meaning"],head)
items=[("Revenue earned",metrics["revenue"],"='P&L'!O13"),("Budgeted costs",metrics["cost"],"='P&L'!O15"),("Profit before income tax",metrics["profit"],"='P&L'!O17"),("Cash received",metrics["cash"],"='P&L'!O24"),("Equipment cash outlay",capex,"='P&L'!O26"),("Minimum funding need",metrics["min_funding"],"=MAX(0,-MIN('P&L'!B28:N28))"),("Ending cash before funding",cum,"='P&L'!O28"),("Customer balances still unpaid",metrics["ar"],"='P&L'!O29"),("Advance cash for later November service",metrics["deferred"],"='P&L'!O30")]
for i,(n,v,f) in enumerate(items,4):summary.write(i,0,n,wrap);summary.write_formula(i,1,f,tot,v);summary.set_row(i,32)
summary.merge_range("C5:I13","First revenue is $2,500 in December, not the November startup column. The original 12-month elapsed horizon is unchanged; 13 calendar labels avoid mixing December work into a November heading. The month-by-month expense sheet retains the original cost categories and explains additions. All customers except the Dec 4 meeting are planning assumptions, not signed orders.",wrap)
notes=[
"Original PDF and prior workbooks are source inputs, not proof that costs were paid or customers signed. Prices are proposed, informed by earlier cited provider examples; no new market survey was performed.",
"Keep existing software adoption and data-center assumptions conditional. Smaller clients total 12; May/June are software-only because data-center work uses delivery time. No automatic CMMC certification, government award or savings fee.",
"Final November project is deliberately reduced to a $5,000/28-hour tabletop, instead of the prior $6,500/36-hour plan, to fit Nov 1–21. Subscription revenue and recurring costs are prorated; upfront monthly subscription cash is tracked as deferred where not yet earned.",
"Both the December pilot and data-center work require approved data, exact qualified release, safe test boundaries and customer acceptance. No new production installation or technical readiness is asserted by this financial update.",
"Training costs remain $7,760; $1,500 exam allowance may overlap vouchers. Historical $29,700 media spend is not renewed. Owner pay remains an expense assumption; accountant determines wage/draw and tax treatment.",
"C01 pilot direct cash allowance is $150. The 26 operator hours are already paid through owner compensation; do not add a second salary cost. Contingency amounts are budgeting reserves, not incurred accounting expenses.",
"Software licenses $999/month; setup $1,500 with a $500 C01 credit. High-memory GP lab capital budget $29,776 is unchanged from the previous hardware model; no current purchase quote was refreshed.",
]
for i,n in enumerate(notes,15):summary.merge_range(i,0,i,8,n,wrap);summary.set_row(i,57)
ref=sheet("Original PDF Notes")
ref.merge_range("A1:H1","Original P&L reference | not extra transactions",title)
ref.merge_range("A2:H2","Source: user-uploaded GP_Profit_and_Loss(P&L)_(1)_1795388867945.pdf; inspected text and page layout.",wrap)
ref.write_row(3,0,["Original feature","What we kept / clarified"],head)
reference_notes=[
("Revenue / Costs / Profit / Cash","Retained those sections, using the latest December-start service calendar rather than the original September–August headings."),
("Revenue figures and X markers","The original displays proposed service amounts and X placeholders while Total Revenue remains dashes. These are not treated as collected sales or evidence of working spreadsheet formulas."),
("Original displayed cost total: $64,628","Preserved here as a source-reported reference, not added to the forecast. Some displayed line totals differ from sums of the rounded visible monthly amounts; reconcile against original records before using as an actual ledger."),
("Historical purchases and media","Walmart, KMK Law, Printex, booth and Discovery Media amounts were not repeated as new future costs. This workbook is a forecast, not an opening-balance reconstruction."),
("Training: $7,760","Retained as a planning cost: $760 November, $3,500 December and $3,500 January. Remove any amount already paid outside this forecast."),
("Owner compensation","Latest forecast uses $4,736/full month, prorated in the two partial November columns. That is an explicit budget assumption, not a claim that every original salary figure was identical."),
("Service and credential labels","Use the bounded preparation, review and pilot scopes in this workbook. Original labels such as CCA, FedRAMP or MSP do not themselves establish a credential, capability, contract or authorization."),
("Excel and PDF together","Excel is the editable model. The companion PDF explains the exported scenario. Editing Excel does not automatically update the PDF; re-export both after material changes."),
]
for i,(a,b) in enumerate(reference_notes,4):ref.write(i,0,a,wrap);ref.merge_range(i,1,i,8,b,wrap);ref.set_row(i,75)
# Put explanations and outcomes first, with operating inputs still available behind them.
order=["Start Here","Forecast Summary","P&L","Calendar and Value","December 4 Customer","Monthly Inputs","Monthly Costs","Quickest Revenue","Original PDF Notes"]
wb.worksheets_objs.sort(key=lambda w:order.index(w.name))
wb.close()
assert abs(metrics["revenue"]-metrics["cash"]-metrics["ar"]+metrics["deferred"])<.001
assert abs(metrics["profit"]+sum(costs["GP lab depreciation (noncash)"])-capex-metrics["ar"]+metrics["deferred"]-cum)<.001
(OUT/"calendar-forecast-check.json").write_text(json.dumps({"metrics":metrics,"periods":rows},indent=2))

doc=fitz.open()
def page(t,sub):
 q=doc.new_page(width=842,height=595);q.draw_rect(fitz.Rect(0,0,842,70),fill=(.07,.2,.29),color=None)
 q.insert_text((30,32),t,fontsize=19,color=(1,1,1));q.insert_text((30,54),sub,fontsize=10,color=(.83,.94,.95))
 q.insert_text((30,579),"Guardian Posse | Proposed scope and planning budget, not booked sales | November 22, 2026",fontsize=8)
 return q
def text(q,box,t,size=10):
 assert q.insert_textbox(fitz.Rect(*box),t,fontsize=size,color=(.1,.16,.2))>=0,t[:80]
def table(q,headers,data,widths,y=90,rh=30,size=9):
 for j,row in enumerate([headers]+data):
  x=30
  for v,w in zip(row,widths):
   top=y+j*rh;q.draw_rect(fitz.Rect(x,top,x+w,top+rh),fill=(.87,.94,.95) if j==0 else (.98,.98,.98),color=(.86,.88,.9))
   text(q,(x+4,top+4,x+w-3,top+rh-1),str(v),size);x+=w
q=page("Revenue starts in December","Actual calendar months | Nov 22, 2026-Nov 21, 2027 | One operator")
table(q,["Measure","Revised forecast"],[[n,f"${v:,.0f}"] for n,v,_ in items[:7]],[540,240],rh=32)
text(q,(30,370,810,455),"November is a startup period with zero revenue. December's $2,500 comes from one proposed CMMC starter engagement, including a limited software pilot. The December 4 meeting is user-confirmed; scope, prices, acceptance and all later customer wins are still assumptions. Costs are shown month by month rather than hidden inside totals.",12)
text(q,(30,475,810,554),"There are 13 calendar headings because the first and last November are partial months. The elapsed forecast remains 12 months. Receipts are separate from earned revenue: a deposit pays cash now; the P&L records revenue only when the promised work is accepted. The final partial month also separates advance subscription cash from unearned service.",10)
q=page("December 4: sell a small, useful first step","Proposed $2,500 CMMC starter package, not a formal assessment")
table(q,["Date","What we do","Money / value"],[
["Dec 4","Meet, agree scope, choose one useful pilot workflow.","No revenue merely for meeting."],
["Dec 7","Proposed signed scope and 50% deposit.","$1,250 cash; work begins."],
["Dec 8-18","20-hour review: scope sketch, sampled evidence, top gaps and action plan.","$2,000 review milestone."],
["Dec 8-18","6-hour included pilot: one guidance/checklist/export workflow.","$500 pilot milestone; no guaranteed savings."],
["Dec 21","Customer accepts both deliverables; discuss usefulness.","$2,500 earned if both accepted."],
["Jan 20","Proposed net-30 final payment.","Remaining $1,250 collected."],
],[90,445,245],rh=49)
text(q,(30,450,810,555),"Pilot value is measured, not invented: test five agreed questions, check sources, reproduce an evidence export and compare the same task done manually versus with the agent. No raw CUI or production scanning. If the pilot is not accepted in December, move its $500 later. If the customer converts in March, credit $500 against full setup. Dec 4 overlaps the CISSP class: confirm meeting time, then do delivery work after Dec 5.",11)
for start,stop,label in [(0,7,"Startup through May"),(7,13,"June through the final November")]:
 q=page("Monthly sales, costs and cash",label+" | Full expense detail follows; exact scopes are in Excel")
 data=[]
 for i in range(start,stop):
  r=rows[i];data.append([short[i],title_names[i],f"{r['revenue']:,.0f}",f"{r['cash']:,.0f}",f"{r['cost']:,.0f}",f"{r['netcash']:,.0f}",f"{r['hours']:.1f}/{r['capacity']:.0f}"])
 table(q,["Month","New customer's service","Earned $","Cash in $","Costs $","Net cash $","Hours"],data,[45,285,85,85,85,100,95],rh=47,size=9)
 text(q,(30,490,810,555),"Software billing begins March only after qualification/acceptance. May and June have no separate small consulting project; that time supports the data-center lab. Data-center fees: $5k accepted April, $10k June, $7.5k August; cash arrives the following month. September license cash is received October 30; later invoices remain outside the horizon. November net cash includes the GP lab purchase.",9)
q=page("The monthly cost budget","Same cost categories as your original PDF, plus the costs of delivering software and pilots")
data=[]
for n,v in costs.items():data.append([n]+[f"{x:,.0f}" if x else "-" for x in v]+[f"{sum(v):,.0f}"])
data.append(["TOTAL COSTS"]+[f"{r['cost']:,.0f}" for r in rows]+[f"{metrics['cost']:,.0f}"])
table(q,["Cost item"]+short+["Total"],data,[220]+[40]*14,y=86,rh=18,size=6.7)
text(q,(30,548,810,571),"* Nov 22-30, 2026; ** Nov 1-21, 2027. Budget estimates, not paid invoices. Equipment purchase is separate capital cash; depreciation is included above.",8)
q=page("Sell in this order","Practical priority for the known December lead; timing is an assumption, not a guarantee")
data=[]
for x in ranking:data.append([str(x[0]),x[1],x[2],x[3]])
table(q,["Rank","Offer","First payment timing","Delivery"],data,[40,260,280,200],rh=47,size=9)
text(q,(30,530,810,568),"The workshop may sell fastest in isolation; the confirmed Dec 4 CMMC lead makes the starter package the first action. Do not add every service to the forecast. Keep one person's delivery and support capacity intact.",9)
q=page("Your Excel workbook, explained","Use Excel to change the numbers; keep this PDF as the explanation of the exported plan")
table(q,["Tab","Purpose"],[[a,b] for a,b,_ in tab_guide],[215,565],rh=43,size=10)
text(q,(30,490,810,558),"Yellow numeric cells are assumptions; green totals calculate. Earned revenue means work accepted, while cash received means payment expected. Costs include depreciation; equipment purchases are separate cash outlays. The final column sums income/expenses but shows ending balances for cash and unpaid bills. Excel edits do not automatically update this PDF.",10)
doc.save(OUT/"Guardian_Posse_December_Service_Calendar.pdf")
doc[-1].get_pixmap(matrix=fitz.Matrix(1.4,1.4)).save(OUT/"workbook-guide-preview.png")
doc[4].get_pixmap(matrix=fitz.Matrix(1.6,1.6)).save(OUT/"cost-preview.png")
print(json.dumps(metrics,indent=2))
