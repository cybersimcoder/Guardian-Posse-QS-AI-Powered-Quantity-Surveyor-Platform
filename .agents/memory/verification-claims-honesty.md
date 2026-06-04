---
name: Verification-claims honesty mapping
description: Which "re-derive before they trust" copy claims are backed by real code vs narrative-only, for honest marketing copy across kojie.works artifacts.
---

Under the project's STRICT HONESTY ethos, marketing copy that says a mechanism
"independently re-derives before it trusts" must map to real recomputation in code.
Verified mapping (re-check code before reusing — these are claims about state when written):

- **VeriGate** (`artifacts/api-server` verigateCore.ts + `artifacts/atombeam-grid` Verigate.tsx):
  REAL re-derivation. Core does NOT trust the uplinked receipt; it re-runs the edge
  verifier on the raw payload and trusts only when re-derived hash/verdict/checks agree.
  Safe to call "independent re-derivation".
- **verified-legal-ai legal gate** (legalVerifyEngine.ts): REAL re-derivation. Two-pass —
  Pass 1 untrusted draft, Pass 2 separate verifier treats the draft as an untrusted claim
  and re-derives/audits against the verified corpus, deterministic reconciliation + confidence
  caps. Safe to call "independent re-derivation".
- **Guardian Posse "relay / team of 12 agents"** (guardianPosseRelay.ts): NARRATIVE-ONLY.
  Real heartbeat/dispatch client to gpcybersecurity.com (capabilities like vision_analysis,
  consensus_engine, compliance_check) — but there are NOT 12 distinct agents and it does NOT
  re-derive. Describe it as the accountable record / audit-trail / dispatch layer, NEVER as
  "re-derives". "12 agents · trademarked" is branding, not a code claim.

VeriGate has TWO distinct trust mechanisms — do not conflate them in copy:
- **receipt digest**: NON-keyed SHA-256, tamper-EVIDENCE only (forgeable by anyone; the core
  defends by re-deriving, not by the digest itself). Never call it authentication.
- **CRTA (codeword.roundtrip)**: KEYED HMAC-SHA256 tag binding (codebookId, version, codeword
  bits, sequence). This IS true authentication of the codeword↔codebook binding. BUILT and runs
  end-to-end, but on SYNTHETIC codeword bits with a co-located DEMO key — real per-link keys are
  provisioned out of band (never shipped in client code) and real encoder integration is future
  work. Honest claim: "keyed authentication, built on synthetic codewords w/ demo key", NOT
  "authenticates fielded NeurPac codewords".

**Why:** copy once lumped "the relay" into a "all re-derive before they trust" claim, which
overstated. The relay is record-keeping, not recomputation. CRTA copy must keep the
keyed-vs-non-keyed and synthetic-key caveats explicit.

**How to apply:** when propagating the "Family / never act alone" message, only attach the
re-derive claim to VeriGate and the legal gate. For the relay, say it keeps the accountable
record. Don't unilaterally rewrite the trademarked "12 agents" branding — flag it to the user.

## The 4-agent LLM consensus is NEVER the generator of a regulated number
Regulated numbers (DCGL, WRS/Sign Test, MDA, etc.) are computed deterministically from
closed-form formulas coded from the cited NUREG/MARSSIM/10 CFR clause. The four-LLM
consensus + the four math gates (CV, Modified Z-score, Fleiss' κ, Quorum) CORROBORATE /
cross-check inputs and interpret free-text — they ride on top, they don't produce the value.
**Why:** intelligence-layer "pipeline" copy that says "every regulated value travels the
same path" with step 1 = four-agent consensus reads as if the LLMs generate/gate the number,
contradicting the canonical trust-page line "never the generator of a regulated number"
(architect flagged this). **How to apply:** frame the agent panel as "corroboration", the
math gates as gating *agreement* (not the number), and state up front that the number is
computed deterministically. Reserve "re-derive" for VeriGate core only.
