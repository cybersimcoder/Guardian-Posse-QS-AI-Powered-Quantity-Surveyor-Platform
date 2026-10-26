---
name: Bounded fail-closed and truthful cybersecurity severity
description: Product requirement for interoperable cybersecurity without turning component failures into network outages or fabricated risk certainty.
---

Fail closed at the affected action or trust boundary, not by automatically
bringing down unrelated services or the network. Preserve independent healthy
cybersecurity tools and visibility while explicitly denying unavailable,
unauthorized or unverifiable actions.

**Why:** The operator explicitly requires the software to work with other
cybersecurity software without taking the network down when it fails closed,
and requires mathematics to tell the truth about the situation and seriousness.

**How to apply:** Keep operational impact, threat severity, confidence, evidence
freshness, mathematical verification, authority and cryptographic verification
separate. Unknown must not become zero risk or fake precision; a blocked request
alone must not become a high-severity attack. Signing failed or missing checks
must not make them pass.

External receiver failure must be local to its adapter/action, with bounded
requests and honest unknown remote outcomes. Preserve explicit human approval
for host/network changes, independently approved trust anchors and separate
source-versus-installed acceptance. This requirement does not authorize global
exception swallowing, security-gate bypasses or copying private identities.
