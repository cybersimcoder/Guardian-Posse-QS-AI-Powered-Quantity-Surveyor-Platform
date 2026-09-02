---
name: BartrBarn governed receipt boundary
description: Trust, custody, lifecycle, and evidence-effect rules for BartrBarn marketplace events entering GP governance.
---

BartrBarn events may enter CPWEAEO only as service-signed, tenant-authorized, hash-only receipts. Preserve the authoritative marketplace ledger rather than copying listing text, member PII, or valuation amounts.

**Why:** A browser-submitted trade claim or shared service credential cannot establish tenant authority, receipt custody, event order, or immutable item identity.

**How to apply:** Verify the exact raw request with the relay HMAC envelope; claim a durable nonce; require a BartrBarn service key with an explicit tenant grant; bind canonical lifecycle fields into a deterministic payload hash and predecessor-linked receipt tag.

Serialize each tenant/trade chain and allow only declared state transitions. Event IDs and receipt tags are unique within the tenant; retries may return the original receipt only when the signed body digest is identical.

**Why:** Read-before-write checks race, out-of-order callbacks can manufacture impossible trade histories, and reusing one event identity for changed facts is an integrity failure.

**How to apply:** Hold a transaction-scoped lock per tenant/trade, compare the predecessor against the durable head, enforce the transition table, and fail closed on identity conflicts or terminal-state mutations.

Accepted BartrBarn receipts are governance evidence only. They never mark a CMMC practice complete and never become legal-verification authority.

**Why:** Marketplace provenance can support review but does not establish implementation of a cybersecurity control or a legal conclusion.

**How to apply:** Keep evidence and compliance effects explicit in every API response and require a separate reviewer-controlled projection for any downstream system.