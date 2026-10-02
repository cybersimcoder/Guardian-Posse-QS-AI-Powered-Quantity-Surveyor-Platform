---
name: GP relay protocol provenance
description: Distinguish deployed GP behavior, repository source, browser identity, and qualified read-only expansions.
---

Preserve the receiver-observed legacy GP read protocol until its replacement is accepted on the deployed receiver. An expansion must coexist with original channels rather than silently move them to new endpoints without qualified producers.

**Why:** Live gpcybersecurity.com required timestamp/signature headers even though the connected repository snapshot lacked that deployed contract. Correctly formatted requests were rejected for signature validation; that establishes a remote authentication failure, not proof of a particular credential mismatch.

**How to apply:** Diagnose local sign-in and remote signature rejection separately. Do not try unrelated credentials or infer a deployed contract from proposal text. Qualify source, owner scope, routing, replay protection, and actual receiver responses before enabling new channels. Receiver code and fixture tests do not establish production deployment, fleet identity, or operational security activation.