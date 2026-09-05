---
name: Enterprise AI activity observability
description: Trust boundary for provider-neutral enterprise AI action logging and claims about external vendor behavior.
---

Enterprise AI governance records only actions observed through a controlled gateway/internal adapter or explicitly reported through signed vendor webhooks and audit exports. Closed-vendor internal reasoning, hidden retrieval, and undisclosed downstream tools remain not observable.

**Why:** A complete-looking timeline can overstate control when an external SaaS does not expose every internal action. Exact UTC timestamps and cryptographic commitments prove recorded events, not omitted vendor activity.

**How to apply:** Keep raw prompts, documents, and outputs outside the ledger; store bounded identifiers, typed references, hashes, byte counts, observability codes, policy/approval codes, and chained receipts. Derive tenant scope server-side, accept only pinned public signing keys, and include coverage/omission statements in every export.