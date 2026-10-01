---
name: Recruiting NAICS provenance
description: Keeping website and contract-award classifications separate from exact-entity registry confirmation.
---

Website-sourced NAICS, an award's NAICS, and a company's registered NAICS are
different evidence categories. Never promote the first two to registry
confirmation or imply a registry was checked when only website crawling ran.

**Why:** A six-digit code can describe a particular contract's work or appear
in corporate website content without establishing the legal entity's registered
classification. Parent-company names and subsidiary registrations are also
not interchangeable.

**How to apply:** Preserve explicit source labels in views and exports.
Authoritative registration confirmation needs the actual registry response,
its date/status, and exact entity binding such as UEI or registry entity ID.
Name/domain matching and award-recipient identity are corroboration, not a
substitute for that binding.

Use the direct SAM.gov public Entity Management API for U.S. registration
confirmation, with explicit exact-entity binding and a server-held credential.

**Why:** The user approved this alternative when integration discovery found no
SAM.gov connector. Only public registration/NAICS data is needed; CUI and
sensitive entity data are outside this feature's scope.

**How to apply:** Confirm current access requirements and quotas against
https://open.gsa.gov/api/entity-api/. Personal accounts without a SAM role can
have very low daily quotas, so avoid automatic bulk lookups. Persist only the
necessary public registration evidence, and never treat a name-only search
result as a confirmed company binding.