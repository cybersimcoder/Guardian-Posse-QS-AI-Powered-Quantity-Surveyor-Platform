---
name: DARPA NeurPac proposal evidentiary sections
description: How the NEURPAC-DEFEND DARPA abstract cites cybersecurity/regulatory mapping, compaction ratios, and GP's own proofs/patents as evidence — and the honesty guardrails applied.
---

`darpa/DARPA-DSO-NeurPac-Abstract.md` was expanded with:
- **Section 4.5** — cybersecurity-to-regulation mapping (CMMC 2.0 L2/NIST 800-171, FIPS-140-3, NIST AI RMF, DoD Zero Trust, FedRAMP), each tagged evidenced/gated/governs per the same discipline as `complianceMap.ts`. Never claims certification — only traceability.
- **M1 metric** — tightened to name the already-cited 92.1% SDA figure as ">90%" and added a ≥90%-reduction-sustained sub-target for high-redundancy payload classes, without inventing new measured numbers.
- **Appendix B** — cites Guardian Posse's own Isabelle proofs (`formal/`), the Z3 SMT arithmetic-core cross-check, and the patent portfolio (36 filed inventions: 15 USPTO-submitted 2026-07-07, 20 preparing) as evidence of GP's *own* R&D execution — explicitly NOT prior art for AtomBeam's NeurPac core algorithm (that IP is AtomBeam's, Appendix A).
- **Section 11 gap entry** added in lockstep, restating that none of the above is a certification/completed-proof claim (4 total open Isabelle `sorry` items remain).

**Why:** the doc's existing honesty convention (Section 11 "Gaps & Substantiation Status") requires every new evidentiary claim to get a matching gap/caveat entry, or the doc's own internal audit trail breaks.

**How to apply:** if compaction ratios, proof sorry-counts, or patent submitted/preparing counts change elsewhere in the repo, update this file's three touch points (4.5, M1, Appendix B) and their Section 11 gap paragraph together — they're designed to be read as one reconciled evidence chain, not independent claims.
