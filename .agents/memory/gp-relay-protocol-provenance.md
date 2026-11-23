---
name: GP relay protocol provenance
description: Distinguish deployed GP behavior, repository source, browser identity, and qualified read-only expansions.
---

Fleet provisioning authority and a complete, already provisioned relay credential are separate capabilities. Missing fleet authority must not prevent use of the existing pinned relay; missing relay credentials must never authorize a replacement identity.

**Why:** Bootstrap originally returned before admitting complete static credentials. Independently, live receivers rejected configured credentials even while local ingestion tests passed, so configuration and local tests cannot establish live acceptance.

**How to apply:** Preserve offline policy, pin existing identity during recovery, distinguish registered from online, and require an exact retained receiver-bound acknowledgement before claiming custody. Refresh receiver-issued credentials through the secure flow rather than inventing or replacing identities.

Receiver provisioning-instance labels are not relay display names. The GP Fleet
sync contract filters `instance_id` against stored provisioning descriptions.

**Why:** An authorized owner-scoped lookup found the existing pinned record and
its current credential while a friendly-name-filtered lookup omitted that same
record. Authentication recovery must not mistake a filtering failure for
permission to provision a replacement.

**How to apply:** Recover only one unambiguous usable record matching the pinned
identity; preserve it on missing/revoked/ambiguous results. Keep read-signing,
Fleet authority and relay check-in credentials separate.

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

Engineering-evidence qualification must distinguish a signed capability
advertisement from demonstrated receipt custody. A successful legacy manifest
read does not qualify a v2 engineering-evidence channel.

**Why:** A receiver can advertise capabilities without having persisted a
receipt or safely handled an exact retry. The user wants correct protection,
not menu-level or self-reported qualification.

**How to apply:** Preserve working legacy channels while checking current,
tenant/relay/project-bound signed capabilities. Keep engineering sharing
disabled until separately approved delivery, retained readback and an exact
idempotent retry establish custody; do not change protocols to manufacture PASS.

The authorized partner setup now specifies `sig=<hex>` for the legacy read
signature header and requires the dedicated read secret exclusively.

**Why:** The production setup prompt explicitly separates the existing receiver
read secret, owner-approved evidence secret, Fleet credentials and signing
identities. Previous bare-header and application-key fallback behavior must not
override that instruction.

**How to apply:** Sign the exact method/path/current Unix-seconds tuple. Preserve
independent credential channels and report a live authenticated 200 separately
from fixture success, configured names, GitHub publication or deployment identity.

A healthy GP receiver readiness response is not PCM or receipt-custody
qualification.

**Why:** Live readiness passed while the authenticated PCM inventory remained
empty. The reviewed receiver readiness gate checks initialization and
critical-route regulatory citation coverage, not PCM boot, action enforcement,
receipt signatures or retained custody.

**How to apply:** Inspect each predicate in its own scope. Verify the actual
traffic-serving deployment and worker imports through the receiver's authorized
environment; this QS workspace's deployment logs describe a different service.

Confirm the public domain's actual backend before applying a receiver deployment
repair. A Cloud Run tag/digest match does not establish public routing or the
worker's loaded source.

**Why:** Console inspection found a candidate image matching the receiver's
current commit-named tag while public PCM provenance remained inconsistent.
An empty Cloud Run domain-mapping list and unavailable load-balancer views did
not resolve whether that candidate served the public domain.

**How to apply:** Retain a confirmed domain/load-balancer route or a witnessed
request bound to the serving revision. Treat unavailable metadata and missing
log-query matches as UNKNOWN, not proof that a service or route is absent.

The user confirmed that `gpcybersecurity.com` routes through the current
Cloud Run project, `cpwe-ai-pcaas`.

**Why:** The user explicitly identified this project after the console's
standard domain-mapping and load-balancer views did not establish routing.

**How to apply:** Continue receiver investigation in that project without asking
the user to identify it again. Keep operator-supplied scope distinct from
independently witnessed routing, image provenance and worker-import evidence.

Encrypted relay custody must use the existing durable database or an explicitly
provisioned persistent volume, with stable encryption authority. Existing environment files
are preserved, not silently migrated or overwritten.

**Why:** Container-local writes can disappear across replacement, and a cold
environment can contain an older credential than the last admitted Fleet refresh.
Neither a successful write nor an environment variable establishes durability.

**How to apply:** In explicitly managed custody, prefer the authenticated retained
credential for the same pinned origin and identity. Keep persistence failure
separate from transport availability, preserve working environment credentials
on a rejected store, and qualify actual restart behavior before release claims.

Use the configured receiver origin when qualifying a replacement heartbeat
protocol; the public read-feed origin may differ. Do not assume a successful
new-protocol probe leaves an older sender operational.

**Why:** The configured Fleet origin and the public read domain both advertised
the same pinned relay's sequenced contract. After v1 admission, older check-in
requests returned 409. A domain-only test missed the configured sender path.

**How to apply:** Verify the contract at the configured origin, preserve its
credential binding, coordinate sender rollout, and never delete receiver replay
history to make a legacy sender appear healthy. An autoscaling web process can
recover durable state when awake but cannot promise continuous heartbeat presence.