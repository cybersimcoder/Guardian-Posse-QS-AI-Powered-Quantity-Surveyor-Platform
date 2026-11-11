# VG-CMMC-001 · VeriGate CMMC 2.0 / NIST SP 800-171 Evidence Mapping

**Document No.** VG-CMMC-001  
**Revision** rev. B  
**Issued** 2026  
**Status** Self-Assessment · Not a Certification

**Scope** This document maps Guardian Posse VeriGate and Guardian Posse Nucleus capabilities against CMMC 2.0 Level 2 practice domains and the corresponding NIST SP 800-171 Rev 2 control families. It reflects the current state of the codebase as a prototype. It is a self-assessment — not a C3PAO certification, not a government attestation, and not a claim of deployment in any CMMC-scoped environment.

**Formal Proofs Notice** Select algorithmic properties of VeriGate are machine-proven. Core VTS (VeriGate Trust Score) properties — bounded, monotone, severity-gated — are proven in Isabelle/HOL (VeriGate_Trust session, `formal/VeriGate/VTS_Properties.thy`, sorry-free). The Trust Monoid arithmetic core (Invention #28) is machine-checked by Z3 SMT (7/7 first-order obligations, unsat-of-negation). The Verifiable Compliance Bundle (Invention #11) structural binding CB1–CB3 is machine-checked by Z3 SMT (6/6). These proofs strengthen the evidence for several CMMC practices below; they are cited explicitly.

---

## Domain AC · Access Control (NIST 800-171 3.1)

**3.1.1 — Limit system access to authorized users**  
VeriGate maintains a per-device key registry (`verigate_device_keys` table). Edge payloads carry a `CRTA_KEY_ID` that must resolve to a registered device key. Payloads from unregistered devices cannot produce a valid CRTA tag; the gate hard-rejects them at the decode boundary. Status: **Built (prototype key store)**.

**3.1.2 — Limit system access to the types of transactions and functions authorized users are permitted to execute**  
The Nucleus relay endpoint enforces Clerk-authenticated sessions before accepting uplink receipts. Admin-destructive operations require a second-factor OTP gate (per-action email OTP). Status: **Built**.

**3.1.3 — Control the flow of CUI**  
VeriGate intercepts the telemetry decode boundary. Rejected or caveated payloads are quarantined to an uplink queue and never acted on by downstream autonomy logic. The receipt carries a verdict that gates downstream use. Status: **Built (synthetic telemetry; decoder-side flow control proposed for production)**.

---

## Domain AU · Audit & Accountability (NIST 800-171 3.3)

**3.3.1 — Create and retain system audit logs**  
Every VeriGate edge run produces a tamper-evident JSONL audit record. Each record carries `receiptId`, `inputHash`, `verdict`, `confidence`, `checks`, and a keyed HMAC chain tag (`prevMac` bound when present). The chain is append-only. Status: **Built**.

**3.3.2 — Ensure that the actions of individual users can be traced**  
Uplink receipts include device identity (`deviceId` derived from `CRTA_KEY_ID`) and session context. The Nucleus relay adds envelope identity before writing to the durable ledger. Audit keyed integrity: HMAC-SHA256 origin binding per envelope (AU-3.3 pattern). Status: **Built**.

**Formal proof evidence for AU:** The Verifiable Compliance Bundle (Invention #11) is machine-checked by Z3 SMT — CB3 chain binding proves that editing a run's root or reordering prior runs changes the chained head (tamper-evident, non-repudiable chain). The Trust Monoid [A1] associativity and [A3] no-laundering properties (Invention #28, Z3-checked) mean that audit composition cannot launder a low-severity finding into a higher composite score.

---

## Domain IA · Identification & Authentication (NIST 800-171 3.5)

**3.5.1 — Identify system users, processes acting on behalf of users, and devices**  
Devices are identified by `CRTA_KEY_ID` (shared key identifier). Receipts carry `deviceId`. The production key-provisioning pattern (`CRTA_KEY_ID` + `CRTA_KEY`, out-of-band) is documented in VG-INTEG-001. Status: **Built (co-located demo key in prototype; out-of-band provisioning documented)**.

**3.5.3 — Use multifactor authentication for local and network access**  
Admin-destructive operations in the Guardian Posse QS and Nucleus relay require Clerk MFA (TOTP second factor). Per-action email OTP adds a second authentication layer for sensitive actions. Status: **Built**.

**Formal proof evidence for IA:** The CRTA keyed attestation (Invention #01, filed 2026-07-07) provides true codeword-codebook authentication — HMAC-SHA256 over the binding, recomputed at decode. PCM-IV (PUF Key Manager) proposes re-deriving keys from chip fabrication variance, eliminating stored key exposure (proposed, not yet wired in).

---

## Domain SC · System & Communications Protection (NIST 800-171 3.13)

**3.13.1 — Monitor, control, and protect communications at external boundaries**  
The VeriGate edge gate operates at the decode boundary — the last point before autonomy acts on telemetry. All payloads receive a verdict before use. Hard rejections block the payload entirely. Status: **Built**.

**3.13.8 — Implement cryptographic mechanisms to prevent unauthorized disclosure during transmission**  
CRTA tag (HMAC-SHA256) authenticates each codeword block at encode; the gate recomputes at decode. Receipt digest is non-keyed tamper-evidence today; per-receipt signing is proposed future work. Status: **Built (CRTA keyed); Proposed (receipt signing)**.

**3.13.10 — Establish and manage cryptographic keys**  
The production key pattern (`CRTA_KEY_ID` + 64-hex HMAC-SHA256 key, out-of-band) is documented. Key rotation is manual today. PCM-IV (PUF Key Manager, proposed) would re-derive keys on-demand from silicon, eliminating storage. Status: **Documented (production pattern); Proposed (PUF hardening)**.

**3.13.16 — Protect the authenticity of communications sessions**  
CRTA chain binding (video path: Invention #01) links each frame tag to stream identity, frame index, timestamp, content hash, perceptual hash, and prior tag under HMAC-SHA256. Any splice, reorder, or substitution invalidates every downstream tag. Status: **Built**.

---

## Domain SI · System & Information Integrity (NIST 800-171 3.14)

**3.14.1 — Identify, report, and correct information and information system flaws**  
VeriGate applies deterministic checks per payload (schema, codebook, range, CRTA, cross-field consistency). Soft anomalies are caveated; hard anomalies are rejected. Failures are recorded in the audit log with `checkId`, `severity`, and `detail`. Status: **Built**.

**3.14.6 — Monitor organizational systems to detect attacks and indicators of potential attacks**  
Continuous CRTA pipeline (§2 of VG-SPEC-001) detects injected, forged, and replay attacks in real time. The pipeline runs VeriGate continuously with scheduled attack injection. Status: **Built (synthetic telemetry)**.

**3.14.7 — Identify unauthorized use of organizational systems**  
Payloads from unregistered `CRTA_KEY_ID` values hard-reject at the gate. Forged receipts (valid payload, substituted codebook) are caught by the CRTA check (`codeword.roundtrip`). Status: **Built**.

**Formal proof evidence for SI:** VTS properties (Isabelle/HOL, VeriGate_Trust session): (1) Bounded — confidence always ∈ [0,100]; (2) Monotone — improving any check never lowers the overall score; (3) Severity-gated — one hard failure caps the composite score by design, not a post-hoc clamp. These properties mean the integrity gate cannot be manipulated by selectively improving non-critical checks to mask a hard failure.

---

## Domain MP · Media Protection (NIST 800-171 3.8)

**3.8.9 — Protect the confidentiality of backup CUI at storage locations**  
Audit logs are stored in PostgreSQL with HMAC-keyed integrity. The audit chain (`prevMac` binding) detects any tampering with historical records. Status: **Built (local key-ring; optional AWS KMS authority for production)**.

---

## Domain CM · Configuration Management (NIST 800-171 3.4)

**3.4.3 — Track, review, approve, and log changes to organizational systems**  
VeriGate codebook changes require a version bump (`codebookVersion`). Old-version payloads receive a `CAVEATED` verdict (drift detection) until the new codebook is confirmed. The change is auditable from the receipt log. Status: **Built**.

---

## Formal Proofs Summary

The following machine-verified properties are incorporated as evidence across this mapping:

| Proof | Scope | Tool | Status |
|-------|-------|------|--------|
| VTS Bounded | Confidence ∈ [0,100] always | Isabelle/HOL | Verified (sorry-free) |
| VTS Monotone | Improving checks never lowers score | Isabelle/HOL | Verified (sorry-free) |
| VTS Severity-gated | One hard failure caps composite | Isabelle/HOL | Verified (sorry-free) |
| Trust Monoid A1 assoc/commute/identity | ⊕ is a monoid | Z3 SMT | Machine-checked (7/7) |
| Trust Monoid A3 no-laundering | Low-severity cannot boost composite | Z3 SMT | Machine-checked (7/7) |
| Trust Monoid A4 duality | Failing higher-weight receipt lowers score | Z3 SMT | Machine-checked (7/7) |
| Bundle CB1 binding | Any leaf change changes root | Z3 SMT | Machine-checked (6/6) |
| Bundle CB3 chain edit | Editing run changes chained head | Z3 SMT | Machine-checked (6/6) |

**Honest scope.** Isabelle was removed from this deployment environment to keep the deployment image under the 8 GiB limit. The published `.thy` files are sorry-free and machine-checkable by any standard Isabelle/HOL install (`isabelle build -d formal LegalVerify_Compliance VeriGate_Trust`). Z3 SMT checks run in-environment via WebAssembly (z3-solver). Neither the Isabelle proofs nor the Z3 checks constitute a government certification or C3PAO assessment.

---

## Patent Portfolio

All inventions filed 2026-07-07 with the USPTO. Awaiting receipt confirmation.

| No. | Title | CMMC Relevance |
|-----|-------|----------------|
| GP-#01 | Codeword Round-Trip Attestation (CRTA) + iterative frame chain binding | IA-3.5.1, SC-3.13.8, SC-3.13.16 |
| GP-#02 | VeriGate edge attestation + VTS per-frame confidence score | SI-3.14.1, SI-3.14.7 |
| GP-#05 | OPM — Outvoting-Prevention Monitor, runtime formal property assertion | SI-3.14.6 |
| GP-#06 | Adversarial-Verifier Duality + VTS sensitivity analysis | SI-3.14.6, SI-3.14.7 |
| GP-#28 | Trust Monoid — no-laundering severity floor, ⊕ associative composition | AU-3.3.1, SI-3.14.1 |

---

## Limitation & Disclaimer

This document is a **self-assessment**. It reflects the current state of VeriGate as a working prototype. It is not:
- A CMMC Level 2 certification by a C3PAO
- A government authority to operate (ATO)
- A claim of deployment in any CUI-scoped production environment
- A claim that any listed RTOS has been certified for VeriGate

Quantitative figures come from synthetic telemetry through a surrogate codec. Figures validate the measurement harness, not any fielded system. Heuristics, weights, and thresholds are tunable policy and may need revision when real operational data is available.

*Guardian Posse, LLC · gpcybersecurity.com · VG-CMMC-001 rev. B · 2026*
