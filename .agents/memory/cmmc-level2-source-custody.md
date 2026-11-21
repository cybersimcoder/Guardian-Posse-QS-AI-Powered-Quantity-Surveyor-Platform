---
name: CMMC Level 2 source custody
description: Trust boundary for the official Rev. 2 catalog and the separately located DoD assessment guide.
---

Treat the NIST SP 800-171 Revision 2 PDF as the authoritative CMMC Level 2 catalog source. Retain its exact bytes immutably and bind the framework record to their SHA-256. Retain NIST's official companion CSV separately and require exact equality with the canonical 110 requirement identifiers.

The DoD CMMC Level 2 Assessment Guide is an assessment-method locator, not part of catalog authority. If the publisher blocks server retrieval, record that limitation explicitly; never claim local custody, substitute an unofficial copy, or make the guide a compliance-evidence input.

**Why:** NIST explicitly identifies the Revision 2 PDF as authoritative. The official NIST CSV is machine-readable but companion material. The DoD host returned publisher-controlled 403 responses from the application runtime, while the document remained discoverable through official government search/indexing.

**How to apply:** Catalog authority requires administrator approval, immutable object generations for both NIST files, exact hashes, exact 110-ID reconciliation, and recent generation-based reverification. Any failed check removes posture authority and suppresses scoring/readiness.

Official companion tables and repository guide extractions can be incomplete
even when their source names look authoritative. Treat completeness as a
separate review gate from file integrity.

**Why:** The retained DoD guide extraction contained literal truncation markers.
The official older NIST assessment CSV included a malformed objective identifier
and blank method selections. A correctly hashed companion file did not resolve
those gaps.

**How to apply:** Preserve published values alongside explicit indexing aliases,
keep absent selections visible, and reconcile authoritative PDF generations
before approval. Never silently repair an official quotation or describe
structural coverage as substantive review or local-model performance.

Use official DoD CIO documentation and government regulatory publications for
Jacob's assessment reference; third-party ACME or SANS templates are not
substitutes for regulatory or assessment authority.

**Why:** The user explicitly selected official DoD CIO documentation by the
regulations rather than third-party worksheets.

**How to apply:** Follow current official resource-index links. If only a
publisher-URL text extraction is obtainable, identify that provenance and hash
its exact retained text separately from original PDF custody. A complete
extraction can support review preparation, not an invented original-PDF hash,
owner admission, expert approval or PDF page-number claim.

Preserve differing objective labels across official publications rather than
treating every difference as a transcription error or silently choosing one.

**Why:** Matching-edition NIST companion material can leave a sole objective
unlettered while the CIO guide explicitly labels it `[a]`. That is distinct
from a malformed identifier and does not by itself establish a semantic mismatch.

**How to apply:** Keep each publication's identifiers and citations visible.
Any indexing correspondence must be explicit and retain substantive-review
status; a cross-publication label match is not proof that objective text agrees.
In particular, the retained wireless-access objective labels reverse
authentication and encryption between the guide and companion. A sort or
same-letter comparison must not silently become a semantic crosswalk.

Keep reference-review status separate from official publication status and titles.

**Why:** Returned model answers treated an unreviewed reference record's
`DRAFT` label as though the official requirement itself were a draft. Model
outputs also quoted draft interpretation as regulatory text despite field labels.

**How to apply:** Preserve exact official titles, editions and legal status.
Put draft/review labels on the record and practical advice, not the publication.
Require citation/provenance checks and measured answer evaluation after changing
this presentation; clearer labels alone are not proof that the model obeys them.

For level-dependent scope, a locator is not a substitute for operative text.

**Why:** When given a Level 2 Table 3 locator but only a generic scoping
sentence, a retested model put IoT Specialized Assets outside the boundary.
Similar asset row names also recur in other levels of the same rule.

**How to apply:** Use level-bounded extracts that show both the relevant
in-scope and out-of-scope categories. Keep the fixed draft interpretation
separate from quoted text, review it before admission, and do not infer the
classification of an actual asset without its facts.