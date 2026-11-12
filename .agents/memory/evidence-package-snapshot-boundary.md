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

Top-level evidence must connect audit-log access, actual receipt/chain
verification and clock-synchronization evidence. Keep these results separate,
and leave formal CMMC assessment ownership in AI Governance Evidence.

**Why:** The user explicitly connected top-level logs/receipt chains to CMMC
time-server requirements. Their suggestion of local system time did not specify
or approve an authoritative external server. Local timestamp display is not
clock discipline, and cryptographic integrity does not authenticate clock time.

Qualify logging claims against the environment the operator is actually
viewing; a passing development collector does not establish live availability.

**Why:** The operator continued to see unavailable receipt sources and the older
uncollected-log adapter after development qualification. Production schema
inspection, not another demonstration record, distinguished the release gap.

**How to apply:** Check live schema read-only and review the supported Publish
schema diff before recommending publication. Do not call a live source repaired
until the updated release and its actual queries are verified there. Preserve
existing records and never hide an unavailable source with an empty success.

**How to apply:** Preserve local display plus UTC correspondence, inspect the
existing API-host time service without silently changing it, and distinguish
configured/enabled, daemon-reported synchronization, source approval, measured
offset, hardware attestation and actual target-host acceptance. Unknown source
or synchronization stays a gap, never automatic CMMC satisfaction.