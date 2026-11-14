#!/usr/bin/env python3
"""Build a review-only HTML architecture and objective-level CSV from public sources.

Usage: python3 scripts/build-google-cloud-compliance-draft.py /tmp/gp-nist-171a.csv
The official CMMC guide's extracted text is retained alongside the document.
No cloud APIs, evidence stores, or application configuration are modified.
"""
import csv
import hashlib
import html
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/compliance"
SOURCE = OUT / "sources/cmmc-level2-assessment-guide-v2.13-extracted.txt"
DATE = "2026-11-14"
GUIDE = "https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf"
NIST = "https://csrc.nist.gov/files/pubs/sp/800/171/a/final/docs/sp800-171a-assessment-procedures.csv"
NIST_PDF = "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171a.pdf"

# Proposed family-level allocation only. Each objective remains unassessed.
# (family, allocation, accountable role, Google portion, GP portion, evidence)
FAMILIES = {
    "3.1": ("Access Control", "SHARED", "Identity and application owners",
            "Operate covered IAM, network and hosting control mechanisms.",
            "Authorize people, processes and devices; enforce application roles, CUI flows, remote access and external connections.",
            "Approved user/device lists; role matrix; IAM and app settings; negative-access tests; access reviews."),
    "3.2": ("Awareness and Training", "CUSTOMER", "Security and personnel leads",
            "Provider workforce controls may support its own boundary only.",
            "Train GP users and privileged roles; document insider-threat awareness and role-specific duties.",
            "Approved training content, attendance, role assignments and interviews."),
    "3.3": ("Audit and Accountability", "SHARED", "Security operations and application owners",
            "Operate covered logging infrastructure and provide documented provider logs.",
            "Select events; enable applicable Data Access logs; capture accountable app actors; review and alert; protect time and retention.",
            "Event-selection policy; sink/exclusion settings; one-year retention settings; sample actor events; alert delivery and retrieval tests."),
    "3.4": ("Configuration Management", "SHARED", "Platform and release owners",
            "Maintain covered infrastructure and managed-service platform configuration.",
            "Own VM guest OS, application dependencies, baselines, inventory, approvals, restrictions and change tests.",
            "Approved baselines; inventory; release provenance; patch records; configuration diffs and rollback tests."),
    "3.5": ("Identification and Authentication", "SHARED", "Identity owner",
            "Operate covered identity mechanisms; applicable provider identity duties require CRM evidence.",
            "Bind human/service identities; configure MFA and authenticators; manage enrollment, revocation and app sessions.",
            "Identity lifecycle records; MFA enforcement and recovery tests; service-account inventory; session settings."),
    "3.6": ("Incident Response", "SHARED", "Incident commander",
            "Perform covered provider incident response and documented notification/cooperation commitments.",
            "Maintain incident team, reporting access, exercises, detection, preservation, DoD reporting and provider escalation.",
            "Approved response plan; exercise report; reporting-access validation; provider contacts; preservation and escalation tests."),
    "3.7": ("Maintenance", "SHARED", "Platform and endpoint owners",
            "Maintain covered physical infrastructure and managed-service components.",
            "Authorize and supervise customer maintenance; control tools, personnel and remote sessions; patch the VM guest OS.",
            "Maintenance procedure; approvals; remote MFA records; tool controls; service and patch records."),
    "3.8": ("Media Protection", "SHARED", "Data custodian",
            "Document covered provider storage-media handling and sanitization.",
            "Control CUI media, exports, backups, removable media and local printouts; authorize disposal and restore.",
            "Media inventory; handling policy; export approvals; backup/restore records; sanitization evidence."),
    "3.9": ("Personnel Security", "CUSTOMER", "Personnel and identity leads",
            "Provider workforce screening applies only to provider personnel and its stated scope.",
            "Screen GP personnel and promptly update access on transfer/termination.",
            "Screening and transfer/termination evidence metadata; access revocation tests; personnel interviews."),
    "3.10": ("Physical Protection", "SHARED", "Facilities and endpoint owners",
             "Candidate inheritance is limited to covered Google facilities/assets and exact objectives documented in the CRM.",
             "Identify authorized people and protect GP endpoints, offices, alternate work sites, visitors, access logs and access devices.",
             "Provider facility references; local site inventory; visitor/access records; alternate-site safeguards and interviews."),
    "3.11": ("Risk Assessment", "SHARED", "Security lead",
             "Assess covered provider infrastructure; expose only agreed assurance evidence.",
             "Assess organizational and application risk; scan deployed assets and dependencies; validate vulnerability handling.",
             "Approved risk methodology; dated risk assessment; authorized scan scope/results; treatment and retest evidence."),
    "3.12": ("Security Assessment", "CUSTOMER", "Compliance lead and system owner",
             "Supply applicable provider assurance references and responsibility matrices through approved access.",
             "Own SSP, boundary, periodic assessment and ongoing control monitoring. Requirement 3.12.2 is excluded from this engagement.",
             "Controlled SSP; scope and diagrams; assessment workpapers; monitoring records; independent review."),
    "3.13": ("System and Communications Protection", "SHARED", "Network and cryptographic owners",
             "Operate covered isolation, transport/storage encryption and managed-service security mechanisms.",
             "Configure network boundaries, egress, application isolation, keys, sessions and approved cryptographic modules end to end.",
             "Firewall/route exports; permitted-flow tests; TLS and module/version evidence; key policies; isolation tests."),
    "3.14": ("System and Information Integrity", "SHARED", "Security operations and platform owners",
             "Maintain covered provider infrastructure integrity and platform monitoring.",
             "Patch guest OS/application; monitor malware, alerts and unauthorized use; update defenses and verify response.",
             "Patch/scan history; endpoint protection settings; alert tests; monitoring coverage and response records."),
}

