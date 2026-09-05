import xlsxwriter
from pathlib import Path

OUT = Path("research/Guardian_Posse_Sovereign_Software_Market_Analysis_2026.xlsx")
OUT.parent.mkdir(parents=True, exist_ok=True)

competitors = [
("Coralogix","AI Observability / Olly","AI observability","Delivered + roadmap","Quote-based",None,"$200M Series F","2026-06-03","Enterprise engineering; regulated industry","Full-fidelity telemetry, AI investigation, agent tooling","AI Governance; Audit & SIEM Export","Adjacent","Funding expands an existing platform and accelerates further agentic capabilities; it is not a $200M product price.","High","https://coralogix.com/coralogix-raises-200m-to-scale-the-observability-backbone-for-the-age-of-ai"),
("Secureframe","Comply / Comply AI","GRC and compliance automation","Delivered","Starts at $7,000/year",7000,None,"2025-04-24","Security and compliance teams; defense suppliers","Automated evidence, controls, policies, AI security assessments","AI Governance; Evidence Tracking","Direct/Adjacent","Public entry price is useful as a lower-end SaaS anchor; sovereign/offline equivalence was not established.","High","https://secureframe.com/pricing"),
("Vanta","Vanta AI Agent / Trust Center","GRC and trust management","Delivered","Quote-based",None,None,"Current","Security, GRC, trust and sales teams","Evidence checks, policies, mappings, remediation workflows","AI Governance; Evidence Tracking","Direct","Broad SaaS trust platform; no public numeric list price located.","High","https://www.vanta.com/pricing"),
("Drata","Drata AI / Agent Governance","GRC and AI-agent governance","Delivered; Agent Governance limited availability","Quote-based",None,None,"Current","Security, GRC and third-party-risk teams","AI questionnaires, agent discovery, policy enforcement and proof","AI Governance; Evidence Tracking","Direct","Limited-availability status should not be treated as broad production availability.","High","https://drata.com/pricing"),
("Arize AI","Arize AX / Phoenix","AI observability","Delivered","Phoenix open source; paid tiers quote-based",0,None,"Current","ML and AI application teams","Tracing, evaluations, prompt iteration, trace replay","AI Governance","Adjacent","Local-first open-source Phoenix is an important deployment comparator.","High","https://www.arize.com/pricing"),
("Credo AI","AI Governance Platform","AI governance","Delivered","Quote-based",None,"$21M capital (outside period)","2025 recognition","Enterprise AI governance and risk leaders","AI policy, risk and governance workflows","AI Governance","Direct","Funding figure is outside the two-year analysis period and retained only as context.","Medium","https://www.credo.ai/"),
("Holistic AI","Enterprise AI Governance Platform","AI governance","Delivered","Quote-based",None,None,"2025-05","Enterprise GRC and responsible-AI teams","Risk assessments, oversight, agentic-system governance","AI Governance","Direct","Vendor claims are not independent certification evidence.","Medium","https://www.holisticai.com/"),
("Fiddler AI","AI Observability","AI observability","Delivered","Quote-based",None,None,"Current","Enterprise ML and GenAI teams","Model drift, quality, explainability and LLM safety","AI Governance","Adjacent","No reliable public list price found.","Medium","https://www.fiddler.ai/"),
("BigID","Data & AI Governance","Data security and AI governance","Delivered","Quote-based",None,None,"Current","CISOs, privacy, data and AI-risk teams","Discovery, classification, lineage and policy controls","AI Governance; Evidence Collection","Adjacent","Stronger data-governance overlap than runtime-governance equivalence.","High","https://bigid.com/solutions/data-ai"),
("PreVeil","PreVeil Pass","CMMC/CUI secure workspace","Delivered","Starts $450/month for 3 users",5400,None,"Current","Small and midsize defense contractors","Encrypted email/files, CMMC workspace and support","Secure Communication; Evidence Tracking","Direct/Adjacent","Public package is a useful SMB floor; it is not evidence of full sovereign governance parity.","High","https://www.preveil.com/preveil-pass/"),
("Dragos","Dragos Platform","OT/ICS security","Delivered","Quote-based",None,None,"2026 indexed","Industrial and critical-infrastructure operators","OT inventory, monitoring, vulnerability and threat response","MINT Industrial; Pentesting","Direct/Adjacent","Do not use pre-period 2021 funding as current-period evidence.","Medium","https://www.dragos.com/industries/public-sector-cybersecurity"),
("Claroty","Claroty Platform / xDome","OT/CPS security","Delivered","Quote-based",None,"$150M Series F","2026-01-22","Industrial, commercial and critical infrastructure","Asset inventory, exposure, network protection, access and detection","MINT Industrial; Pentesting","Direct","Funding supports company/platform expansion, not a software license price.","High","https://claroty.com/press-releases/claroty-secures-150-million-in-series-f-funding-to-lead-charge-on-securing-the-worlds-mission-critical-infrastructure"),
("Nozomi Networks","Nozomi Platform / Guardian Air","OT/IoT/CPS security","Delivered; acquired","Quote-based",None,"Acquired by Mitsubishi Electric; amount not disclosed","2025-09","Critical infrastructure and industrial operators","OT/IoT visibility, resilience and wireless monitoring","MINT Industrial","Direct","Acquisition consideration was not publicly established in the cited sources.","High","https://www.nozominetworks.com/press-release/mitsubishi-electric-to-acquire-nozomi-networks"),
("Armis","Armis Centrix","Cyber exposure management","Delivered","Quote-based",None,"$435M pre-IPO at $6.1B valuation","2025-11-05","Enterprise and critical infrastructure","Continuous asset visibility and exposure management","MINT Industrial; Pentesting","Adjacent","Valuation is not product price.","High","https://www.armis.com/newsroom/press/cybersecurity-leader-armis-closes-435-million-round-at-6-1-billion-valuation"),
("Cobalt","Offensive Security Platform","Pentesting as a service","Delivered","Autonomous pentest offer $3,500/test",3500,None,"2026 offer","Security and development teams","Human-plus-AI offensive testing and remediation guidance","Pentesting Package","Direct","Promotional test price is not equivalent to an annual platform or field appliance.","High","https://www.cobalt.io/platform/pricing"),
("HackerOne","Agentic PTaaS","Pentesting / exposure management","Announced/launched","Quote-based",None,None,"2025-10-15","Enterprise security teams","AI agents paired with expert-verified testing","Pentesting Package","Direct","Announcement does not prove universal availability.","High","https://www.hackerone.com/press-release/hackerone-launches-advanced-team-ai-agents-continuous-threat-exposure-management"),
("Bugcrowd","Pen Testing as a Service","Pentesting as a service","Delivered","Quote-based",None,None,"Current","Enterprise security teams","Managed crowdsourced testing and workflow","Pentesting Package","Direct","No public numeric price found.","Medium","https://www.bugcrowd.com/products/pen-testing-as-a-service/"),
("Microsoft","Microsoft Sentinel","Cloud SIEM","Delivered; 50GB tier preview","$4.30/GB PAYG; $161.25/day 50GB promo",1569.5,None,"2025-10-01","Cloud SOC and Microsoft security customers","Cloud SIEM, data lake, analytics and AI-assisted defense","Audit & SIEM Export","Direct/Adjacent","Monthly value shown is only 365-day equivalent of $4.30/GB for one GB/day; actual usage varies.","High","https://azure.microsoft.com/en-us/pricing/details/azure-sentinel/"),
("Cisco Splunk","Splunk Enterprise Security","SIEM/SecOps","Delivered","Quote-based by workload or ingest",None,None,"Current","Enterprise SOCs","SIEM, SOAR, UEBA, threat intelligence and detection","Audit & SIEM Export","Direct/Adjacent","GP export capability should not be represented as a full Splunk replacement.","High","https://www.splunk.com/en_us/products/pricing/cyber-security.html"),
("Palantir","Gotham / Foundry / AIP","Federal data and decision operations","Delivered","Quote/contract-based",None,"$12.3B aggregate IDIQ exposure (not price)","2025 FY","US government and defense","Operational data integration, analytics and AI workflows","AI Governance; Project Controls; Geospatial","Adjacent","IDIQ ceiling exposure is neither revenue nor a product license price.","High","https://investors.palantir.com/files/2025%20FY%20PLTR%2010-K.pdf"),
("Govini","Ark.ai","Defense supply-chain intelligence","Delivered via contract vehicle","Contract-based",None,"$919M ten-year BPA ceiling","2025-04-07","DoD acquisition and sustainment","Supply-chain risk and acquisition intelligence","Project Controls; Geospatial","Adjacent","BPA ceiling does not prove full spend or delivery.","High","https://www.govini.com/news/govini-awarded-919-million-usg-wide-supply-chain-risk-illumination-contract-vehicle-sponsored-by-the-office-of-the-undersecretary-of-defense-for-acquisition-and-sustainment"),
("Oracle","Primavera Cloud","Project controls / PPM","Delivered","Quote-based",None,None,"Current","Capital-project owners, EPCs and programs","Scheduling, cost, risk and portfolio controls","Project Controls Package","Direct","No public federal rate substantiated.","Medium","https://www.oracle.com/construction-engineering/primavera-cloud/"),
("Deltek","Costpoint / GovCon suite","GovCon ERP and controls","Delivered","Quote-based",None,None,"Current","Federal contractors","ERP, EVM, cost visibility and compliance workflows","Project Controls; Evidence Tracking","Adjacent","Market evidence supports strong GovCon penetration, not feature equivalence.","High","https://www.deltek.com/industries/government-contracting"),
("Esri","ArcGIS Online","Geospatial SaaS","Delivered","Published by user type/credits/region",None,None,"Current","Government GIS and enterprise teams","Mapping, analysis, data management and collaboration","Geospatial Package","Direct/Adjacent","GP's evidenced scope is governed metadata exchange, not full GIS replacement.","High","https://www.esri.com/en-us/arcgis/products/arcgis-online/buy"),
("Relativity","RelativityOne Government","E-discovery and evidence management","Delivered","Quote-based",None,None,"Current","Government legal and investigation teams","Review, investigation and e-discovery workflows","Evidence Tracking; Verified Legal","Adjacent","Cloud evidence platform; sovereign/offline equivalence not established.","Medium","https://www.relativity.com/solutions/government/"),
("Everlaw","Everlaw for Government","E-discovery and legal collaboration","Delivered","Quote-based",None,None,"Current","Public-sector legal and investigations","Discovery, review and litigation collaboration","Evidence Tracking; Verified Legal","Adjacent","Offline/sovereign deployment not established.","Medium","https://www.everlaw.com/government/"),
("Harvey","Harvey Legal AI","Legal AI","Delivered","Quote-based",None,"$300M Series D and $300M Series E in 2025","2025","Law firms and in-house legal teams","Legal research, drafting and analysis","Verified Legal Package","Adjacent","Financing scales an existing legal-AI platform; it is not product price.","High","https://www.harvey.ai/blog/harvey-raises-300-million-series-e"),
("Torq","HyperSOC","AI security operations","Delivered","Quote-based",None,"$70M Series C","2024-09-24","Enterprise SOC teams","AI-assisted triage, investigation, remediation and cases","Audit & SIEM Export","Adjacent","Funding expands an existing product.","High","https://torq.io/news/torqseriesc"),
("Tines","Workflow Automation","Security/IT automation","Delivered","Quote-based",None,"$125M Series C","2025-02-11","Security, IT and operations","No-code mission-critical workflow automation","Audit & SIEM Export","Adjacent","Funding accelerates an existing product.","High","https://www.tines.com/blog/series-c-fundraise"),
("Cyera","Data Security Platform / Omni DLP","Data security and AI governance","Delivered","Quote-based",None,"$540M Series E","2025-06-11","Enterprise CISOs and secure-AI adopters","Discovery, classification and protection of sensitive data","AI Governance; Evidence Collection","Adjacent","Funding supports existing platform expansion and acquisitions.","High","https://www.cyera.com/press-releases/ai-native-security-leader-cyera-doubles-customer-base-in-six-months-reaching-6-billion-valuation"),
("Google / Wiz","Wiz CNAPP","Cloud security","Acquisition announced in cited source","Quote-based",None,"$32B acquisition agreement","2025-03-18","Cloud enterprises and government","Cloud/code risk discovery and prevention","Pentesting; MINT Industrial","Adjacent","Cited event was an agreement subject to closing, not product price.","High","https://blog.google/company-news/inside-google/company-announcements/google-agreement-acquire-wiz"),
("Glean","Enterprise AI Agents / Search","Enterprise AI","Delivered","Quote-based",None,"$150M Series F","2025-06-10","Enterprise knowledge workers","Connected enterprise knowledge and AI agents","LSOA Desktop; AI Governance","Adjacent","Funding accelerates existing product and global scale.","High","https://www.glean.com/press/glean-raises-150m-series-f-at-7-2b-valuation-to-accelerate-enterprise-ai-agent-innovation-globally"),
("Hightouch","AI Decisioning","Agentic marketing/data activation","New product investment","Quote-based",None,"$80M Series C","2025-02-18","Marketing teams and brands","Agentic decisions using customer data","AI Governance","Distant","Useful promise-to-build comparator; different target market.","High","https://hightouch.com/blog/hightouch-funding-series-c"),
]

