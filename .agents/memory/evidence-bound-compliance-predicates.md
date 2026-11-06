---
name: Evidence-bound compliance predicates
description: Defines the custody, review, and governance bindings required before a cybersecurity predicate may return SAT.
---

A cybersecurity compliance predicate may use only accepted observations bound to a
server-verified evidence artifact, exact framework/control and scope, current freshness,
and a verified governance evidence digest. Caller-supplied receipt labels, hashes, source
descriptions, readiness scores, and crosswalk rows are not evidence.

**Why:** Metadata can be made internally consistent without proving that the referenced
artifact exists or that an accountable reviewer accepted it. Reusing a review receipt
from a different run namespace also creates a false ordering claim.

**How to apply:** Verify artifact custody and bytes before creating the observation;
require a reviewer distinct from the creator; issue the review binding only after the
same owner-scoped governance run has a verified terminal and evidence projection; bind
all observations, review digests, scope, and governance facts into the append-only
predicate receipt. Keep offline verification structural and explicitly non-certifying.

A legacy vulnerability workflow without finding/action-bound independent retest
verification must keep closure blocked, rather than accepting a note or an
unrelated accepted predicate as remediation evidence.

**Why:** Existing access-control observations are not flaw-remediation proof.
Reusing an otherwise valid accepted observation with the wrong control or asset
would create a false mitigation conclusion.

**How to apply:** Preserve historical labels, distinguish requests from executed
effects, and require a correctly scoped retained post-action verification path
before enabling qualified closure. Keep UNKNOWN coverage separate from counts.