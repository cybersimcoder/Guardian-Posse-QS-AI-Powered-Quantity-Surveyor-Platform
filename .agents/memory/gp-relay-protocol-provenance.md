---
name: GP relay protocol provenance
description: Distinguish deployed GP behavior, repository source, browser identity, and qualified read-only expansions.
---

Preserve the receiver-observed legacy GP read protocol until its replacement is accepted on the deployed receiver. An expansion must coexist with original channels rather than silently move them to new endpoints without qualified producers.

**Why:** Live gpcybersecurity.com required timestamp/signature headers even though the connected repository snapshot lacked that deployed contract. Correctly formatted requests were rejected for signature validation; that establishes a remote authentication failure, not proof of a particular credential mismatch.

**How to apply:** Diagnose local sign-in and remote signature rejection separately. Do not try unrelated credentials or infer a deployed contract from proposal text. Qualify source, owner scope, routing, replay protection, and actual receiver responses before enabling new channels. Receiver code and fixture tests do not establish production deployment, fleet identity, or operational security activation.

Preserve an explicitly selected relay identity during automatic recovery. Fleet,
read-signing, and evidence-binding credentials are distinct; receiver evidence
authority must be owner-approved and pinned to the same relay.

**Why:** Cold-start Fleet synchronization selected a different available record
when the configured relay was absent. An authenticated replacement session does
not preserve the operator's existing evidence identity. The reviewed receiver
also requires a separate per-binding evidence secret, not the Fleet session key.

**How to apply:** Refresh only the selected identity; fail closed rather than
choosing a newer record or provisioning a replacement automatically. Verify
retained receiver acknowledgement and exact retry before claiming custody.
Credential naming or token prefixes alone do not establish their intended role;
use the operator's stated purpose and the verified receiver contract.