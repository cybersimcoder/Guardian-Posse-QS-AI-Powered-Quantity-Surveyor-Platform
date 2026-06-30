# Invention Disclosure #24 — Provenance-Gated Multi-Agent Outdoor-Intelligence System with Capability-Routed Relay

> Source-of-truth disclosure. The filing packet in
> `applications/24-multi-agent-truth-verified-outdoor-intelligence.md` is derived from this. Honesty
> rules per `applications/_TEMPLATE.md`: claim only the specific applied combination, never the
> classical primitives (multi-agent LLM orchestration, voting/consensus, retrieval against
> authoritative sources, modular arithmetic, or coordinate formatting — all prior art); never
> fabricate dates or numbers beyond the originating disclosure.

> **CRITICAL HONESTY SCOPE (read before drafting claims).** The originating disclosure frames a
> "Sovereign Unifying Equation (SUE)" and a "team of agents" that "treat every recommendation as a
> mathematical claim subject to algebraic verification." Per this portfolio's verified
> claims-honesty record (`.agents/memory/verification-claims-honesty.md`), the Guardian Posse
> relay / "team of agents" is the **accountable dispatch and record layer** — it does **NOT**
> independently re-derive ground-truth GPS coordinates, and the equation does **not** prove a
> coordinate factually correct. Trust ultimately rests on the **authoritative source** each
> coordinate is bound to. The honest, claimable inventions here are therefore the *governance and
> routing mechanisms*, not a claim that mathematics proves outdoor facts. The Ω integrity score
> **shares its algebraic form with portfolio invention #10** (Truth Sequence cohort fitness); the Ω
> expression standing alone is an abstract idea (35 U.S.C. § 101, *Alice/Mayo*) and is not separately
> claimed — only its concrete use as a delivery gate within this system is. Do **not** transcribe
> the "Sovereign Constants" trade-secret values; do **not** restate fabricated precision figures
> (e.g., "eliminate 96.3%").

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the rest of this
  portfolio, not a separate party.
- Assignee: Guardian Posse, LLC. *(Implemented on "Arkansas Ducks and Trails", arkansastrails.org,
  relaying to the Guardian Posse parent platform.)*
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; `preparing`, not "Patent Pending".

## Field
AI systems for outdoor-recreation guidance, and more particularly the governance of AI location and
regulatory outputs so that an output is delivered only when it carries a verifiable provenance and
passes a defined set of cross-checks, with failures disclosed explicitly rather than silently
degraded.

## The problem
AI outdoor guidance has a specific failure mode: **confident fabrication**. A user asking for GPS
coordinates to a launch point, a route, or a water-crossing depth cannot safely receive a
plausible-but-invented answer. Standard models offer no mechanism that distinguishes a coordinate
backed by an authoritative source from one the model produced unsupported, and consensus/voting
schemes can still agree on a wrong answer when agents share the same biases.

## The construction

### Provenance-gated coordinate output (primary claimable mechanism)
Every location output must carry a **source classification** drawn from a fixed set of confidence
tiers — VERIFIED (traceable to an authoritative government source), ESTIMATED (bounded error band),
or APPROXIMATE (wider bounded band) — attached as machine-readable metadata. The pipeline **refuses
to deliver** any coordinate that lacks a traceable source classification; a coordinate without a
verified source cannot be emitted as VERIFIED. WMA boundary coordinates reference the official
agency shapefile/grid by name. This converts "is this coordinate trustworthy?" from a hidden model
judgment into an enforced, downstream-readable gate.

### Acceptance gate with explicit-failure rule
Each candidate recommendation is scored by a normalized integrity value Ω ∈ [0,1] computed over a
set of **required verification checks** (e.g., cross-check against an authoritative source present,
source classification present, freshness check passed). Only an output for which all required
checks are satisfied (Ω = 1.0) is delivered; an output that fails is **rejected and explicitly
disclosed as failed**, never silently downgraded to a quieter low-confidence answer without
disclosure. (Ω here gates *agreement and provenance of checks*; it does not assert factual proof —
see the honesty scope note, and #10 for the shared algebraic form.)

### Capability-declaration handshake (capability-routed relay)
The local agent system connects to a parent platform through a **capability-declaration handshake**:
rather than merely authenticating, the local agent declares its training/version identifier and its
set of **active verification modules**; the parent platform then routes queries to agents whose
declared capabilities match the verification depth a given query requires. This is a real dispatch
and record layer (heartbeat/dispatch), described as such — not as independent re-derivation.

### Staged candidate filter (record/cross-check pipeline)
Recommendations pass a defined sequence of stages — raw ingestion; cross-check against one or more
authoritative sources; a modular-arithmetic candidate-elimination stage; a phase-cycle signature
stage that flags stale/recycled outputs for regeneration; and an algebraic coupling stage — before
delivery. The stages cross-check and gate; they ride on top of the authoritative source and do not
manufacture the underlying fact.

## What is claimed (vs. prior art)
The specific applied combination: (1) **provenance-gated location output** — mandatory source
classification into fixed confidence tiers with refusal to emit unsourced coordinates; (2) a
**delivery acceptance gate** requiring all required verification checks satisfied, with **explicit
failure disclosure** instead of silent degradation; and (3) a **capability-declaration handshake**
that routes queries to agents by their declared verification modules. **Not** claimed: multi-agent
orchestration, consensus/voting, retrieval against authoritative data, coordinate formatting, the Ω
expression itself, or any claim that the system mathematically proves an outdoor fact.

## Honesty / scope note
The relay/agent layer keeps the accountable record and dispatches work; it does not re-derive ground
truth. The strength of a VERIFIED coordinate is exactly the strength of the authoritative source it
is bound to. The Ω gate enforces that required checks/provenance are present, not that the answer is
true. Any "team of N agents" wording is branding, not a representation that N independent verifiers
recompute the result.