def clean(value):
    value = re.sub(r"\\([\[\]_*])", r"\1", value)
    return re.sub(r"\s+", " ", value).strip()

def family(ref):
    return ".".join(ref.split(".")[:2])

def build(nist_path):
    source_bytes = SOURCE.read_bytes()
    # The fetcher appends a marker outside each source chunk. Rejoin without
    # inserting whitespace: boundaries can split a word or markdown delimiter.
    text = source_bytes.decode().replace("\n…[truncated]\n", "")
    with open(nist_path, encoding="utf-8-sig", newline="") as f:
        source_rows = list(csv.DictReader(f))
    requirements = {
        row["Identifier"].strip(): row["Security Requirement"].strip()
        for row in source_rows
        if re.fullmatch(r"\d+\.\d+\.\d+", row["Identifier"].strip())
    }
    headings = list(re.finditer(
        r"^(?:#{1,6}\s+|\*\*)([A-Z]+)\.L[12]-(3\.\d+\.\d+)\s*[–—-]",
        text, re.M))
    assert len(headings) == len({m[2] for m in headings}) == len(requirements) == 110
    rows = []
    for i, heading in enumerate(headings):
        ref = heading[2]
        block = text[heading.end():headings[i+1].start() if i+1 < len(headings) else len(text)]
        assert "ASSESSMENT OBJECTIVES" in block, ref
        block = block.split("ASSESSMENT OBJECTIVES", 1)[1].split("POTENTIAL ASSESSMENT", 1)[0]
        objectives = re.findall(r"\\\[([a-z])\\\]\s*(.*?)(?=\\\[[a-z]\\\]|\Z)", block, re.S)
        assert objectives, ref
        fam, allocation, owner, provider, customer, evidence = FAMILIES[family(ref)]
        for letter, raw in objectives:
            objective = clean(raw)
            # Trailing formatting/footnote separators are not objective wording.
            objective = re.sub(r"\s*(?:\*{2,}|#{2,}).*$", "", objective).strip()
            assert objective and len(objective) < 2200, (ref, letter)
            excluded = ref == "3.12.2"
            rows.append({
                "document_id": "GP-GCP-SRM-DRAFT",
                "revision": "0.1",
                "family": fam,
                "requirement_id": ref,
                "requirement_text": requirements[ref],
                "objective_id": f"{ref}[{letter}]",
                "objective_text": "" if excluded else objective,
                "engagement_scope": "EXCLUDED_USER_SCOPE" if excluded else "IN_DRAFT_REVIEW_SCOPE",
                "proposed_allocation": "NOT_ALLOCATED_SCOPE_EXCLUDED" if excluded else allocation,
                "accountable_role_proposed": "" if excluded else owner,
                "google_candidate_portion": "" if excluded else provider,
                "guardian_posse_portion": "" if excluded else customer,
                "evidence_to_examine_proposed": "" if excluded else evidence,
                "interview_proposed": "" if excluded else f"{owner}; relevant provider liaison for any claimed inheritance.",
                "test_proposed": "" if excluded else "Design an objective-specific test against the approved deployed boundary; record expected and observed results. Family-level draft is not a completed test procedure.",
                "assessment_status": "NOT_REVIEWED_SCOPE_EXCLUDED" if excluded else "NOT_ASSESSED",
                "allocation_maturity": "NOT_APPLICABLE_TO_ENGAGEMENT" if excluded else "FAMILY_LEVEL_PROPOSAL_REQUIRES_OBJECTIVE_REVIEW",
                "inherited_status": "NONE_ASSERTED",
                "provider_crm_revision_and_exact_reference": "",
                "applicable_contract_clause_edition_and_rationale": "",
                "asset_service_feature_region_and_data_flow_reference": "",
                "evidence_id_version_source_date_integrity_and_storage": "",
                "observed_result_reviewer_and_review_date": "",
                "exceptions_and_freshness_limit": "",
                "source_url": GUIDE,
                "source_revision": "CMMC Level 2 Assessment Guide v2.13, September 2024",
                "requirement_text_source_url": NIST,
                "source_retrieved_date": DATE,
                "scope_note": "POA&M-related requirement retained by identifier only for baseline completeness; no objective review, allocation or entries." if excluded else "Proposed architecture only; no live deployment evidence examined.",
            })
    assert len(rows) == 320 and len({r["objective_id"] for r in rows}) == 320
    assert len({r["requirement_id"] for r in rows}) == 110
    assert sum(r["engagement_scope"] == "EXCLUDED_USER_SCOPE" for r in rows) == 3
    matrix_path = OUT / "google-cloud-responsibility-matrix-draft.csv"
    with matrix_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    provenance = {
        "document_id": "GP-GCP-SRM-DRAFT", "revision": "0.1", "date": DATE,
        "status": "DRAFT_NOT_ADOPTED_NOT_ASSESSED",
        "guide_url": GUIDE, "guide_revision": "v2.13 September 2024",
        "guide_extracted_text_sha256": hashlib.sha256(source_bytes).hexdigest(),
        "requirement_csv_url": NIST,
        "requirement_csv_sha256": hashlib.sha256(Path(nist_path).read_bytes()).hexdigest(),
        "normative_nist_procedures_pdf": NIST_PDF,
        "source_note": "Guide text extracted by web fetch; whitespace/markdown normalized. Verify quotations against the government PDF before adoption. NIST marks its 2018 publication withdrawn; it is used only for the Rev.2-aligned baseline, not as the latest general NIST standard.",
        "baseline_requirements": 110, "baseline_objectives": 320,
        "not_assessed_objectives": 317, "excluded_objectives": 3,
        "exclusion": "3.12.2 identifiers only; engagement excludes POA&M work, not the requirement's potential applicability.",
        "matrix_sha256": hashlib.sha256(matrix_path.read_bytes()).hexdigest(),
        "integrity_note": "Checksums identify these bytes; they are not signatures, source authenticity proofs, or compliance evidence.",
    }
    (OUT / "google-cloud-draft-source-record.json").write_text(json.dumps(provenance, indent=2) + "\n")
    render(rows)
    print(json.dumps({"requirements": 110, "objective_identifiers": 320,
                      "not_assessed": 317, "excluded": 3, "html_and_csv_written": True}))

