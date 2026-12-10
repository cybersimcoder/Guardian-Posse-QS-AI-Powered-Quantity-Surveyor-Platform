---
name: Staging Clerk forward ownership
description: Interpret rejected IAP SSH forwards without weakening staging isolation.
---

Treat a rejected reverse listen request with exit-on-forward-failure as a transport failure before staging commands, not as an identity-provider result. Diagnose the listener and closed route separately; do not attach to or terminate unidentified SSH sessions.

**Why:** Different loopback ports on the same staging VM gave different results. One rejection was confirmed as an existing SSH listener, while another port successfully supported the synthetic browser session. The IAP performance notice did not explain the failures.

**How to apply:** Preflight the small set of previously used loopback ports and keep the provider destination fixed. Treat preflight as advisory: if SSH rejects the actual bind, do not run remote setup. Collect read-only listener and route state in the same operator run. Do not broaden ingress, direct egress, or SSH permissions to make the test pass.

The reviewer-owned staging package can be readable to the operator but not traversable by the PostgreSQL OS account. Stream reviewed SQL over stdin from the authorized reader; apply it under the intended database custodian role without widening installed file permissions.
