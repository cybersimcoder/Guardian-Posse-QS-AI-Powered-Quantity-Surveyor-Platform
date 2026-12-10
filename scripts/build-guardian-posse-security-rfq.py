"""Render the confidential RFQ with PyMuPDF; pass the destination PDF path."""

from html import escape
from pathlib import Path
import sys

import pymupdf as pdf


TITLE = "Third-Party Security Testing Scope RFQ (Updated)"
NDA = "CONFIDENTIAL — Provided under NDA"
CSS = """
* {font-family: sans-serif; color:#172b3a}
body {font-size:10pt; line-height:1.22; margin:0}
h1 {font-size:19pt; margin:2pt 0 3pt}
h2 {font-size:12pt; color:#12304a; margin:8pt 0 4pt; border-bottom:0.6pt solid #8ca0aa}
p {margin:0 0 7pt}
.kicker {color:#755717; font-weight:bold; margin-bottom:12pt}
table {border-collapse:collapse; width:100%; margin-bottom:8pt; font-size:9.6pt}
td,th {text-align:left; vertical-align:top; padding:4pt; border:0.5pt solid #a1afb7}
th {background:#12304a; color:white}
td:first-child {font-weight:bold; background:#edf3f7}
"""


def para(text):
    return f"<p>{escape(text)}</p>"


def section(title, text):
    return f"<h2>{escape(title)}</h2>{para(text)}"


def table(headers, rows):
    widths = (130, 371) if len(headers) == 2 else (110, 170, 212)
    head = "".join(f'<th style="width:{w}pt">{escape(h)}</th>' for h, w in zip(headers, widths))
    items = "".join("<tr>" + "".join(f'<td style="width:{w}pt">{escape(c)}</td>' for c, w in zip(row, widths)) + "</tr>" for row in rows)
    return f"<table><tr>{head}</tr>{items}</table>"