def table(headers, data):
    def cells(values, tag):
        return "".join(f"<{tag}>{html.escape(str(value))}</{tag}>" for value in values)
    return ('<div class="scroll"><table><thead><tr>' + cells(headers, "th") +
            "</tr></thead><tbody>" + "".join("<tr>" + cells(row, "td") + "</tr>" for row in data) +
            "</tbody></table></div>")

def render(rows):
    family_table = table(
        ["Family / proposed allocation", "Google candidate portion", "Guardian Posse responsibility", "Proposed accountable role / evidence"],
        [(v[0] + " — " + v[1], v[3], v[4], v[2] + ". " + v[5]) for v in FAMILIES.values()])
    objective_examples = []
    for ident in ("3.1.1[a]", "3.1.1[d]", "3.3.1[a]", "3.3.1[b]",
                  "3.5.3[a]", "3.10.1[a]", "3.10.1[b]", "3.10.6[a]", "3.13.11"):
        candidates = [r for r in rows if r["objective_id"] == ident or
                      (ident == "3.13.11" and r["requirement_id"] == ident)]
        for row in candidates:
            objective_examples.append((row["objective_id"], row["objective_text"],
                                       row["assessment_status"], "No inheritance asserted; exact CRM, asset and evidence binding required."))
    examples = table(["Objective", "Official guide text, formatting normalized", "Status", "Review constraint"], objective_examples)
    body = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guardian Posse — Google Cloud Architecture and Responsibility Matrix Draft</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#edf1f5;color:#192b3e;font:16px/1.65 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:28px 24px 60px;background:white}h1{font-size:32px;line-height:1.2;max-width:850px}h2{font-size:24px;margin-top:40px}h3{font-size:19px}a{color:#125a91;overflow-wrap:anywhere}.eyebrow{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#536779}.notice{border-left:5px solid #a66a16;background:#fff7e7;padding:16px 20px}.decision{border-left:5px solid #236a69;background:#edf8f6;padding:16px 20px}.scroll{overflow-x:auto;margin:18px 0}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:11px;border:1px solid #d1dbe4;vertical-align:top;text-align:left;min-width:145px}th{background:#edf3f7}code,pre{overflow-wrap:anywhere}pre{white-space:pre-wrap;font:14px/1.6 ui-monospace,monospace;background:#eff4f8;padding:20px}summary{cursor:pointer;font-weight:650;padding:12px;background:#eff4f8}details{margin:12px 0;border:1px solid #d1dbe4}details>div{padding:14px}footer{margin-top:40px;border-top:1px solid #d1dbe4;padding-top:20px;font-size:13px;color:#536779}.small{font-size:14px}li{margin:7px 0}@media(max-width:600px){main{padding:20px 16px}h1{font-size:27px}h2{font-size:22px}}@media print{body{background:white}main{max-width:none;padding:0}h2,h3{break-after:avoid}tr{break-inside:avoid}.scroll{overflow:visible}td,th{min-width:0;font-size:10px;padding:5px}details{break-inside:avoid}}
