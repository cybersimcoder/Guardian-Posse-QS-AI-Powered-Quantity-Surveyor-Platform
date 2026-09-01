---
name: OTComply CMMC custody handoff
description: Trust and evidence boundaries for sending Guardian Posse CMMC artifacts to OTComply.
---

Outbound CMMC evidence delivery to OTComply must be server-mediated from an already-finalized local artifact. Reverify immutable storage generation, byte length, and SHA-256 before transfer; bind retries to the local artifact and hash; persist only provider identifiers, hashes, status, and review metadata.

**Why:** Browser-side uploads would expose provider credentials and could break the local custody chain. A provider receipt is traceability metadata, not proof that a CMMC practice is implemented.

**How to apply:** Never accept arbitrary browser bytes for the OTComply handoff. Never let an upload, provider status, mapping, or generated document change a practice score. Documents generated from SANS Institute examples are review-required drafts and remain documentation-only until independently reviewed.

Provider-issued upload locations remain untrusted until constrained to approved HTTPS storage hosts, with redirects disabled. A provider `draft` state can represent a stored document and must be idempotently reusable.

**Why:** A provider response can otherwise redirect evidence to an internal or attacker-controlled host, while excluding stored draft states from reuse can create duplicate provider records.

**How to apply:** Validate the exact upload host before sending bytes, reject redirects, bind the intended provider tenant explicitly, and reuse matching stored drafts.

The initial CMMC documentation set must include a distinct review-required worksheet for every baseline practice in addition to reusable domain and cross-control policies. Starter worksheets identify scope, responsibility, evidence expectations, implementation notes, and review state, but begin as drafts.

**Why:** Broad policies can cover every practice on paper while still leaving assessors and customers without a control-specific place to document the actual boundary, implementation, and evidence.

**How to apply:** Generate the control worksheets idempotently for each account or project scope. Never approve them automatically, count them as implementation evidence, or let their creation change compliance posture.