packages = [
("LSOA Desktop Package","Local sovereign assistant and evidence workflow","Local Ollama; optional governed Hub","Knowledge workers in regulated/air-gapped environments","$24,000","$60,000","$120,000","25 / 100 / 250 seats","Annual; deployment + support separate",24000,60000,120000,"Sell by governed endpoint/site, not tokens. Strong local/offline differentiation; first releases require signing/notarization evidence.","Medium"),
("Calculator Runtime","Offline calculator/tool library","Offline and explicitly connected modes","DOE field engineering; project controls; estimators","$250,000","$750,000","$2,000,000","1 phase / multi-phase program / enterprise portfolio","Annual license; optional audited outcome fee separate",250000,750000,2000000,"Value-price against governed high-consequence decisions, not consumer calculators. These asks assume paid validation; the cited $20M case remains unverified until customer/outcome documentation is available.","Medium"),
("AI Governance / Gov^rnd","Evidence-bound AI governance bundle","Online or sovereign/offline package","CIO, CISO, AI governance, federal program offices","$150,000","$350,000","$750,000","1 / 5 / enterprise sites","Annual white-label; onboarding 20–35%",150000,350000,750000,"Bundle value is broader than observability alone: governance receipts, verification, compression/codebooks and calculators. Avoid unsupported '11 layers' claims until catalog is contractually defined.","Medium"),
("Evidence Tracking","Hash-linked evidence and receipt workflows","Server plus portable offline verification","CMMC, nuclear, DOE, legal and audit teams","$85,000","$225,000","$500,000","1 / 5 / enterprise repositories","Annual + storage/support",85000,225000,500000,"Price as evidence custody/workflow, not collection. Retention SLA and authoritative custody controls must be specified per contract.","Medium"),
("Project Controls Package","Forward planning and variance/control surface","Web/server; sovereign package option","DOE contractors, EPCs, capital programs, PMOs","$350,000","$1,250,000","$3,500,000","1 project / major program / enterprise portfolio","Annual portfolio license; services and outcome fee separate",350000,1250000,3500000,"Broader decision exposure supports pricing above a point calculator and above visible license-only competitor floors. Require paid pilot evidence; do not claim ERP parity or unproven savings/forecast accuracy.","Medium"),
("Evidence Collection — SpiderClaw","Approved field collectors with provenance and receipts","Linux x86_64/aarch64; staged/online/offline boundaries","Field compliance, nuclear, OT and air-gapped teams","$45,000","$125,000","$300,000","1 / 10 / 50 nodes","Annual node fleet + deployment",45000,125000,300000,"Keep separate from tracking/custody. READY requires live target evidence; collectors must be approved and bounded.","High"),
("MINT Home Networking Alliance","Local home-network telemetry/agent package","Pi/local boundary","Executive home offices, small regulated teams, alliance members","$6,000","$18,000","$50,000","1 / 10 / 50 sites","Annual managed appliance/site",6000,18000,50000,"Treat as emerging offer until supported topology and security specification are explicit.","Low"),
("MINT Industrial Network Gateway","Industrial network telemetry/gateway direction","Privileged OT gateway; target evidence required","Utilities, water, nuclear and industrial operators","$75,000","$225,000","$650,000","1 / 5 / 20 facilities","Annual facility license",75000,225000,650000,"High willingness-to-pay but do not claim protocol coverage, isolation or certification without field evidence.","Low"),
("Geospatial Package","Governed metadata and receipt exchange","Node client/API; metadata-only boundary","Infrastructure, GIS, utilities, federal programs","$40,000","$120,000","$300,000","1 / 10 / enterprise projects","Annual project/site license",40000,120000,300000,"Position as governance overlay, not ArcGIS replacement. Raw geometry/imagery stays outside evidenced boundary.","Medium"),
("GP-RTOS + PCM/RTOS Premium Proof","Governed native harness, codec and receipt proof","Linux/POSIX and Pi proof; not target certification","Embedded/edge OEMs and assurance teams","$125,000","$350,000","$900,000","1 product / 5 products / OEM","Annual SDK/OEM; integration NRE separate",125000,350000,900000,"Premium technical licensing requires strict simulator-versus-target qualification language.","Medium"),
("GP-RTOS POSIX Proof Runtime","Reproducible host-side runtime proof","Linux x86_64/aarch64 and Pi","Reviewers, integrators and evaluation teams","$15,000","$45,000","$110,000","1 / 10 / unlimited evaluation hosts","Annual evaluation/runtime",15000,45000,110000,"Use as paid evaluation wedge; no hardware timing, safety or certification claim.","High"),
("Secure Communication Package","Signed, replay-resistant governance messaging","Deployment-specific API/client","Partners exchanging governed metadata/events","$50,000","$150,000","$400,000","1 / 10 / enterprise connections","Annual by connection/domain",50000,150000,400000,"Current evidence supports authenticated metadata transport, not broad E2E secure-messaging claims.","Medium"),
("Pentesting Package","Packaged authorized field testing toolkit","SpiderClaw/Pi deployment assets","Authorized assessors and critical-infrastructure teams","$35,000","$100,000","$275,000","5 / 25 / 100 assessments","Annual platform + per-engagement services",35000,100000,275000,"Separate software license from professional testing fees; define authorization and test coverage contractually.","Low"),
("Verified Legal Package","Independent verification, Merkle bundles and offline verifiers","Web plus browser/Node offline verification","Legal, regulatory, audit and investigation teams","$75,000","$200,000","$500,000","1 / 10 / enterprise matters","Annual + matter-volume tier",75000,200000,500000,"Differentiate verification from generic legal drafting. Do not claim the audit pack proves complete history.","High"),
("Audit & SIEM Export","Portable audit/evidence export with offline verification","Server/API export; SIEM connector coverage unverified","Auditors, SOCs and compliance teams","$30,000","$90,000","$225,000","1 / 10 / enterprise destinations","Annual export destination",30000,90000,225000,"Sell as verifiable export/bridge, not a full SIEM replacement until vendor connectors are proven.","Medium"),
("Quadradisic Governor","Authenticated governance decisions with full-chain readiness verification","Standalone Linux x86_64/aarch64 loopback runtime","Advanced AI assurance and regulated decision systems","$150,000","$400,000","$1,000,000","1 deployment / 5 deployments / enterprise","Annual deployment license; integration separate",150000,400000,1000000,"Production package boundary is now evidenced. Self-test votes are non-authorizing; READY still requires authenticated access, database reachability, current audit key and a valid complete governance chain.","Medium"),
]