</style></head><body><main>
<p class="eyebrow">Guardian Posse · Architecture and evidence engineering · 14 November 2026</p>
<h1>Google Cloud deployment architecture &amp; shared-responsibility draft</h1>
<div class="notice"><strong>DRAFT — NOT ADOPTED — NOT ASSESSED.</strong> This is a proposed design, not a deployed enclave, compliance determination, authorization or permission to transfer CUI. No Google Cloud resources, billing, IAM, application configuration or original evidence were changed. <strong>POA&amp;M work is excluded.</strong></div>
<p><strong>Document:</strong> GP-GCP-SRM-DRAFT · Revision 0.1 · Prepared 2026-11-14.
Business approver, system owner, security approver, evidence reviewer, approval date and effective date: <strong>not assigned / not approved</strong>. Proposed review trigger: before deployment or material contract, boundary, service or configuration changes; periodic cadence requires organizational approval.</p>
<p><strong>Purpose:</strong> select a defensible Google Cloud starting architecture and structure the responsibility review at exact assessment-objective level. A family-level proposal does not allocate or satisfy an individual objective.</p>
<nav aria-label="Document sections"><a href="#basis">Basis</a> · <a href="#architecture">Architecture</a> · <a href="#services">Services</a> · <a href="#dfars">DFARS</a> · <a href="#matrix">Responsibilities</a> · <a href="#objectives">Objectives</a> · <a href="#acceptance">Acceptance</a> · <a href="#sources">Sources</a></nav>

<h2 id="basis">1. Confirmed basis and unresolved applicability</h2>
<ul>
<li><strong>Confirmed:</strong> Google Cloud is the future target. The user delegated service selection for security, confirmed DFARS, required FedRAMP, selected a one-year minimum audit-log retention, and excluded POA&amp;M work.</li>
<li><strong>Project identity:</strong> the previously selected platform project is Guardian Posse Platform, <code>creatorvault-467515</code>. It is not the separate GP receiver. Its current inventory, organization/folder placement, billing, permissions and suitability for the boundary have not been verified in this review. Do not move that project or repurpose its contents automatically.</li>
<li><strong>Region candidate:</strong> <code>us-central1</code>, subject to exact service, feature, availability, backup and contract verification. A project is global; naming a U.S. region does not constrain every data path or global service.</li>
<li><strong>Not established:</strong> contract numbers/editions, modifications or deviations; CUI categories and handling/export restrictions; operation on behalf of government; required DoD impact level; authorized administrators; final system boundary; recovery objectives; provider CRM revisions.</li>
<li><strong>Baseline distinction:</strong> this draft uses the CMMC Level 2 guide's 110 Rev.2-aligned requirements and 320 objectives. DFARS applicability and the NIST revision incorporated by the actual contract must be determined separately. Do not silently replace the CMMC baseline with Rev.3 or represent a provider 800-53 mapping as objective-level 800-171 evidence.</li>
</ul>
<div class="decision"><strong>Recommended candidate:</strong> Assured Workloads <em>Data Boundary for FedRAMP High</em>. Google's CMMC guidance calls for this boundary and the CMMC Customer Responsibility Matrix. This is a design recommendation, not a conclusion that every DFARS contract requires FedRAMP High or that the GP application receives Google's authorization.</div>
<p>The High control package is premium and adds operating costs. Exact quotes, eligibility, organization setup and support terms remain unverified. FedRAMP High's stated support-personnel screening/location controls must not be paraphrased as a blanket U.S.-citizens-only or ITAR guarantee. If the contract requires DoD SRG IL4/IL5, export-controlled handling or additional personnel constraints, reselect and validate the correct package before deployment. Do not assume packages can simply be stacked.</p>

