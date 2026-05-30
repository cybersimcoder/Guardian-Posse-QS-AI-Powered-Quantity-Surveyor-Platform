---
name: kojie.works honesty convention
description: How not-built/unproven capabilities must be labeled across the DARPA doc and the atombeam-grid site; read before writing any marketing/proposal copy.
---

# kojie.works honesty convention

The user (fluent, terse) treats honesty as a hard requirement: **every capability
that is not actually built/fielded must be explicitly labeled** proposed / not-built /
prototype / synthetic / measured-on-host — at the point of claim, not only in a
footnote.

**Why:** this is DARPA-proposal-adjacent material; overstating a capability is a
credibility (and integrity) failure the user will reject. A prior code review failed
the task purely on unqualified gate claims even though the numbers were correct.

**How to apply:**
- The DARPA doc (`darpa/DARPA-DSO-NeurPak-Abstract.md`) is the source of truth for
  what is proven vs. proposed. Section 11 (Gaps) + Appendix A list every caveat and
  every number's sourcing. Any site copy must not exceed what those say.
- Current honest status of the VeriGate / Leap C work: re-grounding (telemetry/
  protocol/codebook-consistency) + two-tier latency (deterministic edge fast path +
  deferred core consensus) **exist as a synthetic-data prototype, measured-on-host**
  — NOT a fielded <1 ms guarantee. Consensus agents are deterministic heuristics, not
  an LLM panel. Receipt digest is non-keyed (tamper-evidence, not auth). Keyed CRTA
  codeword round-trip is **designed, not built**.
- Throughput/latency/patent numbers (3.2–12.6×, 68.6–92.1%, 58% Link16/JREAP, ~70%
  oilfield, ~1 ms MCU, ~70 issued/110+ pending) are **AtomBeam-reported, not yet
  independently re-measured** — always label sourcing.
- When you change a capability claim in one place (site or doc), check the other for
  drift — they must stay consistent.
