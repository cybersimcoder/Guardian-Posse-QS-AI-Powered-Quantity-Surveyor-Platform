# Invention Disclosure #27 — Input-Bound, Protocol-Versioned Cryptographic Receipts for AI-Assisted Records, with Proof-Preserving Fallback and Entry-Time Compliance Routing

> Source-of-truth disclosure. The filing packet in
> `applications/27-verifiable-input-bound-receipts.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (SHA-256 hashing, canonical-JSON serialization, multi-factor weighted scoring,
> regex/keyword rule classification, deduplication heuristics, pipeline state machines, CSV/paste
> import parsing, graceful service degradation — all prior art); never fabricate dates or numbers
> beyond the originating disclosure.

> **CRITICAL HONESTY SCOPE (read before drafting claims).**
> - The receipt proves **integrity and binding** (output ↔ producing model/source ↔ inputs ↔
>   protocol version) — it does **not** prove the **semantic correctness** of the AI output. It is a
>   provenance / tamper-evidence mechanism, not a guarantee the model was "right."
> - The receipts are **unkeyed SHA-256** hashes. The proof model therefore **assumes a trusted store
>   of the receipts**: a party able to rewrite **both** the stored payload **and** the stored receipt
>   can produce a self-consistent forgery. This mechanism is **tamper-evident** against a party that
>   cannot rewrite the receipt store, **not tamper-proof**. A keyed (HMAC) or signed variant would
>   strengthen the claim; in the implementation a keyed **HMAC-SHA-256** mechanism is used only for
>   unforgeable opt-out/unsubscribe tokens (with a mandatory server secret), **not** for the
>   receipts. This limitation is disclosed deliberately for an accurate filing.
> - The **deterministic fallback** computes a **local equivalent** output when the remote AI fleet is
>   unreachable; it does **not** reproduce or prove the remote model's output. The envelope's
>   source/model fields record **which path** produced the output, so a verifier can distinguish
>   remote vs. fallback provenance — but the receipt proves the provenance of whichever path ran, not
>   that fallback == remote.
> - "**Sovereign 144 / S144**" is the **protocol-version token** naming the canonicalization +
>   protocol-bound hashing step (publicly referenced). Do **not** transcribe any trade-secret
>   "Sovereign Constant" numeric values — none are required for this invention.
> - **Overlap caution.** This relates to portfolio inventions **#01** (CRTA codeword round-trip
>   attestation) and **#11** (verifiable compliance bundle); claim the **record-management
>   receipt-layer combination** here, distinct from those. Confirm scope with counsel.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the rest of this
  portfolio, not a separate party.
- Assignee: Guardian Posse, LLC. *(Implemented on the Guardian Posse business-development & talent
  platform — the "Talent Scout" platform — publicly deployed. The product/holding branding is kept
  out of the filing-facing text.)*
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; `preparing`, not "Patent Pending".

## Field
Record-management systems (CRM/ATS and similar) in which AI models make or influence consequential
decisions, and more particularly the production of a portable, third-party-verifiable proof that a
given output was produced from a given set of inputs, by a given model/source, under a given
protocol version — together with governance of how such records enter the system.

## The problem
Three problems arise together that existing systems do not solve as one architecture:
1. **Non-reproducibility / non-provability.** When an AI output drives a business decision there is
   normally no durable, tamper-evident proof of *which model* produced *what output* from *which
   inputs*. If the decision is later challenged (audit, dispute, regulatory inquiry), the
   organization cannot show the output was genuine and derived from the stated inputs rather than
   altered, fabricated, or injected after the fact.
2. **Availability coupling.** Systems dependent on a remote AI service hard-fail when it is
   unavailable, or — worse — silently substitute a different result with no indication a fallback
   occurred and no equivalent proof attached to the fallback output.
3. **Ungoverned record entry.** Records enter a CRM/ATS through many ad-hoc paths, each bypassing
   deduplication, classification, and audit logging. Regulatory exposure (HIPAA, SOC 2, CMMC, etc.)
   is treated as a downstream reporting concern rather than as a first-class signal computed at the
   moment of record creation and fed back into prioritization.

## The construction

### Input-bound, protocol-versioned receipt envelope (primary claimable mechanism)
Every AI-assisted, discovery, or scoring output is wrapped in a portable **receipt envelope**. The
envelope binds, in one object: (a) the output payload; (b) an identifier of the producing
agent/source; (c) an identifier of the model; (d) a **protocol-version token**; and — critically —
(e) an **independent input digest**: a *separate* hash fingerprint computed over a canonicalized
representation of the exact inputs supplied to produce the output. Canonicalization sorts object
keys lexicographically, normalizes `undefined` to `null`, and serializes to a stable string, so
semantically identical payloads yield byte-identical canonical forms regardless of key order. The
canonical string is embedded in a **protocol-versioned envelope string** and hashed with SHA-256;
changing the protocol version changes every resulting hash, preventing cross-version receipt
confusion. Because the output receipt and the input digest are bound together, **any party holding
the inputs can later recompute and verify** that a given output was in fact produced from those
inputs, by that model/source, under that protocol version, and has not been altered. The envelope
is applied **uniformly as a cross-cutting layer** over heterogeneous endpoints (discovery, scoring,
AI-agent, talent, and machine-to-machine), and it **reflects upstream success/failure** so a
consumer never mistakes an error for a verified AI result.

### Deterministic fallback that preserves the proof
When the remote AI fleet is unreachable, the system does not hard-fail: it computes a
**deterministic local equivalent** for the requested operation and returns it through the **identical
receipt envelope**. Availability is thereby **decoupled from auditability** — the proof chain is
unbroken whether the output came from the remote fleet or the local fallback — and the envelope's
source/model fields let a verifier distinguish remote vs. fallback provenance. (The fallback is a
local computation; it does not reproduce or prove the remote model's output.)

### Inbound machine-to-machine verification by recomputation ("recompute-to-trust")
External relay nodes post events carrying a self-declared protocol hash over their data. On ingest,
the server **independently recomputes** the protocol-bound hash over the canonicalized data and sets
a persisted `verified` boolean by comparing the recomputed hash to the declared one. This extends
the same proof primitive from internally-produced outputs to externally-asserted events —
recompute-to-trust rather than trust-the-sender.

### Compliance-as-a-first-class-signal at point of entry (governed record entry)
A single governed creation path enforces, in order: (1) **deduplication** against a normalized
identifier (e.g. normalized name + phone), merging a match rather than duplicating; (2) **entry-time
compliance profiling** — before insertion, classify regulatory exposure (industry class, risk tier,
applicable frameworks such as HIPAA/SOC 2/CMMC) and compute a numeric **compliance-fit score**; (3)
**receipted classification** — the classification decision itself is receipted, and the receipt
hash, frameworks, risk tier, score, and protocol version are persisted on the record; (4) a
**canonical entry stage + audit row** capturing the compliance tags and receipt hash; and (5)
**state-machine-gated escalation** in which any promotion to a later stage writes a further audit row
and a blocked transition leaves the record at the safe entry stage. Downstream, the multi-factor
prioritization engine consumes the persisted compliance-fit score as its **highest-weighted single
factor**, so regulatory exposure computed at entry directly drives prioritization.

## What is claimed (vs. prior art)
The specific applied combination: (1) a **portable receipt envelope** that simultaneously binds
output + producing model/source + an **independent recomputable input digest** + a protocol-version
token, applied as a **uniform cross-cutting layer** over a heterogeneous record-management system and
supporting later third-party "proof of computation"; (2) a **deterministic fallback** that emits an
**identically-structured** envelope with provenance distinguishable via source/model fields so
availability never breaks auditability; (3) **inbound recompute-to-trust** verification of
externally-asserted events; and (4) **entry-time compliance classification that is itself receipted,
persisted as an audit row, and consumed as the highest-weighted prioritization factor** through a
single governed entry path with merge-on-duplicate and state-machine-gated transitions. **Not**
claimed: SHA-256 itself, canonical-JSON serialization, multi-factor weighted scoring, regex/keyword
regulatory classification, dedupe heuristics, pipeline state machines, CSV/paste import, graceful
degradation, or any assertion that a receipt proves the AI output semantically correct.

## Honesty / scope note
The receipt is a provenance and tamper-evidence mechanism, not a correctness guarantee, and — being
unkeyed — assumes a trusted receipt store; a keyed/signed variant would strengthen it. The fallback
preserves the *proof structure*, not the remote *answer*. The novelty rests on the specific combined
architecture, not on the individual commodity primitives; a professional prior-art search across
content-provenance standards, model attestation, and data-lineage art is essential, and scope vs.
#01 and #11 should be confirmed with counsel.

## Prior public disclosure — time-sensitive
A version of this platform implementing these mechanisms has already been **publicly deployed**.
In the U.S. a public disclosure typically begins a one-year grace period within which a filing must
be made; many non-U.S. jurisdictions apply absolute novelty with no grace period. Counsel should
determine the exact first-public-disclosure date and advise on filing urgency. (Do not invent the
date; corroborate it.)
