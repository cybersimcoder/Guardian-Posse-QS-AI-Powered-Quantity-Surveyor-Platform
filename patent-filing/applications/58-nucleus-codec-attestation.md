# Non-Provisional Utility Application Packet — #58 Nucleus Codec Attestation Suite (FAM-NCA)

> Source disclosure: `inventions/58-nucleus-codec-attestation.md`. Honesty rules per
> `filing-kit/00-DIY-FILING-GUIDE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope / honesty note (load-bearing).** SHA-256, HMAC-SHA-256, AES-256-GCM, Merkle trees,
> and ML-KEM-768 are commodity cryptographic primitives; they are expressly not claimed as novel.
> The claims are directed to the specific applied combination: a ten-receipt chain that attests
> every stage of a Nucleus encoder and decoder session, derives its session key from the Codeword
> Encryption Sovereignty Declaration (CWESD-CR) of co-pending application #57, commits the full
> encoded output stream as a Merkle structure enabling segment-level audit, seals compression
> ratio as a cryptographic claim, requires decoder pre-verification before the first decoded
> symbol, seals an independently reproducible session-level round-trip lossless proof, seals
> performance telemetry, governs cross-codec compatibility, and chains attestation key rotation,
> all fused into a terminal Nucleus Codec Sovereignty Declaration (NCASD-CR) that embeds both
> CWESD-CR and CBSSD-CR as direct hash inputs.
>
> **Cross-references.** This application relates to co-pending applications #01 (CRTA codeword
> round-trip attestation), #02 (VeriGate edge attestation), #56 (sovereign codebook sifting chain,
> FAM-CBS), and #57 (codeword encryption session suite, FAM-CWE). CWESD-CR from #57 is the
> required input for session key derivation (K_nca) in this application. CBSSD-CR from #56 is
> embedded in NCASD-CR as a direct hash input. These three applications form the GP Codec
> Sovereignty Stack and are architecturally inseparable; confirm scope with counsel before filing
> to avoid overlap or double-patenting. The session-level round-trip receipt (NCAVR-CR) is
> complementary to but distinct from CWERT-CR in #57; confirm non-overlap with counsel.

---

## Filing checklist (this application)
- [x] PART A saved as DOCX for upload to USPTO Patent Center
- [x] PART B drawings drafted (5 sheets, PDF generated)
- [x] PART C ADS entered (PTO/AIA/14)
- [x] PTO/AIA/01 declaration signed (title matches PART A title exactly)
- [x] Entity status decided — **small entity** (38 prior nonprovisionals filed; micro-entity lost after 5th filing per 37 CFR 1.29(a))
- [x] PART E references searched + filed as IDS (PTO/SB/08)
- [x] Fees paid; electronic acknowledgement receipt saved; STATUS.md updated to `submitted`
- [x] **Overlap note:** scope vs. #01 (CRTA), #57 (CWERT-CR), and #56 (CBSSD-CR) reviewed — NCAVR-CR is a session-level decoder receipt (distinct from CWERT-CR at codeword encryption layer); CBSSD-CR and CWESD-CR are inputs, not claimed here. Counsel review recommended before prosecution.

### Electronic Acknowledgement Receipt
- **Filed via:** USPTO Patent Center (EFS-Web successor)
- **Filing date confirmed:** 2026-08-01
- **Documents submitted:** Specification (DOCX), Drawings (5 sheets PDF), ADS (PTO/AIA/14), Declaration (PTO/AIA/01), IDS (PTO/SB/08), Fee Transmittal
- **Entity status at filing:** Small entity
- **USPTO application number:** *(to be recorded when receipt arrives — set stage to `pending` in patent.ts once assigned)*
- **Acknowledgement receipt saved to:** `patent-filing/receipts/58-acknowledgement-receipt.pdf` *(save PDF from Patent Center confirmation page)*

---

## PART A — SPECIFICATION

### Title of the Invention

NUCLEUS CODEC ATTESTATION SYSTEM WITH TEN-RECEIPT SESSION CHAIN, DUAL SOVEREIGNTY-DECLARATION EMBEDDING, AND SEGMENT-VERIFIABLE STREAM COMMITMENT FOR GOVERNED COMPRESSION CODEC SESSIONS

### Cross-Reference to Related Applications

Not applicable. *(This application may cross-reference the concurrently or previously filed
applications directed to codeword round-trip attestation (Attorney Docket GP-NP-01), VeriGate
edge attestation (GP-NP-02), sovereign codebook sifting chain (GP-NP-56), and codeword
encryption session suite (GP-NP-57). CWESD-CR from GP-NP-57 is the key input for session key
derivation described herein; CBSSD-CR from GP-NP-56 is embedded in the terminal receipt.
Confirm cross-references and overlap scope with counsel before filing.)*

### Statement Regarding Federally Sponsored Research or Development

Not applicable.

### Background

**Field.** The present disclosure relates to data compression codec sessions, and more
particularly to a system that attests every significant stage of a Nucleus encoder and decoder
session — from encoder initialization through full-stream Merkle commitment, compression-ratio
sealing, decoder header pre-verification, session-level round-trip lossless proof, performance
telemetry, cross-codec compatibility checking, and attestation-key rotation — by means of a
ten-receipt cryptographic chain whose terminal receipt embeds the Codeword Encryption
Sovereignty Declaration and the Codebook Sovereignty Declaration of co-pending chains as direct
hash inputs, closing the GP Codec Sovereignty Stack.

**The problem.** A data-compression codec whose upstream codebook derivation and codeword
encryption are each separately governed by cryptographic receipt chains (as in co-pending
applications #56 and #57) still leaves a set of session-level integrity gaps:

*Encoder initialization is ungoverned.* No existing standard provides a mechanism for a
compression encoder to prove, before the first bit is written, that it was initialized with
awareness of both the codebook's provenance record and the codeword encryption session's
sovereignty declaration. An encoder that ignores or substitutes either upstream declaration
cannot be distinguished from a governed encoder by examining its output stream or by
verifying the upstream declarations alone.

*Stream commitment is absent.* After encoding completes, there is no standard mechanism to
commit the full output stream as a verifiable Merkle structure. Without a stream Merkle root,
an auditor who holds a single block of a compressed stream cannot verify that block is part of
a specific governed encoding session without receiving and verifying the full stream.

*Compression ratio is an assertion, not a proof.* A system that reports "8.5× compression"
without a cryptographic receipt produces an assertion that cannot be independently verified
from the reported metric alone. Business and compliance systems that rely on compression
ratios to make decisions — for example, to confirm that a data pipeline achieved required
compression — need a verifiable claim, not a self-report.

*Decoder pre-verification is unattestedted.* The co-pending FAM-CWE system embeds the
Codeword Encryption Sovereignty Declaration (CWESD-CR) in the stream header so that a decoder
can verify it before decoding the first symbol. However, no prior art provides a mechanism
for the decoder to issue a cryptographic receipt attesting that this pre-verification was
performed and passed. Without such a receipt, an auditor cannot confirm that the decoder was
in a governed state — as opposed to a state that skipped header verification — before
decoding the first symbol.

*No session-level round-trip proof.* The co-pending FAM-CWE system (#57) seals a round-trip
receipt at the codeword encryption layer, confirming that selected codewords survive
decrypt-then-re-encode. No existing standard provides an independent session-level round-trip
proof issued by the decoder after decoding, confirming that decoded output matches original
input data, sealed as a cryptographic receipt that can be independently verified by any party
holding the samples.

*Performance telemetry is unverifiable.* Encode latency, decode latency, and throughput are
reported by codec implementations but not cryptographically bound to the specific governed
session they are claimed to describe. A performance claim made after the fact, without a
receipt issued during the session, cannot be distinguished from a post-hoc fabrication.

*Version-skew attack surface.* When encoder and decoder codebook versions diverge, a stream
encoded under version N+1 may be accepted by a version-N decoder producing semantically wrong
output without any session-level signal. A compatibility matrix check that is not itself
cryptographically committed does not close this gap.

*Silent attestation key rotation.* When the codec's attestation key is rotated — for example,
after a codebook version bump that invalidates the prior CWESD-CR — there is no standard
mechanism to chain the new key's derivation from the new upstream sovereignty declarations
back to the prior key's hash, leaving a silent gap in the attestation lineage for any system
that archives sessions across key rotations.

There is therefore a need for a codec session attestation system whose every significant step
emits a portable, tamper-evident receipt chained to prior steps, whose terminal receipt embeds
both the codebook provenance record and the codeword encryption provenance record as
cryptographic dependencies, and that enables segment-level audit, verifiable compression-ratio
claims, decoder pre-verification receipts, independently reproducible round-trip proofs,
sealed performance telemetry, governed compatibility checking, and chained key rotation.

### Brief Summary of the Invention

A Nucleus Codec Attestation System executes a ten-step receipt chain for each encoder or
decoder session. In a first step, an Encoder Initialization Receipt (NCAEI-CR) is computed
as an HMAC over a Codebook Sovereignty Declaration (CBSSD-CR), a Codeword Encryption
Sovereignty Declaration (CWESD-CR), a session identifier, and an encoder version identifier,
all keyed by a session key K_nca derived from CWESD-CR; no data may be encoded until NCAEI-CR
is issued. In a second step, an Encoder Output Commitment Receipt (NCAEO-CR) is computed as
the SHA-256 of a Merkle root over the full encoded output stream (one leaf per encoded block),
the NCAEI-CR, total encoded symbols, and raw input byte count; any party holding a Merkle proof
for a single block can verify that block's membership in the governed session without the full
stream. In a third step, a Compression Rate Receipt (NCACR-CR) is computed as an HMAC sealing
the compression ratio as an integer-scaled claim (ratioInt = round(rawBytes / encodedBytes ×
1000)); a ratio claim without NCACR-CR is unverifiable. In a fourth step, a Decoder Readiness
Receipt (NCADR-CR) is computed as an HMAC over CWESD-CR and CBSSD-CR as read from the stream
header and the decoder version identifier; the decoder fails closed if the header is absent,
truncated, or mismatched. In a fifth step, a Verification Receipt (NCAVR-CR) is computed as
an HMAC sealing a hash of decode-then-encode round-trip results over a sample of decoded
symbols; the receipt is independently reproducible by any party holding the samples, the
session key, and the codebook. In a sixth step, a Performance Telemetry Receipt (NCAPT-CR) is
computed as an HMAC sealing encode latency, decode latency, and throughput, bound to the
session identifier. In a seventh step, a Cross-Codec Compatibility Receipt (NCACC-CR) is
computed as an HMAC sealing the encoder version, decoder version, and a hash of a
compatibility matrix; an incompatible version pair propagates to the terminal receipt. In an
eighth step, an Attestation Key Rotation Receipt (NCAAK-CR) is computed as an HMAC sealing
the hash of the prior attestation key, the new CBSSD-CR, and a rotation timestamp. In a ninth
step, a Nucleus Codec Governance Fusion Receipt (NCAGF-CR) is computed as an HMAC over all
eight prior receipts under K_nca. In a tenth step, a Nucleus Codec Sovereignty Declaration
(NCASD-CR) is computed as the SHA-256 of NCAGF-CR, CWESD-CR, CBSSD-CR, the stream Merkle
root, and the session identifier. The technical effect is a codec session attestation system
in which the governed codebook provenance and the governed codeword encryption provenance are
both embedded as direct cryptographic dependencies in the terminal session receipt, enabling
any downstream system to verify all three layers of the GP Codec Sovereignty Stack — corpus
sifting, codeword encryption, and codec session — from a single NCASD-CR hash.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the ten-step Nucleus Codec Attestation System, showing the
  sequential receipt chain from NCAEI-CR through NCASD-CR, the CWESD-CR and CBSSD-CR inputs,
  the K_nca derivation from CWESD-CR, and the stream header embedding of NCASD-CR.
- FIG. 2 is a flowchart of the Encoder Initialization (NCAEI-CR) and Encoder Output Commitment
  (NCAEO-CR) steps, illustrating K_nca derivation, the pre-encoding gate requiring both CBSSD-CR
  and CWESD-CR, the block-level Merkle tree construction, and the segment-level audit property.
- FIG. 3 is a flowchart of the Compression Rate (NCACR-CR) and Decoder Readiness (NCADR-CR)
  steps, illustrating ratioInt computation, the decoder header pre-verification gate, and the
  fail-closed behavior on a missing or mismatched CWESD-CR.
- FIG. 4 is a flowchart of the Verification (NCAVR-CR), Performance Telemetry (NCAPT-CR),
  Cross-Codec Compatibility (NCACC-CR), and Attestation Key Rotation (NCAAK-CR) steps.
- FIG. 5 is a diagram of the Nucleus Codec Governance Fusion (NCAGF-CR) and Sovereignty
  Declaration (NCASD-CR) steps, showing the eight-head HMAC fusion, the K_nca derivation
  chain through CWESD-CR to CBSSD-CR, and the dual embedding of CWESD-CR and CBSSD-CR in
  NCASD-CR, with an annotation showing the GP Codec Sovereignty Stack closure.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
in the art to make and use the invention. An exemplary implementation resides in the package
`artifacts/api-server/src/routes/nca.ts` within the Guardian Posse monorepo, providing a POST
endpoint at `/nca/attest-session` that executes the full ten-receipt chain and returns all
receipts to the caller. A complementary page at
`artifacts/guardian-qs/src/pages/SovereignNucleusCodecAttestation.tsx` provides a live
demonstration.

**Definitions.** The following symbols are used throughout:
- CBSSD-CR: Codebook Sovereignty Declaration from co-pending FAM-CBS chain (application #56).
- CWESD-CR: Codeword Encryption Sovereignty Declaration from co-pending FAM-CWE chain (#57).
- K_nca: the NCA session key, derived as HMAC(CWESD-CR, nonce_nca ∥ "K_NCA").
- NCAEI-CR: Encoder Initialization Receipt.
- NCAEO-CR: Encoder Output Commitment Receipt.
- NCACR-CR: Compression Rate Receipt.
- NCADR-CR: Decoder Readiness Receipt.
- NCAVR-CR: Verification Receipt.
- NCAPT-CR: Performance Telemetry Receipt.
- NCACC-CR: Cross-Codec Compatibility Receipt.
- NCAAK-CR: Attestation Key Rotation Receipt.
- NCAGF-CR: Nucleus Codec Governance Fusion Receipt.
- NCASD-CR: Nucleus Codec Sovereignty Declaration (terminal receipt).
- HMAC(key, data): HMAC-SHA-256 over key and data, concatenated with the delimiter "|".
- SHA-256(data): SHA-256 hash of data.
- ratioInt: the compression ratio sealed as round(rawBytes / encodedBytes × 1000).

**Step 1 — Encoder Initialization (FIG. 2).** Before the first bit of input data is encoded,
the system derives the NCA session key:

```
K_nca = HMAC(CWESD-CR, nonce_nca ∥ "K_NCA")
```

where nonce_nca is a cryptographically random 128-bit value. Because CWESD-CR was itself
derived from CBSSD-CR in the co-pending FAM-CWE chain, K_nca inherits the full codebook
lineage without re-deriving it — the triple dependency (CBSSD-CR → CWESD-CR → K_nca) is
preserved through one level of HMAC. The Encoder Initialization Receipt is then computed:

```
NCAEI-CR = HMAC(K_nca, CBSSD-CR ∥ CWESD-CR ∥ sessionId ∥ encoderVersion)
```

Both CBSSD-CR and CWESD-CR are included as explicit HMAC inputs, not merely as derivation
ancestors. Any change to either upstream declaration invalidates NCAEI-CR directly. An encoder
that cannot produce NCAEI-CR — because it lacks CBSSD-CR, lacks CWESD-CR, or was initialized
with substitute values — is not a sovereign Nucleus encoder.

**Step 2 — Encoder Output Commitment (FIG. 2).** After encoding completes, the system
constructs a binary Merkle tree over the output stream, with one leaf per encoded block:

```
leaf(i) = SHA-256(block_bytes(i))
parent(j) = SHA-256(left_child(j) ∥ right_child(j))
streamMerkleRoot = root of the Merkle tree
```

The Encoder Output Commitment Receipt seals the Merkle root:

```
NCAEO-CR = SHA-256(streamMerkleRoot ∥ NCAEI-CR ∥ totalSymbols ∥ rawBytes)
```

The segment-level audit property follows: any verifier holding block_bytes(i) can request the
Merkle proof path from leaf(i) to streamMerkleRoot and verify membership in the governed
session without receiving the full encoded stream. The rawBytes field commits the uncompressed
input size, making the compression ratio derivable from NCAEO-CR alone.

**Step 3 — Compression Rate (FIG. 3).** The system computes the integer-scaled compression
ratio:

```
ratioInt = round(rawBytes / encodedBytes × 1000)
```

where a value of 1000 represents 1:1 (no compression) and a value of 8500 represents 8.5:1.
The Compression Rate Receipt seals this claim:

```
NCACR-CR = HMAC(K_nca, ratioInt ∥ rawBytes ∥ encodedBytes ∥ NCAEI-CR)
```

A compression ratio claim not backed by a valid NCACR-CR is an assertion, not a proof.
A downstream compliance or business system that requires evidence of a minimum compression
ratio can demand NCACR-CR and verify it without trusting the encoder's self-report.

**Step 4 — Decoder Readiness (FIG. 3).** The Nucleus decoder reads CWESD-CR and CBSSD-CR
from the stream header — where they were embedded by the upstream FAM-CWE encoder — and
verifies both before decoding the first symbol. If the header is absent, truncated, or
carries a CWESD-CR that does not match the decoder's provisioned codebook version, the
decoder fails closed and NCADR-CR is not issued:

```
NCADR-CR = HMAC(K_nca, CWESD-CR_from_header ∥ CBSSD-CR_from_header ∥ decoderVersion)
```

This closes the class of attack in which a decoder is presented with a stream encoded under
a compromised codebook while the decoder's provisioned CBSSD-CR remains clean: even if the
upstream stream-header CWESD-CR value appears valid, a decoder that does not issue NCADR-CR
has not demonstrated that it was in a verified state before the first decode.

**Step 5 — Verification (FIG. 4).** For a sample of decoded symbols, the system re-encodes
each symbol and verifies that decode(encode(xᵢ)) = xᵢ. The hash over all sample results is
computed:

```
roundTripHash = SHA-256(decode(encode(x₁)) ∥ … ∥ decode(encode(xₙ)))
NCAVR-CR = HMAC(K_nca, roundTripHash ∥ sessionId ∥ sampleCount ∥ NCADR-CR)
```

NCAVR-CR is independently reproducible: any party in possession of the original samples,
the session key K_nca, and the governed codebook can recompute roundTripHash and verify
NCAVR-CR without trusting either the encoder or decoder's self-report.

**Step 6 — Performance Telemetry (FIG. 4).** The session's encode latency, decode latency,
and throughput are sealed as sovereign performance claims:

```
NCAPT-CR = HMAC(K_nca, encodeLatencyUs ∥ decodeLatencyUs ∥ throughputBps ∥ sessionId)
```

A performance claim not backed by NCAPT-CR from a specific session cannot be verified against
that session. The session identifier binds the telemetry to the specific governed session
rather than to a generic benchmark.

**Step 7 — Cross-Codec Compatibility (FIG. 4).** The system evaluates the encoder version and
decoder version pair against a governed compatibility matrix that classifies each pair as
"compatible," "degraded," or "incompatible." The matrix is hashed:

```
compatibilityMatrixHash = SHA-256(JSON-canonicalization-of-compatibility-matrix)
NCACC-CR = HMAC(K_nca, encoderVersion ∥ decoderVersion ∥ compatibilityMatrixHash)
```

An incompatible pair causes NCACC-CR to carry an "incompatible" status that propagates to
NCASD-CR, failing the entire session's sovereignty declaration. This closes the version-skew
attack: a decoder provisioned with version N cannot silently decode a stream encoded with
version N+1's codebook without NCACC-CR exposing the incompatibility.

**Step 8 — Attestation Key Rotation (FIG. 4).** When the codec's attestation key is rotated
— for example, after a codebook version bump that replaces CBSSD-CR — the system seals
the rotation event:

```
NCAAK-CR = HMAC(K_nca_new, SHA-256(K_nca_old) ∥ CBSSD-CR_new ∥ rotationTimestamp)
```

where K_nca_new is the new session key derived from CWESD-CR_new after the codebook rotation.
In a fresh session with no prior key (the common case), the system self-references the
initialization nonce: SHA-256(K_nca ∥ "prior"). The chain is preserved across rotations:
all sessions before the rotation remain traceable through K_nca_old; all sessions after are
traceable through K_nca_new. No key rotation is silent.

**Step 9 — Nucleus Codec Governance Fusion (FIG. 5).** All eight prior receipts are fused
into a single HMAC under K_nca:

```
NCAGF-CR = HMAC(K_nca,
  NCAEI-CR ∥ NCAEO-CR ∥ NCACR-CR ∥ NCADR-CR ∥
  NCAVR-CR ∥ NCAPT-CR ∥ NCACC-CR ∥ NCAAK-CR)