funding = [r for r in competitors if r[6]]

public_price_evidence = [
("Oracle","Primavera P6 Professional","2023 reseller retail","$3,520 license + $774 first-year support","Per named user","License + maintenance","Tier 3","Not a paid transaction or current universal Oracle price","https://www.taradigm.com/how-much-does-primavera-p6-cost"),
("Oracle","Primavera P6 Professional","2025 reseller index","$3,880 perpetual + 22% maintenance","Per named user","License + maintenance","Tier 3","Conflicts with other reseller figures; channel indication only","https://prmyazilim.com/en/primavera-p6-pricing"),
("Oracle","Primavera Unifier Project Controls","2016 Texas DIR price list","$3,950 license + $890 support","Per application user; 25-user minimum","License + support","Tier 3","Historical vendor schedule; arithmetic first-year 25-user floor is $121,000","https://www.oracle.com/us/corporate/pricing/primavera-pricelist-tx-3673322.pdf"),
("Oracle","Primavera P6 EPPM Cloud","2016 Texas DIR price list","$120","Hosted named user; 25-user minimum","Subscription list price","Tier 3","Historical list structure; stated term must be confirmed before annualizing","https://www.oracle.com/us/corporate/pricing/primavera-pricelist-tx-3673322.pdf"),
("Infrastructure Ontario","Primavera P6 EPPM RFQ","2025 procurement notice","25 licenses; price not public","Solicitation quantity","Procurement demand","Tier 1","Not an award, obligation or paid price","https://www.merx.com/infrastructureontario/solicitations/Request-for-Quote-for-Oracle-Primavera-P6-EPPM-Software-Licenses/0000299592"),
("Splunk","Enterprise platform","2026 consultant estimate","$50k–$90k at 50 GB/day; $400k–$800k at 500+ GB/day","Annual ingest estimate","Software estimate","Tier 3","Consultant estimate, not Splunk list price or customer invoice","https://uptrace.dev/blog/splunk-pricing"),
("Splunk","Implementation","2026 consultant estimate","$50k–$200k enterprise setup; $150–$300/hour services","Project / hourly","Implementation/services estimate","Tier 3","Shows hidden-cost layer; not independently audited","https://uptrace.dev/blog/splunk-pricing"),
("Dragos","CentralStore Cloud","Reddit indexed anecdote","$240,000 for one year, software only","Up to 50 connected SiteStores","Social price claim","Tier 3","Unverified anecdote; requires quote or award cross-check","https://www.reddit.com/r/cybersecurity/comments/1m87wyb/dragos_nozomi_pricing/"),
("Secureframe","Comply","Current public page","Starts at $7,000/year","Entry plan","Published SaaS floor","Tier 3","Not sovereign/offline or complex-enterprise equivalence","https://secureframe.com/pricing"),
("Cobalt","Autonomous pentest offer","2026 promotion","$3,500/test","Per test","Promotional service price","Tier 3","Not an annual platform or field-deployment price","https://www.cobalt.io/platform/pricing"),
]

