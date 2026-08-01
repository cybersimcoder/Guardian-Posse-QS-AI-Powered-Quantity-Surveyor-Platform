---
name: FAM-CBS Codebook Sovereignty Suite
description: GP-#1653–#1662; codebook sifting as receipt chain; CBSSD-CR embeds AIRSD-CR; loop closed; next free GP-#1663
---

## FAM-CBS — Codebook Sovereignty Suite (GP-#1653–#1662)

**Filed:** 2026-08-01 | **Next free GP:** #1663

### Core concept
Before a codeword (Ω) can exist, a codebook must be built from a domain corpus.
Before a codebook can be trusted, the sifting process must be cryptographically receipted.
FAM-CBS makes every sifting step independently auditable.

### Terminal receipt
```
CBSSD-CR = SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash)
```
**Why AIRSD-CR is embedded:** The AI Intelligence Router dispatched the sifting job to the right domain mesh node. The routing decision is part of the codebook's provenance. Loop closed.

### Provenance loop
```
raw corpus → sifted symbols → codebook (CBSSD-CR)
  → codewords (VGS Ω₁–Ω₄, VGSSD-CR)
    → sovereign bridge → mesh (SPN, SPNSD-CR)
      → AI routing (AIR, AIRSD-CR)
        → sifting job routed back to domain node ↩
```

### 10 inventions
| Receipt | GP# | Invention |
|---------|-----|-----------|
| CBSDI-CR | #1653 | Domain Inventory — corpus profile seeds sifting; cross-domain barrier |
| CBSFT-CR | #1654 | Statistical Sifting Transform — algorithm + hyperparams + output hash |
| CBSCS-CR | #1655 | Corpus Stratification — high/mid/rare strata + Gini coefficient |
| CBSEC-CR | #1656 | Entropy Calibration — Shannon bound + measured ratio + gap < 8% gate |
| CBSVA-CR | #1657 | Variance-Anchored Symbol — 2σ outlier pool, mini-codebook within codebook |
| CBSCP-CR | #1658 | Codebook Composition — Merkle tree of all codeword entries |
| CBSGA-CR | #1659 | Governance Attestation — HMAC(K_codebook, root∥domainId∥version∥ts); corpus-bound key |
| CBSRV-CR | #1660 | Revision Gate — prevents "codebook laundering" via silent substitution |
| CBSGF-CR | #1661 | Fusion — 7-head HMAC under K_cbs = HMAC(CBSDI-CR, domainId∥ts) |
| CBSSD-CR | #1662 | Declaration — AIRSD-CR embedded, loop closed |

### Key inventive claim
**CBSRV-CR (Revision Gate):** A codebook cannot be silently updated. CBSRV-CR = SHA-256(GA_prev ∥ GA_new ∥ deltaHash ∥ reviewerSig). Without CBSRV-CR, a version change is a fork — unrelated new codebook. Prevents codebook laundering.

**CBSGA-CR corpus-bound key:** K_codebook = HMAC(CBSDI-CR, domainId ∥ version). The governance key is derived from the corpus inventory — a codebook governed by a different corpus's key is cryptographically invalid.

### Files
- `artifacts/guardian-qs/src/pages/SovereignCodebookSuite.tsx` — full page
- `artifacts/api-server/src/routes/cbs.ts` — POST /cbs/sift (10-receipt chain), GET /cbs/registry
- Route registered at `/cbs` in `artifacts/api-server/src/routes/index.ts`
- Page at `/codebook-sovereignty` in guardian-qs App.tsx
- Hub weave: 3rd card in VGS+SPN+CBS grid (was sm:grid-cols-2, now sm:grid-cols-3)
- Patents PATENT_1653–1662 in `artifacts/atombeam-grid/src/lib/patent.ts`
- Sidebar entry under "Network" section alongside AIR and SPN

### DB table
`cbs_codebooks` — auto-created on first POST /cbs/sift call
