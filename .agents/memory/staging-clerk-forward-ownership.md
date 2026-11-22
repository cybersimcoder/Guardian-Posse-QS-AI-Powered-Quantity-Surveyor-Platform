---
name: Staging Clerk forward ownership
description: Interpret rejected IAP SSH forwards without weakening staging isolation.
---

Treat a rejected reverse listen request with exit-on-forward-failure as a transport failure before staging commands, not as an identity-provider result. Diagnose the listener and closed route separately; do not attach to or terminate unidentified SSH sessions.

**Why:** Different loopback ports on the same staging VM gave different results. One rejection was confirmed as an existing SSH listener, while another port successfully supported the synthetic browser session. The IAP performance notice did not explain the failures.

**How to apply:** Prefer the demonstrated loopback port and fixed provider destination for a bounded rehearsal. If the forward is rejected, collect read-only listener and route state in the same operator run. Do not broaden ingress, direct egress, or SSH permissions to make the test pass.