doe_value_evidence = [
("DOE Environmental Management portfolio","> $500B","Remaining cleanup estimate as of May 2025","Program exposure; not vendor value","High","https://www.gao.gov/products/gao-26-107820"),
("Largest EM capital projects","$69M–$18.5B","Project cost range as of Aug. 2025","Project scale; not price","High","https://www.gao.gov/products/gao-26-107820"),
("Largest EM operations activities","$1B–$177B","Activity cost range as of Aug. 2025","Operations scale; not price","High","https://www.gao.gov/products/gao-26-107820"),
("Hanford closed-tank grouting","$18B","GAO-identified potential savings","Potential only; not realized or vendor-attributed","High","https://www.gao.gov/products/gao-26-107820"),
("Remaining low-activity-waste grouting","Up to $210B","GAO-identified potential savings","Potential only; not realized or vendor-attributed","High","https://www.gao.gov/products/gao-26-107820"),
("Transuranic shipment optimization","$700M","GAO-identified potential savings","Potential only; not realized or vendor-attributed","High","https://www.gao.gov/products/gao-26-107820"),
("West Valley Phase I contract","$333M original + $196M modifications","Six-year contract extended three years","Contract/change exposure; categories must remain separate","High","https://www.energy.gov/documents/doe-oig-17-05pdf"),
("West Valley major maintenance",">$13M actual vs. $9M whole-contract budget","DOE OIG finding","Concrete control/baseline exposure; not software savings","High","https://www.energy.gov/documents/doe-oig-17-05pdf"),
("EM FY2019 operations share","77% / about $5.5B","National Academies review","Most spend sat outside capital-project control coverage","High","https://nap.nationalacademies.org/catalog/26000/improving-project-management-and-project-controls-in-the-department-of-energy"),
]

wb = xlsxwriter.Workbook(OUT)
wb.set_properties({"title":"Guardian Posse Sovereign Software Market Analysis 2026","subject":"Competitive intelligence and recommended white-label pricing","author":"Guardian Posse / Kojie.Works","comments":"Research snapshot; recommendations are not appraisals or guarantees."})

navy="#14283D"; blue="#1F4E78"; teal="#0F6B6D"; gold="#D6A84B"; light="#EAF1F5"; pale="#F6F8FA"; red="#F4CCCC"; green="#D9EAD3"; yellow="#FFF2CC"; gray="#6B7280"
title=wb.add_format({"bold":True,"font_size":20,"font_color":"#FFFFFF","bg_color":navy,"align":"left","valign":"vcenter"})
subtitle=wb.add_format({"font_size":10,"font_color":"#DDEAF3","bg_color":navy,"text_wrap":True,"valign":"vcenter"})
section=wb.add_format({"bold":True,"font_size":13,"font_color":"#FFFFFF","bg_color":teal,"border":0})
hdr=wb.add_format({"bold":True,"font_color":"#FFFFFF","bg_color":blue,"border":1,"align":"center","valign":"vcenter","text_wrap":True})
cell=wb.add_format({"border":1,"border_color":"#D8DEE4","valign":"top","text_wrap":True})
cell_alt=wb.add_format({"border":1,"border_color":"#D8DEE4","valign":"top","text_wrap":True,"bg_color":pale})
money=wb.add_format({"border":1,"num_format":"$#,##0","valign":"top"})
note=wb.add_format({"font_color":gray,"italic":True,"text_wrap":True,"valign":"top"})
input_fmt=wb.add_format({"bg_color":yellow,"border":1,"num_format":"$#,##0"})
kpi=wb.add_format({"bold":True,"font_size":18,"font_color":blue,"align":"center","valign":"vcenter","border":1,"bg_color":light})
kpi_lbl=wb.add_format({"bold":True,"font_color":gray,"align":"center","border":1,"bg_color":light})
link=wb.add_format({"font_color":"#0563C1","underline":True,"border":1,"valign":"top","text_wrap":True})

