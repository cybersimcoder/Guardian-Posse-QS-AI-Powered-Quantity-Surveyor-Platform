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

For KEV reporting, catalogue entries, installed-version matches, reachable
exposures and independently retested mitigations are separate populations. An
empty inventory or scan history means UNKNOWN, not zero affected systems or
compliance. Framework crosswalks propose review targets, not MET conclusions.

**Why:** The operator uses KEV/PQC intake to understand Guardian Posse's own
exposure and requested an existing-mechanism logic review before penetration
testing. Counts without a defined population can misstate both risk and readiness.

**How to apply:** Report the inventory/scan coverage and observation store with
each count; keep dependency-advisory, catalogue and installed-system results
separate. A generated receipt, approved patch or recorded dispatch cannot replace
an actual terminal result and accepted post-action evidence.

A confirmed business commit and a failed secondary audit-capture attempt are
different outcomes. Make the capture gap visible without telling the operator
the business action failed or asking them to repeat it.

**Why:** Capture can fail after a committed action. Reporting the whole request
as failed, or preserving a retry requirement solely to repair logging, can cause
duplicate business effects and misrepresent the retained primary evidence.

**How to apply:** Keep business reconciliation and local key-cleanup warnings
separate from capture acknowledgement. Missing or inconsistent capture stays
unknown; never rewrite historical receipts or retry business effects to fill it.

Relevant unresolved errors and gaps from recently cancelled tasks remain in
scope when encountered in approved work.

**Why:** The operator clarified that they cancelled after believing the work
had reached completion, not to prohibit fixing remaining related defects.

**How to apply:** Resolve related source and validation gaps rather than using
task cancellation as a scope exclusion. Do not automatically restart every
cancelled deliverable or infer authorization for live testing, publication or
native changes. Distinguish a completed build from completed validation and
qualified delivery in progress reports.

Authenticated owners retain cancellation and visibility after executor or
administrator authority is revoked; starting new work still requires current
authority.

**Why:** A global mutation-level administrator gate can accidentally deny stop
alongside start, leaving an owner unable to cancel already-authorized work.

**How to apply:** Check ownership on stop independently from start privileges.
Cancellation only withholds subsequent effects/results; it never grants fresh
execution authority or allows one owner to stop another owner's job.
