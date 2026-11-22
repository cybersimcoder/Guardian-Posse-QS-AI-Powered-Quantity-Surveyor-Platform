"""Conditional data-center pilot addendum and consolidated one-person P&L."""
import json,zipfile
from pathlib import Path
from datetime import datetime,timedelta
import xlsxwriter
import pymupdf as fitz

OUT=Path("generated-artifacts/gp-datacenter-forecast");OUT.mkdir(parents=True,exist_ok=True)
prior=json.loads(Path("generated-artifacts/gp-software-forecast/software-forecast-check.json").read_text())
old=prior["periods"]
starts=[datetime(2026+(10+i)//12,(10+i)%12+1,22) for i in range(12)]
ends=[datetime(2026+(11+i)//12,(11+i)%12+1,22)-timedelta(days=1) for i in range(12)]
removed=[0]*5+[5000,7500]+[0]*5
removed_h=[0]*5+[40,48]+[0]*5
retainer_loss=[0]*5+[1500]*7
pilot=[0,0,0,0,5000,0,10000,0,7500,0,0,0]
license=[0]*9+[3000]*3
extra_h=[0,0,0,16,16,32,32,20,20,8,8,8]
cost_legal=[0,0,0,2500]+[0]*8
cost_tool=[0]*4+[1000]+[0]*7
cost_ops=[0]*3+[200]*6+[250]*3
rows=[];cum=0
for i,b in enumerate(old):
 r={}
 r["baseline_revenue"]=b["revenue"];r["lost_projects"]=removed[i];r["lost_retainers"]=retainer_loss[i]
 r["pilot"]=pilot[i];r["license"]=license[i];r["share"]=0
 r["revenue"]=b["revenue"]-removed[i]-retainer_loss[i]+pilot[i]+license[i]
 r["baseline_cost"]=b["cost"];r["legal"]=cost_legal[i];r["tool"]=cost_tool[i];r["ops"]=cost_ops[i]
 r["reserve"]=.1*(cost_legal[i]+cost_tool[i]+cost_ops[i]);r["incremental_cost"]=sum(r[k] for k in ["legal","tool","ops","reserve"])
 r["cost"]=b["cost"]+r["incremental_cost"];r["profit"]=r["revenue"]-r["cost"]
 r["cash_loss"]=(removed[i]+(removed[i-1] if i else 0))*.5+retainer_loss[i]
 r["dc_cash"]=(pilot[i-1]+license[i-1]) if i else 0
 r["cash"]=b["cash"]-r["cash_loss"]+r["dc_cash"]
 r["cashcost"]=b["cashcost"]+r["incremental_cost"];r["capex"]=b["capex"]
 r["netcash"]=r["cash"]-r["cashcost"]-r["capex"];cum+=r["netcash"];r["cum"]=cum
 r["hours"]=b["hours"]-removed_h[i]-(8 if i>=5 else 0)+extra_h[i]
 r["ar"]=sum(x["revenue"]-x["cash"] for x in rows)+r["revenue"]-r["cash"]
 rows.append(r)
assert max(r["hours"] for r in rows)<=160
metrics={k:sum(x[k] for x in rows) for k in ["revenue","cost","profit","cash","pilot","license","incremental_cost","lost_projects","lost_retainers"]}
metrics.update(ending_cash=cum,min_funding=-min(r["cum"] for r in rows),ar=rows[-1]["ar"],exit_dc_mrr=3000)
wb=xlsxwriter.Workbook(OUT/"GP_PnL_With_Data_Center_Pilot.xlsx")
title=wb.add_format({"bold":True,"font_size":17,"font_color":"#14384A"})
head=wb.add_format({"bold":True,"bg_color":"#14384A","font_color":"white","text_wrap":True})
wrap=wb.add_format({"text_wrap":True,"valign":"top"})
inp=wb.add_format({"bg_color":"#FFF2CC","num_format":'#,##0.00;[Red](#,##0.00);–'})
num=wb.add_format({"num_format":'#,##0;[Red](#,##0);–'})
tot=wb.add_format({"bold":True,"num_format":'#,##0;[Red](#,##0);–',"bg_color":"#E3EFED","bottom":6})
pct=wb.add_format({"bg_color":"#FFF2CC","num_format":"0.0%"})
def sheet(n):
 w=wb.add_worksheet(n);w.hide_gridlines(2);w.freeze_panes(4,1);w.set_column(0,0,43);w.set_column(1,14,14);w.set_landscape();w.set_paper(3);w.fit_to_pages(1,1);w.set_margins(.3,.3,.4,.4);w.set_footer("&LGuardian Posse | Confidential planning scenario&RPage &P")
 return w
inputs=sheet("Inputs");inputs.merge_range("A1:G1","Conditional pilot | planning assumptions, not signed orders",title)
assumptions=[
("Outcome share",.05,"5% of independently accepted net realized savings, before GP commercial fees."),
("Monthly limited-workload license",3000,"One agreed encoder/decoder pair and workload; includes bounded 8-hour monthly support/measurement. Not all data-center traffic."),
("Annual license credit against share",.5,"Credit 50% of license fees for the SAME measurement period; no negative fee or refund."),
("Annual outcome fee cap",100000,"Negotiating assumption, not a signed contract."),
("Phase 1 accepted fee",5000,"Scope, cost baseline, offline readiness and agreed test protocol; 32 hours across two periods."),
("Phase 2 accepted fee",10000,"Controlled lab benchmark with independent decode and negative cases; 64 hours across two periods."),
("Phase 3 accepted fee",7500,"Bounded shadow pilot, readback and acceptance report; 40 hours across two periods."),
("Extra-cost contingency",.10,"Planning reserve on incremental cash costs; expense recognition requires actual costs."),
("Eligible annual cost base",1000000,"ILLUSTRATIVE only; affected storage/transport invoice cost, NOT entire data-center spend."),
("Measured net byte reduction",.20,"ILLUSTRATIVE only, after codebook, corrections, receipt/encryption and framing overhead."),
("Savings cash-realization factor",.75,"ILLUSTRATIVE share of modeled byte-related reduction that actually reduces paid bills."),
("Annual incremental customer cost",40000,"ILLUSTRATIVE customer hardware amortization, power, CPU, operations; excludes GP fees below."),
("Capacity hours per period",160,"One operator; includes existing admin, travel, training and release work."),
("Advisory fee removed per period",1500,"From period 6, reduce to one advisory client; do not sell those hours twice."),
]
for i,(n,v,why) in enumerate(assumptions,4):
 inputs.write(i,0,n,wrap);inputs.write(i,1,v,pct if i in [4,6,11,13,14] else inp);inputs.merge_range(i,2,i,8,why,wrap);inputs.set_row(i,48)

b=sheet("Prior Software Forecast");b.merge_range("A1:I1","Prior forecast retained for reconciliation",title)
b.write_row(3,0,["Period","Revenue","P&L costs","Receipts","Cash costs","Capex","Operator hours","Depreciation","Project fee"],head)
for i,r in enumerate(old,4):
 j=i-4;b.write_row(i,0,[f"M{j+1}",r["revenue"],r["cost"],r["cash"],r["cashcost"],r["capex"],r["hours"],r["dep"],r["project"]],inp)

cal=sheet("Pilot Calendar");cal.merge_range("A1:M1","Slower acceptance and cash collection | one person, no double booking",title)
cal.write_row(3,0,["Period","Activity","Pilot hours","Lost project $","Freed project hours","Lost advisory $","Pilot earned $","License earned $","DC collected $","Total operator hours","Capacity","Customer checkpoint"],head)
activity=["Preflight / no customer activity","Readiness work / no customer billing","Go/no-go for phase 1","Phase 1 baseline, first half","Phase 1 accepted Apr 16","Phase 2 lab, first half","Phase 2 accepted Jun 18","Phase 3 shadow, first half","Phase 3 accepted Aug 13","Limited license starts Aug 22","License + measurements","License + measurements"]
for i,r in enumerate(rows,4):
 j=i-4;er=i+1
 cal.write(i,0,f"M{j+1} {starts[j]:%b %d}–{ends[j]:%b %d}",wrap);cal.write(i,1,activity[j],wrap)
 for c,v in [(2,extra_h[j]),(3,removed[j]),(4,removed_h[j])]:cal.write(i,c,v,inp)
 cal.write_formula(i,5,"=Inputs!B18" if j>=5 else "=0",num,retainer_loss[j])
 cal.write_formula(i,6,{4:"=Inputs!B9",6:"=Inputs!B10",8:"=Inputs!B11"}.get(j,"=0"),num,pilot[j])
 cal.write_formula(i,7,"=Inputs!B6" if j>=9 else "=0",num,license[j])
 cal.write_formula(i,8,f"=SUM(G{er-1}:H{er-1})" if j else "=0",num,r["dc_cash"])
 cal.write_formula(i,9,f"='Prior Software Forecast'!G{er}-E{er}"+("-8" if j>=5 else "")+f"+C{er}",num,r["hours"])
 cal.write_formula(i,10,f'=IF(J{er}<=Inputs!B17,"WITHIN PLAN","OVER CAPACITY")',None,"WITHIN PLAN")
 cal.write(i,11,"Accept phase; invoice net 30" if j in [4,6,8] else ("Monthly earned, collect next period" if j>=9 else "No acceptance, no phase revenue"),wrap);cal.set_row(i,45)
cal.set_column(1,1,35);cal.set_column(11,11,38)
cal.merge_range("A19:L21","Twelve smaller software customers remain assumed, but two planned consulting projects (periods 6 and 7) are replaced by software-only onboarding. The data center is one additional prospect, not assumed from the existing 12. Consulting retainer count falls to one from period 6. First-period maximum is 160 hours; if customer access or engineering overruns, move dates rather than compress acceptance.",wrap)
cal.merge_range("A23:L25","Phase 1 includes two periods deliberately. No fee or savings is earned merely from buying a Mac or starting a test. Customer acceptance dates are targets, not commitments. Net-30 receipts land in the next rolling period. Last enterprise license payment falls after the forecast; no savings-share revenue is budgeted. Hardware/media readiness failures stop technical execution without billing a successful test.",wrap)

p=sheet("P&L and Cash");p.merge_range("A1:N1","Guardian Posse — P&L with one phased data-center pilot",title)
p.merge_range("A2:N2","Nov 22, 2026–Nov 21, 2027 | Conditional fees; no booked savings share | USD",wrap)
p.write(3,0,"Line item",head)
for j in range(12):p.write(3,j+1,f"M{j+1}\n{starts[j]:%b %d}",head)
p.write(3,13,"12 months",head);p.set_row(3,32)
labels={4:"REVENUE",5:"Previous software + services forecast",6:"Less: displaced consulting projects",7:"Less: displaced advisory retainer",8:"Accepted data-center pilot phases",9:"Data-center limited license/support",10:"Savings share — NOT budgeted",11:"Total Revenue",13:"COSTS",14:"Previous cost budget incl. depreciation",15:"Pilot legal / measurement agreement",16:"Additional benchmark tools",17:"Pilot/customer support cash costs",18:"Incremental contingency reserve",19:"Total Costs",21:"Net Profit / (Loss), pre-tax",23:"CASH FLOW",24:"Total customer cash receipts",25:"Cash operating costs",26:"GP lab capex (existing forecast)",27:"Net cash before funding",28:"Cumulative cash before funding",29:"Ending receivables"}
for rr,l in labels.items():p.write(rr,0,l,wrap)
keys={5:"baseline_revenue",6:"lost_projects",7:"lost_retainers",8:"pilot",9:"license",10:"share",11:"revenue",14:"baseline_cost",15:"legal",16:"tool",17:"ops",18:"reserve",19:"cost",21:"profit",24:"cash",25:"cashcost",26:"capex",27:"netcash",28:"cum",29:"ar"}
for j,r in enumerate(rows):
 er=j+5;c=xlsxwriter.utility.xl_col_to_name(j+1)
 for rr in [15,16,17]:p.write(rr,j+1,r[keys[rr]],inp)
 forms={5:f"='Prior Software Forecast'!B{er}",6:f"='Pilot Calendar'!D{er}",7:f"='Pilot Calendar'!F{er}",8:f"='Pilot Calendar'!G{er}",9:f"='Pilot Calendar'!H{er}",10:"=0",11:f"={c}6-{c}7-{c}8+SUM({c}9:{c}11)",14:f"='Prior Software Forecast'!C{er}",18:f"=SUM({c}16:{c}18)*Inputs!B12",19:f"=SUM({c}15:{c}19)",21:f"={c}12-{c}20",
 24:f"='Prior Software Forecast'!D{er}-({c}7"+(f"+{xlsxwriter.utility.xl_col_to_name(j)}7" if j else "")+f")*0.5-{c}8+'Pilot Calendar'!I{er}",
 25:f"='Prior Software Forecast'!E{er}+SUM({c}16:{c}19)",26:f"='Prior Software Forecast'!F{er}",27:f"={c}25-{c}26-{c}27",28:f"=SUM($B28:{c}28)",29:f"=SUM($B12:{c}12)-SUM($B25:{c}25)"}
 for rr,f in forms.items():p.write_formula(rr,j+1,f,tot if rr in [11,19,21,28] else num,r[keys[rr]])
for rr,k in keys.items():
 p.write_formula(rr,13,f"=M{rr+1}" if rr in [28,29] else f"=SUM(B{rr+1}:M{rr+1})",tot,rows[-1][k] if rr in [28,29] else sum(x[k] for x in rows))
p.merge_range("A33:N35","Cash is not revenue. Each phase is assumed a distinct accepted deliverable; contract/accountant review must confirm revenue treatment. Customer-owned Mac and other equipment are paid directly by the customer, with no GP resale margin. Prior $29,776 GP lab capex remains included; no second GP Mac added. Customer software tax collections, income tax and distributions are excluded. Outcome fees stay zero until earned under accepted measurements.",wrap)

econ=sheet("Savings Economics");econ.merge_range("A1:H1","5% of verified savings | illustrative 12 production months, NOT forecast year",title)
econ.write_row(3,0,["Measure","Value","Basis"],head)
annuallicense=36000;net=110000;gross=5500;credit=18000;fee=0
eitems=[
("Eligible annual customer cost",1000000,"=Inputs!B13","Only contract-approved affected storage/transfer billing. Not total data-center budget."),
("Net byte reduction",.2,"=Inputs!B14","No measured customer result exists; editable assumption."),
("Cash realization",.75,"=Inputs!B15","Reserved/fixed capacity may produce no immediate bill reduction."),
("Gross cash savings",150000,"=B5*B6*B7","Eligible cost x net byte reduction x realization."),
("Incremental customer costs",40000,"=Inputs!B16","Power, compute, staff and hardware amortization. Excludes GP fees."),
("Net savings before GP fees",net,"=B8-B9","Keep negative results; do not report compression as guaranteed savings."),
("Gross outcome share",gross,"=MAX(0,B10)*Inputs!B5","5% share; negative savings produces no fee."),
("Annual fixed license/support",annuallicense,"=Inputs!B6*12","One pair/workload; not enterprise-wide unlimited license."),
("License credit against outcome fee",credit,"=B12*Inputs!B7","Same-period credit; use actual accrued license for shorter measurement periods."),
("Additional outcome fee",fee,"=MIN(Inputs!B8,MAX(0,B11-B13))","Never a negative invoice; annual fee cap applies."),
("Customer retained annual value",74000,"=B10-B12-B14","After recurring GP charges, before one-time pilot."),
("GP recurring + outcome annual revenue",36000,"=B12+B14","Not added to forecast; separate annual illustration."),
("One-time accepted pilot fees",22500,"=SUM(Inputs!B9:B11)","Scope, laboratory test and shadow acceptance."),
("Customer value after pilot fee",51500,"=B15-B17","First full production-year illustration, not 2026–27 timing."),
]
for i,(n,v,f,note) in enumerate(eitems,4):
 econ.write(i,0,n,wrap);econ.write_formula(i,1,f,pct if i in [5,6] else num,v);econ.merge_range(i,2,i,8,note,wrap);econ.set_row(i,40)
econ.merge_range("A21:I23","5% is the suggested commercial share, not a predicted compression percentage. Measure final on-wire bytes after codebook distribution, corrections, receipts, encryption, retries and framing. Compare with the customer's current compression/dedup baseline (and practical zstd/lz4 alternatives), not only raw input. Do not count the same byte reduction twice as storage plus transfer savings unless separate invoices prove both.",wrap)
econ.merge_range("A25:I27","Exclude unreleased capacity, unchanged fixed bills, unaccepted future purchases, tax effects and unrelated power/PUE improvements. Measure whole-path CPU, memory, p50/p95/p99 latency, throughput, energy and restore/readback. A codeword is not encryption; compressed/encrypted/high-entropy input may expand. Tenant data must not leak through shared codebooks or adaptive compression side channels.",wrap)
econ.merge_range("A29:I31","Commercial safeguard: approved baseline + representative held-out workloads + attribution + minimum sample period + customer finance acceptance. Settle quarterly after actual savings, subtract prior payments and reconcile annually. Default 5%; credit 50% of same-period license, cap annual additional fee at $100k in this illustration. Government outcome fees require procurement/legal review; not automatic FAR entitlement.",wrap)

case=sheet("Savings Cases");case.merge_range("A1:J1","What one customer might be worth | not a customer quote or measured result",title)
case.write_row(3,0,["Case","Eligible cost","Byte reduction","Cash realization","Extra customer cost","Net savings","5% gross share","Extra share after credit","GP annual recurring","Customer net after GP"],head)
for rr,(n,cost,red,real,over) in enumerate([("Low / no-go",250000,.1,.5,20000),("Illustration",1000000,.2,.75,40000),("Large successful workload",5000000,.3,.8,150000)],4):
 er=rr+1;saving=cost*red*real-over;share=max(0,saving)*.05;extra=min(100000,max(0,share-18000))
 case.write(rr,0,n,wrap)
 for c,v in [(1,cost),(2,red),(3,real),(4,over)]:case.write(rr,c,v,pct if c in [2,3] else inp)
 for c,f,v in [(5,f"=B{er}*C{er}*D{er}-E{er}",saving),(6,f"=MAX(0,F{er})*Inputs!B5",share),(7,f"=MIN(Inputs!B8,MAX(0,G{er}-Inputs!B6*12*Inputs!B7))",extra),(8,f"=Inputs!B6*12+H{er}",36000+extra),(9,f"=F{er}-I{er}",saving-36000-extra)]:case.write_formula(rr,c,f,num,v)
 case.set_row(rr,52)
case.merge_range("A10:J12","In the middle illustration, $110k net savings yields $5,500 gross share, fully absorbed by the $18,000 license credit: GP receives $36,000 annual license/support, not an extra $5,500. In the large illustration, additional share is $34,500, bringing annual recurring plus outcome revenue to $70,500. Pilot fees are separate, one-time, and tied to distinct accepted deliverables.",wrap)
case.merge_range("A14:J16","Using the middle assumptions, eligible annual cost must exceed about $506,667 to cover $40,000 customer incremental cost plus $36,000 license at 20% reduction and 75% realization. Including the $22,500 pilot raises the illustrative threshold to $656,667. A bigger data center is not enough; the compressible, bill-reducing workload must be large enough.",wrap)

ready=sheet("Readiness and Gates");ready.merge_range("A1:F1","Ready to scope; NOT established ready for customer production",title)
ready.write_row(3,0,["Area","Observed today","What must close"],head)
gate_rows=[
("Codec / exact restoration","21 SDK tests passed: Full codec precision and roundtrip evidence, workspace fixtures.","Customer workload exact restoration, entropy classes, recovery and alternative-codec comparison. No savings ratio inferred."),
("Codebook authority / economics telemetry","24 tests across four API suites passed using disposable PostgreSQL. Initial direct invocation correctly refused absent disposable runner.","Exact live artifact, approved workload, independent attestation and promotion/revocation readback on target. Current shared authority code exists; old absent-transaction note is superseded."),
("Native PCM / VeriGate path","Latest native-admission guide: built candidate with synthetic-fixture tests; separate receiver process exists. Admitted job input is bounded to 1–4,096 bytes.","Real authorized installed-agent path, independent receiver custody, signing-key pins, lost-ack replay, restart/reboot, expiry and revocation on customer topology. Data-center-scale streaming is not established by this bounded profile."),
("Mac and media","No customer Mac, release media, source fingerprint or current signed acceptance inspected.","Qualified exact release, install/run/restore, compatible OS/architecture, signed media, fail-safe bypass. Purchasing hardware is not acceptance."),
("Live codebook","Controlled artifact lifecycle and codebook implementation exist.","No unapproved online self-training or silent decoder drift. Stage a new book, validate held-out corpus, independently approve, bind encode/decode to digest; retain old books for restoration."),
("PQC / crypto","Inspected codebook/native admission paths use Ed25519; this is not post-quantum signing.","Inventory cryptographic boundaries; qualify standardized PQC/hybrid algorithms, protocols and libraries as applicable; validated module requirements separate. Codewords are not encryption."),
("CMMC / government procurement","No organizational certification evidence inspected. No government contract award assumed.","Define GP assessment boundary, target level and evidence ownership; assess requirements and supplier responsibilities. DOE and utilities need contract-specific mapping, not blanket CMMC equivalence."),
("Layer 1–7","A product vision, not a witnessed complete deployment from these tests.","Measure physical/firmware inventory, link controls, network segmentation, transport trust, sessions, encoding/encryption and application authority separately. No OSI-wide compliance claim."),
]
for i,(n,obs,gap) in enumerate(gate_rows,4):
 ready.write(i,0,n,wrap);ready.merge_range(i,1,i,4,obs,wrap);ready.merge_range(i,5,i,10,gap,wrap);ready.set_row(i,90)
ready.merge_range("A15:K17","Customer invitation today: a paid, gated feasibility engagement with no guaranteed savings. First technical step is an approved offline non-sensitive sample and exact release check, not insertion into production traffic. Actual customer execution needs scope, authority, backups, containment, stop conditions and acceptance. No new live testing was performed for this forecast.",wrap)

sc=sheet("Timing Scenarios");sc.merge_range("A1:H1","Acceptance delays change revenue and cash",title)
sc.write_row(3,0,["Scenario","Total revenue","Pre-tax profit","Ending cash","DC cash in horizon","Ending receivables","Meaning"],head)
normal=rows
# Slower case: phases accepted M6/M9/M11; license starts M12, collected outside horizon.
# Incremental execution cost budget unchanged; same sacrificed project slots, leaving some slack.
delaypilot=[0]*5+[5000]+[0]*2+[10000]+[0]+[7500,0]
delaylicense=[0]*11+[3000]
scenarios=[]
for name,pp,ll,meaning in [
("Base phased case",pilot,license,"Phase 1 accepted Apr; lab Jun; shadow Aug; license Aug 22. Customer buys its own Mac."),
("Slower phase 1 + downstream",delaypilot,delaylicense,"Phase 1 accepted May; lab Aug; shadow Oct; license Oct 22. Last license collected after horizon."),
]:
 rev=profit=cashnet=dccash=ar=0
 for i,r in enumerate(rows):
  dr=pp[i]+ll[i]-pilot[i]-license[i]
  dc=((pp[i-1]+ll[i-1]) if i else 0)-r["dc_cash"]
  rev+=r["revenue"]+dr;profit+=r["profit"]+dr;cashnet+=r["netcash"]+dc;dccash+=r["dc_cash"]+dc;ar+=r["revenue"]+dr-r["cash"]-dc
 scenarios.append([name,rev,profit,cashnet,dccash,ar,meaning])
scenarios.append(["Phase 1 only / stop",metrics["revenue"]-26500,metrics["profit"]-26500,metrics["ending_cash"]-23500,5000,3250,"Conservative stress: keep all reserved costs and lost consulting; only $5k phase 1 accepted/collected. No license or further fees."])
for i,row in enumerate(scenarios,4):
 sc.write_row(i,0,row,wrap)
 for c,v in enumerate(row[1:6],1):sc.write(i,c,v,num)
 sc.set_row(i,80)
sc.set_column(6,6,63)
sc.merge_range("A10:H12","Fixed timing-sensitivity snapshots, not linked to later input edits. No government-award revenue is added. Backfill requires real bookings. Slower-case labor must be rebooked against the actual calendar: additional displacement or later acceptance may be needed, reducing revenue further. Only the base calendar has an explicit <=160-hour capacity calculation.",wrap)
summary=sheet("Summary");summary.merge_range("A1:F1","One data-center opportunity | realistic first-year increment",title)
summary.write_row(3,0,["Metric","USD","Interpretation"],head)
summary_items=[
("Combined earned revenue",metrics["revenue"],"='P&L and Cash'!N12"),
("Combined pre-tax profit",metrics["profit"],"='P&L and Cash'!N22"),
("Data-center gross fees earned",31500,"=SUM('P&L and Cash'!N9:N10)"),
("Displaced existing revenue",23000,"=SUM('P&L and Cash'!N7:N8)"),
("Net revenue added",8500,"=B7-B8"),
("Incremental cost budget",metrics["incremental_cost"],"=SUM('P&L and Cash'!N16:N19)"),
("Net profit added",8500-metrics["incremental_cost"],"=B9-B10"),
("Cash collected, all customers",metrics["cash"],"='P&L and Cash'!N25"),
("Ending cash before funding",metrics["ending_cash"],"='P&L and Cash'!N29"),
("Minimum funding need",metrics["min_funding"],"=MAX(0,-MIN('P&L and Cash'!B29:M29))"),
("End-of-horizon receivables",metrics["ar"],"='P&L and Cash'!N30"),
("Exit data-center monthly fee",3000,"=Inputs!B6"),
]
for i,(n,v,f) in enumerate(summary_items,4):summary.write(i,0,n,wrap);summary.write_formula(i,1,f,tot,v);summary.set_row(i,28)
summary.merge_range("C5:I16","The lead is a prospect, not a signed order. Base assumes a $22,500 phased engagement and only three earned months of $3,000 limited-workload software/support. No savings share is booked. Existing small-customer uptake remains the previous optimistic assumption. GP keeps the prior lab purchase budget; customer equipment is not GP income or a new GP expense.",wrap)
summary.merge_range("A19:I22","Decision: ready to define scope and commercial terms now; not demonstrated ready for customer production installation after today's source tests. A narrow paid pilot may become executable only after exact-media, native target, identity, receiver and safety checks close. Phase 1 can stop with a useful feasibility/no-go report; never promise a successful compression result as its deliverable.",wrap)

sources=sheet("Sources");sources.merge_range("A1:H1","Evidence and pricing provenance",title)
source_rows=[
("Current codec/roundtrip checks","lib/nucleus-sdk/src/fastCodec.precision.test.ts; roundtripEvidence.test.ts","21 passed, 22 Nov 2026; fixtures only."),
("Current codebook/database checks","artifacts/api-server/src/services/pcm4CodebookRegistry.test.ts; pcm4CodebookAcceptance.test.ts; pcm4CodebookAuthority.integration.test.ts; nucleusBandwidthMeasurements.test.ts","24 passed across four suites via disposable PostgreSQL. No live production credentials or data."),
("Native candidate qualification","docs/nucleus-verigate-native-admission.md","Source document reports synthetic qualification and explicitly lists remaining installed/remote/target gates."),
("CMMC official assessment guide","https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2.pdf","Organization/system scope and assessment evidence, not a software certification."),
("DOE C2M2","https://www.energy.gov/ceser/cybersecurity-capability-maturity-model-c2m2","Energy-sector capability maturity context; verify contractual and NERC CIP applicability separately."),
("NIST post-quantum standards","https://www.nist.gov/news-events/news/2024/08/announcing-approval-three-federal-information-processing-standards-fips","FIPS 203/204/205 algorithm standards do not establish this product's implementation or module validation."),
("Prior hardware/software model","GP_Local_Software_Recurring_Revenue_Forecast.xlsx","Prior P&L retained as embedded snapshots; current-file formulas do not link externally."),
("Commercial fees and savings cases","Proposed planning assumptions","No independent verification of customer spend, compression, energy benefit, savings acceptance or signed scope."),
]
sources.write_row(3,0,["Source","Location","Scope"],head)
for i,(name,url,note) in enumerate(source_rows,4):sources.write(i,0,name,wrap);sources.merge_range(i,1,i,5,url,wrap);sources.merge_range(i,6,i,10,note,wrap);sources.set_row(i,80)
wb.close()
assert abs(metrics["revenue"]-metrics["cash"]-metrics["ar"])<.01
assert abs(metrics["profit"]-prior["metrics"]["profit"]-(8500-metrics["incremental_cost"]))<.01
(OUT/"datacenter-forecast-check.json").write_text(json.dumps({"metrics":metrics,"periods":rows,"scenarios":scenarios},indent=2))

doc=fitz.open()
def page(t,sub):
 q=doc.new_page(width=842,height=595);q.draw_rect(fitz.Rect(0,0,842,70),fill=(.07,.2,.29),color=None)
 q.insert_text((30,32),t,fontsize=19,color=(1,1,1));q.insert_text((30,54),sub,fontsize=10,color=(.83,.94,.95))
 q.insert_text((30,579),"Guardian Posse | Confidential - under NDA | Planning assumptions, not proven customer savings | 22 Nov 2026",fontsize=8)
 return q
def text(q,box,t,size=11):
 assert q.insert_textbox(fitz.Rect(*box),t,fontsize=size,color=(.1,.16,.2))>=0,t[:70]
def table(q,heads,data,widths,y=90,rh=32,size=10):
 for j,row in enumerate([heads]+data):
  x=30
  for v,w in zip(row,widths):
   top=y+j*rh;q.draw_rect(fitz.Rect(x,top,x+w,top+rh),fill=(.87,.94,.95) if j==0 else (.98,.98,.98),color=(.86,.88,.9))
   text(q,(x+5,top+5,x+w-4,top+rh-2),str(v),size);x+=w
q=page("A data-center pilot: worthwhile, but gated","Ready to scope now. Not yet proven ready for customer production.")
text(q,(30,90,810,170),"There is real codec and governance source to build on. Today's isolated checks passed 21 SDK tests and 24 database-backed tests. They do not demonstrate customer compression savings, a qualified Mac installation or independent live VeriGate custody on both ends. The current native-admission guide explicitly retains those qualification gaps.",13)
text(q,(30,190,408,405),"WHAT TO OFFER FIRST\n\nA $5,000 feasibility/baseline phase, followed only if justified by a $10,000 controlled benchmark and a $7,500 bounded shadow pilot. Customer buys its own Mac; no equipment resale margin is assumed.\n\nAfter acceptance: proposed $3,000/month for one specified workload and encoder/decoder pair, including bounded 8-hour monthly support/measurement. Not an unlimited data-center license.",11)
text(q,(435,190,810,405),"WHAT NOT TO PROMISE\n\nNo guaranteed compression ratio, reduced power bill, end-to-end PQC or Layer 1-7 certification. Inspected codebook/native paths use Ed25519, which is not post-quantum signing.\n\nCMMC assesses an organization's defined environment, not software by itself. Training agents against regulations is not certification evidence. No DOE, defense or utility contract award is booked in this forecast.",11)
text(q,(30,430,810,550),"Pilot go/no-go: exact release and compatible target; approved non-sensitive sample; pinned keys; exact recovery; retained receiver readback; stale/revoked book denial; replay/restart tests; rollback; and cost baselines. The documented admitted native job is bounded to 4,096 bytes: this is not data-center-scale streaming qualification. Keep books versioned and approved, not self-changing without decoder coordination.",11)
q=page("What 5% of savings can really mean","Annual steady-state illustrations; NOT achieved results and NOT the first forecast year")
table(q,["Example","Low / no-go","Middle case","Large workload"],[
["Affected annual customer cost","$250,000","$1,000,000","$5,000,000"],
["Net byte reduction assumption","10%","20%","30%"],
["Bill-reduction realization","50%","75%","80%"],
["Extra annual customer cost","$20,000","$40,000","$150,000"],
["Net savings before GP fees","($7,500)","$110,000","$1,050,000"],
["5% gross share","$0","$5,500","$52,500"],
["Share after $18k license credit","$0","$0","$34,500"],
["GP annual license + extra share","$36,000","$36,000","$70,500"],
],[315,155,155,155],rh=33)
text(q,(30,405,810,552),"Recommend 5% of independently accepted net realized savings, less a credit equal to 50% of the same-period fixed license; proposed $100,000 annual outcome-fee cap. Do not pursue the low case on savings grounds. In the middle case, the customer keeps $74,000 annually after recurring GP fees, or $51,500 after the one-time pilot fee. Net savings deduct customer hardware amortization, extra CPU/power and operations before the GP fee waterfall. Cash purchase timing is separate.",11)
q=page("Acceptance dates control revenue and cash","Deliberately slower phase 1; invoices collected after delivery, not assumed immediately")
table(q,["Phase","Work / target acceptance","Earned fee","Cash target"],[
["1: baseline / feasibility","Feb 22-Apr 16, 2027; 32 hours","$5,000","May 2027"],
["2: controlled lab","Apr 22-Jun 18; 64 hours","$10,000","July 2027"],
["3: bounded shadow pilot","Jun 22-Aug 13; 40 hours","$7,500","September 2027"],
["Limited license/support","Aug 22-Nov 21; 8 hours/period","$9,000","$6k inside horizon"],
["Savings share","Only after independent measured acceptance","$0 budgeted","Not assumed"],
],[200,320,120,140],rh=49)
text(q,(30,420,810,548),"Phase fees assume distinct deliverables and customer acceptance; agree the accounting with the contract. No-go conclusions can satisfy an honestly scoped feasibility phase, but a failed benchmark must not be billed as a successful result. If phase 1 or acceptance slips, the workbook moves cash later. The final $3,000 enterprise license invoice sits outside this horizon. Customer hardware is paid directly by the customer; GP's previous lab budget is unchanged.",11)
q=page("Updated P&L: the pilot uses real capacity","Keeps the local software business; displaces work that cannot fit on one person's calendar")
table(q,["Measure","Updated forecast"],[
["Total earned revenue",f"${metrics['revenue']:,.0f}"],
["Total costs, including depreciation",f"${metrics['cost']:,.0f}"],
["Pre-tax profit",f"${metrics['profit']:,.0f}"],
["Data-center fees earned in horizon","$31,500"],
["Less displaced consulting/advisory","($23,000)"],
["Incremental pilot costs",f"${metrics['incremental_cost']:,.0f}"],
["Net profit added this year",f"${8500-metrics['incremental_cost']:,.0f}"],
["Ending cash before funding",f"${metrics['ending_cash']:,.0f}"],
["Minimum modeled funding",f"${metrics['min_funding']:,.0f}"],
],[535,245],rh=32)
text(q,(30,430,810,552),"This is not $31,500 of free incremental profit. Two smaller projects ($12,500) and seven months of one advisory retainer ($10,500) are removed to keep capacity at or below 160 hours. Twelve smaller software customers still subscribe in the inherited optimistic scenario; two are software-only rather than consulting engagements. Hardware remains capitalized. No outcome fee is included until actual accepted savings exist.",11)
q=page("Measure the bill, not just the codewords","What needs to be agreed before the first customer test")
text(q,(30,90,408,365),"MEASUREMENT CONTRACT\n\n1. Define the exact workload and current production compression/dedup baseline.\n2. Use representative held-out samples, including already compressed/encrypted data.\n3. Count codebook delivery, corrections, receipts, framing, encryption and retries.\n4. Verify bit-exact decode independently and reconcile retained receipts at both ends.\n5. Measure throughput, p50/p95/p99 latency, CPU, memory, energy, restart and failures.\n6. Translate only demonstrably lower invoices into realized savings. Record negative savings too.\n7. Customer finance approves the baseline, attribution and settlement.",11)
text(q,(435,90,810,365),"SECTOR AND RELEASE GATES\n\nCMMC: choose GP's assessed boundary and target level; maintain real operating evidence. Do not describe the product as CMMC-certified software.\n\nPQC: distinguish algorithm standards from deployed protocol and validated crypto modules. No codebook secrecy substitutes for encryption.\n\nEnergy/DOE/utilities: map the actual contract and operating environment. DOE C2M2 and applicable NERC CIP duties are not replaced by CMMC.\n\nLayer 1-7: separately qualify hardware, link/network controls, transport/session identity, codecs/crypto and application authority.",11)
text(q,(30,390,810,460),"Mac Ultra recommendation: let the customer approve hardware after workload sizing. Reuse the prior 256GB and 512GB budget alternatives, not a promise that 512GB improves compression or cryptographic assurance. One Mac with two processes is useful for a bench test but is not independently operated custody on two network endpoints.",11)
urls=["https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2.pdf","https://www.energy.gov/ceser/cybersecurity-capability-maturity-model-c2m2","https://www.nist.gov/news-events/news/2024/08/announcing-approval-three-federal-information-processing-standards-fips"]
for i,u in enumerate(urls):
 y=475+i*25;text(q,(30,y,810,y+24),u,8);q.insert_link({"kind":fitz.LINK_URI,"from":fitz.Rect(30,y,810,y+24),"uri":u})
doc.save(OUT/"GP_Data_Center_Pilot_Readiness_and_Forecast.pdf")
doc[3].get_pixmap(matrix=fitz.Matrix(1.4,1.4)).save(OUT/"pnl-preview.png")
print(json.dumps(metrics,indent=2))