ws=wb.add_worksheet("Executive Summary")
ws.hide_gridlines(2); ws.set_column("A:A",3); ws.set_column("B:B",28); ws.set_column("C:F",20); ws.set_column("G:G",3)
ws.set_row(0,32); ws.merge_range("B1:F1","SOVEREIGN SOFTWARE MARKET & PRICING ANALYSIS",title)
ws.merge_range("B2:F2","Research window: September 2024–September 2026 | Prepared for executive and marketing use | As of September 5, 2026",subtitle)
for col,(label,val) in enumerate([("Competitors reviewed",len(competitors)),("Packages modeled",len(packages)),("Funding/M&A events",len(funding)),("Public numeric price anchors",sum(1 for x in competitors if x[5] is not None))],2):
    ws.write(3,col,label,kpi_lbl); ws.write(4,col,val,kpi)
ws.merge_range("B7:F7","Executive findings",section)
findings=[
"Most enterprise competitors publish no numeric price. Pricing is usually quote-based, consumption-based, per test, or contract-based. This supports a consultative annual license rather than a low self-service SaaS price.",
"Visible competitor license prices materially understate total buyer cost when minimum seats, maintenance, configuration, integration, training and services sit outside the advertised number.",
"A documented $20M single-phase benefit would justify pricing Calculator Runtime as high-consequence decision infrastructure, not as a commodity calculator. Until the outcome is independently verified, it remains a valuation scenario rather than a public performance claim.",
"Project Controls addresses broader portfolio exposure than the calculator alone. Revised strategic asks are $350k / $1.25M / $3.5M annually, with implementation and any capped, audited outcome fee stated separately.",
"Coralogix’s $200M Series F is financing for an already-delivered observability platform plus accelerated agentic development. It is not evidence that one observability feature is priced or valued at $200M.",
"Funding, valuations and government contract ceilings are not product prices. The workbook keeps them in separate columns and flags contract ceilings such as Govini’s $919M BPA and Palantir’s aggregate IDIQ exposure.",
"Guardian Posse’s strongest defensible positioning is sovereign/offline deployment plus portable verification and evidence-bound governance. Claims must stay within each package’s tested boundary.",
"Recommended pricing uses three annual white-label bands: Entry, Program and Enterprise/OEM. Services, integration, field validation, hardware and regulated-environment acceptance should be separately scoped.",
"Quadradisic Governor now has a dedicated Linux package and acceptance boundary; commercial claims remain limited to its authenticated, chain-verified governance behavior."
]
for i,t in enumerate(findings,8): ws.merge_range(i,1,i,5,t,cell_alt if i%2 else cell); ws.set_row(i,36)
ws.merge_range("B19:F19","Recommended commercial structure",section)
for r,text in enumerate([
"1. Annual license paid in advance; three-year terms receive no more than 10–15% annualized discount.",
"2. Define entitlement by sites, nodes, programs, destinations or OEM products—not ambiguous 'unlimited installs.'",
"3. Charge implementation/onboarding separately at roughly 20–35% of first-year license when integration, policy mapping or field deployment is required.",
"4. Use a paid 60–90 day evaluation for proof runtimes and emerging packages; credit part of the fee toward year one.",
"5. Put offline/air-gapped delivery, update cadence, support response, evidence retention and readiness acceptance directly in the order form."
],20): ws.merge_range(r,1,r,5,text,cell); ws.set_row(r,28)
ws.merge_range("B26:F26","Important limitation",section)
ws.merge_range("B27:F29","This workbook is decision support, not a formal valuation, legal opinion, procurement quote, or representation of competitor contract terms. “Quote-based” means no reliable public numeric list price was found. Recommended Guardian Posse prices are strategy ranges derived from public anchors, breadth, deployment complexity and buyer value; they require validation through customer interviews and paid pilots. The $20M calculator example is not independently verified in the public record located for this research.",note)
ws.freeze_panes(2,1)

ws=wb.add_worksheet("Competitor Landscape"); ws.hide_gridlines(2)
headers=["Organization","Product","Category","Status at source date","Public pricing","Numeric public anchor","Funding / deal","Date / as-of","Primary market / buyer","Key capability","Mapped GP packages","Relationship","Interpretation / caveat","Confidence","Source"]
ws.write_row(0,0,headers,hdr); ws.set_row(0,48)
for i,row in enumerate(competitors,1):
    fmt=cell_alt if i%2==0 else cell
    for j,v in enumerate(row):
        if j==5 and isinstance(v,(int,float)): ws.write_number(i,j,v,money)
        elif j==14: ws.write_url(i,j,v,link,string=v)
        else: ws.write(i,j,v,fmt)
ws.add_table(0,0,len(competitors),len(headers)-1,{"name":"CompetitorLandscape","style":"Table Style Medium 2","columns":[{"header":h} for h in headers]})
ws.freeze_panes(1,2)
widths=[19,25,22,23,25,15,28,15,31,38,30,15,48,12,42]
for c,w in enumerate(widths): ws.set_column(c,c,w)
ws.conditional_format(1,13,len(competitors),13,{"type":"text","criteria":"containing","value":"Low","format":wb.add_format({"bg_color":red})})
ws.conditional_format(1,13,len(competitors),13,{"type":"text","criteria":"containing","value":"High","format":wb.add_format({"bg_color":green})})

ws=wb.add_worksheet("Funding & Deal Analysis"); ws.hide_gridlines(2)
fheaders=["Organization","Product","Deal / financing","Date","Classification","What the money means","What it does NOT mean","Source"]
ws.write_row(0,0,fheaders,hdr)
class_map={
"Coralogix":("Existing product + roadmap acceleration","Scale an operating observability platform and accelerate additional agentic capabilities","Not the price or valuation of one observability layer"),
"Claroty":("Existing product expansion","Scale an operating OT/CPS security platform","Not an annual license price"),
"Nozomi Networks":("Acquisition","Transfer ownership and continue operating an existing product","No disclosed consideration or license price"),
"Armis":("Pre-IPO financing","Scale an operating exposure-management company","$6.1B valuation is not product price"),
"Palantir":("Contract exposure","Aggregate ceiling/exposure under IDIQ vehicles","Not guaranteed spend, revenue or a license quote"),
"Govini":("Government BPA ceiling","Creates a vehicle for future government orders","Not funding and not guaranteed spend"),
"Harvey":("Existing product expansion","Scale an operating legal-AI product and business","Not an annual legal-AI license price"),
"Torq":("Existing product expansion","Expand operating AI security-operations product","Not a product price"),
"Tines":("Existing product expansion","Expand workflow product, AI and global support","Not a product price"),
"Cyera":("Existing product expansion / acquisitions","Expand data-security platform and market reach","Not a product price"),
"Google / Wiz":("Acquisition agreement","Acquire an operating cloud-security product/company","Not a software price; cited event was subject to closing"),
"Glean":("Existing product expansion","Scale existing enterprise search/agent platform","Not a product price"),
"Hightouch":("New-product investment","Build and scale AI Decisioning alongside existing business","Not proof of completed broad deployment"),
}
r=1
for x in funding:
    org,product=x[0],x[1]
    cls,means,notmeans=class_map.get(org,("Financing / transaction","Company or product investment","Not a software license price"))
    vals=[org,product,x[6],x[7],cls,means,notmeans,x[14]]
    for c,v in enumerate(vals): ws.write_url(r,c,v,link,string=v) if c==7 else ws.write(r,c,v,cell_alt if r%2==0 else cell)
    r+=1
