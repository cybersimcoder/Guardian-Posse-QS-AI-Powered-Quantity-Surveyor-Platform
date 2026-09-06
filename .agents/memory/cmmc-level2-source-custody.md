---
name: CMMC Level 2 source custody
description: Trust boundary for the official Rev. 2 catalog and the separately located DoD assessment guide.
---

Treat the NIST SP 800-171 Revision 2 PDF as the authoritative CMMC Level 2 catalog source. Retain its exact bytes immutably and bind the framework record to their SHA-256. Retain NIST's official companion CSV separately and require exact equality with the canonical 110 requirement identifiers.

The DoD CMMC Level 2 Assessment Guide is an assessment-method locator, not part of catalog authority. If the publisher blocks server retrieval, record that limitation explicitly; never claim local custody, substitute an unofficial copy, or make the guide a compliance-evidence input.

**Why:** NIST explicitly identifies the Revision 2 PDF as authoritative. The official NIST CSV is machine-readable but companion material. The DoD host returned publisher-controlled 403 responses from the application runtime, while the document remained discoverable through official government search/indexing.

**How to apply:** Catalog authority requires administrator approval, immutable object generations for both NIST files, exact hashes, exact 110-ID reconciliation, and recent generation-based reverification. Any failed check removes posture authority and suppresses scoring/readiness.