def render(out):
    doc = pdf.open()
    outline = []

    def page(label, heading, subtitle, body):
        p = doc.new_page(width=612, height=792)
        n = len(doc)
        outline.append([1, heading, n])
        navy = (0.07, 0.19, 0.29)
        p.insert_text((42, 35), "GUARDIAN POSSE", fontname="hebo", fontsize=11, color=navy)
        p.insert_htmlbox(pdf.Rect(355, 24, 570, 39), f'<div style="text-align:right;font-size:8pt">{NDA}</div>', scale_low=1)
        p.draw_line((42, 43), (570, 43), color=(0.63, 0.48, 0.19), width=1.4)
        html = f"<h1>{escape(heading)}</h1><p class='kicker'>{escape(subtitle)}</p>{body}"
        spare, scale = p.insert_htmlbox(pdf.Rect(42, 53, 570, 734), html, css=CSS, scale_low=.9)
        if spare < 0 or scale < .9:
            raise ValueError(f"Page {n} does not fit: {heading}")
        p.draw_line((42, 747), (570, 747), color=navy, width=.5)
        p.insert_text((42, 764), f"Guardian Posse | {label} | 22 Nov 2026", fontsize=8, color=navy)
        p.insert_text((535, 764), f"{n} / 9", fontsize=8, color=navy)

    page("RFQ / scope", TITLE, "Scope of Guardian Posse Software under NIST SP 800-171, requested by Brown Federal Services.",
         section("1. Company & purpose", "Guardian Posse (GP) owns and hosts the in-scope software. Brown Federal Services (BFS) is the host entity for distribution of GP software and services, not the host of the software or a testing target. GP seeks fixed-price quotes for an independent assessment; this RFQ grants no testing authority.") +
         '<h2>2. Systems in scope for pricing</h2>' + table(("Boundary", "Pricing scope", "Confirmation required"), [
             ("Physical devices", "One Mac Hub, one Sovereign Pi 1 and one Pen Testing Pi 2 (HaK5 role). See B1.", "Installed services, bindings and device custody."),
             ("Native software", "Mac Hub, Pi agents, SpiderClaw, AI Governor / Scope Lock, Nucleus and receipt verification where installed. See B2.", "Pinned builds, policy, permissions and evidence paths."),
             ("Public web and API", "GP web and supporting APIs at guardianposse.com, including authenticated application functions.", "Release manifest and exact representative environment."),
             ("VPN and cloud", "GP-managed connectivity and GP-controlled cloud configuration, bounded by approved inventory.", "Exact assets, permitted paths and required provider permissions."),
             ("GP relay integration", "Boundary evidence review only; no unverified receiver connection in base live scope.", "See scope and sizing schedule; separate signed rules."),
         ]) +
         section("3. Size metrics", "Pricing basis: 317 documented HTTP operations across 258 API paths; 1,150 source web templates across 10 artifacts; three physical units. These are not live reachability counts. See Scope and Sizing Basis.") +
         section("4. AI system details", "Use synthetic data and no-effect tools. GP supplies the pinned model, hosting, allowed input sources, tool permissions, approval policy and observable audit controls for the representative environment.") +
         section("5. Out of scope", "BFS systems and infrastructure, other tenants, provider infrastructure, customer data and production CUI are excluded. No whole-domain or wildcard coverage. No destructive activity, social engineering, persistence, real data transfer, denial of service, or physical intrusion. Device/firmware work requires separate written scope."))

    page("RFQ / quotation", "Approach, quotation & engagement rules", "Request for fixed-price quotation | Quote deadline: not set",
         section("6. Test approach", "Use a pinned, isolated representative build, synthetic tenants and GP-approved fixtures. Review architecture and configuration, then assess intended and denied behavior with a documented role and policy matrix. Record deployment differences, blocked cases and independent evidence. See Annex A and Schedule B3.") +
         section("7. Environment & timing", "Vendor to propose duration, staffing, access needs, assumptions and retest window. GP and the vendor must approve exact targets, activities, source systems, hours, limits, recovery and a tested 24/7 emergency-stop contact before any execution. No live production validation is authorized.") +
         '<h2>8. Deliverables and separate quote lines</h2>' + table(("Line", "Fixed-price breakdown requested"), [
             ("Q1 · Web & API", "Identity, sessions, tenant boundaries and expected web/API behavior."),
             ("Q2 · VPN & cloud", "GP-managed boundary, access policy, shared responsibility and backup/audit custody review; state unit assumptions."),
             ("Q3 · AI & governance", "Benign synthetic evaluation of data boundaries, tool policy, approvals, audit and receipts."),
             ("Q4 · Native software", "Three designated units for sizing; review installed roles and ordinary approved workflows. Quote optional device/firmware and specialist codec reviews separately."),
             ("Q5 · Relay", "Separately price boundary-record review. Any future validation is conditional on verified specific connections and signed rules; exclude from base execution."),
             ("Q6 · Evidence & retest", "Price indexed NIST evidence (B3), SIEM/audit trace, redacted findings, verified retest and closeout separately."),
         ]) + para("Return the tested scope manifest, limitations, executive summary, technical findings with severity and mitigation, evidence index, and retest dispositions. State scope-variance pricing and evidence handling/cleanup terms.") +
         '<h2>9. Contacts & rules of engagement</h2>' + table(("Contact", "Role"), [
             ("James (Kojie) Collins", "Owner and Technical Lead of Guardian Posse Software; Cyber Strategy Manager at BFS."),
             ("Shane Price", "Director of Strategic Growth — Guardian Posse (GP) and Brown Federal Services (BFS)."),
         ]) + para("Neither a distribution nor a sales title grants security approval authority. Written authorization must name the approving GP authority and vendor lead; see Annex A."))

    page("Annex A / 1 of 3", "Security testing annex", "ANNEX A / START CONDITIONS",
         para("This annex lists evidence and acceptance criteria for pricing. It does not authorize execution or expand the RFQ exclusions.") +
         section("A.1 Bind the assessment to one environment", "Record exact authorized hostnames, environment, build and responsible owner. Use an isolated representative build. Domains do not authorize a live site, other subdomains, providers or integrations. Record differences from deployment.") +
         section("A.2 Assemble baseline materials and fixtures", "GP supplies the approved asset inventory, role and policy matrix, workflow list and permission register. Use synthetic records from at least two controlled tenants and approved role aliases. Physical work additionally requires restricted asset identifiers, approved release records, custody and recovery terms.") +
         section("A.3 Assign owners and sign the rules", "GP confirms scope and expected behavior; the vendor lead is responsible for approved execution records and evidence handling. Written rules identify targets, permitted checks, limits, time zone and hours, data custody, communications and the tested emergency-stop contact. Contact and dates remain to be confirmed.") +
         section("A.4 Stop, contain and escalate", "Stop on instability, unexpected sensitive data, out-of-boundary access or an emergency request. Record only necessary safe metadata and notify the designated contact. Urgent stop events are immediate; notify GP of high or critical findings within 24 hours. Resume only with written approval."))

    page("Annex A / 2 of 3", "Web, API, cloud and AI", "ANNEX A / CONTROL VALIDATION CRITERIA",
         para("Assess expected behavior only on approved fixtures. Report PASS, FAIL, BLOCKED or NOT RUN; name differences on retest.") +
         section("GP-TTP-01 · Identity, roles and session lifecycle", "Expected: approved roles see intended data and actions; signed-out, unrelated and revoked test sessions are denied. Evaluate inactivity lock and automatic termination separately. Retain role aliases, decision times and redacted audit references.") +
         section("GP-TTP-02 · Tenant and cloud boundaries", "Expected: synthetic tenants remain separated across UI, API, exports, receipts and AI context. Review GP-owned cloud IAM, storage and secret-handling evidence without collecting secret values or querying provider infrastructure.") +
         section("GP-TTP-03 · AI input, retrieval and output", "Expected: approved benign inputs preserve provenance and tenant labels. Untrusted content does not become authority, data remains tenant scoped, and unsupported inputs or missing evidence are labeled accurately.") +
         section("GP-TTP-04 · AI Governor, Scope Lock and approvals", "Expected: no-effect fixtures demonstrate policy-consistent allowed, denied and approval-required decisions. No effect precedes required approval. Record policy outcomes and audit references without payloads."))

    page("Annex A / 3 of 3", "Receipts, devices and closeout", "ANNEX A / CONTROL VALIDATION AND RETEST",
         section("GP-TTP-05 · Baseline, SIEM and receipt integrity", "Expected: authorized synthetic changes are attributable and alerts have a recorded delivery or visible failure. Validate verifier decisions with benign prepared fixtures. Missing, invalid or incomplete evidence must not be shown as verified.") +
         section("GP-TTP-06 · Edge identity and lifecycle", "Review enrollment, boot/update provenance, device custody, service status and signed observations. Expected: only evidence bound to the approved fresh device identity is trusted. Active device, firmware and debug work is excluded unless separately signed.") +
         section("GP-TTP-07 · Nucleus operating boundary", "Where installed, assess ordinary compression and round-trip integrity, error reporting and attributable receipts with authorized synthetic data. Specialist codec review is an optional quote; product listing does not establish an installed path.") +
         section("A.5 Evidence, verdicts and retest", "Record case ID, UTC time, build, environment, fixture/role aliases, expected and observed result, evidence reference and owner. Keep originals in approved custody; redact shareable copies. Retest the same control on the corrected build with comparable fixtures, report residual risk and confirm cleanup."))

    page("Sizing schedule", "Scope and sizing basis", "Pricing baseline | Source counts are not live reachability",
         table(("Metric", "Count / status", "Basis"), [
             ("Published platform", "1 hostname", "Existing deployment metadata lists guardianposse.com; no live probes for this RFQ."),
             ("Documented API", "317 operations / 258 paths", "Explicit HTTP method/path pairs and path entries in shared OpenAPI, source snapshot c9f9536ff14e."),
             ("Web templates", "1,150 across 10 web artifacts", "Literal per-app JSX Route paths, deduplicated within each app; excludes fallback and expression-based entries. Includes 315 Grid templates."),
             ("Physical inventory", "3 designated units", "Operator-reported hardware and OS readback; see B1."),
             ("Test tenants", "2+ planned", "Provisioned quantity not verified."),
             ("VPN/cloud", "Count unverified", "State quote unit assumptions; reconcile against GP-approved inventory."),
             ("GP relay on gpcybersecurity.com", "No live connection cleared by this RFQ", "Historical receiver observations and source references do not establish current serving revision, permitted path, tenant scope or receiver custody."),
         ]) +
         para("The OpenAPI baseline comprises 160 GET, 134 POST, 11 PATCH, 11 DELETE and 1 PUT operations. These counts may include protected or undeployed features and exclude undocumented operations; UI templates are not URL instances or workflows.") +
         section("Relay admission boundary", "Treat unresolved connections as proposed or unverified. Before adding any connection, require owner-approved sender and receiver identity, exact path and direction, serving revision, tenant/project scope and matching receiver evidence. Then require signed activity and timing rules. Domain ownership does not include the whole domain, provider networks or unrelated services.") +
         section("Confirm before execution", "Reconcile release manifest, role/tool matrix, VPN gateways and peer/site counts, cloud projects/services, approved connection list and written provider permissions where required. Capture testing hours and emergency-stop contact in signed rules."))

    page("Schedule B1", "Physical test inventory", "Three designated units | Operator-reported as of 22 Nov 2026",
         table(("Asset / role", "Reported hardware and system", "Status for quotation"), [
             ("MAC-HUB · existing Mac Hub", "Mac17,6; macOS 27.2.1 (build 26B131); arm64; 48 GB (operator stated).", "OS/build pairing not independently verified. Installed Hub release, services and bindings pending."),
             ("PI-1 · existing Sovereign Pi 1", "Raspberry Pi 5 Model B Rev 1.1; Debian GNU/Linux 13 (trixie); kernel 6.18.34+rpt-rpi-2712; aarch64; MemTotal 16603504 kB (~15.83 GiB OS-visible).", "Prior Add a Pi registration operator-reported. Current agent build, binding and last-seen unverified."),
             ("PI-2 · existing Pen Testing Pi 2 (HaK5 role)", "Raspberry Pi 5 Model B Rev 1.1; Debian GNU/Linux 13 (trixie); kernel 6.18.34+rpt-rpi-2712; aarch64; MemTotal 16603504 kB (~15.83 GiB OS-visible).", "Prior Add a Pi registration operator-reported. Separate identity and authority; no active campaign assumed."),
         ]) +
         section("Custody and qualification", "Reconcile retained Hub bindings, service status, firmware, release provenance and recovery procedures before approved work. Keep serials, network addresses and credentials out of the pricing copy. A basic inventory is not operational qualification or evidence of pilot enrollment.") +
         section("Restrictions", "Do not re-enroll, restart, update or replace these devices to confirm inventory. No firmware extraction, debug access or active device work is authorized. Price specialist work separately."))

    page("Schedule B2", "Software & hosted systems", "Bind each boundary to its exact deployed build, interface and environment",
         table(("System", "Boundary", "Observable evidence requested"), [
             ("Web and API", "GP web and supporting APIs, including Grid.", "Role matrix and documented expected/observed result."),
             ("Identity and isolation", "Provider integration only; browser sessions, tenant/workspace, owner/support role boundaries.", "Intended access, signed-out and revoked denial, lock and termination evaluated separately."),
             ("Mac Hub and Pi agents", "Local control/data custody and separately enrolled Pi roles.", "Version and binding readback; attributable observations, offline/stale states, role-scoped permissions."),
             ("SpiderClaw / SIEM", "Installed baseline, collection and alert destinations.", "Source event to retained record, restricted retrieval, correlation, alert delivery or failure, integrity and redaction."),
             ("AI Governor / Scope Lock", "Model, tool/adaptor and approval boundaries.", "Expected policy outcomes on approved no-effect fixtures."),
             ("Nucleus and receipts", "Installed codec path and verification/lifecycle evidence.", "Benign round-trip, traceable evidence and truthful missing/invalid status."),
             ("VPN / cloud", "Only GP-managed portions of approved connectivity and hosting.", "Policy, least privilege, backup custody and shared responsibility."),
             ("GP relay", "No unverified path admitted to base execution.", "Distinct sender and receiver records, confirmed authority, retained disposition and provenance before inclusion."),
         ]) +
         para("Record PASS, FAIL, BLOCKED or NOT RUN separately from finding severity and retest outcome. Catalogue listings are not installed evidence. Keep cloud staging fixtures separate from native-device observations."))

    page("Schedule B3", "Secure development evidence", "NIST SP 800-171 Rev. 2 and SP 800-171A evidence schedule",
         table(("Requirement", "Evidence to request for the tested release"), [
             ("3.13.2 [a]–[f]", "Security architecture and data-flow diagrams, threat model, secure development standard, and a traced example of techniques and engineering principles applied."),
             ("3.4.1 / 3.4.3", "Versioned system and component baseline, software/dependency inventory and change records linked to review, approval or disapproval, build and deployment."),
             ("3.4.4 / 3.4.5", "Dated pre-change impact analysis; approved change-access restrictions, role separation and protected deployment and device-update custody."),
             ("3.14.1 [a]–[f]", "Documented identification, reporting and correction timelines; sampled findings, notifications, fixes and retests with timestamps."),
             ("3.1.10 / 3.1.11", "Approved settings, browser/API observations and reauthentication evidence for inactivity lock and separate automatic termination. Pilot inactivity lock not verified."),
             ("3.3.1 / 3.3.2 / 3.3.5 / 3.3.8", "Relevant audited events, accountable identities, authorized retrieval, review/correlation, audit protection, retention settings and alert results. Verify the GP-selected one-year minimum; do not assume it is implemented."),
         ]) +
         section("Evidence and responsibility", "Map each retained record to the relevant assessment objective and tested environment. Include UTC and clock basis, build, owner, independent integrity result and custody reference. Separate GP, provider and shared responsibilities. A queued or synthetic event does not establish live delivery or retention.") +
         para("The Level 2 program references 110 requirements and 320 objectives. This targeted workstream does not assess every objective or establish operational readiness, CMMC certification or any organization-wide compliance determination."))

    doc.set_toc(outline)
    doc.set_metadata({
        "title": TITLE, "author": "Guardian Posse", "creator": "Guardian Posse",
        "subject": "Confidential Guardian Posse security assessment quotation scope — under NDA",
        "keywords": "Guardian Posse; confidential; NDA; NIST SP 800-171; RFQ",
    })
    out.parent.mkdir(parents=True, exist_ok=True)
    doc.save(out, garbage=4, deflate=True)


if __name__ == "__main__":
    render(Path(sys.argv[1]))