ws.add_table(0,0,r-1,7,{"name":"FundingDeals","style":"Table Style Medium 4","columns":[{"header":h} for h in fheaders]})
for c,w in enumerate([19,24,32,15,25,40,42,42]): ws.set_column(c,c,w)
ws.freeze_panes(1,0)

ws=wb.add_worksheet("GP Package Pricing"); ws.hide_gridlines(2)
pheaders=["Package","Evidenced commercial scope","Deployment boundary","Priority buyers","Entry annual","Program annual","Enterprise / OEM annual","Entitlement unit","Recommended contract form","Entry numeric","Program numeric","Enterprise numeric","Positioning and claim guardrail","Confidence"]
ws.write_row(0,0,pheaders,hdr); ws.set_row(0,52)
for i,row in enumerate(packages,1):
    fmt=cell_alt if i%2==0 else cell
    for j,v in enumerate(row):
        if j in (9,10,11) and isinstance(v,(int,float)): ws.write_number(i,j,v,input_fmt)
        else: ws.write(i,j,v,fmt)
ws.add_table(0,0,len(packages),len(pheaders)-1,{"name":"PackagePricing","style":"Table Style Medium 9","columns":[{"header":h} for h in pheaders]})
for c,w in enumerate([31,40,31,33,16,16,20,24,30,15,15,17,52,12]): ws.set_column(c,c,w)
ws.freeze_panes(1,1)
ws.conditional_format(1,9,len(packages),11,{"type":"3_color_scale","min_color":"#EAF1F5","mid_color":"#D6A84B","max_color":"#0F6B6D"})
chart=wb.add_chart({"type":"bar"})
chart.add_series({"name":"Program annual recommendation","categories":["GP Package Pricing",1,0,len(packages)-2,0],"values":["GP Package Pricing",1,10,len(packages)-2,10],"fill":{"color":teal},"border":{"none":True}})
chart.set_title({"name":"Recommended Program-Tier Annual License"}); chart.set_x_axis({"name":"USD / year","num_format":"$0,\"K\""}); chart.set_y_axis({"reverse":True}); chart.set_legend({"none":True}); chart.set_style(10)
ws.insert_chart("P2",chart,{"x_scale":1.45,"y_scale":1.7})

ws=wb.add_worksheet("Package-to-Market Map"); ws.hide_gridlines(2)
mheaders=["GP Package","Closest market categories","Named comparators","Defensible advantage","Do not claim","Pricing rationale","Initial targets","Recommended motion"]
ws.write_row(0,0,mheaders,hdr)
maps=[
("LSOA Desktop","Enterprise AI assistants; local AI","Glean; local-first Arize Phoenix","Local Ollama and local evidence workflow with optional governed Hub","That local operation alone proves security/compliance","Per governed endpoint/site; premium for offline support","DOE contractors; legal/compliance teams; executive secure workspaces","Paid pilot → annual site license"),
("Calculator Runtime","Engineering calculators; field tools","Primavera/Deltek adjacent; no exact public comparator","Offline bounded runtime with explicit connected mode","Certification, causation, or the $20M result without authorized evidence","High-consequence decision value plus redistribution rights; fixed fee and audited outcome fee remain separate","DOE/nuclear field teams; EPC estimators; PMOs","Paid phase validation → program license"),
("AI Governance / Gov^rnd","AI governance, observability, GRC","Coralogix; Vanta; Drata; Secureframe; Credo AI","Evidence-bound governance plus portable verification and sovereign delivery","Blanket superiority, certification, or '$200M observability value'","Breadth + deployment complexity support six-figure program pricing","CIO/CISO; federal AI programs; regulated enterprises","Governance assessment → paid pilot → 3-year program"),
("Evidence Tracking","GRC evidence; e-discovery","Secureframe; Vanta; Relativity; Everlaw","Hash-linked receipts and independent offline verification","Complete history, immutable custody or compliance without contract evidence","Repository/program pricing with retention add-on","CMMC assessors; nuclear QA; legal investigations","Evidence-workflow pilot"),
("Project Controls","PPM, EVM, GovCon ERP","Oracle Primavera; Deltek; InEight; Palantir/Govini adjacent","Governed project intelligence without replacing ERP","ERP parity, causal savings, or unproven forecast accuracy","Price above point-tool license floors because portfolio exposure, integration and governance scope are broader","DOE primes; EPCs; capital programs","Paid project pilot → portfolio deployment"),
("Evidence Collection — SpiderClaw","Field collection; OT evidence","BigID/Cyera adjacent; Dragos/Claroty for OT context","Approved collectors, provenance and verifiable field receipts; offline boundary","Autonomous discovery, custody, or compliance determination","Node/fleet license plus deployment services","Nuclear decommissioning; water; utilities; inspectors","10-node field pilot"),
("MINT Home Networking Alliance","Managed network appliance","No exact evidenced comparator","Local appliance direction","Production security or supported topology not yet evidenced","Low entry, managed-site recurring fee after validation","Executive homes; remote regulated staff","Design partner only"),
("MINT Industrial Network Gateway","OT gateway/security","Dragos; Claroty; Nozomi; Armis","Potential sovereign facility-local governance/evidence layer","Protocol coverage, segmentation or certification without tests","Facility license; large integration and field-validation fee","Water/wastewater; DOE sites; nuclear facilities","Paid field-validation pilot"),
("Geospatial Package","GIS governance overlay","Esri; Palantir/Govini adjacent","Signed metadata-only governance and receipts without taking source custody","Full GIS or spatial-correctness replacement","Project/site overlay pricing","Infrastructure owners; utilities; federal GIS programs","Integration pilot beside existing GIS"),
("GP-RTOS Premium","Embedded governance proof / SDK","No direct public equivalent","Cross-language receipt consistency and host-side proof artifacts","MCU qualification, WCET, safety, FIPS or RTOS certification","OEM SDK + NRE + annual support","Edge OEMs; defense integrators; safety engineering","Paid technical evaluation"),
("GP-RTOS POSIX Proof","Runtime evaluation/proof","No direct public equivalent","Reproducible PASS/FAIL host proof","Target-device qualification","Low-friction paid evaluation wedge","Assurance labs; OEM evaluation teams","60-day evaluation"),
("Secure Communication","Secure workflow/API transport","PreVeil adjacent","Signed replay-resistant governance events","General E2E encrypted messaging parity","Connections/domains and support","Federal partners; regulated data exchanges","Partner integration pilot"),
("Pentesting","PTaaS / field security testing","Cobalt; HackerOne; Bugcrowd","Potential offline field packaging","Coverage, authorization or certification not documented","Platform fee plus separately quoted engagements","Critical infrastructure and authorized assessors","Scoped assessment pilot"),
("Verified Legal","Legal AI verification / e-discovery adjacent","Harvey; Relativity; Everlaw","Independent bundle verification and selective disclosure","Legal advice, complete-history guarantee, or drafting superiority","Matter/program volume with enterprise verification rights","Government counsel; regulated legal; audit firms","Verified-matter pilot"),
("Audit & SIEM Export","SIEM/export bridge","Microsoft Sentinel; Splunk; Torq; Tines","Portable independently verifiable evidence export","Full SIEM replacement or unproven connectors","Per destination/tenant plus volume","SOCs; auditors; compliance teams","Export bridge pilot"),
("Quadradisic Governor","Advanced AI control","AI governance vendors","Not yet commercially evidenced","Any package-specific production capability","No standard quote until specification exists","Design partners only","Paid discovery; no production license"),
]
for i,row in enumerate(maps,1):
    for j,v in enumerate(row): ws.write(i,j,v,cell_alt if i%2==0 else cell)
