---
name: Package delivery proof scope
description: Integrity and readiness evidence required for multi-component customer installation receipts.
---

Package manifests and receipts must bind integrity evidence to the exact runtime archives, bundles, codebooks, or executables delivered to the customer. Hashing representative source files or metadata does not prove the installed bytes.

**Why:** A source hash can pass while the shipped runtime has changed, and one shared health endpoint can be healthy while selected capabilities or standalone services were never activated.

**How to apply:** Verify every selected delivered artifact before installation, record expected and actual digests, run an explicit activation stage for each selected component, and execute its distinct local readiness probe. Bind receipt component IDs to the server-authorized execution scope with exact set equality; a receipt may not narrow or substitute that scope. Any unsigned, unmapped, pending, or failed component keeps the receipt `NOT_READY`.