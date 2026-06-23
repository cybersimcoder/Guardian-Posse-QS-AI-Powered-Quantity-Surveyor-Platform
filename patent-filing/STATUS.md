# Filing status tracker (single source of truth)

All 10 applications were submitted to the USPTO on **June 22, 2026**. Status is
**submitted — awaiting USPTO filing receipts and application number assignment**
(typically 2–6 weeks after submission). Public sites display
**"Patent application filed 2026-06-22"** until filing receipts are in hand.

Once the filing receipt arrives for each invention, set Stage to `pending`,
record the application number, and update `appNumber` in the relevant
`artifacts/*/src/lib/patent.ts` — at that point the live sites will lawfully
display **"Patent Pending"**.

| # | Invention | Stage | Type | App. No. | Filing date | Attorney |
|---|-----------|-------|------|----------|-------------|----------|
| 01 | CRTA — Codeword Round-Trip Attestation (+Chain Binding addendum) | submitted | provisional | pending assignment | 2026-06-22 | — |
| 02 | VeriGate edge attestation + Trust Score | submitted | provisional | pending assignment | 2026-06-22 | — |
| 03 | Talent Scout — BEM calibrated matching | submitted | provisional | pending assignment | 2026-06-22 | — |
| 04 | Verified Legal AI — replay-identity + verdict | submitted | provisional | pending assignment | 2026-06-22 | — |
| 05 | OPM — Outvoting-Prevention Monitor (runtime formal property assertion) | submitted | provisional | pending assignment | 2026-06-22 | — |
| 06 | Adversarial-Verifier Duality + VTS Sensitivity Analysis | submitted | provisional | pending assignment | 2026-06-22 | — |
| 07 | Legal Citation Round-Trip Attestation (LCRA) — corpus-bound citation chain | submitted | provisional | pending assignment | 2026-06-22 | — |
| 08 | Platt Calibration Formal Bounds — machine-checked monotonicity + conservatism | submitted | provisional | pending assignment | 2026-06-22 | — |
| 09 | Domain-Agnostic Formally Verified AI Confidence Certification — parent lemma + protocol (DARPA-rigor) | submitted | provisional | pending assignment | 2026-06-22 | — |
| 10 | Truth Sequence Cohort Fitness Scoring System — Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A), BEM-gated + recency-weighted reply velocity per unit behavior cost | submitted | provisional | pending assignment | 2026-06-22 | — |
| 11 | Verifiable Compliance Bundle — Merkle commitment over six per-run compliance leaves + selective-disclosure proofs + cross-run transparency chain | preparing | provisional | — | — | — |
| 12 | ARCOS-methodology-aligned Assurance Case — per-run GSN/SACM-aligned claim→argument→evidence graph, theorem/crypto-grounded nodes, fold bound to the #11 bundle root | preparing | provisional | — | — | — |

Stage values: `idea` → `disclosure-ready` → `attorney-review` → `submitted` →
`pending` (USPTO receipt confirmed) → `granted` / `abandoned`.

---

## Public marker sync

Each artifact's `patent.ts` drives the badge label:
- `preparing`  → "Patent application in preparation"   (pre-filing)
- `submitted`  → "Patent application filed {date}"     (submitted; receipt pending) ← **we are here**
- `pending`    → "Patent Pending" (+ App. No. once assigned)  (receipt confirmed)
- `granted`    → "U.S. Patent No. …"

Files to update when receipts arrive:
- AtomBeam VeriGate (#01/#02): `artifacts/atombeam-grid/src/lib/patent.ts`
- Talent Scout (#03): `artifacts/kojie-talent-scout/src/lib/patent.ts`
- Verified Legal AI (#04, #07, #08, #09): `artifacts/verified-legal-ai/src/lib/patent.ts`

---

## Next steps

- [ ] Record USPTO filing receipts and application numbers here as received (2–6 weeks).
- [ ] Set `stage: "pending"` and `appNumber` in each `patent.ts` once receipt is confirmed.
- [ ] File non-provisional applications within 12 months of provisional filing (by 2027-06-22).
- [ ] Confirm PCT strategy with counsel if international coverage is desired.

---

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-06-20  
**Submission date:** 2026-06-22  
**Bar date (§ 102(b)(1)(B) grace period expires):** 2027-06-20