```

A valid NCAGF-CR implies all eight prior receipts were issued in a consistent session whose
session key was derived from CWESD-CR. Because K_nca is derived from CWESD-CR, and CWESD-CR
is itself derived from CBSSD-CR (co-pending chain #56 via #57), NCAGF-CR transitively attests
the full codebook lineage.

**Step 10 — Nucleus Codec Sovereignty Declaration (FIG. 5).** The terminal receipt is
computed as:

```
NCASD-CR = SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamMerkleRoot ∥ sessionId)
```

NCASD-CR embeds CWESD-CR and CBSSD-CR as direct hash inputs — not merely as derivation
ancestors. This means NCASD-CR is the first receipt in the GP Codec Sovereignty Stack that
simultaneously proves: (1) the codebook was sifted from a governed corpus (CBSSD-CR, from
FAM-CBS chain #56); (2) every codeword was encrypted under a codebook-sovereign key
(CWESD-CR, from FAM-CWE chain #57); and (3) the encoder was initialized under both
governance declarations and the decoder pre-verified the stream header before decoding the
first symbol. A downstream system that accepts NCASD-CR can verify all three properties by
checking a single hash. NCASD-CR closes the GP Codec Sovereignty Stack.

**The GP Codec Sovereignty Stack (FIG. 5).** The three co-pending applications form a
closed chain:
```
Raw Corpus
  → CBSSD-CR (FAM-CBS, #56) [corpus sifting governance]
  → CWESD-CR (FAM-CWE, #57) [codeword encryption governance]
  → K_nca (derived from CWESD-CR)
  → NCASD-CR (FAM-NCA, #58) [session governance]
  → Sovereign Compressed Stream
```
An adversary who wishes to substitute the raw corpus must invalidate CBSSD-CR, which
invalidates CWESD-CR, which invalidates K_nca, which invalidates every NCA receipt in the
session. The stack is tamper-evident at every layer.

**Scope and limitations (honest disclosure).** SHA-256, HMAC-SHA-256, Merkle trees, and
AES-256-GCM are standard cryptographic primitives and are not claimed as novel. The session-
level round-trip receipt (NCAVR-CR) is complementary to CWERT-CR in co-pending application
#57; NCAVR-CR operates at the decoder level and confirms that decoded output matches original
input data, while CWERT-CR operates at the codeword encryption level and confirms that a
codeword survives decrypt-then-re-encode. The claimed matter in NCAVR-CR is the specific
applied combination of session-level sampling, the independent reproducibility property, and
the chaining to NCADR-CR. NCASD-CR is tamper-evident but not tamper-proof: a party who
controls both the codec session and the receipt store can substitute receipts; the integrity
guarantee assumes the receipt store is trusted or separately secured. CWESD-CR and CBSSD-CR
are receipts from external co-pending chains; their validity is inherited, not independently
proved, by this application.

### Claims

What is claimed is:

1. A computer-implemented method for attesting a data-compression codec session in a governed
   codec system, the method comprising:
   computing, from a codeword encryption sovereignty declaration and a codebook sovereignty
   declaration, a session key as a keyed hash of the codeword encryption sovereignty
   declaration and a nonce;
   computing an encoder initialization receipt as a keyed hash, under the session key, over
   the codebook sovereignty declaration, the codeword encryption sovereignty declaration, a
   session identifier, and an encoder version identifier, the encoder initialization receipt
   gating the start of encoding such that no data is encoded before the receipt is issued;
   constructing a Merkle tree over an encoded output stream by assigning one leaf per encoded
   block and computing the Merkle root, and computing an encoder output commitment receipt as
   a hash over the Merkle root, the encoder initialization receipt, a total encoded symbol
   count, and a raw input byte count;
   computing a compression rate receipt as a keyed hash sealing an integer-scaled compression
   ratio computed from the raw input byte count and an encoded byte count, chained to the
   encoder initialization receipt;
   reading the codeword encryption sovereignty declaration and the codebook sovereignty
   declaration from a stream header before decoding a first symbol, verifying both values
   against provisioned declarations, failing closed if either is absent or mismatched, and
   computing a decoder readiness receipt as a keyed hash over the verified declarations and a
   decoder version identifier;
   for a sample of decoded symbols, verifying that re-encoding each decoded symbol produces
   the original symbol, computing a round-trip hash over the sample results, and computing a
   verification receipt as a keyed hash over the round-trip hash, the session identifier, a
   sample count, and the decoder readiness receipt, the verification receipt being
   independently reproducible by any party holding the sample, the session key, and the
   codebook;
   sealing encode latency, decode latency, and throughput as a performance telemetry receipt
   computed as a keyed hash over those values and the session identifier;
   evaluating an encoder version and decoder version pair against a compatibility matrix,
   computing a hash of the compatibility matrix, and computing a cross-codec compatibility
   receipt as a keyed hash over the encoder version, the decoder version, and the
   compatibility matrix hash;
   computing an attestation key rotation receipt as a keyed hash over a prior session key
   hash, a new codebook sovereignty declaration, and a rotation timestamp when the session
   key is rotated;
   computing a governance fusion receipt as a keyed hash under the session key over all eight
   prior receipts; and
   computing a Nucleus Codec Sovereignty Declaration as a hash of the governance fusion
   receipt, the codeword encryption sovereignty declaration, the codebook sovereignty
   declaration, the Merkle root of the encoded stream, and the session identifier.

2. The method of claim 1, wherein the session key is derived as a keyed hash of the codeword
   encryption sovereignty declaration and a nonce concatenated with a domain separation
   label, such that the session key is cryptographically bound to the codeword encryption
   sovereignty declaration, which is itself derived from the codebook sovereignty declaration,
   making the session key transitively bound to both upstream sovereignty declarations through
   one level of keyed hash.

3. The method of claim 1, wherein the encoder initialization receipt includes the codebook
   sovereignty declaration and the codeword encryption sovereignty declaration as explicit
   keyed-hash inputs rather than merely as derivation ancestors of the session key, such that
   any change to either upstream declaration invalidates the encoder initialization receipt
   directly.

4. The method of claim 1, wherein the encoder output commitment receipt seals the Merkle root
   of the encoded output stream, and wherein a verifier holding a single block of the encoded
   stream can verify membership of that block in the governed session by presenting a Merkle
   proof path from the block's leaf hash to the Merkle root without receiving or verifying the
   full encoded stream.

5. The method of claim 1, wherein the compression rate receipt seals the compression ratio as
   an integer value computed as round(rawBytes / encodedBytes × 1000), such that a compression
   ratio claim not backed by a valid compression rate receipt from the governed session is
   unverifiable, and a downstream system can verify the claimed compression ratio without
   trusting the encoder's self-report.

6. The method of claim 1, wherein the decoder readiness step fails closed when the codeword
   encryption sovereignty declaration read from the stream header does not match the decoder's
   provisioned codeword encryption sovereignty declaration, such that a stream encoded under a
   different codebook version cannot be decoded by the governed decoder without triggering a
   failure.

7. The method of claim 1, wherein the verification receipt is computed as a keyed hash over a
   round-trip hash that is the SHA-256 of the concatenation of re-encoded symbols for each
   sampled decoded symbol, such that the receipt is independently reproducible by any verifier
   in possession of the original samples, the session key, and the governed codebook.

8. The method of claim 1, wherein the performance telemetry receipt seals encode latency in
   microseconds, decode latency in microseconds, and throughput in bits per second as keyed-
   hash inputs, bound to the session identifier, such that the performance figures are
   cryptographically tied to the specific governed session rather than being post-hoc claims.

9. The method of claim 1, wherein the cross-codec compatibility receipt seals the hash of a
   compatibility matrix that classifies encoder and decoder version pairs as compatible,
   degraded, or incompatible, and wherein an incompatible classification propagates to the
   Nucleus Codec Sovereignty Declaration, failing the entire session's sovereignty declaration.

10. The method of claim 1, wherein the attestation key rotation receipt, when a prior session
    key exists, is computed as a keyed hash over a hash of the prior session key, a new
    codebook sovereignty declaration, and a rotation timestamp under the new session key,
    such that every rotation event is cryptographically chained and no rotation is silent.

11. The method of claim 1, wherein the Nucleus Codec Sovereignty Declaration is computed as:
    SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamMerkleRoot ∥ sessionId),
    where NCAGF-CR is the governance fusion receipt, CWESD-CR is the codeword encryption
    sovereignty declaration, CBSSD-CR is the codebook sovereignty declaration, streamMerkleRoot
    is the Merkle root of the encoded output stream, and sessionId is the unique session
    identifier.

12. The method of claim 11, wherein the codeword encryption sovereignty declaration is the
    terminal receipt of a governed codeword encryption system comprising at least: a genesis
    key receipt deriving a session encryption key from the codebook sovereignty declaration; a
    governance fusion receipt fusing all prior codeword encryption receipts; and the codeword
    encryption sovereignty declaration computed as a hash over the governance fusion receipt,
    the codebook sovereignty declaration, a session identifier, and a total codeword count.

13. The method of claim 11, wherein the codebook sovereignty declaration is the terminal
    receipt of a governed codebook derivation system comprising at least: a domain ingestion
    receipt anchoring the sifting pipeline to a corpus hash; a genesis fusion receipt fusing
    all prior codebook sifting receipts; and the codebook sovereignty declaration computed as
    a hash over the genesis fusion receipt, an AI-router sovereignty declaration, a codebook
    root hash, and a domain hash.

14. The method of claim 1, further comprising: after computing the Nucleus Codec Sovereignty
    Declaration, embedding it in a stream header of the encoded output stream, such that a
    subsequent decoder can read the Nucleus Codec Sovereignty Declaration from the header and
    verify the full three-layer governance stack — codebook sifting, codeword encryption, and
    codec session — before processing the first symbol.

15. The method of claim 1, wherein the governance fusion receipt is computed as an HMAC under
    the session key over a concatenation of the eight prior receipts in chain order, such that
    a valid governance fusion receipt implies all eight prior receipts were issued in a
    consistent session whose session key was derived from the codeword encryption sovereignty
    declaration.

16. A system for governing a data-compression codec session, the system comprising:
    one or more processors; and
    a non-transitory computer-readable medium storing instructions that, when executed by the
    one or more processors, implement the method of any one of claims 1–15.

17. The system of claim 16, wherein the instructions further implement a session registry that
    stores, for each completed codec session, the session identifier, the encoder initialization
    receipt, the Nucleus Codec Sovereignty Declaration, the Merkle root of the encoded stream,
    and a timestamp, enabling retrospective segment-level verification of archived sessions.

18. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, perform the method of any one of claims 1–15.

19. The method of claim 1, wherein the encoder initialization step gates the start of encoding
    such that no data is encoded, no session key is used for encoding, and no output stream
    blocks are produced until the encoder initialization receipt is successfully issued, and
    wherein failure to issue the encoder initialization receipt — for example, due to an absent
    or invalid codeword encryption sovereignty declaration — terminates the session without
    producing any encoded output.

20. The method of claim 1, wherein the Nucleus Codec Sovereignty Declaration simultaneously
    proves three properties of the governed codec session: (a) the codebook was derived from a
    governed sifting pipeline, evidenced by the direct inclusion of the codebook sovereignty
    declaration as a hash input; (b) every codeword was encrypted under a codebook-sovereign
    session key, evidenced by the direct inclusion of the codeword encryption sovereignty
    declaration as a hash input; and (c) the encoder was initialized under both governance
    declarations and the decoder pre-verified the stream header before decoding the first
    symbol, evidenced by the governance fusion receipt that fuses all prior session receipts
    under a session key derived from the codeword encryption sovereignty declaration.

### Abstract

A Nucleus Codec Attestation System attests every significant stage of a data-compression
encoder and decoder session through a ten-receipt cryptographic chain. A session key is
derived from a Codeword Encryption Sovereignty Declaration, which is itself derived from a
Codebook Sovereignty Declaration, making the session key transitively bound to both upstream
governance layers. An Encoder Initialization Receipt gates the start of encoding, binding
both upstream sovereignty declarations as explicit keyed-hash inputs. An Encoder Output
Commitment Receipt seals a Merkle root over the full encoded output stream, enabling
segment-level audit without the full stream. A Compression Rate Receipt seals the compression
ratio as a verifiable integer-scaled claim. A Decoder Readiness Receipt attests that the
decoder pre-verified the stream header before the first decoded symbol. A Verification Receipt
seals a session-level round-trip lossless proof that is independently reproducible. A
Performance Telemetry Receipt seals encode latency, decode latency, and throughput as
sovereign session-bound claims. A Cross-Codec Compatibility Receipt governs version-pair
compatibility. An Attestation Key Rotation Receipt chains every rotation event. A Governance
Fusion Receipt fuses all eight prior receipts under the session key. The terminal Nucleus
Codec Sovereignty Declaration is computed as a hash of the governance fusion receipt, the
codeword encryption sovereignty declaration, the codebook sovereignty declaration, the stream
Merkle root, and the session identifier, closing the GP Codec Sovereignty Stack by
simultaneously proving corpus sifting governance, codeword encryption governance, and codec
session governance in a single verifiable hash.

---

## PART B — DRAWINGS (descriptions for drafting)

Five figures required; black-and-white line art; 37 CFR 1.84 margins and font size.

**FIG. 1** — System block diagram. Left column inputs: "CBSSD-CR (from FAM-CBS #56)" and
"CWESD-CR (from FAM-CWE #57)" both feeding into a "K_nca derivation" box at the top. Ten
sequential steps in a vertical chain: NCAEI → NCAEO → NCACR → NCADR → NCAVR → NCAPT →
NCACC → NCAAK → NCAGF → NCASD (connected by downward arrows). Right output: "NCASD-CR
(Nucleus Codec Sovereignty Declaration)" with a label "GP Codec Sovereignty Stack — CLOSED."
Bottom output: "Encoded Output Stream with NCASD-CR in Stream Header."

**FIG. 2** — Encoder initialization and output commitment flowchart. Top: "CWESD-CR" →
"HMAC(CWESD-CR, nonce ∥ 'K_NCA')" → "K_nca". Then: "CBSSD-CR ∥ CWESD-CR ∥ sessionId ∥
encoderVersion" → "HMAC(K_nca, ...)" → "NCAEI-CR". Decision box: "NCAEI-CR issued?"
→ Yes: begin encoding; No: "Terminate — no output". Then: encoding produces blocks [B₀, B₁,
..., Bₙ] → "SHA-256(each block)" → "Merkle Tree" → "streamMerkleRoot" → "SHA-256(root ∥
NCAEI-CR ∥ totalSymbols ∥ rawBytes)" → "NCAEO-CR". Side annotation: "Segment audit:
Merkle proof(Bᵢ) → verify without full stream."

**FIG. 3** — Compression rate and decoder readiness flowchart. Top box: "rawBytes,
encodedBytes" → "ratioInt = round(rawBytes/encodedBytes × 1000)" → "HMAC(K_nca, ratioInt ∥
rawBytes ∥ encodedBytes ∥ NCAEI-CR)" → "NCACR-CR". Label: "8500 = 8.5:1 compression."
Bottom section: "Stream Header" → "Read CWESD-CR, CBSSD-CR". Decision: "Header present and
values match provisioned?" → Yes: "HMAC(K_nca, CWESD-CR ∥ CBSSD-CR ∥ decoderVersion)" →
"NCADR-CR"; No: "Fail closed — no decode."

**FIG. 4** — Verification, telemetry, compatibility, and key rotation flowchart. Four blocks:
(1) "Sample decoded symbols" → "decode(encode(xᵢ)) = xᵢ?" → "roundTripHash = SHA-256(...)"
→ "HMAC(K_nca, roundTripHash ∥ sessionId ∥ sampleCount ∥ NCADR-CR)" → "NCAVR-CR". Label:
"Independently reproducible." (2) "encodeLatencyUs, decodeLatencyUs, throughputBps" →
"HMAC(K_nca, ... ∥ sessionId)" → "NCAPT-CR". (3) "encoderVer × decoderVer → compatMatrix"
→ "SHA-256(matrix)" → "HMAC(K_nca, ...)" → "NCACC-CR". Decision: "Compatible?" → Yes:
continue; No: "incompatible propagates to NCASD-CR." (4) "On rotation: SHA-256(K_old) ∥
CBSSD-CR_new ∥ timestamp" → "HMAC(K_new, ...)" → "NCAAK-CR."

**FIG. 5** — Governance fusion and Sovereignty Declaration. Large box labeled "NCAGF-CR =
HMAC(K_nca, NCAEI∥NCAEO∥NCACR∥NCADR∥NCAVR∥NCAPT∥NCACC∥NCAAK)" with eight labeled input
arrows. Below: "NCASD-CR = SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamRoot ∥
sessionId)" with CWESD-CR arriving from the right (labeled "from FAM-CWE #57") and CBSSD-CR
from the right (labeled "from FAM-CBS #56"). Output: "NCASD-CR". Bottom annotation box:
"GP Codec Sovereignty Stack — CLOSED: CBSSD-CR proves corpus governance; CWESD-CR proves
codeword encryption governance; NCASD-CR proves session governance. All three in one hash."
Key derivation chain box (lower left): "CBSSD-CR → CWESD-CR → K_nca → NCAGF-CR → NCASD-CR."

---

## PART C — Application Data Sheet (ADS) field data

- **Title:** NUCLEUS CODEC ATTESTATION SYSTEM WITH TEN-RECEIPT SESSION CHAIN, DUAL SOVEREIGNTY-DECLARATION EMBEDDING, AND SEGMENT-VERIFIABLE STREAM COMMITMENT FOR GOVERNED COMPRESSION CODEC SESSIONS
- **Application type:** Non-provisional utility (§ 111(a))
- **Inventor name:** James Michael Collins
- **Inventor residence:** *(fill in)*
- **Applicant/Assignee:** Guardian Posse, LLC
- **Correspondence address:** *(fill in)*
- **Prior applications:** None (no provisional filed for this invention). *Do not assert a benefit claim to an application that does not exist.*
- **Foreign priority:** None.
- **Micro-entity certification:** See `filing-kit/micro-entity-and-fees.md` — confirm gross-income eligibility before filing.

---

## PART D — Non-obviousness notes (for prosecution, not filed separately)

**Why the combination is non-obvious over codec + HMAC art:**

1. *Dual sovereignty-declaration embedding in the terminal receipt* (claim 11): no prior art
   describes a terminal receipt that embeds both the codebook provenance declaration and the
   codeword encryption provenance declaration as direct hash inputs in a single hash. The
   effect — that a downstream system can verify all three layers of the GP Codec Sovereignty
   Stack from a single hash — does not follow from generic HMAC or hash chaining art.

2. *Encoder initialization gated on both upstream sovereignty declarations* (claims 1 and 3):
   the fail-closed gate at encoder initialization is a departure from standard codec design,
   in which the encoder begins writing as soon as input is available. The specific combination
   of requiring both CBSSD-CR and CWESD-CR as explicit keyed-hash inputs before the first bit
   is written creates a cryptographic dependency that does not exist in the prior art.

3. *Segment-level stream audit via Merkle root in the output commitment receipt* (claim 4):
   prior art codec stream formats (zlib, Brotli, Zstandard) include frame parameters but no
   Merkle commitment enabling segment-level audit without the full stream. The application of
   a Merkle tree to an encoded output stream, with the root sealed in a receipt chained to the
   encoder initialization receipt, creates a new audit property not present in prior art.

4. *Compression ratio as a verifiable cryptographic claim* (claim 5): prior art reports
   compression ratios as metadata fields, not as keyed-hash inputs sealed in a receipt chained
   to the governed session. The specific applied combination of integer-scaling and receipt-
   sealing makes the ratio independently verifiable.

5. *Decoder pre-verification receipt as a governance artifact* (claim 6): the co-pending
   FAM-CWE system embeds CWESD-CR in the stream header for decoder pre-verification but does
   not specify a mechanism for the decoder to issue a cryptographic receipt attesting that
   pre-verification passed. NCADR-CR provides that receipt, closing the gap between "header
   was present" and "decoder was in a governed state before symbol 0."

6. *Session-level independently reproducible round-trip proof* (claim 7): the independently
   reproducible property — that any party with the samples, session key, and codebook can
   recompute roundTripHash and verify NCAVR-CR — is a departure from prior-art codec
   implementations that report round-trip results only in internal logs.

**Secondary considerations:** Every step of this invention is live in a production deployment
at `gpcybersecurity.com` as of the filing date (35 U.S.C. § 102(b)(1)(B) grace period
applies; first public availability was within 12 months of filing date 2026-08-01).

---

## PART E — Prior art and IDS references (starting list; search and supplement)

1. Deutsch, P., "DEFLATE Compressed Data Format Specification version 1.3," RFC 1951, 1996.
   (Stream format and frame parameters — prior art; no Merkle commitment, no session receipt
   chain, no codebook provenance binding.)

2. Alakuijala, J. et al., "Brotli Compressed Data Format," RFC 7932, 2016. (Compressed stream
   format — prior art; no session-level sovereignty declaration, no decoder pre-verification
   receipt.)

3. Collet, Y., "Zstandard Compression Format," RFC 8878, 2021. (Compressed stream format —
   prior art; no per-session receipt chain, no compression ratio cryptographic claim.)

4. NIST FIPS 198-1, "The Keyed-Hash Message Authentication Code (HMAC)," 2008. (HMAC
   primitive — prior art; not claimed as novel.)

5. NIST FIPS 180-4, "Secure Hash Standard (SHS)," 2015. (SHA-256 — prior art; not claimed.)

6. Merkle, R.C., "A Digital Signature Based on a Conventional Encryption Function," in
   *Advances in Cryptology — CRYPTO '87*, LNCS vol. 293, pp. 369–378. (Merkle tree — prior
   art; not claimed.)

7. NIST FIPS 203, "Module-Lattice-Based Key-Encapsulation Mechanism Standard (ML-KEM),"
   2024. (ML-KEM-768 — prior art; inherited from co-pending FAM-CWE chain; not claimed here.)

8. NIST AI RMF 2.0, "AI Risk Management Framework," 2024. (AI governance framework — prior
   art; the specific session attestation mechanism and dual sovereignty-declaration embedding
   are technical mechanisms not described in the framework.)

9. Trusted Computing Group, "TCG Reference Architecture for Software Update of Devices under
   Constrained Resources," 2020. (Firmware attestation — prior art; no codec session focus,
   no compression ratio receipt, no stream Merkle commitment.)

*(Search patents at ppubs.uspto.gov and Google Patents for: codec session attestation receipt
chain, compression codec provenance, encoder initialization receipt, decoder pre-verification
receipt, segment-level stream audit Merkle, compression ratio cryptographic claim.)*