<h2 id="architecture">2. Proposed architecture and boundary</h2>
<pre aria-label="Proposed deployment topology">Managed GP endpoint + named human identity + MFA
  │ approved HTTPS connection; endpoint remains in assessment scope
  ▼
Controlled ingress / identity enforcement / approved TLS termination
  │ regional load-balancing and protection features require verification
  ▼
Private application subnet — Compute Engine pilot
  ├─ GP application + explicitly enabled background workers
  ├─ no public VM IP / no public SSH
  ├─ dedicated least-privilege workload identity
  ├─ private PostgreSQL: Cloud SQL candidate
  └─ private document storage: Cloud Storage candidate

Separate security/log project inside approved assurance boundary
  ◄─ cloud audit + app actor events + network/host security events
  └─ protected retention; reviewed alerts; incident preservation

Separate key/secrets administration and approved artifact pipeline
  └─ Cloud KMS/HSM, Secret Manager, release hashes and approvals

Default-restricted outbound paths
  └─ explicit destinations and purpose; no implicit external AI,
     email, voice, recruiting, relay or connector access</pre>
<p><strong>Organization structure:</strong> propose an Assured Workloads-controlled folder with separate production, security/log and key-administration projects. Keep nonproduction separate with synthetic data. Do not create names, IDs, cross-project grants or cross-perimeter routes until the organization/folder and billing plan is approved. Preserve the existing platform project and receiver separation.</p>
<h3>Why a private Compute Engine pilot first</h3>
<p>The existing API startup initializes multiple background schedulers, and application routes include local-file operations and subprocess use. A request-scaled serverless deployment is not assumed compatible. A hardened VM pilot preserves a conventional always-on process model while dependencies, persistence and worker leadership are inventoried. <strong>GP retains guest-OS patching, application security, service management and host-monitoring responsibilities.</strong> One VM is not a high-availability production design.</p>
<p>Cloud Run is a later candidate for verified stateless components, with durable external state and separately governed workers. Do not scale the current combined server horizontally without proving single-execution/leader locking, job recovery, session behavior and receipt ordering. GKE is not the default: no demonstrated requirement justifies adding its management surface. This is a compatibility-based starting decision, not proof that VMs are inherently more secure.</p>
<h3>Boundary and data handling</h3>
<ul>
<li>Cloud CUI assets, security-protection assets/data, identities, endpoints, offices, alternate sites, backups, administrative systems and external providers require explicit scope classification and data-flow references. No automatic inheritance for local Mac/Pi equipment.</li>
<li>Keep Replit development, the working source deployment, native Hub/Pis and the separate GP receiver outside the proposed cloud production boundary unless individually admitted. “Outside” is a proposed boundary choice, not an exclusion from assessment if they handle CUI or provide security protection.</li>
<li>Use authorized, reviewed release artifacts with no production credentials or customer data in source/build logs. Do not introduce CUI into this drafting workspace or copy live state here.</li>
<li>External identity, AI, billing, messaging, mail, maps, storage and connector services require individual data-flow, contractual and assessment review. Disable or deny unapproved paths in the candidate deployment; preserve the working environment unchanged.</li>
<li>Customer-managed keys limit key administration but do not prevent every provider access path or replace authorization. Confirm exact module, certificate, version, approved mode and application TLS boundaries where FIPS validation is required.</li>
</ul>

