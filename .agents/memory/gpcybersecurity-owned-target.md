---
name: GP Cybersecurity and OTComply ownership boundaries
description: User-confirmed ownership and the separate source, client-mapping and evidence-custody boundaries.
---

For Guardian Posse security RFQs, Guardian Posse owns and hosts the
in-scope software. Brown Federal Services distributes Guardian Posse
software and services and may request a quote; BFS systems are out of scope.
Use Guardian Posse-only document branding, with the confidential NDA header.

**Why:** The user explicitly separates software ownership and hosted system
responsibility from sales and distribution.

**How to apply:** Treat a GP-managed relay on a different hostname as a
candidate system boundary, not as evidence that the whole domain, a vendor,
or any distribution partner is in scope. Confirm the connection and
owner-approved asset list before any testing.

The user confirmed that their team manages the OTComply application.

**Why:** Provider-side authentication diagnosis should use the team's authorized
source access rather than assume OTComply is an externally managed partner.

**How to apply:** Locate and inspect the actual OTComply source project before
changing its authentication. Ownership does not itself identify the editable
workspace, prove client-account identity or authorize production changes.

Treat OTComply troubleshooting as recovery of an existing integration, not
first-time onboarding. The user states that its connection and source location
were provided previously.

**Why:** Asking repeatedly for client IDs and editable-source URLs before
checking retained connection history made the user repeat established context.

**How to apply:** Search retained acceptance evidence, configuration history,
and available source access first. Historical acceptance-test destinations are
recovery clues, not authorization to bind a current project or send documents.

An OTComply environment-level client identifier is not proof that the provider
account belongs to gpcybersecurity.com or that a QS project is authorized to
exchange evidence with it.

**Why:** The operator asked to improve governance evidence conditional on that
business mapping. Provider reachability, credential configuration and the
business/domain-to-client identity are separate assertions.

**How to apply:** Confirm the provider's client identity and operator-approved
QS project scope before establishing a durable binding or transmitting evidence.
Keep public health, authenticated read access, evidence transfer and verified
receiver custody as separately evidenced states.

Treat gpcybersecurity.com as the owned target for the proposed containment pilot. The user identifies ai-comic-art as the same product/application, not a second independently authorized target.

The user identifies `https://ai-comic-art.replit.app` as the GP receiver deployment.

**Why:** The operator supplied this address when asked which project hosts the receiver. It identifies the published runtime, not an editable workspace or a verified source revision.

**How to apply:** Use it for bounded receiver connectivity checks. Do not infer cross-project configuration access or change the selected relay identity merely from possession of its public URL.

**Why:** Treating the two names as separate pilots would create an unnecessary and potentially unsafe authorization split. Their shared product identity does not by itself prove that every hostname, route, control provider, or relay event has the same technical trust boundary.

**How to apply:** Scope any future action authority to exact verified deployment identifiers and routes for gpcybersecurity.com. Confirm the available enforcement control and signed event feed before enabling side effects; do not infer a WAF, agent, or authority from a public health response.

Treat Fleet registration and check-in separately from governance evidence acceptance. An authenticated check-in and a configured session do not prove the GP receiver has an evidence endpoint, let alone a durable record.

**Why:** A sender reported an online session, but both published hosts returned HTML to unauthenticated OPTIONS on check-in and 404 to the proposed evidence POST. Neither an OPTIONS response, an in-memory sender counter, nor a bare HTTP 2xx proves receiver custody.

**How to apply:** Require a receipt-bound acknowledgement, then reconcile its ID and digest against a retained GP-side record and an exact retry. Keep the sender's structural check labelled receiver-reported until the deployed receiver implementation and persistence are verified.

Keep the tool-catalogue source separate from the authorized assessment target.
Consulting gpcybersecurity.com for capabilities does not expand an owned Mac
Hub LAN pilot to include the public GP deployment.

**Why:** The operator selected the Mac Hub LAN as the defensive assessment
environment while naming gpcybersecurity.com as the tool-inventory source.
Public catalogue descriptions and landing-page responses cannot establish
installed native executors or target-specific authority.

**How to apply:** Require a complete, provenance-bound inventory and measured
installation evidence before admitting tools. Validate retrieval content, not
just its HTTP success status; a landing page returned for a catalogue route
is not a usable inventory. Keep live host/window/technique approval independent.