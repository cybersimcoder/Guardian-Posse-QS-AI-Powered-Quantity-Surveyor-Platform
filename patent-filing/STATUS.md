# Filing status tracker (single source of truth)

All 10 applications were filed with the USPTO on **June 22, 2026**. Public sites
may now lawfully display **"Patent Pending"**. Application numbers will be updated
here as USPTO assigns them (typically 2–6 weeks after filing).

| # | Invention | Stage | Type | App. No. | Filing date | Attorney |
|---|-----------|-------|------|----------|-------------|----------|
| 01 | CRTA — Codeword Round-Trip Attestation (+Chain Binding addendum) | filed | provisional | pending assignment | 2026-06-22 | — |
| 02 | VeriGate edge attestation + Trust Score | filed | provisional | pending assignment | 2026-06-22 | — |
| 03 | Talent Scout — BEM calibrated matching | filed | provisional | pending assignment | 2026-06-22 | — |
| 04 | Verified Legal AI — replay-identity + verdict | filed | provisional | pending assignment | 2026-06-22 | — |
| 05 | OPM — Outvoting-Prevention Monitor (runtime formal property assertion) | filed | provisional | pending assignment | 2026-06-22 | — |
| 06 | Adversarial-Verifier Duality + VTS Sensitivity Analysis | filed | provisional | pending assignment | 2026-06-22 | — |
| 07 | Legal Citation Round-Trip Attestation (LCRA) — corpus-bound citation chain | filed | provisional | pending assignment | 2026-06-22 | — |
| 08 | Platt Calibration Formal Bounds — machine-checked monotonicity + conservatism | filed | provisional | pending assignment | 2026-06-22 | — |
| 09 | Domain-Agnostic Formally Verified AI Confidence Certification — parent lemma + protocol (DARPA-rigor) | filed | provisional | pending assignment | 2026-06-22 | — |
| 10 | Truth Sequence Cohort Fitness Scoring System — Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A), BEM-gated + recency-weighted reply velocity per unit behavior cost | filed | provisional | pending assignment | 2026-06-22 | — |

Stage values: `idea` → `disclosure-ready` → `attorney-review` → `filed` →
`pending` → `granted` / `abandoned`.

Type values: `provisional` | `non-provisional` | `PCT`.

---

## Public marker sync

The public sites display a patent marker next to the relevant math. All are now
set to `pending` (filing date 2026-06-22):

- AtomBeam VeriGate (CRTA + VTS, #01/#02): `artifacts/atombeam-grid/src/lib/patent.ts`
- Talent Scout matching (#03): `artifacts/kojie-talent-scout/src/lib/patent.ts`
- Verified Legal AI engine (#04, #07, #08, #09): `artifacts/verified-legal-ai/src/lib/patent.ts`

Each config renders as:
- `preparing`  → "Patent application in preparation"  (lawful before filing)
- `pending`    → "Patent Pending" (+ optional App. No.)  (only lawful AFTER filing — **we are here**)
- `granted`    → "U.S. Patent No. …"

---

## Next steps

- [ ] Record USPTO application numbers here as they are assigned (2–6 weeks post-filing).
- [ ] Update `appNumber` in each artifact's `patent.ts` once numbers are received.
- [ ] File non-provisional applications within 12 months of provisional filing (by 2027-06-22).
- [ ] Confirm PCT strategy with counsel if international coverage is desired.

---

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-06-20  
**Filing date:** 2026-06-22  
**Bar date (§ 102(b)(1)(B) grace period expires):** 2027-06-20
