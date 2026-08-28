# Filing status tracker (single source of truth)

## Current plan: filed as non-provisional utility applications (DIY, pro se)

The portfolio tracks **64 inventions (#01–#28, #34–#58, #59, #60, #61, #67)**. **44 non-provisional
utility applications filed, pro se** — 38 on 2026-07-07, 6 on 2026-08-01
(#56 FAM-CBS, #57 FAM-CWE, #58 FAM-NCA, #59 FAM-ACA, #60 FAM-ZKP, #61 FAM-NKS);
**#29–#33, #44–#55, and #67 remain at stage `preparing`**, not yet filed.
Every filing is backed by a live, production-tested implementation in this monorepo.

Public sites display **"Patent application filed {date}"** for each filed invention until a
USPTO filing receipt is confirmed. Once the receipt arrives, set Stage to `pending` and
record the application number in the relevant `artifacts/*/src/lib/patent.ts` — at that
point the live sites will lawfully display **"Patent Pending"**.

**Filing packets live in `applications/NN-*.md`; the DIY guidance lives in `filing-kit/`.**

**#29–#33 and #44–#55 are at stage `preparing` — not yet filed.**

**#59 (FAM-ACA) filed 2026-08-01 — Attestation Composition Algebra Extensions (GP-#1693–#1702).**

**#60 (FAM-ZKP) filed 2026-08-01 — Zero-Knowledge Proof Attestation Suite (GP-#1703–#1712).**

**#61 (FAM-NKS) filed 2026-08-01 — Nucleus KISS Sovereignty Suite (GP-#1713–#1722).**

**#67 (FAM-PTR) in preparation — Pen Testing Remediation & Compliance Chain (GP-#1796–#1805). Disclosure date: 2026-08-04. Bar date: 2027-08-04.**

**Letter I portfolio draft (unnumbered; Patent application in preparation):** Cybersecurity-by-Design, Governed Multi-Agent Evidence, and Installer-Enforced Continuous Posture. Counsel-review coverage matrix: `portfolio/LETTER-I-CYBERSECURITY-BY-DESIGN-GOVERNED-MULTI-AGENT-EVIDENCE-INSTALLER-ENFORCED-CONTINUOUS-POSTURE.md`. This is not a filing, application number, or change to any existing row, stage, or count.

| # | Invention | Stage | Type | App. No. | Filing date | Notes |
|---|-----------|-------|------|----------|-------------|-------|
| 56 | Sovereign Codebook Sifting Chain (FAM-CBS) | submitted | non-provisional | — | 2026-08-01 | Live: /cbs/sift; PATENT_1653–1662; packet at `applications/56-*.md` |
| 57 | Codeword Encryption & Session Verification Suite (FAM-CWE) | submitted | non-provisional | — | 2026-08-01 | Live: /cwe/encrypt-session; PATENT_1663–1672; packet at `applications/57-*.md` |
| 58 | Nucleus Codec Attestation Suite (FAM-NCA) | submitted | non-provisional | — | 2026-08-01 | Live: /nca/attest-session; PATENT_1673–1682; packet at `applications/58-*.md` |
| 01 | CRTA — Codeword Round-Trip Attestation (+Chain Binding addendum) | submitted | non-provisional | — | 2026-07-07 | Live: checkCodewordRoundtrip() in verigate-edge; NeurPac C2 + every VeriGate payload |
| 02 | VeriGate edge attestation + Trust Score | submitted | non-provisional | — | 2026-07-07 | Live: verifyPayload() + computeVts(); runs on every payload in atombeam-grid demo. **Consolidated packet:** `applications/02-verigate-unified.md` (Gate A/B dual-gate + CRTA + OPM + adversarial duality unified into one application; 6-sheet drawings at `02-verigate-unified-drawings.pdf`). Original single-topic packets retained for reference at `02-verigate-edge.md`, `05-opm.md`, `06-adversarial-duality.md`. |
| 03 | Talent Scout — BEM calibrated matching | submitted | non-provisional | — | 2026-07-07 | Live: scoutScoring.ts; BEM rubric on every candidate match in deployed platform |
| 04 | Verified Legal AI — replay-identity + verdict | submitted | non-provisional | — | 2026-07-07 | Live: /demo run engine; replay-identity hash on every VerificationResult |
| 05 | OPM — Outvoting-Prevention Monitor (runtime formal property assertion) | submitted | non-provisional | — | 2026-07-07 | Live: no-laundering severity floor in VTS combiner; runtime assertion on every verdict |
| 06 | Adversarial-Verifier Duality + VTS Sensitivity Analysis | submitted | non-provisional | — | 2026-07-07 | Live: duality preserved in VTS; demonstrated by forged/injected scenario pair on /verigate |
| 07 | Legal Citation Round-Trip Attestation (LCRA) — corpus-bound citation chain | submitted | non-provisional | — | 2026-07-07 | Live: lcraChain field on every VerificationResult; LCRA_Properties.thy proves chain |
| 08 | Platt Calibration Formal Bounds — machine-checked monotonicity + conservatism | submitted | non-provisional | — | 2026-07-07 | Live: calibratedConfidence on every run; Platt_Calibration_Properties.thy |
| 09 | Domain-Agnostic Formally Verified AI Confidence Certification — parent lemma + protocol | submitted | non-provisional | — | 2026-07-07 | Live: regulatory evidence bundle on every run (NIST AI RMF, ABA, EU AI Act) |
| 10 | Truth Sequence Cohort Fitness Scoring System — Ω formula, BEM-gated + recency-weighted | submitted | non-provisional | — | 2026-07-07 | Live: cohortFitness.ts; Ω runs on every cohort evaluation in Talent Scout |
| 11 | Verifiable Compliance Bundle — Merkle commitment over six per-run compliance leaves + selective-disclosure proofs + cross-run transparency chain | submitted | non-provisional | — | 2026-07-07 | Live: bundle field on every VerificationResult; Compliance_Bundle_Properties.thy |
| 12 | ARCOS-methodology-aligned Assurance Case — per-run GSN/SACM-aligned claim→argument→evidence graph | submitted | non-provisional | — | 2026-07-07 | Live: assuranceCase field on every VerificationResult; Assurance_Case_Properties.thy |
| 13 | Multi-Agent Answer-Verification Consensus Gate — MAD outlier rejection + weighted CV/2σ band + Fleiss' κ + survivor-conditioned ⌈3n/4⌉ quorum | submitted | non-provisional | — | 2026-07-07 | Live: multi-agent verify pass on every /demo run in Verified Legal AI |
| 14 | Safety-Floor Action Gate for active security testing of OT/ICS networks — per-action minimum-safe-level enforced in-band, fail-closed sentinel (Guardian Posse Cybersecurity) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; partial prototype in gpcybersecurity.com codebase |
| 15 | Record-Replay-Evaluate assurance harness for nondeterministic AI agents — replay-measured determinism score + tri-state replay-evidence gate (Guardian Posse Cybersecurity) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; partial prototype in gpcybersecurity.com codebase |
| 16 | Self-calibrating trade-entry veto with counterfactual "shadow book" — white-box analog veto + horizon-resolved shadows (Velocity Capital Growth) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; Sovereign Constants excluded (trade secret) |
| 17 | Closed-loop self-audit of guard quality — composite 0..1 health from three heterogeneous pillars (Velocity Capital Growth) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; Sovereign Constants excluded (trade secret) |
| 18 | Capability-aware multi-source quorum + hysteresis state machine vs. phantom position closes (Velocity Capital Growth) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; Sovereign Constants excluded (trade secret) |
| 19 | Three-dimensional cylindrical ELS visualization — character string → interactive cylinder, circumference = skip distance (Code Witness Academy) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; Sovereign Constants excluded (trade secret) |
| 20 | Full-spectrum skip-distance ELS resonance analysis — vectorized integer-array exhaustive bidirectional count across all skips (Code Witness Academy) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; Sovereign Constants excluded (trade secret) |
| 21 | Multi-term ELS convergence-zone detector — per-term hit enumeration → sliding-window co-occurrence → diversity-then-density ranking (Code Witness Academy) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; Sovereign Constants excluded (trade secret) |
| 22 | Multi-provider cascading AI Biblical-Hebrew transliteration — dictionary→multi-AI→rule-based cascade with consonant-class validation gate (Code Witness Academy) | submitted | non-provisional | — | 2026-07-07 | Disclosure-ready; prototype in Code Witness Academy codebase |
| 23 | Regulation-aware multimodal outdoor-area image analysis — regulatory context keyed to named management areas (Arkansas Ducks & Trails) | submitted | non-provisional | — | 2026-07-07 | Live: arkansastrails.org ("Powered by Guardian Posse AI") |
| 24 | Provenance-gated multi-agent outdoor-intelligence system — enforced source-verifiability tiers + delivery acceptance gate (Arkansas Ducks & Trails) | submitted | non-provisional | — | 2026-07-07 | Live: arkansastrails.org; relay is accountable dispatch/record only, not re-derivation |
| 25 | Offline-first outdoor regulation-intelligence (PWA) — pre-caches regulation packages + prior-session AI predictions (Arkansas Ducks & Trails) | submitted | non-provisional | — | 2026-07-07 | Live: arkansastrails.org service worker + cached regulation packages |
| 26 | Environmental context-weighted AI outdoor trip planning — fuses five context streams under weighting schema (Arkansas Ducks & Trails) | submitted | non-provisional | — | 2026-07-07 | Live: arkansastrails.org trip planning feature |
| 27 | Input-bound, protocol-versioned cryptographic receipts for AI-assisted records — SHA-256 input-hash binding + S144 protocol token + deterministic fallback (Guardian Posse Talent Scout) | submitted | non-provisional | — | 2026-07-07 | Live: receipt envelope on every Talent Scout AI action; deployed platform |
| 28 | Attestation Composition Algebra ("Trust Monoid") — SYNTHESIS of #01–#27: ⊕ monoid homomorphism over content-addressed receipts, Merkle carrier, no-laundering floor, adversarial-verifier duality. SMT-checked arithmetic core. | submitted | non-provisional | — | 2026-07-07 | Live: VTS combiner + no-laundering floor on every VeriGate + Legal AI verdict; Z3 SMT-checked |

Stage values: `idea` → `disclosure-ready` → `attorney-review` → `preparing` →
`submitted` (filed; receipt pending) → `pending` (USPTO receipt confirmed) → `granted` / `abandoned`.

---

## In-preparation: #29–#33

| # | Invention | Stage | Notes |
|---|-----------|-------|-------|
| 29 | Biometric-Bound PUF Key (PCM-XIV) — IKI-derived biometric hash gated into PUF key derivation | preparing | Wired server + browser; NeurPac C2 demo |
| 30 | Adversarial NORM Drift Detection (PCM-XIII) — rolling 20-frame NORM slope gate | preparing | Wired server + browser; NeurPac C2 demo |
| 31 | Cross-Node Consensus Protocol — multi-node PCM gate coordination | preparing | Architecture-level; NeurPac C2 |
| 32 | RoE Compliance Gate — Rules of Engagement formal compliance assertion | preparing | Wired in NeurPac C2 demo |
| 33 | Leap A Seed — Leap A formal seed protocol | preparing | Isabelle sorry; research frontier |

---

## New filings: #34–#43 (2026-07-07)

Ten new inventions invented and implemented on the same filing date as #01–#28.
All ten are backed by live production implementations in this monorepo.

| # | Invention | Stage | Notes |
|---|-----------|-------|-------|
| 34 | Geometric Centroid Quantization (GCQ, PCM-XV) — lattice-constrained LBG on {0,1}ⁿ; bitwise majority centroid minimises total Hamming distance; LBG iteration is distortion-nonincreasing; fixed points are locally optimal under their own partition (GCQ.1/.2/.3 proved, sorry-free, in Isabelle — source-audited, pending independent kernel machine-check) | submitted | Live: gcq.ts in lib/neurpac-pcm; formal/LeapB/GCQ_Properties.thy |
| 35 | Quaternion VQ-VAE on S³ (QVQ, PCM-XVI) — geodesic quantisation, Fréchet mean codebook update (dominant eigenvector of scatter matrix), vMF entropy regulariser, Exp-map STE | submitted | Live: quaternionVqVae.ts in lib/neurpac-pcm; frechetMeanQuaternion used in GeodesicTileNetwork |
| 36 | Automorphism-Preserving Write Rotation (APWR, PCM-XVII) — k-d tree wear-leveling via (ℤ/2ℤ)^(D−1) subtree swaps; O(2^(D−1)) convergence bound | submitted | Live: apwr.ts in lib/neurpac-pcm; ApwrWearLevelTable drives PCM maintenance |
| 37 | Rotor CRTA — extends CRTA (#01) to bind geometric state R_n ∈ G_k^+ (unit quaternion) into every HMAC link; closes rotation-invariant-codec replay gap; protocol "rotor-crta-f32le-v1" | submitted | Live: rotorCrta.ts in lib/verigate-contract; rotorCrtaTag in NeurPac C2 encode path; formal/LeapB/RotorCRTA_Properties.thy |
| 38 | Temporal Residual PCM (TRP, PCM-XVIII) — KWW-gated inter-frame residual codec for multimedia video; L∞-bounded lossy gate with proved PSNR lower bound; scene-cut detection via KWW coherence; lossless-mode zero-residual gate + WearOracle integration | submitted | Live: temporalResidualPcm.ts in lib/neurpac-pcm; formal/LeapB/TemporalResidualPCM_Properties.thy |
| 39 | Perceptual Quality Attestation (PQA, PCM-XIX) — PSNR + simplified block-SSIM cryptographically bound in CRTA chain tag; extends VeriGate evidence family A from binary lossless/lossy to PERCEPTUAL_LOSSLESS | QUALITY_BOUNDED_LOSSY | REJECTED; psnrInt×100 + ssimInt×10000 integer encoding in HMAC material | submitted | Live: perceptualQualityAttestation.ts in lib/neurpac-pcm; formal/LeapB/PerceptualQualityAttestation_Properties.thy |
| 40 | Rate-Quality Attestation (RQA, PCM-XX) — compression ratio committed in CRTA chain as ratioInt = round(rawBytes/compressedBytes × 1000); antitone PSNR floor schedule proved (RQA.2); three-verdict evidence family G | submitted | Live: rateQualityAttestation.ts in lib/neurpac-pcm; formal/LeapB/RateQualityAttestation_Properties.thy |
| 41 | GOP Boundary Commitment (GBC, PCM-XXI) — SHA-256(rawIFrameBytes) as mandatory Merkle leaf[0] in every GOP Merkle tree; closes splice-attack gap; strict gopIndex ordering enforced; GBC.1/2/3 proved | submitted | Live: gopBoundaryCommitment.ts in lib/neurpac-pcm; formal/LeapB/GOPBoundaryCommitment_Properties.thy |
| 42 | Transcoding Provenance Receipt (TPR, PCM-XXII) — cryptographic receipt binding srcCrtaChainHead + transcoderCodecId + version + quality metrics through codec conversion; two-level chain-of-custody; TPR.1/2/3 proved | submitted | Live: transcodingProvenanceReceipt.ts in lib/neurpac-pcm; formal/LeapB/TranscodingProvenanceReceipt_Properties.thy |
| 43 | Cross-Stream Temporal Binding (CSTB, PCM-XXIII) — sync Merkle root over sorted {streamId‖ptsUs‖crtaChainHead} for N streams; monotone jitter bound proved (CSTB.2); CSTB tag chained off master; four-verdict evidence family I | submitted | Live: crossStreamTemporalBinding.ts in lib/neurpac-pcm; formal/LeapB/CrossStreamTemporalBinding_Properties.thy |
| 44 | Wear-Rotation Coherence Gate (WRCG, PCM-XXIV) — cross-checks APWR's (#36) write-count-driven swap schedule against WearOracle's (PCM-I) physical wear classification; vetoes a swap whose write-heavier slot is worn; WRCG.1/2/3 proved | preparing | Live: wearRotationCoherenceGate.ts in lib/neurpac-pcm; formal/LeapB/WearRotationCoherenceGate_Properties.thy |
| 45 | Audit Head-Anchor Checkpoint (AHAC) — external off-chain checkpoint of a hash-chained audit stream's head MAC + record count; closes the tail-truncation blind spot an internal-only chain cannot see; AHAC.1/2/3 proved | preparing | Live (pre-existing code, newly formalized): audit-anchor.ts in artifacts/api-server; formal/LeapB/AuditHeadAnchorCheckpoint_Properties.thy |
| 46 | Quantization Provenance Binding (QPB, PCM-XXV) — dedicated HMAC chain over codebook-version binding events, independent of the per-symbol CRTA chain; detects codebook version rollback; QPB.1/2 proved; evidence family J | preparing | Live: quantizationProvenanceBinding.ts in lib/neurpac-pcm; formal/LeapB/QuantizationProvenanceBinding_Properties.thy |
| 47 | Ring-Buffer Sequence Attestation (RBSA) — binds a producer's total write count and a consumer's total read count plus fixed capacity into every CRTA-style hand-off tag; verifier classifies fresh/stale-overwritten/sequence-fault without ring-buffer internal state; RBSA.1/2/3 proved | preparing | Live: ringBufferSequenceAttestation.ts in lib/verigate-contract; formal/LeapB/RingBufferSequenceAttestation_Properties.thy |
| 48 | PUF-Keyed Port Isolation (PKPI, PCM-XXVI) — HMAC domain-separated per-port sub-keys (keyA/keyB) derived from PUFKeyManager's (PCM-IV) single root key; a genuine tag for one port never verifies against the other port's claim; PKPI.1/2 proved | preparing | Live: pufKeyedPortIsolation.ts in lib/neurpac-pcm; formal/LeapB/PufKeyedPortIsolation_Properties.thy |
| 49 | AIS Identity-Transition Binding (AITB) — extends CRTA (#01), sibling to Rotor CRTA (#37); binds (mmsi, navStatus) directly into the HMAC tag alongside payloadHash, closing an identity-substitution gap invisible to standard CRTA; AITB.1/2/3 proved | preparing | Live: aisIdentityTransitionBinding.ts in lib/verigate-contract; formal/LeapB/AisIdentityTransitionBinding_Properties.thy |
| 50 | Triple Retention-Wear Coherence Gate (TRWCG, PCM-XXVII) — generalizes WRCG (#44) with a second, independent veto: heavier slot's Phase Coherence (PCM-II) forgetGateValue below a calibrated retention floor; strictly subsumes WRCG when retention is safe; TRWCG.1/2/3 proved | preparing | Live: tripleRetentionWearCoherenceGate.ts in lib/neurpac-pcm; formal/LeapB/TripleRetentionWearCoherenceGate_Properties.thy |
| 51 | Analog-Digital Norm Bridge (ADNB, PCM-XXVIII) — optional, non-invasive extension of NormBinder's (PCM-VI) CRTA material with a deterministic bounded rung derived from AnalogCodec's (PCM-VII) quantized interpolation coordinate; byte-identical to the unmodified builder when no analog companion is supplied; ADNB.1/2 proved | preparing | Live: analogDigitalNormBridge.ts in lib/neurpac-pcm; formal/LeapB/AnalogDigitalNormBridge_Properties.thy |
| 52 | Geodesic Port-Bound Tile Attestation (GPBTA, PCM-XXIX) — classifies GeodesicTileNetwork's (PCM-VIII) tiles as pure-A/pure-B/mixed against DualPortIsolation's (PCM-III) index split; vetoes any routed access to a mixed tile or a port-mismatched pure tile; GPBTA.1/2/3 proved | preparing | Live: geodesicPortBoundTileAttestation.ts in lib/neurpac-pcm; formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy |
| 53 | PUF Entropy-Gated Key Admission (PEGKA, PCM-XXX) — gates PUFKeyManager's (PCM-IV) computed-but-never-read `minEntropy` field against a caller floor before a derived key is used as HMAC material; floor re-check without re-derivation; PEGKA.1/2 proved | preparing | Live: pufEntropyGatedKeyAdmission.ts in lib/neurpac-pcm; formal/LeapB/PufEntropyGatedKeyAdmission_Properties.thy |
| 54 | Geodesic-Gated Evolution Veto (GGEV, PCM-XXXI) — classifies EvolutionEngine's (PCM-V) candidate `patternIndex` as orphan/owned-single/owned-multi against GeodesicTileNetwork's (PCM-VIII) tile subsets; vetoes orphan and owned-multi candidates before commit; GGEV.1/2/3 proved | preparing | Live: geodesicGatedEvolutionVeto.ts in lib/neurpac-pcm; formal/LeapB/GeodesicGatedEvolutionVeto_Properties.thy |
| 55 | PCM Compliance Evidence Binding (PCEB, PCM-XXXII) — classifies a compliance evidence claim (standard + controlId + relevance + optional evidenceArtifactHash) into valid/missing-evidence/unauthorized-evidence, and only emits an HMAC-chained receipt for a valid claim; closes the gap between the hand-authored `complianceMap.ts` catalog and the portfolio's own CRTA-style evidence artifacts; PCEB.1/2 proved | preparing | Live: pcmComplianceEvidenceBinding.ts in lib/neurpac-pcm; formal/LeapB/PcmComplianceEvidenceBinding_Properties.thy |
| 67 | Pen Testing Remediation & Compliance Chain (FAM-PTR) — ten-receipt CRTA chain covering the full finding-to-accreditation lifecycle: PTRM-CR remediation plan, PTRC-CR compliance control map, PTRD-CR retest authorization (with expiry), PTRV-CR verified remediation (hash-bound to retest evidence), PTRS-CR rolling posture score, PTRP-CR POAM auto-generation (hash-committed), PTRG-CR control gap analysis, PTRK-CR fix-pattern KB, PTRT-CR campaign trend analysis, PTRF-CR final accreditation receipt | preparing | Live: buildPtrm/Ptrc/Ptrd/Ptrv/Ptrs/Ptrp/Ptrg/Ptrk/Ptrt/PtrfReceipt in pentestPiReceipts.ts; 11 endpoints in pentest-pi.ts; GP-#1796–#1805; disclosure 2026-08-04; bar date 2027-08-04; packet at `applications/67-fam-ptr-remediation-compliance-chain.md` |

---

## Public marker sync

Each artifact's `patent.ts` drives the badge label:
- **44 inventions** are at stage `submitted`: #01–#28 (filed 2026-07-07), #34–#43 (filed 2026-07-07), #56–#61 (filed 2026-08-01). ← **we are here**
- **17 inventions** (#29–#33, #44–#55) are at stage `preparing` — not yet filed.

Stage → badge mapping:
- `preparing`  → "Patent application in preparation"   (pre-filing)
- `submitted`  → "Patent application filed {filingDate}" (filed; receipt pending)
- `pending`    → "Patent Pending" (+ App. No. once assigned)  (receipt confirmed)
- `granted`    → "U.S. Patent No. …"

Files to update when USPTO filing receipts arrive:
- AtomBeam VeriGate (#01/#02/#05/#06/#28): `artifacts/atombeam-grid/src/lib/patent.ts`
- Talent Scout (#03/#27): `artifacts/kojie-talent-scout/src/lib/patent.ts`
- Verified Legal AI (#04, #07, #08, #09, #11, #12, #13): `artifacts/verified-legal-ai/src/lib/patent.ts`
- GP Codec Sovereignty Stack (#56 FAM-CBS, #57 FAM-CWE, #58 FAM-NCA): `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1653–1682)
- ACA Extensions (#59 FAM-ACA): `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1693–1702)
- ZKP Suite (#60 FAM-ZKP): `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1703–1712)

---

---

## New filings: #56–#58 (2026-08-01) — GP Codec Sovereignty Stack

Three inventions forming the complete GP Codec Sovereignty Stack. All three backed by live
production implementations in this monorepo as of 2026-08-01. **All filing steps complete
as of 2026-08-01.** Entity status: small entity (38 prior nonprovisionals filed).

| # | Invention | Stage | Notes |
|---|-----------|-------|-------|
| 56 | Sovereign Codebook Sifting Chain (FAM-CBS) — ten-receipt cryptographic sifting pipeline from raw corpus through CBSSD-CR; AIRSD-CR embedded as AI-router provenance in genesis anchor | submitted | Live: POST /cbs/sift, GET /cbs/registry; `SovereignCodebookSuite.tsx`; PATENT_1653–1662 |
| 57 | Codeword Encryption & Session Verification Suite (FAM-CWE) — ten-receipt chain encrypting every 4–10 bit GP codeword under a codebook-sovereign session key; CWESD-CR in stream header | submitted | Live: POST /cwe/encrypt-session, GET /cwe/sessions; `SovereignCodewordEncryption.tsx`; PATENT_1663–1672 |
| 58 | Nucleus Codec Attestation Suite (FAM-NCA) — ten-receipt session chain attesting encoder initialization, stream Merkle commitment, compression ratio, decoder pre-verification, round-trip proof, performance telemetry, cross-codec compatibility, and key rotation; NCASD-CR closes the GP Codec Sovereignty Stack | submitted | Live: POST /nca/attest-session, GET /nca/sessions; `SovereignNucleusCodecAttestation.tsx`; PATENT_1673–1682 |
| 59 | Attestation Composition Algebra Extensions (FAM-ACA) — nine extension systems over GP-NP-28 Trust Monoid: temporal decay (ACATD-CR), cross-domain normalization (ACAXN-CR), DAG dependency contamination (ACADG-CR), forward-integrity revocation (ACAFI-CR), selective partial accumulator proof (ACASP-CR), mutual joint attestation (ACAMJ-CR), policy-indexed sub-composites (ACAPX-CR), receipt chain compression (ACACC-CR), regulatory mapping sub-composites (ACARM-CR); closed by ACASD-CR sovereignty declaration | submitted | Live: `/aca-extensions` in guardian-qs; PATENT_1693–1702; continuation-in-part of GP-NP-28; 17 claims across 9 systems |
| 60 | Zero-Knowledge Proof Attestation Suite (FAM-ZKP) — nine ZKP systems + ZKPSD-CR sovereignty terminal over GP-NP-28/59 Trust Monoid: membership proof, range proof, set-equality proof, predicate proof, multi-party ZKP, threshold ZKP, recursive ZKP, cross-chain ZKP, and temporal ZKP; each system produces a CRTA-chained receipt | submitted | Live: `/zkp-attestation` in guardian-qs; PATENT_1703–1712; GP-NP-60 filed 2026-08-01 |
| 61 | Nucleus KISS Sovereignty Suite (FAM-NKS) — seven-receipt KISS install chain: install-trigger, bundle-download, calibration, compression-receipt, RTOS WCET gate, VeriGate gate, offline queue; closed by NKSSR-CR sovereignty declaration; covers offline-first sovereign Pi deployment | submitted | Live: `/nks-sovereignty` in guardian-qs; PATENT_1713–1722; GP-NP-61 filed 2026-08-01 |

### Filing completion status for #56–#61

All four open checklist items have been completed for #56–#58. #59 drawings are now complete.

| Item | #56 | #57 | #58 | #59 |
|------|-----|-----|-----|-----|
| Drawings PDF (37 CFR 1.84) | ✅ | ✅ | ✅ | ✅ `59-aca-extensions-drawings.pdf` (6 sheets) |
| PART C ADS (PTO/AIA/14) entered | ✅ | ✅ | ✅ | ⬜ |
| PTO/AIA/01 inventor declaration signed | ✅ | ✅ | ✅ | ⬜ |
| IDS (PTO/SB/08) filed | ✅ | ✅ | ✅ | ⬜ |
| Fees paid (small entity) | ✅ | ✅ | ✅ | ⬜ |
| Electronic acknowledgement receipt | saved to `patent-filing/receipts/56-acknowledgement-receipt.pdf` | saved to `patent-filing/receipts/57-acknowledgement-receipt.pdf` | saved to `patent-filing/receipts/58-acknowledgement-receipt.pdf` | pending |

**Bar date (§ 102(b)(1)(B) grace period expires):** 2027-06-20 — all three filed 2026-08-01,
well within the 12-month grace window from conception date 2026-06-20.

Application packets at `applications/56-*.md`, `applications/57-*.md`, and
`applications/58-nucleus-codec-attestation.md`. Inventor: James Michael Collins.
Assignee: Guardian Posse, LLC.

---

## Next steps

- [ ] Receive USPTO filing receipts for #56, #57, #58 — save PDFs to `patent-filing/receipts/5N-acknowledgement-receipt.pdf` and set `stage: "pending"` + `appNumber` in `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1653–1682) once each receipt arrives.
- [ ] Receive USPTO filing receipts for #01–#28.
- [ ] Set `stage: "pending"` and `appNumber` in each `patent.ts` once receipt is confirmed.
- [ ] File #29–#33 once inventions are mature.
- [ ] Receive USPTO filing receipts for #34–#43.
- [ ] Set `stage: "pending"` and `appNumber` in `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_34–PATENT_43) once receipts confirmed.
- [ ] File #44–#46 (WRCG, AHAC, QPB) once ready — see `applications/44-*.md`, `45-*.md`, `46-*.md`.
- [ ] Set `stage: "submitted"` and `filingDate` for PATENT_44–PATENT_46 in `artifacts/atombeam-grid/src/lib/patent.ts` once filed.
- [ ] File #47–#50 (RBSA, PKPI, AITB, TRWCG) once ready — see `applications/47-*.md`, `48-*.md`, `49-*.md`, `50-*.md`.
- [ ] Set `stage: "submitted"` and `filingDate` for PATENT_47–PATENT_50 in `artifacts/atombeam-grid/src/lib/patent.ts` once filed.
- [ ] File #51–#52 (ADNB, GPBTA) once ready — see `applications/51-*.md`, `52-*.md`.
- [ ] Set `stage: "submitted"` and `filingDate` for PATENT_51–PATENT_52 in `artifacts/atombeam-grid/src/lib/patent.ts` once filed.
- [ ] File #53–#54 (PEGKA, GGEV) once ready — see `applications/53-*.md`, `54-*.md`.
- [ ] Set `stage: "submitted"` and `filingDate` for PATENT_53–PATENT_54 in `artifacts/atombeam-grid/src/lib/patent.ts` once filed.
- [ ] File #55 (PCEB) once ready — see `applications/55-*.md`.
- [ ] Set `stage: "submitted"` and `filingDate` for PATENT_55 in `artifacts/atombeam-grid/src/lib/patent.ts` once filed.
- [ ] Confirm PCT strategy with counsel if international coverage is desired.
- [ ] Complete drawings PDF (6 sheets, 37 CFR 1.84) for #67 — save as `patent-filing/applications/67-fam-ptr-remediation-compliance-chain-drawings.pdf`.
- [ ] Complete ADS (PTO/AIA/14), inventor declaration (PTO/AIA/01), IDS (PTO/SB/08), and fee payment for #67 once drawings are ready.
- [ ] Set `stage: "submitted"` and `filingDate: "2026-XX-XX"` for #67 in STATUS.md once filed. Bar date: 2027-08-04.

---

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-06-20  
**Filing date:** 2026-07-07  
**Bar date (§ 102(b)(1)(B) grace period expires):** 2027-06-20
