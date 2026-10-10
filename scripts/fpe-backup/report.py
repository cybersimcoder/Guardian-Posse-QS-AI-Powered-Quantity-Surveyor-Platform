"""Generate a self-contained, source-bound X-326 historical case demonstration."""
import hashlib
from html import escape as h
import json
from pathlib import Path
import zipfile

ROOT = Path(".agents/outputs/fpe-x326")
DELIVERY = ROOT / "delivery"
CHARTS = ROOT / "charts"
summary = json.loads((DELIVERY / "analysis.json").read_text())
validation = json.loads((CHARTS / "chart-validation.json").read_text())


def jsdata(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def money(value):
    return "$" + f"{float(value):,.2f}"


def number(value):
    return f"{float(value):,.3f}"


def cell(value):
    return h(str(value or "—"))


def verify(path, expected):
    text = Path(path).read_text(encoding="utf-8")
    if hashlib.sha256(text.encode()).hexdigest() != expected:
        raise ValueError(f"Validated chart source changed: {path}")
    return text


runtime = validation["runtime"]
if len({item["runtime"]["sha256"] for item in validation["charts"]}) != 1:
    raise ValueError("Chart runtime drift")
runtime_bytes = (CHARTS / "atta-pinned.js").read_bytes()
if hashlib.sha256(runtime_bytes).hexdigest() != runtime["sha256"]:
    raise ValueError("Chart runtime failed hash verification")
embedded = []
for chart in validation["charts"]:
    name = chart["name"]
    builder = verify(CHARTS / (name + ".js"), chart["sourceHashes"]["builderSha256"])
    data = verify(CHARTS / (name + ".json"), chart["sourceHashes"]["dataSha256"])
    embedded.append((name, builder.strip().rstrip(";"), data))

metrics = summary["metrics"]
counts = summary["counts"]
timing = summary["timing"]
reconciliation = summary["reconciliation"]
controls = sorted(summary["control_accounts"], key=lambda r: float(r["CV"]))
packages = summary["work_packages"]
next_steps = [
    ("0. Establish custody of the demonstration", "D0–D2", "Project sponsor + records custodian",
     "Retain the original BKCP under owner control; confirm program identity, scope, the September 2025 status date and the October 2026 backup timestamp. Inventory excluded access/configuration tables separately; do not treat the SHA-256 as a signature.",
     "Approved source identity and custody record, exact original-file SHA-256, owner approval to reuse historical metrics. No database restore, site data mutation or public upload."),
    ("1. Close the financial hierarchy", "D1–D5", "Cost lead + control-account managers",
     "Reconcile program to all 20 control accounts and the 685 work-package budgets; preserve control-account actual cost and earned values. Review zero-budget actual-bearing accounts and material negative variances; reconcile the 0.003560 estimated-actual adjustment.",
     "Signed period/control-account reconciliation with unit/currency confirmation, baseline change order history, accruals and paid invoices. Do not report favorable variance as net savings."),
    ("2. Challenge the schedule history", "D1–D10", "Scheduler + project controls lead",
     "Investigate the single work-package actual finish after the program actual finish, 629 stored later-than-planned package finishes, and the 2024–2025 closeout sequence. Validate revised baselines and calendar/date semantics before using slip as causation.",
     "Approved as-built logic and milestone history, schedule data dates, working calendars, predecessor/successor links and dated explanation of the program header conflict."),
    ("3. Build a lessons-based successor baseline", "D5–D15", "Estimator + WBS owners",
     "Group the actual control-account costs and package durations by scope: demolition, loadout, field management, air monitoring and closeout. Confirm physical quantities, escalation, rate year and comparability to any new scope. Reconcile planned control-account budgets to units without allocating historical actuals to leaf packages.",
     "Human-reviewed estimate basis, scope exclusions, quantity takeoffs, assumptions and independent rate/supporting-record review. An historical X-326 number is not automatically a successor price."),
    ("4. Qualify forward-plan inputs and scenarios", "D10–D25", "Scheduler + risk lead",
     "Obtain the successor P6 XER/MSP schedule with complete WBS, logic links, milestones and calendars; obtain a cost-loaded forecast with actual/planned values at matching grain. Map through the existing FPE import and baseline tools only after owner-authorized source reconciliation. Define evidenced optimistic/most-likely/pessimistic duration assumptions and distinct, documented scenarios.",
     "Coverage report for every activity and cost owner; no unlinked open ends; reviewed durations/distributions. Only then run CPM and Monte Carlo; P50/P80 and a critical path remain unavailable for this backup."),
    ("5. Review governance and approval boundaries", "D20–D30", "Independent reviewer + project sponsor",
     "Separate measured source facts from recommendations. Have the safety, QA, permit, waste/disposal and regulatory owners verify their own records before any operational claim. Subject any scenario to approval with explicit identity, assumptions and limitations; hold site actions, Pi/device commands and autonomous agent actions out of this demonstration.",
     "Reviewed decision memo: approved/rejected assumptions, named accountable owners, evidence links and gates for proceeding. No certification, field completion claim or dispatch from this snapshot."),
    ("6. Maintain the plan after authorization", "Only after gate 5", "Project controls lead",
     "Create successor versioned baselines and periodic cost/schedule snapshots; reconcile exceptions, track missing source links and human decisions. Refresh ratios from actual status each period and rerun simulations only when source, dependencies and uncertainties are current.",
     "Controlled version history and dated variance log. No automatic promotion from uploaded history to project authority."),
]
actions = [
    ("Priority 1", "Demolition / size reduction / loadout", "Cost lead", "Resolve " + money(controls[0]["CV"]) + " control-account variance (negative is overrun) against invoices, quantities and approved change scope.", "CA source row + invoice / approved baseline"),
    ("Priority 1", "Loadout field management", "CAM + cost lead", "Review " + money(controls[1]["CV"]) + " cost variance and time-phased staffing support; distinguish overhead, scope changes and accounting allocation.", "Control-account actuals + staffing/accounting records"),
    ("Priority 1", "Project closeout WP", "Project sponsor", "Explain " + money(controls[2]["CV"]) + " variance and header/leaf actual-finish inconsistency before saying the project was fully closed.", "Closeout record, milestone and as-built schedule"),
    ("Priority 1", "Air monitoring", "Safety lead", "Investigate the zero-budget account with recorded actuals; do not infer monitoring adequacy or radiological acceptance from costs.", "Approved scope, instrumentation and independent safety records"),
    ("Priority 2", "Historical data quality", "Data steward", "Reconcile 4,738 historical rows with no current CAWP identity before treating archived charts as complete project-wide EVM.", "Archive key crosswalk or documented omissions"),
    ("Priority 2", "Successor network", "Scheduler", "Request predecessor, successor and milestone exports; the backup contains zero rows in both LINK and MILESTN.", "Approved network and calendar extract"),
]

plan_md = f"""# X-326 full plan forward — source-bound demonstration

**Program:** {summary['project']} · **Status:** {summary['status_date']} · **Backup created:** {summary['source']['backup_created']} · **Source SHA-256:** {summary['source']['sha256']}

## Decision in one line
Treat this as a completed historical cost case with a finish-date discrepancy, not as an approved live forward schedule. The favorable {money(metrics['CV'])} recorded cost variance does not establish verified savings. CPM and P50/P80 are unavailable because the backup contains no dependency or milestone rows.

## Financial basis
Program BAC {money(metrics['BAC'])}; EV {money(metrics['EV'])}; AC {money(metrics['AC'])}; CV {money(metrics['CV'])}; CPI {number(metrics['CPI'])}. Program SPI {number(metrics['SPI'])} is a final-period ratio, not proof there were no earlier schedule problems. All figures use the source $ symbol; a currency code was not independently verified. Program totals reconcile to 20 control accounts; adding their 685 work packages again doubles the budget. Actual cost stays at control-account grain.

## Staged plan
""" + "\n".join(f"""### {title} ({window})
**Accountable role:** {owner}

**Work:** {work}

**Acceptance gate:** {gate}
""" for title, window, owner, work, gate in next_steps) + """
## Priority action register
""" + "\n".join(f"- **{prio} · {topic} · {owner}:** {work} **Evidence:** {gate}" for prio, topic, owner, work, gate in actions) + """

## Stop conditions
- Do not import this BKCP directly as a native FPE activity schedule: recorded leaf ACWP is zero although control accounts carry actual cost, and no predecessor/float/criticality evidence exists.
- Do not claim achieved net savings, a verified current finish, critical path, P50/P80, site readiness, certification, regulatory release or human approval from this backup.
- Do not modify a current database, production site, native device, project baseline or live mission based on this demonstration.

## Reproduce
Use `python3 scripts/fpe-backup/cobra.py <original.bkcp> --output <private-normalized.json>` and `python3 scripts/fpe-backup/analyze.py <private-normalized.json> --output-dir <private-delivery-dir>`. Original source is read-only; excluded access/configuration tables are inventoried but not included in the shareable analysis. Detailed source caveats and all 685 work packages are in the companion report and CSV evidence files.
"""
(DELIVERY / "X326-full-plan-forward.md").write_text(plan_md, encoding="utf-8")

css = """
:root { color-scheme: light; --ink:#15283b; --muted:#486075; --paper:#f5f7f6; --card:#fff; --line:#d7e2e3; --accent:#07566d; --hi:#ebf4f6; --warn:#744d18; }
:root[data-theme=dark] { color-scheme:dark; --ink:#deebef; --muted:#b2c7ce; --paper:#091b25; --card:#112936; --line:#32535d; --accent:#a7d9e3; --hi:#1a3d48; --warn:#ffc786; }
code { overflow-wrap:anywhere; }
:root[data-theme=dark] .banner { background:#352719; color:#ffe1ac; }
nav a,.table-wrap { background:var(--card)!important; }
thead th { background:var(--hi)!important; }
td,.finding { border-color:var(--line)!important; }
.kpi strong { color:var(--accent)!important; }
* { box-sizing:border-box; } body { margin:0; background:var(--paper); color:var(--ink); font:16px/1.58 system-ui,-apple-system,Segoe UI,sans-serif; }
header { background:#102b3b; color:#fff; padding:38px max(5vw,20px) 45px; border-bottom:6px solid #61a9bd; }
.eyebrow { letter-spacing:.14em; text-transform:uppercase; color:#a7d9e3; font-weight:700; font-size:12px; }
h1 { font-size:clamp(29px,4vw,48px); line-height:1.13; max-width:880px; margin:13px 0; }
header p { max-width:850px; color:#d8e9ed; }
.wrapper { max-width:1160px; margin:auto; padding:24px max(3vw,16px) 90px; }
nav { display:flex; flex-wrap:wrap; gap:10px; padding:16px 0 26px; } nav a { color:var(--accent); border:1px solid #a8c7ce; border-radius:20px; padding:5px 13px; text-decoration:none; background:#fff; font-weight:650; font-size:13px; }
a:focus-visible,input:focus-visible,button:focus-visible { outline:3px solid #1f74ad; outline-offset:2px; }
h2 { font-size:clamp(22px,2.7vw,31px); margin:40px 0 10px; line-height:1.2; }
h3 { font-size:19px; margin:0 0 8px; }
.lead { font-size:18px; max-width:830px; } .note,.caption { color:var(--muted); font-size:14px; }
.banner { border-left:5px solid #e98e2e; background:#fff5e7; color:#402b14; padding:15px 20px; margin:22px 0; border-radius:0 10px 10px 0; }
.grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin:22px 0; }
.kpi,.card,.step { min-width:0; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px; }
.kpi strong { display:block; font-size:clamp(20px,2.25vw,27px); font-variant-numeric:tabular-nums; color:#0d4861; }
.kpi span { display:block; font-size:13px; color:var(--muted); }
.cards { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.chart { width:100%; min-height:520px; background:white; border:1px solid var(--line); border-radius:12px; overflow:hidden; margin:18px 0; }
#accounts-chart { min-height:820px; }
.chart-error { padding:18px; color:#9d3e31; }
.table-wrap { overflow:auto; max-height:620px; border:1px solid var(--line); border-radius:12px; background:#fff; }
table { border-collapse:collapse; min-width:850px; width:100%; font-size:13px; } th,td { padding:9px 11px; border-bottom:1px solid #e2e9ea; text-align:left; vertical-align:top; }
thead th { position:sticky; top:0; background:#e9f2f4; z-index:1; } td.num { white-space:nowrap; text-align:right; font-variant-numeric:tabular-nums; }
.step { border-left:4px solid #61a9bd; margin:14px 0; } .step small { color:var(--muted); display:block; margin:6px 0 12px; } .step p { margin:8px 0; }
.pill { display:inline-block; border:1px solid #8fb1b8; color:var(--accent); border-radius:22px; padding:2px 9px; font-size:12px; font-weight:700; }
.finding { padding:11px 0; border-bottom:1px solid var(--line); }.finding b { color:var(--warn); }
.search { display:block; margin:13px 0; width:100%; max-width:400px; padding:11px; border:1px solid #8fb1b8; border-radius:8px; font:inherit; }
footer { border-top:1px solid var(--line); padding-top:20px; margin-top:50px; color:var(--muted); font-size:13px; overflow-wrap:anywhere; }
@media(max-width:780px){ .grid,.cards{grid-template-columns:repeat(2,minmax(0,1fr));} header{padding:27px 20px;} #accounts-chart{min-height:920px;} }
@media(max-width:500px){ .grid,.cards{grid-template-columns:1fr;} .wrapper{padding:18px 14px 60px;} }
@media print {nav,.search {display:none;} .table-wrap{max-height:none;} .step,.card,.kpi{break-inside:avoid;} body{background:#fff;} }
"""

controls_rows = "".join(
    f"<tr><td>{cell(r['name'])}<br><small>{cell(r['wbs'])} / {cell(r['charge_number'])}</small></td>"
    f"<td class='num'>{r['work_packages']}</td><td class='num'>{money(r['BAC'])}</td>"
    f"<td class='num'>{money(r['EV'])}</td><td class='num'>{money(r['AC'])}</td><td class='num'>{money(r['CV'])}</td></tr>"
    for r in controls
)
steps_html = "".join(f"""<article class="step"><span class="pill">{h(window)}</span><h3>{h(title)}</h3>
<small>Accountable role · {h(owner)}</small><p>{h(work)}</p><p><strong>Acceptance gate:</strong> {h(gate)}</p></article>"""
                     for title, window, owner, work, gate in next_steps)
actions_html = "".join(f"<tr><td>{cell(prio)}</td><td>{cell(topic)}</td><td>{cell(owner)}</td><td>{cell(work)}</td><td>{cell(gate)}</td></tr>"
                       for prio, topic, owner, work, gate in actions)
findings_html = "".join(f"<li class='finding'><b>{cell(f['severity']).upper()} · {cell(f['topic'])}.</b> {cell(f['fact'])}</li>"
                        for f in summary["findings"])
class_html = "".join(
    f"<tr><td>{cell(r['class'])}</td><td class='num'>{r['rows']:,}</td><td class='num'>{money(r['cost'])}</td>"
    f"<td class='num'>{number(r['hours'])}</td><td>{cell(r['first_date'])} – {cell(r['last_date'])}</td></tr>"
    for r in summary["timephase_classes"])

html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>X-326 | Full project demonstration &amp; plan forward</title><style>{css}</style></head><body>
<header><div class="eyebrow">Forward Plan Engine · historical project demonstration</div>
<h1>X-326 demolition: what the backup proves, and the full plan forward</h1>
<p>Source-bound analysis of a September 2025 Cobra cost database snapshot. This is a planning and evidence review, not a live site assessment, approved baseline, or operational order.</p>
<small>Program {cell(summary['project'])} · status {cell(summary['status_date'])} · backup {cell(summary['source']['backup_created'])}</small></header>
<main class="wrapper"><nav aria-label="Report sections"><a href="#decision">Decision</a><a href="#finance">Cost &amp; performance</a><a href="#schedule">Schedule</a><a href="#controls">Accounts</a><a href="#plan">Plan forward</a><a href="#packages">685 packages</a><a href="#provenance">Evidence &amp; limits</a></nav>
<section id="decision"><h2>A historical closeout case, not a live remaining-work schedule</h2><p class="lead">The source shows essentially full earned value at the September 2025 data date. The program header records an actual finish of {cell(summary['program_actual_finish'])}, while the latest work-package finish is {cell(timing['latest_leaf_actual_finish'])}. That conflict must be resolved by a human before declaring closeout. Historical spending continues through the September 2025 time-phased actual class.</p>
<div class="banner"><strong>Decision boundary:</strong> favorable cost variance is not verified net savings. There are zero LINK and zero MILESTN records; a critical path, quantified finish-date confidence and an authorized future project baseline cannot be produced from this backup.</div>
<div class="grid">
<div class="kpi"><strong>{money(metrics['BAC'])}</strong><span>Program budget at completion (BAC)</span></div>
<div class="kpi"><strong>{money(metrics['AC'])}</strong><span>Actual cost (AC); control-account grain</span></div>
<div class="kpi"><strong>{money(metrics['CV'])}</strong><span>Recorded cost variance (EV − AC), favorable</span></div>
<div class="kpi"><strong>{number(metrics['CPI'])}</strong><span>Final-period cost performance index (EV ÷ AC)</span></div></div>
<p class="note">Source monetary symbol is “$”. No ISO currency code, invoice support, independent closeout evidence, or verified economic savings was supplied. Source calculations are decimal-exact; displayed amounts round to cents.</p></section>
<section id="finance"><h2>Costs reconcile—provided each level is counted once</h2>
<p>Program PV {money(metrics['PV'])}; EV {money(metrics['EV'])}; AC {money(metrics['AC'])}. Program-level SPI ≈ {number(metrics['SPI'])}, because nearly all final-period budget was earned; this does not prove the interim schedule was on time. The 20 control-account rows match the program’s BAC, PV, EV, AC and EAC exactly. Adding their 685 children again would falsely double BAC to {money(reconciliation['unfiltered_totals']['BAC'])}. Leaf actual costs are recorded as zero while the parent accounts hold {money(metrics['AC'])}; activity-level CPI is therefore unavailable.</p>
<div id="accounts-chart" class="chart" role="img" aria-label="Budget and actual cost for each of 20 control accounts"><p class="caption">Loading the source-derived control-account comparison…</p></div>
<div id="history-chart" class="chart" role="img" aria-label="Historical planned, earned and actual values for currently retained control accounts"><p class="caption">Loading source-derived historical performance…</p></div>
<p class="caption">The monthly history graphic is a subset linked to current control-account identifiers, not a guaranteed complete historical project total. {reconciliation['unmatched_history_ids']:,} archived rows cannot be joined to the current 705 CAWP IDs; historical coverage ranges from 10 to 20 current control accounts per month. It stops August 2025, one period before the September 2025 program snapshot. Do not use it to assert causal schedule recovery or to compare different account sets without rebaselining.</p>
<h3>Time-phased class checks</h3><div class="table-wrap"><table><thead><tr><th>Class</th><th>Rows</th><th>Component total*</th><th>Hours</th><th>Observed date window</th></tr></thead><tbody>{class_html}</tbody></table></div>
<p class="caption">* Sum of DIRECT + FRINGE + ESCN + OVH + GANDA, matching the source’s TOTAL$ / TotalCost expressions; HOURS and FTE are not added as money. Budget and Earned classes match program BAC and EV. Actual alone is short of program AC by $0.003560; Actual + Est_Act match exactly. Historical forecast classes are <em>not</em> added to AC or presented as new work.</p></section>
<section id="schedule"><h2>Stored package dates require a schedule-basis review</h2><p>Across all 685 work packages, {timing['finish_comparisons'].get('Later',0)} actual finishes fall after the stored planned finish, {timing['finish_comparisons'].get('Earlier',0)} are earlier, and {timing['finish_comparisons'].get('Same day',0)} match. These are calendar-date comparisons, <strong>not</strong> critical-path delay days: baselines may have been revised and the dependency network is absent.</p>
<div id="finishes-chart" class="chart" role="img" aria-label="Counts of earlier, same-day and later work-package finish dates"><p class="caption">Loading source-derived finish-date comparison…</p></div>
<div class="banner">The program actual-finish field says {cell(summary['program_actual_finish'])}, but {timing['leaf_finishes_after_program_finish']} work package records an actual finish after it. The latest is {cell(timing['latest_leaf_actual_finish'])}. All 685 report 100% complete. Neither value alone proves field acceptance, safety readiness, invoice finality or formal project closeout.</div></section>
<section id="controls"><h2>Control-account breakdown, without double-counting</h2><p>All {len(controls)} current parent accounts appear below, ordered from most adverse to most favorable cost variance. Negative CV indicates AC exceeds EV; zero-budget actual-bearing accounts require particular review. Costs cannot be assigned to individual work packages without a supported cost allocation.</p>
<div class="table-wrap"><table><thead><tr><th>Account / WBS / charge</th><th>Packages</th><th>BAC</th><th>EV</th><th>AC</th><th>CV</th></tr></thead><tbody>{controls_rows}</tbody></table></div></section>
<section id="plan"><h2>Full plan forward: decisions, owners and acceptance gates</h2><p>Relative windows are <em>recommended planning targets after owner approval</em>, not actual commitments or a new construction schedule. Steps can overlap only after their evidence gates are met.</p>
{steps_html}
<h3>Priority action register</h3><div class="table-wrap"><table><thead><tr><th>Priority</th><th>Focus</th><th>Role</th><th>Next action</th><th>Evidence required</th></tr></thead><tbody>{actions_html}</tbody></table></div>
<p class="note">No Pi command, scan, inference job, native cutover, schedule mutation or active mission was run for this report. AI Governor, field and safety authorities are not substituted by analysis. Existing FPE import, variance, baseline and Monte Carlo surfaces were assessed; direct BKCP ingestion, correct leaf actual-cost grain, a verified successor dependency network and approved distributions are not available in this source. No simulation was run or invented.</p></section>
<section id="packages"><h2>All 685 work packages</h2><p>Search this complete, source-derived register by activity ID, WBS, charge number or description. An actual-cost value of zero on the work-package record is <strong>not</strong> evidence of zero incurred cost: actuals are stored at the control-account level. The companion CSV preserves every row shown here.</p>
<label for="package-search">Find a work package</label><input class="search" id="package-search" type="search" placeholder="Description, WBS, activity ID or charge number" autocomplete="off">
<div id="package-count" class="note" aria-live="polite">685 of 685 work packages shown</div><div class="table-wrap"><table><thead><tr><th>Activity / description</th><th>WBS / charge</th><th>BAC</th><th>Earned</th><th>Percent</th><th>Planned finish</th><th>Actual finish</th><th>Calendar delta</th></tr></thead><tbody id="package-rows"></tbody></table></div>
<noscript>The searchable register needs JavaScript; the companion work_packages.csv contains all 685 rows.</noscript></section>
<section id="provenance"><h2>Provenance, missingness and reproducibility</h2><p>The original 2.5 MB .bkcp is an OLE compound document with gzip-compressed table streams. Source metadata reports SQL Server and Cobra build {cell(summary['source']['metadata']['ProductBuildNumber'])}. {counts['streams']} streams were inventoried; {counts['parsed_business_tables']} business tables and {counts['parsed_business_rows']:,} business rows decoded; {counts['private_tables_excluded']} access/configuration tables were inventoried but excluded from the analysis output. All 685 source work packages and 20 parent accounts are included; no sampling was applied to the register.</p>
<p>Source-file SHA-256: <code>{h(summary['source']['sha256'])}</code>. This is an exact-byte checksum, <strong>not a source signature, CRTA receipt, authorization or independent validation of the underlying records</strong>. Backup created {cell(summary['source']['backup_created'])}; the project status in its program row is {cell(summary['status_date'])}. This is a dated snapshot, not live site data.</p>
<h3>Exceptions to resolve</h3><ul>{findings_html}</ul>
<p class="note">The companion evidence package includes the plan, decimal-exact analysis JSON, all 685 package records, 20 control accounts, historical linked snapshots with coverage counts, six timephase-class summaries, a parsed-stream inventory, a field dictionary, and scope notes. The uploaded original remains unchanged. Rates and calendars exist in the source but were not treated as approved successor rates or working-day calendars.</p>
<p><strong>Methods:</strong> source BAC = program BAC; PV = BCWS; EV = BCWP; AC = ACWP; CV = EV − AC; SPI = EV ÷ PV when PV&gt;0; CPI = EV ÷ AC when AC&gt;0. Monetary arithmetic uses Python Decimal on source text. No per-package AC is allocated. All current control accounts reconcile to program totals; dated subset graphs retain their partial-coverage warning. This report is analytical, not regulatory or contractual approval.</p></section>
<footer>Guardian Posse · Forward Plan Engine case study · X-326 historical snapshot · analysis source {h(summary['source']['sha256'][:20])}… · Embedded chart runtime SHA-256 {h(runtime['sha256'])}. Source-bound results only; human review required.</footer></main>
"""

html += f'<script>{runtime_bytes.decode("utf-8")}</script>\n'
for name, builder, data in embedded:
    safe_data = data.replace("<", "\\u003c")
    html += f'<script type="application/json" id="{name}-data">{safe_data}</script>\n'
    html += f'<script>const build_{name} = ({builder});</script>\n'
html += f'<script type="application/json" id="packages-data">{jsdata(packages)}</script>\n'
html += """<script>
const packages = JSON.parse(document.getElementById('packages-data').textContent);
const tbody = document.getElementById('package-rows');
const input = document.getElementById('package-search');
function renderPackages() {
  const q=input.value.trim().toLowerCase();
  const subset=q ? packages.filter(p=>[p.activity_id,p.name,p.wbs,p.clin,p.charge_number].some(x=>String(x).toLowerCase().includes(q))) : packages;
  const frag=document.createDocumentFragment();
  for(const p of subset){
    const tr=document.createElement('tr');
    const vals=[p.activity_id+' · '+p.name,p.wbs+' / '+p.charge_number,
      '$'+Number(p.BAC).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),
      '$'+Number(p.EV).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),
      p.percent_complete+'%',p.planned_finish||'—',p.actual_finish||'—',
      p.finish_delta_calendar_days===null?'—':String(p.finish_delta_calendar_days)+' days'];
    for(const [i,value] of vals.entries()){ const td=document.createElement('td'); td.textContent=value; if(i===2||i===3)td.className='num';tr.appendChild(td); }
    frag.appendChild(tr);
  }
  tbody.replaceChildren(frag);
  document.getElementById('package-count').textContent=subset.length+' of '+packages.length+' work packages shown';
}
input.addEventListener('input',renderPackages); renderPackages();
function chartTheme(){try{const t=window.parent.replitPreviewColorScheme;if(t==='dark'||t==='light')return t==='dark'?'AttaDark':'AttaLight';}catch(_){} return window.matchMedia('(prefers-color-scheme: dark)').matches?'AttaDark':'AttaLight';}
const handles=[];
document.documentElement.dataset.theme=chartTheme()==='AttaDark'?'dark':'light';
async function renderCharts(){
  for(const name of ['accounts','history','finishes']){
    const el=document.getElementById(name+'-chart');
    try{
      if(!window.AttaChartPreview)throw Error('Chart runtime unavailable; numeric tables and notes remain accessible.');
      const builder={accounts:build_accounts,history:build_history,finishes:build_finishes}[name];
      const data=JSON.parse(document.getElementById(name+'-data').textContent);
      el.replaceChildren();
      const handle=await AttaChartPreview.render({el,data,builder,theme:chartTheme()});
      handles.push(handle);handle.setTheme(chartTheme());
    }catch(e){ el.textContent='Chart unavailable: '+String(e.message||e)+'. Refer to the adjacent source figures and companion CSV.';el.classList.add('chart-error'); }
  }
}
renderCharts();
function updateTheme(){document.documentElement.dataset.theme=chartTheme()==='AttaDark'?'dark':'light';for(const h of handles)h.setTheme(chartTheme());}
window.addEventListener('replit:simple-html-preview:theme-change',updateTheme);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',updateTheme);
</script></body></html>"""

html_path = DELIVERY / "X326-forward-plan-demonstration.html"
html_path.write_text(html, encoding="utf-8")
if html_path.stat().st_size > 5_242_880:
    raise ValueError("Report exceeds 5 MiB limit")
with zipfile.ZipFile(DELIVERY / "X326-source-evidence.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for path in sorted(DELIVERY.iterdir()):
        if path.suffix in {".csv", ".json", ".md"} or path == html_path:
            z.write(path, path.name)
print(f"Report {html_path.stat().st_size:,} bytes; evidence package {sum(p.stat().st_size for p in DELIVERY.iterdir() if p.is_file()):,} bytes unpacked.")