ws.add_table(0,0,len(maps),7,{"name":"PackageMarketMap","style":"Table Style Medium 5","columns":[{"header":h} for h in mheaders]})
for c,w in enumerate([31,26,32,44,44,40,34,28]): ws.set_column(c,c,w)
ws.freeze_panes(1,1)

ws=wb.add_worksheet("Pricing Model"); ws.hide_gridlines(2)
ws.set_column("A:A",3); ws.set_column("B:B",34); ws.set_column("C:C",18); ws.set_column("D:D",22); ws.set_column("E:E",52)
ws.merge_range("B1:E1","WHITE-LABEL PRICING MODEL",title)
ws.write_row("B3",["Model input","Recommended default","Formula / use","Rationale"],hdr)
model=[
("Contract term",3,"years","Three-year terms improve procurement continuity and deployment economics."),
("Annual prepay discount",0.00,"= annual price","Do not discount merely for annual prepayment; recommendations already assume annual billing."),
("Three-year annual discount",0.10,"= annual price × (1-discount)","Cap typical discount at 10%; use 15% only for strategic reference customers."),
("Implementation fee",0.25,"= year-one annual license × fee %","Use 20–35% depending on integration, policy mapping and field work."),
("Paid pilot credit",0.50,"= pilot fee × credit %","Credit no more than half of pilot fee to preserve paid validation discipline."),
("Partner/OEM royalty floor",0.12,"= partner net revenue × royalty %","Use 12–20% with a minimum annual commitment; protect update/support obligations."),
("Offline delivery premium",0.20,"= base license × premium %","Covers release sealing, media, update procedures and support complexity; not a security certification fee."),
("Additional site factor",0.35,"= first-site annual price × factor","Use for similar additional sites under one governance program; field integration remains separate."),
]
for i,row in enumerate(model,3):
    ws.write(i,1,row[0],cell); 
    if isinstance(row[1],float): ws.write_number(i,2,row[1],wb.add_format({"bg_color":yellow,"border":1,"num_format":"0%"}))
    else: ws.write_number(i,2,row[1],input_fmt)
    ws.write(i,3,row[2],cell); ws.write(i,4,row[3],cell)
ws.merge_range("B14:E14","Illustrative Program-Tier Deal",section)
ws.write("B15","Selected package",cell); ws.write("C15","AI Governance / Gov^rnd",input_fmt)
ws.write("B16","Annual program license",cell); ws.write_formula("C16","='GP Package Pricing'!K4",input_fmt,350000)
ws.write("B17","Implementation",cell); ws.write_formula("C17","=C16*$C$7",money,87500)
ws.write("B18","Offline delivery premium",cell); ws.write_formula("C18","=C16*$C$10",money,70000)
ws.write("B19","Year-one contract value",cell); ws.write_formula("C19","=SUM(C16:C18)",money,507500)
ws.write("B20","Three-year license value",cell); ws.write_formula("C20","=C16*(1-$C$6)*$C$4",money,945000)
ws.write("B21","Illustrative 3-year TCV",cell); ws.write_formula("C21","=C17+C18+C20",money,1102500)
ws.merge_range("D15:E21","Yellow cells are negotiable assumptions. The model deliberately separates recurring license, implementation, and offline delivery. Hardware, travel, field validation, data migration, custom integrations and professional services should be quoted separately.",note)

ws=wb.add_worksheet("Public Price Evidence"); ws.hide_gridlines(2)
eheaders=["Organization","Product","Evidence date/type","Public figure","Unit","Classification","Source tier","Caveat","Source"]
ws.write_row(0,0,eheaders,hdr); ws.set_row(0,48)
for i,row in enumerate(public_price_evidence,1):
    for j,v in enumerate(row):
        ws.write_url(i,j,v,link,string=v) if j==8 else ws.write(i,j,v,cell_alt if i%2==0 else cell)
ws.add_table(0,0,len(public_price_evidence),len(eheaders)-1,{"name":"PublicPriceEvidence","style":"Table Style Medium 3","columns":[{"header":h} for h in eheaders]})
for c,w in enumerate([21,28,22,27,25,25,13,48,45]): ws.set_column(c,c,w)
ws.freeze_panes(1,2)

ws=wb.add_worksheet("DOE Value Evidence"); ws.hide_gridlines(2)
dheaders=["Exposure / opportunity","Public figure","Meaning","Classification guardrail","Confidence","Source"]
ws.write_row(0,0,dheaders,hdr); ws.set_row(0,44)
for i,row in enumerate(doe_value_evidence,1):
    for j,v in enumerate(row):
        ws.write_url(i,j,v,link,string=v) if j==5 else ws.write(i,j,v,cell_alt if i%2==0 else cell)
ws.add_table(0,0,len(doe_value_evidence),len(dheaders)-1,{"name":"DOEValueEvidence","style":"Table Style Medium 4","columns":[{"header":h} for h in dheaders]})
for c,w in enumerate([32,24,43,48,14,48]): ws.set_column(c,c,w)
ws.freeze_panes(1,1)

