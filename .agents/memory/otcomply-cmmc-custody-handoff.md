---
name: OTComply CMMC custody handoff
description: Trust and evidence boundaries for sending Guardian Posse CMMC artifacts to OTComply.
---

Outbound CMMC evidence delivery to OTComply must be server-mediated from an already-finalized local artifact. Reverify immutable storage generation, byte length, and SHA-256 before transfer; bind retries to the local artifact and hash; persist only provider identifiers, hashes, status, and review metadata.

**Why:** Browser-side uploads would expose provider credentials and could break the local custody chain. A provider receipt is traceability metadata, not proof that a CMMC practice is implemented.

**How to apply:** Never accept arbitrary browser bytes for the OTComply handoff. Never let an upload, provider status, mapping, or generated document change a practice score. Documents generated from SANS Institute examples are review-required drafts and remain documentation-only until independently reviewed.