<h2 id="services">3. Candidate service decisions</h2>
<p>Google's supported-products page lists the following principal products for the High package. Listing is not final approval for every API, feature, region or data field. Cross-check current authorization scope, implementation guides, service exclusions and CRM before enabling each one.</p>
""" + table(
        ["Function / candidate", "Required configuration and evidence", "Decision state"],
        [
            ("Boundary — Assured Workloads / FedRAMP High", "Approved organization/folder; exact package and service allowlist; violation monitoring; documented support handling.", "RECOMMENDED; not enabled"),
            ("Runtime — Compute Engine", "Private VM; hardened supported OS; secure boot/integrity where supported; patching/EDR; restricted service account; least-privilege admin path.", "PILOT CANDIDATE; OS/runtime not qualified"),
            ("Database — Cloud SQL for PostgreSQL", "Private connectivity; approved version/extensions; encryption; IAM/database roles; tested backup/PITR and restore; audit coverage.", "CANDIDATE; migration/HA not approved"),
            ("Files — Cloud Storage", "No public access; uniform bucket access; approved location; scoped readers/writers; retention and incident holds; recovery tests.", "CANDIDATE; object migration not approved"),
            ("Network — VPC, firewall, approved regional load balancer, Cloud Armor / IAP where applicable", "No direct backend bypass; HTTPS and app authorization; restricted outbound proxy/firewall; authenticated admin access; DNS and flow tests.", "CANDIDATES; feature and ingress path verification required"),
            ("API perimeter — VPC Service Controls where supported", "Validate supported APIs and service agents; test cross-project/egress denials and approved flows. Not a general firewall or all-service protection.", "CANDIDATE; not a complete zero-egress claim"),
            ("Keys/secrets — Cloud KMS / Cloud HSM, Secret Manager", "Separate custodians; supported CMEK integrations; rotation/revocation; audited access; bootstrap/recovery testing.", "CANDIDATES; cryptographic module evidence pending"),
            ("Evidence — Cloud Logging / Monitoring / security tooling", "Select cloud, host and application events; actor linkage; enable relevant Data Access logs; route all selected sources; protect retention and alert delivery.", "CANDIDATES; no coverage or retention proven"),
            ("Release supply chain — Artifact Registry and approved build tooling", "Approved build environment; pinned dependencies; vulnerability results; artifact provenance; signed release verification and human promotion approval.", "CANDIDATES; existing pipeline not admitted"),
            ("AI and other integrations", "Verify exact service/model endpoint, region, data use, retention and contract terms; approve each transfer and identity.", "EXCLUDED FROM INITIAL DATA PATH unless separately approved"),
        ]) + """
<h3>Retention and recovery decisions</h3>
<p><strong>Audit logs:</strong> organization-selected minimum of one year, not a universal CMMC requirement. Select a concrete period of at least one calendar year (for example 366 days) at configuration approval; cover all selected sources, exclusions, regional storage, deletion permissions and retrieval tests. Diagnostic log rotation does not meet this commitment. Consider locked retention only after testing and explicit approval because it can be irreversible and incur charges.</p>
<p><strong>Incident evidence:</strong> maintain a separate preservation process. Under the reviewed 7012 clause, preserve affected images and relevant monitoring/packet-capture data for at least 90 days from submission of the incident report; longer applicable holds prevail. One-year audit retention neither replaces nor shortens that obligation.</p>
<p><strong>Recovery:</strong> owner-approved RPO/RTO and backup retention remain undecided. Regional HA and a second approved U.S. recovery location are options, not assumed requirements or verified services. Test data restoration, key availability, identity recovery, application receipt continuity and worker restart behavior before production admission.</p>

<h2 id="dfars">4. DFARS responsibility register — proposed</h2>
<p>Reference checked: published DFARS 252.204-7012, <strong>May 2024</strong> clause text. The executed contract, incorporated edition, deviations and flowdowns control; this is not a contract-applicability determination.</p>
""" + table(
        ["Clause / obligation", "Google portion to verify", "GP accountable duty / evidence"],
        [
            ("7012(b)(1), and 252.239-7010 if applicable", "Exact DoD SRG authorization, services, locations and support conditions.", "Contracts lead determines whether service is operated on behalf of government; obtain contracting direction and required impact level. FedRAMP High alone does not establish IL4/IL5."),
            ("7012(b)(2)(i)", "Provider control evidence and applicable responsibility mappings.", "Contracts/compliance lead verifies incorporated NIST revision and any authorized variance; system owner implements organizational and app requirements."),
            ("7012(b)(2)(ii)(D)", "Exact authorized offering; applicable FedRAMP package; accepted CSP obligations under (c)–(g).", "Contracts/system owner require and ensure the required provider security and commitments; preserve service-specific assurance references. Do not substitute SOC 2 or ISO for this basis."),
            ("7012(c) — rapid reporting", "Incident notice and cooperation commitments for the properly configured services.", "Incident commander prepares reporting access and current required credentials; reviews compromise and reports to DoD within 72 hours of GP discovery when triggered. Do not wait for provider confirmation or treat Google's notice as GP's report."),
            ("7012(d) — malicious software", "Provider preservation, coordination and assistance as applicable.", "Security lead isolates and submits malware to DC3 per DC3/contracting instructions; do not send malware to the contracting officer. Retain controlled submission evidence."),
            ("7012(e) — preservation", "Documented provider preservation and recoverable service evidence capabilities.", "Incident commander preserves affected system images and relevant monitoring/packet captures at least 90 days from report submission; test collection feasibility before runtime selection."),
            ("7012(f)–(g) — forensic access / damage assessment", "Contractual cooperation, access and provider evidence route.", "Incident commander/legal custodian coordinate lawful DoD access and damage-assessment information; maintain custody records and authorization."),
            ("7012(k)–(m) — lawful monitoring, other duties and flowdowns", "Applicable provider contractual instruments and restrictions.", "Contracts/legal and security leads confirm lawful monitoring, other reporting duties, downstream clause inclusion and incident-number escalation as applicable."),
            ("7019 / 7020 / 7021, FAR 52.204-21 and contract-specific requirements", "No provider authorization substitutes for GP obligations.", "Contracts lead verifies actual incorporated clauses, editions and deviations; determine assessment, score, access, affirmation and flowdown obligations. No SPRS score or certification is calculated here."),
        ]) + """

