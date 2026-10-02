---
name: Evidence package snapshot boundary
description: Complete-content integrity, owner custody, source gaps, and review semantics for evidence package exports.
---

Evidence package integrity must cover the complete canonical retained snapshot, not a summary or truncated prefix. A package checksum is not a signature or a compliance determination. Downloads and verification are owner-bound; the public catalogue contains descriptions only.

**Why:** Earlier summary exports combined hard-coded coverage and inferred current owner confirmation with a digest that omitted most content. Such an export can appear complete while neither its claims nor its later bytes are verified.

**How to apply:** Export the retained snapshot unchanged, recompute its full digest on verification, and preserve source capture failures and unsupported adapters as explicit gaps. Never infer assessment completion, independent review, or today's owner confirmation from artifact presence, mapping acceptance, or provider connectivity. Secondary product pages hand off to the canonical authenticated package interface rather than revive static scored exports.