ws=wb.add_worksheet("Calculator Value Scenarios"); ws.hide_gridlines(2)
ws.set_column("A:A",3); ws.set_column("B:B",36); ws.set_column("C:C",25); ws.set_column("D:D",20); ws.set_column("E:E",50)
ws.merge_range("B1:E1","CALCULATOR & PROJECT CONTROLS VALUE SCENARIOS",title)
ws.write_row("B3",["Input","Value","Status","Use"],hdr)
ws.write("B4","Claimed one-phase calculator benefit",cell); ws.write_number("C4",20000000,input_fmt); ws.write("D4","Unverified input",cell); ws.write("E4","Do not publish as realized savings until customer-authorized evidence and independent/customer finance validation exist.",cell)
ws.write("B5","Illustrative project/program baseline",cell); ws.write_number("C5",500000000,input_fmt); ws.write("D5","Negotiable model input",cell); ws.write("E5","Replace with an approved baseline and preserve scope, date and inflation basis.",cell)
ws.merge_range("B7:E7","Calculator fixed-license and outcome-fee scenarios",section)
ws.write_row("B8",["Scenario","Rate on $20M input","Illustrative amount","Interpretation"],hdr)
calc_scenarios=[
("Entry annual fixed license",0.0125,250000,"1.25% of claimed benefit; revised phase-level strategic ask, not proof of market price."),
("Program annual fixed license",0.0375,750000,"3.75% of claimed benefit; multi-phase/program entitlement."),
("Enterprise annual fixed license",0.10,2000000,"10% of claimed benefit; portfolio and redistribution rights require contract definition."),
("Low optional outcome component",0.025,500000,"Only on qualifying audited net savings; separate from license and services."),
("Base optional outcome component",0.05,1000000,"Negotiation scenario, not an independent universal value-capture benchmark."),
("High optional outcome component",0.10,2000000,"Requires risk-bearing, independent measurement, buyer acceptance and a cap."),
("FAR construction contractor-share analogue",0.25,5000000,"Regulatory value-engineering analogue; not a software-price recommendation."),
("FAR fixed-price default analogue",0.50,10000000,"Upper contractual comparison only; not a normal subscription recommendation."),
("FAR construction fixed-price analogue",0.55,11000000,"Upper contractual comparison only; exceptional proof and procurement fit required."),
]
for i,row in enumerate(calc_scenarios,9):
    fmt=cell_alt if i%2==0 else cell
    ws.write(i,1,row[0],fmt); ws.write_number(i,2,row[1],wb.add_format({"border":1,"num_format":"0.00%"})); ws.write_number(i,3,row[2],money); ws.write(i,4,row[3],fmt)
ws.merge_range("B20:E20","Project Controls avoided-loss scenarios",section)
ws.write_row("B21",["Scenario","Outcome-component formula","Amount on $500M baseline","Guardrail"],hdr)
pc_scenarios=[
("Low","P × 10% exposure × 10% mitigation × 25% share",1250000,"Conservative scenario; external overrun data does not prove product efficacy."),
("Base","P × 23% exposure × 25% mitigation × 50% share",14375000,"Decision threshold/outcome model, not an annual license recommendation."),
("High","P × 37% exposure × 35% mitigation × 55% share",35612500,"Requires causal evidence, audited savings and an explicit cap."),
]
for i,row in enumerate(pc_scenarios,22):
    fmt=cell_alt if i%2==0 else cell
    ws.write(i,1,row[0],fmt); ws.write(i,2,row[1],fmt); ws.write_number(i,3,row[2],money); ws.write(i,4,row[3],fmt)
ws.merge_range("B27:E29","Commercial conclusion: a visible competitor license price does not cap the value of a system operating on hundreds of millions or billions of dollars of project exposure. Use fixed annual licensing for access and support; quote implementation separately; add only a capped, audited outcome component when the baseline, counterfactual, eligible savings and attribution method are contractually defined.",note)
ws.freeze_panes(3,1)

ws=wb.add_worksheet("Sources & Methodology"); ws.hide_gridlines(2)
ws.set_column("A:A",5); ws.set_column("B:B",22); ws.set_column("C:C",38); ws.set_column("D:D",18); ws.set_column("E:E",48); ws.set_column("F:F",52)
ws.write_row(0,0,["#","Organization","Source / URL","Source tier","Use in analysis","Method note"],hdr)
for i,x in enumerate(competitors,1):
    tier="Tier 1" if x[0] in ("Palantir",) else ("Tier 2" if x[0] in ("Microsoft","Google / Wiz") else "Tier 3")
    method="Official company/product/pricing or investor page; vendor statements describe marketed capability, not independent certification."
    vals=[i,x[0],x[14],tier,f"{x[1]} — pricing/status/funding/market evidence",method]
    for j,v in enumerate(vals): ws.write_url(i,j,v,link,string=v) if j==2 else ws.write(i,j,v,cell_alt if i%2==0 else cell)
start=len(competitors)+3
ws.merge_range(start,0,start,5,"Methodology and guardrails",section)
method_rows=[
"Research window is September 2024 through September 2026; current product/pricing pages without publication dates are labeled “Current.”",
"Official vendor sources establish what a vendor says it offers. They do not independently prove deployment quality, compliance, certification, market share or feature parity.",
"Funding, acquisition value, company valuation, government contract ceiling and software price are distinct. The workbook never converts one into another.",
"Advertised license price is not total cost of ownership. Minimum seats, support, hosting, implementation, integration, migration, training and professional services are recorded separately when public evidence exists.",
"Potential savings, avoided loss, realized cash savings and value-engineering shares are distinct. Outcome pricing requires a contractual baseline, counterfactual, audit method, exclusions and cap.",
"“Quote-based” means a reliable public numeric list price was not found. It does not mean free, inexpensive or unavailable.",
"Recommended Guardian Posse prices are strategic ranges, not facts observed in market contracts. They combine public anchors, package breadth, deployment complexity, regulated-buyer value and maturity/readiness.",
"Advantages are written as bounded, evidence-based differences. “Better” depends on buyer requirements, validated deployment evidence, support, integrations and procurement fit.",
"LinkedIn posts were treated as leads because authenticated pages may be inaccessible; underlying company announcements and authoritative reporting were preferred.",
"Before external publication, counsel should review claims, trademarks, competitive comparisons, licensing language and regulated-sector representations."
]
for i,t in enumerate(method_rows,start+1): ws.merge_range(i,0,i,5,t,cell_alt if i%2==0 else cell); ws.set_row(i,32)
ws.freeze_panes(1,2)

for sh in wb.worksheets():
    sh.set_landscape(); sh.set_paper(1); sh.fit_to_pages(1,0); sh.set_margins(0.35,0.35,0.55,0.55)
    sh.set_footer("&LGuardian Posse / Kojie.Works&CConfidential Market Analysis&RPage &P of &N")

wb.close()
print(OUT)