<h2 id="matrix">5. Shared-responsibility matrix — proposed allocations</h2>
<p><strong>Accountability rule:</strong> Guardian Posse remains accountable for its contractor system. “Shared” identifies different implementation portions, not transferable accountability. Google portions below are <strong>candidates pending exact provider evidence</strong>. No family, requirement or objective is marked inherited, MET or NOT MET. Roles are proposed; no named owner has accepted a duty.</p>
""" + family_table + """

<h2 id="objectives">6. Exact-objective register and review rules</h2>
<p>The companion CSV indexes <strong>110 requirements and 320 objective identifiers</strong> from the official Level 2 Assessment Guide v2.13. It includes the guide's objective wording, normalized only for whitespace/formatting, for <strong>317 unassessed objectives</strong>. The three 3.12.2 objectives are identifier-only scope-exclusion markers: no objective evaluation, responsibility assignment, corrective-action record or closure work is performed. This does not declare that requirement inapplicable to an eventual assessment.</p>
<p><strong>Draft maturity:</strong> the CSV repeats proposed family-level provider/customer duties and evidence categories for each applicable objective. Those are starting assignments, <em>not 317 independently validated implementation narratives or completed test procedures</em>. Exact provider allocation and deployed evidence fields are deliberately blank. Neither a placeholder nor missing evidence is scored as a confirmed deficiency.</p>
""" + examples + """
<h3>Required objective-by-objective completion procedure</h3>
<ol>
<li>Record the applicable contract clause, edition, scope rationale, requirement and exact objective; retain source revision and page/section.</li>
<li>Bind the objective to an identified asset, service/API/feature, region, identity, location and approved data flow. Split cloud and endpoint/site portions instead of assigning one blanket owner.</li>
<li>Enter the exact CMMC CRM revision/row, FedRAMP CRM/SSP reference and service configuration guide. Do not infer a provider implementation from product marketing or an unrelated 800-53 crosswalk.</li>
<li>Describe the GP implementation and name an accepted accountable role. Define objective-specific examine, interview and test steps with expected results, sample coverage and approved access.</li>
<li>Index approved evidence by ID, version, source, collection date, integrity reference, custody/storage, reviewer and freshness limit. Keep restricted packages and CUI in an approved repository, not this draft.</li>
<li>Record observed results and assess only under the governing methodology. Internal workpaper states distinguish unassessed, insufficient evidence, MET, NOT MET and justified not applicable; “shared” and “inherited” are not assessment findings. Do not calculate a score by counting these rows.</li>
</ol>
<p><strong>Physical example:</strong> for 3.10.1, Google's data-center restrictions may support only the exact provider-facility portion evidenced in the CRM. GP must still identify authorized individuals and demonstrate restricted access for its systems, equipment and operating environments. Alternate work sites under 3.10.6 require GP safeguards. A cloud-hosted application does not make endpoint or office physical protection automatically not applicable.</p>

