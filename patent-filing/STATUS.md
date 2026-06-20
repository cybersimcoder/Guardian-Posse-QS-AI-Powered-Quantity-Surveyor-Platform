# Filing status tracker (single source of truth)

Update this table as each invention moves through the pipeline. When an
application is actually filed, set Stage to `filed`, record the application
number and filing date, and then update the public-site patent markers (see
"Public marker sync" below) so the live sites may lawfully read "Patent Pending".

| # | Invention | Stage | Type | App. No. | Filing date | Attorney |
|---|-----------|-------|------|----------|-------------|----------|
| 01 | CRTA — Codeword Round-Trip Attestation (+Chain Binding addendum) | disclosure-ready | — | — | — | TODO |
| 02 | VeriGate edge attestation + Trust Score | disclosure-ready | — | — | — | TODO |
| 03 | Talent Scout — BEM calibrated matching | disclosure-ready | — | — | — | TODO |
| 04 | Verified Legal AI — replay-identity + verdict | disclosure-ready | — | — | — | TODO |
| 05 | OPM — Outvoting-Prevention Monitor (runtime formal property assertion) | disclosure-ready | — | — | — | TODO |
| 06 | Adversarial-Verifier Duality + VTS Sensitivity Analysis | disclosure-ready | — | — | — | TODO |
| 07 | Legal Citation Round-Trip Attestation (LCRA) — corpus-bound citation chain | disclosure-ready | — | — | — | TODO |
| 08 | Platt Calibration Formal Bounds — machine-checked monotonicity + conservatism | disclosure-ready | — | — | — | TODO |
| 09 | Domain-Agnostic Formally Verified AI Confidence Certification — parent lemma + protocol (DARPA-rigor) | disclosure-ready | — | — | — | TODO |
| 10 | Truth Sequence Cohort Fitness Scoring System — Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A), BEM-gated + recency-weighted reply velocity per unit behavior cost | disclosure-ready | — | — | — | TODO |

Stage values: `idea` → `disclosure-ready` → `attorney-review` → `filed` →
`pending` → `granted` / `abandoned`.

Type values (once filed): `provisional` | `non-provisional` | `PCT`.

---

## Public marker sync

The public sites display a patent marker next to the relevant math. It is driven
by a small per-artifact config so it can be flipped without code changes to the
surrounding page. Keep these in sync with the table above:

- AtomBeam VeriGate (CRTA + VTS, #01/#02): `artifacts/atombeam-grid/src/lib/patent.ts`
- Talent Scout matching (#03): `artifacts/kojie-talent-scout/src/lib/patent.ts`
- Verified Legal AI engine (#04): `artifacts/verified-legal-ai/src/lib/patent.ts`

Each config exposes a status that renders as:
- `preparing`  → "Patent application in preparation"  (lawful before filing)
- `pending`    → "Patent Pending" (+ optional App. No.)  (only lawful AFTER filing)
- `granted`    → "U.S. Patent No. …"

**Do not set any marker to `pending` until STATUS.md shows that invention as
`filed` with a real application number.**

---

## TODO before attorney handoff
- [ ] Fill inventor legal name(s) and conception date(s) in each disclosure.
- [ ] Complete the "Public disclosure log" in each disclosure (any live page,
      demo, talk, or sale that describes the method, with dates).
- [ ] Confirm assignee entity name and that inventor→assignee assignment exists.
- [ ] Decide provisional vs non-provisional strategy with counsel (provisional
      is cheaper, secures a date, and buys 12 months — but only the later
      non-provisional's claims are examined).
