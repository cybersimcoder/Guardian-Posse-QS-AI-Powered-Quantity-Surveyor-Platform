# CMMC executive evidence report

## Operator flow

In Jacob's **Evidence** workspace, open the CMMC evidence dashboard, select an
authorized project and pilot, and choose **Download CMMC executive report**.
The existing executive-report page also links to that scoped dashboard.

The downloaded self-contained HTML contains:

- Project and system/pilot scope, draft status and export retrieval time.
- A plain-English executive summary and management attention items.
- Actual retained project-evidence counts grouped by registry source type.
- Source-recorded pilot dispositions, tracked requirement families and open
  action records with recorded owners, priorities and target dates.
- Stored artifact fingerprints and an explicitly bounded reference appendix.
- Missing information, source limitations and a human-review requirement.

Open the HTML in a browser and use **Print → Save as PDF** for a PDF copy. The
file requires no external fonts, network calls or scripts.

## Sources, authority and custody

Each explicit export retrieves fresh authenticated responses from the existing
project evidence registry and project/pilot posture service. It does not reuse
the older all-framework executive average or static control-catalog statuses.
Both sources must respond successfully and pass shape/scope validation.
Unavailable sources are not converted into zero evidence or a clean report.

Project and pilot IDs must match the returned authorized selection. Every
included artifact must belong to that project, have a valid stored SHA-256 and
collection timestamp, and have a unique reference. Identity/selection changes
cancel pending exports; reads have a bounded timeout. No raw evidence content,
filenames, free-text artifact descriptions or provider log payloads are emitted.
Project names and recorded action titles/owners remain customer metadata and
must be reviewed before sharing.

Collection inventory is project-level. It is not automatically evidence linked
to the selected pilot, and mapping acceptance is not a compliance determination.
Assessment figures are withheld when source authority is not current and
authoritative. Missing evidence is not converted into a failed control or a
new POA&M. Stored fingerprints and source dispositions are not independently
reverified by the export.

This is a downloaded management **draft**, not a server-retained immutable
revision, signed receipt, approved executive attestation, SPRS score or CMMC
certification. It does not alter records or send reports to a customer. Use the
approved governed-document workflow for retention/review. Device collection
coverage, firewall operation and CUI admission remain separately qualified.

## Verification

Automated tests use synthetic project, pilot, inventory and action data. They
cover report content, missing authority, empty sources, mismatched scope,
unsafe markup, source failure, download behavior, cancellation and timeout.
The existing dashboard import/contract tests and executive-report status tests
also run. No real customer report or native Mac/Pi workflow was generated or
qualified by these checks.

The focused run passed **21 tests across three files**. Shared-library and
evidence-workspace TypeScript checks passed. The unified frontend restarted
successfully, and the signed-out executive-report entry page was visually
checked. The authenticated export was checked with component fixtures, not a
live signed-in customer browser.
