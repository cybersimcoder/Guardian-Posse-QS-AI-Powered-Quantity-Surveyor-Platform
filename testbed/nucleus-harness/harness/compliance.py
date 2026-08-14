"""CMMC mapping: which practices the harness produces evidence toward.

HONEST FRAMING: a measurement/logging harness produces *evidence artifacts*
that support specific CMMC 2.0 / NIST SP 800-171 practices — primarily in
Audit & Accountability (AU) and Configuration Management (CM). Producing
evidence toward a practice is NOT the same as an organization being
certified. Whole control families (Access Control, Identification &
Authentication, Physical Protection, etc.) are out of scope for a harness
and are listed as Not addressed.
"""

from __future__ import annotations

from pathlib import Path

from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, Spacer

from . import pdfbase as pb

# (practice id, domain, title, how the harness contributes, status)
MAPPING = [
    ("AU.L2-3.3.1", "AU", "Create & retain system audit logs",
     "Every stage emits structured JSONL telemetry with timestamps, stage, event and fields; retained as a run artifact.",
     "Supported"),
    ("AU.L2-3.3.2", "AU", "Trace actions to individual users",
     "Records carry run/stage identity; mapping to an authenticated principal needs identity integration.",
     "Partial — Gated"),
    ("AU.L2-3.3.4", "AU", "Alert on audit logging failure",
     "Append-only writer flushes per event and re-verifies the chain; automated alerting hooks are not yet wired.",
     "Partial"),
    ("AU.L2-3.3.6", "AU", "Audit record reduction & report generation",
     "The harness reduces raw telemetry into the structured PDF report on demand.",
     "Supported"),
    ("AU.L2-3.3.8", "AU", "Protect audit information from unauthorized modification",
     "SHA-256 hash-chained records make tampering evident; a single head hash attests the whole log. An optional HMAC-SHA256 keyed chain (NEURPAC_TELEMETRY_HMAC_KEY) adds authenticity when enabled — dormant in committed demo runs, non-FIPS, single-env-var key custody.",
     "Supported (tamper-evidence; keyed authenticity optional)"),
    ("CM.L2-3.4.1", "CM", "Establish & maintain baseline configurations",
     "Codebook lifecycle logging captures version (hash), generation inputs, size and seed as a baseline record.",
     "Supported"),
    ("CM.L2-3.4.2", "CM", "Enforce security configuration settings",
     "Run config is pinned and recorded; enforcement (rejecting non-conforming runs) is reporting-only here.",
     "Partial"),
    ("CM.L2-3.4.3", "CM", "Track, review, approve & log changes",
     "Codebook refresh/rollback and config changes are logged with provenance; approval workflow is external.",
     "Supported (logging)"),
    ("CA.L2-3.12.1", "CA", "Periodically assess security controls",
     "Reproducible measurement runs provide repeatable assessment evidence.",
     "Supported (evidence)"),
    ("CA.L2-3.12.3", "CA", "Continuously monitor controls",
     "Drift/divergence metrics flag when live data diverges from the baseline corpus.",
     "Partial"),
    ("RA.L2-3.11.2", "RA", "Scan for & assess vulnerabilities",
     "The exposed-codebook work-factor analysis frames a recovery-risk assessment (illustrative coefficients).",
     "Partial — Illustrative"),
    ("SI.L2-3.14.1", "SI", "Identify & correct information flaws",
     "Bit-perfect SHA-256 restoration checks detect data-integrity faults in the encode/decode path.",
     "Supported (integrity)"),
    ("AC (3.1.x)", "AC", "Access Control family",
     "A measurement harness performs no access control.",
     "Not addressed"),
    ("IA (3.5.x)", "IA", "Identification & Authentication family",
     "No principal authentication in scope; required to fully satisfy AU.L2-3.3.2.",
     "Not addressed — Gated"),
]

STATUS_NOTE = (
    "<b>Status legend.</b> <b>Supported</b> = the harness produces a concrete evidence artifact for "
    "this practice. <b>Partial</b> = contributes evidence but requires additional controls/integration. "
    "<b>Gated</b> = blocked on AtomBeam exposing internals or on identity/access integration. "
    "<b>Not addressed</b> = outside a measurement harness's scope. Evidence toward a practice is "
    "<b>not</b> an attestation of organizational CMMC certification."
)


def generate(telemetry_summary: dict, path: Path) -> Path:
    st = pb.styles()
    story: list = []
    story += pb.title_block(
        "CMMC 2.0 / NIST SP 800-171 — Evidence Mapping",
        "How the NeurPac measurement harness's telemetry & logging support specific practices",
        st,
    )
    story.append(pb.banner(STATUS_NOTE, st))
    story.append(Spacer(1, 12))

    story.append(Paragraph("Telemetry evidence artifact (this run)", st["h2"]))
    tel_rows = [
        {"property": "audit records", "value": telemetry_summary["records"]},
        {"property": "hash-chain verified", "value": str(telemetry_summary["chain_ok"])},
        {"property": "chain head", "value": telemetry_summary["head_hash"][:32] + "…"},
        {"property": "log file", "value": telemetry_summary["filename"]},
    ]
    story.append(pb.data_table(tel_rows, st, col_widths=[2.4 * inch, 4.3 * inch]))

    story.append(Paragraph("Practice mapping", st["h2"]))
    rows = [
        {"practice": pid, "domain": dom, "title": title, "harness contribution": how, "status": status}
        for (pid, dom, title, how, status) in MAPPING
    ]
    story.append(pb.data_table(
        rows, st, col_widths=[0.95 * inch, 0.55 * inch, 1.5 * inch, 2.85 * inch, 0.95 * inch]))

    story.append(Spacer(1, 12))
    story.append(Paragraph(
        "Scope note: this mapping covers only practices a measurement/logging harness can produce "
        "evidence for. A full CMMC assessment spans all 14 control families and organizational, "
        "physical and personnel controls not represented here.", st["small"]))

    return pb.build_pdf(path, "CMMC Evidence Mapping — NeurPac Harness", story)
