---
name: Evidence package snapshot boundary
description: Complete-content integrity, owner custody, source gaps, and review semantics for evidence package exports.
---

Evidence package integrity must cover the complete canonical retained snapshot, not a summary or truncated prefix. A package checksum is not a signature or a compliance determination. Downloads and verification are owner-bound; the public catalogue contains descriptions only.

**Why:** Earlier summary exports combined hard-coded coverage and inferred current owner confirmation with a digest that omitted most content. Such an export can appear complete while neither its claims nor its later bytes are verified.

**How to apply:** Export the retained snapshot unchanged, recompute its full digest on verification, and preserve source capture failures and unsupported adapters as explicit gaps. Never infer assessment completion, independent review, or today's owner confirmation from artifact presence, mapping acceptance, or provider connectivity. Secondary product pages hand off to the canonical authenticated package interface rather than revive static scored exports.

Root-level auditing must make receipt/log destinations and retained audit files
discoverable from the main application. Treat “root level” as an application entry
point by default, not permission to sweep the OS filesystem or combine tenants.

**Why:** The user explicitly asked where audit evidence goes at root level and
requested work on both auditing and retained files. Existing records live across
separate stores; a central view must not falsely imply central collection already
exists for every product or native/hosted runtime log.

**How to apply:** Preserve existing source custody and canonical packages.
Inventory destinations and capture coverage explicitly. Keep account-scoped file
archives separate from source receipts, raw operational logs, external anchors,
backup acceptance and actual installed-hardware qualification. Additional source
adapters or raw-log collection need defined scope rather than automatic ingestion.