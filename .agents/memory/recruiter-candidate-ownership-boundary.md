---
name: Recruiter candidate ownership boundary
description: Multi-owner candidate discovery and message privacy must align across scouts, contacts, and pipeline.
---

Require both the scout's owner and the candidate contact's owner to match the verified operator when showing recruiter messages or candidate details. A single matching relationship is insufficient.

**Why:** Provider profiles can recur across runs and operators. Globally deduplicating a profile can attach a new operator's scout result to someone else's contact; that result must not leak personal data or silently become an outreach action, but hiding it also strands the new operator's discovery.

**How to apply:** For multi-owner sourcing, make provider identity deduplication owner-aware before broadening read or action access. Keep run counts, candidate visibility, pipeline materialization, and message authorization consistent; test two operators discovering the same external profile.