<h2 id="acceptance">7. Controlled documentation and deployment acceptance</h2>
<ol>
<li><strong>Contracts and scope:</strong> approve clause/edition register, CUI categories, export restrictions, customer-versus-government operation and any required impact level; classify all relevant asset categories under the official scoping guide.</li>
<li><strong>Provider evidence:</strong> obtain the CMMC CRM, FedRAMP CRM, applicable SSP/authorization references, service-specific control mapping/configuration guides and DFARS commitments through approved provider access. Metadata may be used here; do not upload restricted packages.</li>
<li><strong>Architecture approval:</strong> accept the organization/folder/project plan, service/feature/location allowlist, endpoint/admin scope, dependency data-flow diagram, support conditions, cost estimate and key/identity ownership.</li>
<li><strong>Controlled package:</strong> prepare the system-specific SSP, asset inventory, boundary/data flows, adopted responsibility matrix, policies/procedures, evidence index, incident/preservation plan, assessment workpapers and approval/change history. Preserve originals and record which revisions supersede them.</li>
<li><strong>Synthetic qualification:</strong> build only after separate provisioning approval. Test unauthorized access, backend bypass, egress denial, key restrictions, logging attribution, one-year retention configuration/retrieval, incident collection, backup restore, scheduler leadership and receipt continuity without live CUI.</li>
<li><strong>Production gate:</strong> independently review exact-objective evidence, close open applicability decisions, approve costs and operations, qualify recovery/rollback and explicitly authorize data movement. No automatic transfer or deployment follows document approval.</li>
</ol>
<p><strong>Historical document:</strong> the earlier “Initial Shared Responsibility and POA&amp;M Review” predates the user's scope correction. It is retained as history only. This draft supersedes it for the present Google Cloud architecture/responsibility proposal; its excluded sections are not current deliverables. The historical DOCX drafts remain unmodified and unadopted.</p>
<h3>Approval record — intentionally unsigned</h3>
<p>System owner: unassigned · Security/compliance reviewer: unassigned · Contracts reviewer: unassigned · Deployment/budget approver: unassigned · Approved revision/date: none · Data-transfer authorization: none. Accepting this draft for review does not fill those roles or approve production operation.</p>

<h2 id="sources">8. Sources and provenance</h2>
<p>Public sources consulted on 2026-11-14. Live service authorization and applicable contract terms must be rechecked before adoption.</p>
<ol>
<li><a href="https://cloud.google.com/security/compliance/cmmc">Google Cloud CMMC guidance</a> — High data boundary and CMMC CRM.</li>
<li><a href="https://cloud.google.com/security/compliance/dfars">Google Cloud DFARS commitments</a> — applicable provider duties and customer responsibilities.</li>
<li><a href="https://docs.cloud.google.com/assured-workloads/docs/control-packages">Assured Workloads control packages</a> — package distinctions and support-personnel conditions.</li>
<li><a href="https://docs.cloud.google.com/assured-workloads/docs/supported-products">Supported products by control package</a> and <a href="https://docs.cloud.google.com/docs/security/compliance/fedramp-dod-compliance-scope">FedRAMP / DoD scope</a> — exact service/feature/region checks remain required.</li>
<li><a href="https://docs.cloud.google.com/docs/security/compliance/fedramp-implementation-guide">Google FedRAMP implementation guidance</a> — SSP/CRM access, service-specific guides and location caveats.</li>
<li><a href="https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.">DFARS 252.204-7012, May 2024 published text</a> — not a substitute for the incorporated contract edition.</li>
<li><a href="https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf">Official CMMC Level 2 Assessment Guide v2.13, September 2024</a> — objective source.</li>
<li><a href="https://dodcio.defense.gov/Portals/0/Documents/CMMC/ScopingGuideL2v2.pdf">Official CMMC Level 2 Scoping Guide</a> — scope must be established against its applicable revision.</li>
<li><a href="https://csrc.nist.gov/pubs/sp/800/171/a/final">NIST 800-171A 2018 publication page</a> and its <a href="https://csrc.nist.gov/files/pubs/sp/800/171/a/final/docs/sp800-171a-assessment-procedures.csv">assessment-procedures CSV</a> — requirement wording source. NIST marks that publication withdrawn/superseded; it is used here only to support the CMMC Rev.2-aligned baseline. The NIST PDF is normative if its supplemental CSV differs; verify quotations before adoption.</li>
</ol>
<p class="small">Source record: <code>google-cloud-draft-source-record.json</code>. Matrix: <code>google-cloud-responsibility-matrix-draft.csv</code>. Source checksums identify drafting inputs and outputs only; they are not signatures, proof of authenticity, operational evidence or assessor acceptance. No current cloud console inspection or organizational evidence assessment was performed.</p>
<footer>Prepared for review, not certification or legal advice. No POA&amp;M entries were created, edited, assessed or closed. No CUI, credentials or provider-restricted material was requested for this draft. No live environment was changed.</footer>
</main></body></html>
"""
    (OUT / "google-cloud-architecture-responsibility-draft.html").write_text(body)

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    build(sys.argv[1])
