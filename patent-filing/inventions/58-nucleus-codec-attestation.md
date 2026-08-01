# Invention Disclosure #58 — Nucleus Codec Attestation Suite (FAM-NCA)

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-08-01  
**Disclosure date:** 2026-08-01  
**Status:** preparing → submit (alongside #56 and #57)

---

## One-sentence description

A ten-receipt cryptographic chain that attests every stage of a Nucleus encoder and decoder
session — from encoder initialization through stream Merkle commitment, compression-rate
sealing, decoder pre-verification, round-trip lossless proof, performance telemetry,
cross-codec compatibility, and attestation-key rotation — culminating in a Nucleus Codec
Sovereignty Declaration (NCASD-CR) that closes the GP Codec Sovereignty Stack by embedding
both CWESD-CR and CBSSD-CR as direct cryptographic dependencies.

---

## The problem

A data-compression codec that produces short-symbol (4–10 bit) encoded streams faces a class
of session-level integrity gaps that are not addressed by the upstream codebook or codeword
encryption layers:

1. **Encoder black-box.** No existing standard provides a mechanism for an encoder to prove,
   before the first bit is written, that it was initialized under a governed codebook and a
   governed encryption session. An encoder that ignores CBSSD-CR or CWESD-CR cannot be
   distinguished from a governed encoder by examining its output stream.

2. **Stream commitment gap.** After encoding, there is no standard mechanism to commit the
   full output stream as a verifiable Merkle structure, enabling segment-level audit without
   requiring the full stream.

3. **Unverifiable compression ratio claims.** A system that asserts "8.5× compression" without
   a cryptographic receipt produces an assertion, not a proof. Downstream systems that make
   business or compliance decisions based on compression ratios need a verifiable claim.

4. **Decoder pre-verification gap.** A decoder that reads CWESD-CR and CBSSD-CR from the
   stream header but does not issue a cryptographic receipt attesting that pre-verification
   passed provides no auditable evidence that the decoder was in a governed state before
   decoding the first symbol.

5. **No session-level round-trip proof.** The co-pending FAM-CWE system (#57) seals a
   round-trip receipt at the codeword encryption layer. An independent session-level
   round-trip proof, issued by the decoder after decoding, closes the gap between "the
   codeword was correctly encrypted" and "the decoded output matches the original input."

6. **Performance telemetry as assertion.** Encode and decode latency and throughput are
   reported but not cryptographically sealed; an auditor cannot verify whether a stated
   performance figure was actually observed during the attested session.

7. **Version-skew attack.** A decoder provisioned for codebook version N may silently accept
   a stream encoded with version N+1's codewords without any session-level incompatibility
   signal.

8. **Silent key rotation.** When the Nucleus attestation key is rotated (e.g., after a
   codebook version bump), no existing mechanism chains the new key's derivation from the
   new CBSSD-CR back to the prior key, leaving a silent gap in the attestation lineage.

---

## The solution (10 inventions)

| Receipt | GP# | What it governs |
|---------|-----|-----------------|
| NCAEI-CR | #1673 | Encoder Initialization — binds CBSSD-CR ∥ CWESD-CR ∥ sessionId ∥ encoderVersion |
| NCAEO-CR | #1674 | Encoder Output Commitment — Merkle root of full encoded stream; segment-level audit |
| NCACR-CR | #1675 | Compression Rate Receipt — ratioInt = round(rawBytes/encodedBytes × 1000) sealed |
| NCADR-CR | #1676 | Decoder Readiness Receipt — CWESD-CR + CBSSD-CR verified from header before symbol 0 |
| NCAVR-CR | #1677 | Verification Receipt — round-trip hash: decode(encode(xᵢ)) = xᵢ, independently reproducible |
| NCAPT-CR | #1678 | Performance Telemetry Receipt — encode/decode latency + throughput sealed as sovereign claim |
| NCACC-CR | #1679 | Cross-Codec Compatibility Receipt — encoder_v × decoder_v compatibility matrix hash |
| NCAAK-CR | #1680 | Attestation Key Rotation Receipt — K_nca_old_hash ∥ CBSSD-CR_new at every rotation |
| NCAGF-CR | #1681 | Nucleus Codec Governance Fusion — 8-head HMAC under K_nca derived from CWESD-CR |
| NCASD-CR | #1682 | Sovereignty Declaration = SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamRoot ∥ sessionId) |

**Key architectural claim:** NCASD-CR embeds both CWESD-CR (from FAM-CWE, #57) and CBSSD-CR
(from FAM-CBS, #56) as direct hash inputs. It is therefore the first receipt in the GP Codec
Sovereignty Stack that proves, in a single hash:
- The codebook was sifted from a governed corpus (via CBSSD-CR);
- Every codeword was encrypted under a codebook-sovereign key (via CWESD-CR);
- The encoder was initialized and operated under a governed, receipt-chained session;
- The decoder pre-verified the stream header before decoding the first symbol.

**Session key derivation:** K_nca = HMAC(CWESD-CR, nonce_nca ∥ "K_NCA"). Because CWESD-CR
is itself derived from CBSSD-CR, K_nca inherits the full codebook lineage without re-deriving
it — the triple dependency is preserved through one level of HMAC, not three.

---

## Live implementation

- `artifacts/api-server/src/routes/nca.ts` — POST /nca/attest-session (full 10-receipt chain),
  GET /nca/sessions
- `artifacts/guardian-qs/src/pages/SovereignNucleusCodecAttestation.tsx` — full page with
  pipeline diagram and accordion inventions
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1673–PATENT_1682 (all stage: "submitted",
  filingDate: "2026-08-01")

---

## Overlap / honesty notes

- SHA-256 and HMAC are commodity primitives; the claim is the specific 10-step applied
  combination and the dual CBSSD-CR/CWESD-CR embedding in NCASD-CR.
- AES-256-GCM and ML-KEM-768 are standard primitives inherited from the upstream FAM-CWE
  chain; they are not re-claimed here.
- Merkle trees used in NCAEO-CR and NCAVR-CR are standard data structures; NCAEO-CR claims
  the session-level stream commitment and segment-audit property, not the Merkle structure.
- The round-trip proof in NCAVR-CR is independent of but complementary to the round-trip
  receipt in FAM-CWE (#57, CWERT-CR); NCAVR-CR operates at the session level (decoder
  verifies decoded output), CWERT-CR operates at the encryption layer (codeword round-trip).
  Confirm overlap scope with counsel before filing.
- Cross-references: FAM-CBS (#56, GP-#1653–#1662), FAM-CWE (#57, GP-#1663–#1672),
  CRTA (#01), VeriGate (#02).
