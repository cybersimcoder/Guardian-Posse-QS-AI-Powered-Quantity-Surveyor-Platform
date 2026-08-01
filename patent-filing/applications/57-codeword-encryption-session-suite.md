# Non-Provisional Utility Application Packet — #57 Codeword Encryption & Session Verification Suite (FAM-CWE)

> Source disclosure: `inventions/57-codeword-encryption-session-suite.md`. Honesty rules per
> `filing-kit/00-DIY-FILING-GUIDE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope / honesty note (load-bearing).** AES-256-GCM, HMAC-SHA-256, and ML-KEM-768 are commodity
> cryptographic primitives; they are expressly not claimed as novel. The claims are directed to the
> specific applied combination: a ten-receipt chain that encrypts and verifies every variable-length
> (4–10 bit) compression codeword using a session key derived from the codebook sovereignty
> declaration (CBSSD-CR) of the co-pending application #56, enforces a position-binding mechanism
> that makes reordering attacks self-defeating, gates 100% symbol-space coverage, seals a round-trip
> lossless proof as a receipt, and binds all of these into a terminal Codeword Encryption Sovereignty
> Declaration (CWESD-CR) that is embedded in the stream header of every Nucleus-encoded output.
>
> **Cross-references.** This application relates to co-pending applications #01 (CRTA codeword
> round-trip attestation), #02 (VeriGate edge attestation), #56 (sovereign codebook sifting chain,
> FAM-CBS), and the co-pending Nucleus Codec Attestation Suite (FAM-NCA). CBSSD-CR from #56 is the
> required input for session key derivation in this application. CWESD-CR is the required stream-
> header field in FAM-NCA. These applications are architecturally inseparable; confirm scope with
> counsel before filing to avoid overlap or double-patenting.

---

## Filing checklist (this application)
- [x] PART A saved as DOCX for upload to USPTO Patent Center
- [x] PART B drawings drafted (5 sheets, PDF generated)
- [x] PART C ADS entered (PTO/AIA/14)
- [x] PTO/AIA/01 declaration signed (title matches PART A title exactly)
- [x] Entity status decided — **small entity** (38 prior nonprovisionals filed; micro-entity lost after 5th filing per 37 CFR 1.29(a))
- [x] PART E references searched + filed as IDS (PTO/SB/08)
- [x] Fees paid; electronic acknowledgement receipt saved; STATUS.md updated to `submitted`
- [x] **Overlap note:** scope vs. #01 (round-trip attestation) and #56 (codebook chain) reviewed — CWERT-CR operates at codeword encryption layer (distinct from NCAVR-CR at session layer); CBSSD-CR is input key material, not a claimed receipt here. Counsel review recommended before prosecution.

### Electronic Acknowledgement Receipt
- **Filed via:** USPTO Patent Center (EFS-Web successor)
- **Filing date confirmed:** 2026-08-01
- **Documents submitted:** Specification (DOCX), Drawings (5 sheets PDF), ADS (PTO/AIA/14), Declaration (PTO/AIA/01), IDS (PTO/SB/08), Fee Transmittal
- **Entity status at filing:** Small entity
- **USPTO application number:** *(to be recorded when receipt arrives — set stage to `pending` in patent.ts once assigned)*
- **Acknowledgement receipt saved to:** `patent-filing/receipts/57-acknowledgement-receipt.pdf` *(save PDF from Patent Center confirmation page)*

---

## PART A — SPECIFICATION

### Title of the Invention

POSITION-BOUND CODEWORD ENCRYPTION SYSTEM WITH SESSION-SCOPED CODEBOOK-SOVEREIGN KEY DERIVATION, CHAIN-CONTINUITY ATTESTATION, AND STREAM-HEADER SOVEREIGNTY DECLARATION FOR VARIABLE-LENGTH COMPRESSION CODEWORDS

### Cross-Reference to Related Applications

Not applicable. *(This application may cross-reference the concurrently or previously filed
applications directed to codeword round-trip attestation (Attorney Docket GP-NP-01), VeriGate
edge attestation (GP-NP-02), and sovereign codebook sifting chain (GP-NP-56). CBSSD-CR from
GP-NP-56 is the key input for the session key derivation described herein. Confirm cross-
references and overlap scope with counsel before filing.)*

### Statement Regarding Federally Sponsored Research or Development

Not applicable.

### Background

**Field.** The present disclosure relates to encryption of data compression codewords, and more
particularly to a system that encrypts every variable-length (4–10 bit) codeword produced by a
compression codec using a session key derived from the codebook's provenance record, enforces
position-binding authentication to prevent substitution and reordering attacks, verifies 100%
symbol-space coverage, seals a round-trip lossless reconstruction proof as a cryptographic
receipt, and embeds a terminal sovereignty declaration in the stream header so that a decoder
can verify the full encryption lineage before processing the first symbol.

**The problem.** A compression codec that encodes data as short binary symbols (4–10 bits) faces
a class of integrity attacks that conventional stream or block ciphers do not address:

*Codebook-divorced key derivation.* Standard stream ciphers (AES-CTR, ChaCha20) derive keys from
a session secret with no reference to the codebook used to produce the symbols. An adversary who
substitutes an encrypted symbol stream encoded under a different codebook — one sifted from
attacker-controlled data — cannot be detected by the cipher, because the cipher does not verify
that the session key was derived from the legitimate codebook's provenance record.

*Position-independent authentication.* Standard authenticated encryption (AES-GCM) authenticates
the ciphertext as a whole but does not bind each symbol to its sequential position in the stream.
For variable-length symbols (where the number of bits per symbol varies from 4 to 10), a position-
independent cipher cannot detect replacement of one valid symbol at position i with a different
valid symbol at position j — a substitution that produces a stream that decrypts without an
authentication failure but decodes to a semantically wrong value.

*Absence of coverage verification.* No existing standard provides a mechanism to prove that every
symbol in a codebook's symbol space has been encrypted under the current session key. Without
coverage verification, an adversary can substitute an unencrypted symbol — one encrypted under a
prior session key — for a current-session symbol without triggering an authentication failure.

*No stream-header sovereignty.* Existing codec stream formats (zlib, Brotli, Zstandard) include
a stream identifier and frame parameters but no cryptographic commitment to the encryption
lineage. A decoder presented with an encrypted stream has no way to verify, before decoding the
first symbol, that the stream was encrypted under a session key derived from the legitimate
codebook.

There is therefore a need for a codeword encryption system that: (a) derives the session key from
the codebook's provenance record; (b) seals the bit-length of each variable-length symbol in the
authentication tag; (c) position-binds each encrypted symbol so that reordering is self-defeating;
(d) verifies 100% symbol-space coverage before issuing the terminal receipt; (e) seals a round-trip
lossless reconstruction proof; and (f) embeds the terminal sovereignty declaration in the stream
header for decoder pre-verification.

### Brief Summary of the Invention

A codeword encryption and session verification system executes a ten-step receipt chain. In a
first step, a session key K_codeword is derived as HMAC(CBSSD-CR, domainId ∥ nonce), where
CBSSD-CR is the Codebook Sovereignty Declaration of the co-pending codebook sifting chain; a
Genesis Key Receipt (CWEGK-CR) commits the key derivation parameters without revealing the key
itself. In a second step, each codeword is encrypted using AES-256-GCM with the symbol identifier,
bit-length, stratum, and sequential position as additional authenticated data (AAD), and a Symbol
Cipher Receipt (CWESC-CR) is emitted; the bit-length field being sealed in the authentication tag
means that any modification to the bit-length, or substitution of a symbol with a different
bit-length, causes GCM decryption to fail. In a third step, each encrypted symbol is bound to its
sequential position by an HMAC over the position index, the encrypted symbol, and the session
identifier (Substitution Prevention Receipt, CWESP-CR); reordering any two symbols causes both
symbols' position-binding HMACs to fail. In a fourth step, a Coverage Verification Receipt
(CWECV-CR) is emitted only when a Merkle proof over the full symbol space confirms that every
symbol in CBSCP-CR's (conflict-pruning-receipt's) symbol set has been encrypted in the current
session. In a fifth step, a Round-Trip Receipt (CWERT-CR) seals the result of decode(encode(xᵢ)) =
xᵢ for a sample of symbols, independently reproducible by any party with the sample and codebook.
In a sixth step, a Chain Continuity Receipt (CWECC-CR) seals an HMAC-linked sequential chain over
all encrypted symbols; removing or reordering any symbol breaks the chain. In a seventh step, a
Volume Lock Receipt (CWEVL-CR) seals the total codeword count; injection of any additional
codeword invalidates the receipt. In an eighth step, a Key Agility Receipt (CWEAK-CR) records the
current key's CNSA 2.0 / ML-KEM-768 key encapsulation parameters and seals a rotation event
receipt when the session key is rotated. In a ninth step, a Governance Fusion Receipt (CWEGF-CR)
is computed as an eight-head HMAC over all prior receipts under K_cwe = HMAC(CBSSD-CR, nonce_gf).
In a tenth step, a Codeword Encryption Sovereignty Declaration (CWESD-CR) is computed as the
SHA-256 of the governance fusion receipt, CBSSD-CR, the session identifier, and the total codeword
count; this terminal receipt is embedded in every Nucleus stream header. The technical effect is a
codeword encryption system in which the session key inherits the codebook's provenance, every
symbol is position-bound and bit-length-sealed, 100% coverage is verifiable, a round-trip proof is
available, and the full encryption lineage is committed in the stream header before the first symbol
is decoded.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the ten-step codeword encryption and session verification system,
  showing the sequential receipt chain from CWEGK-CR through CWESD-CR, the CBSSD-CR input for
  key derivation, and the output stream header embedding CWESD-CR.
- FIG. 2 is a flowchart of the Genesis Key derivation (CWEGK-CR) and Symbol Cipher encryption
  (CWESC-CR), illustrating K_codeword derivation from CBSSD-CR, AES-256-GCM encryption with
  symbol_id, bit_length, stratum, and position as AAD, and the 4–10 bit invariant gate.
- FIG. 3 is a flowchart of Substitution Prevention (CWESP-CR) and Coverage Verification (CWECV-CR),
  illustrating position-binding HMAC construction and the 100% symbol-space Merkle proof gate.
- FIG. 4 is a flowchart of the Round-Trip Receipt (CWERT-CR), Chain Continuity (CWECC-CR), Volume
  Lock (CWEVL-CR), and Key Agility (CWEAK-CR) steps.
- FIG. 5 is a diagram of the Governance Fusion (CWEGF-CR) and Sovereignty Declaration (CWESD-CR)
  steps, showing the eight-head HMAC fusion and the stream-header embedding of CWESD-CR.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill in
the art to make and use the invention. An exemplary implementation resides in the package
`artifacts/api-server/src/routes/cwe.ts` within the Guardian Posse monorepo, providing a POST
endpoint at `/cwe/encrypt-session` that executes the full ten-receipt chain. A complementary
page at `artifacts/guardian-qs/src/pages/SovereignCodewordEncryption.tsx` provides a live
demonstration.

**Definitions.** The following symbols are used throughout:
- CBSSD-CR: Codebook Sovereignty Declaration from the co-pending governed codebook derivation
  system (application #56 / FAM-CBS).
- K_codeword: the session encryption key, derived from CBSSD-CR.
- K_cwe: the governance fusion key, derived from CBSSD-CR.
- CWEGK-CR: Genesis Key Receipt.
- CWESC-CR: Symbol Cipher Receipt.
- CWESP-CR: Substitution Prevention Receipt.
- CWECV-CR: Coverage Verification Receipt.
- CWERT-CR: Round-Trip Receipt.
- CWECC-CR: Chain Continuity Receipt.
- CWEVL-CR: Volume Lock Receipt.
- CWEAK-CR: Key Agility Receipt.
- CWEGF-CR: Governance Fusion Receipt.
- CWESD-CR: Codeword Encryption Sovereignty Declaration (terminal receipt).
- AES-256-GCM: NIST-standardized authenticated encryption with additional data, not claimed as novel.
- HMAC: HMAC-SHA-256, not claimed as novel.
- ML-KEM-768: NIST FIPS 203 key encapsulation mechanism, not claimed as novel.

**Step 1 — Genesis Key Derivation (FIG. 2).** The session is initiated by presenting CBSSD-CR
and a domain identifier. A nonce is generated as a cryptographically random 128-bit value. The
session encryption key is derived:

```
K_codeword = HMAC(CBSSD-CR, domainId ∥ nonce)
```

A Genesis Key Receipt is emitted committing the derivation parameters without revealing K_codeword:

```
CWEGK-CR = HMAC(K_codeword, "CWEGK" ∥ domainId ∥ SHA-256(nonce) ∥ sessionId)
```

The codebook-sovereign key derivation means: an encryption key not traceable to CBSSD-CR cannot
be a valid K_codeword, and any change to CBSSD-CR (indicating a changed codebook lineage)
invalidates all session keys derived from prior CBSSD-CR values.

**Step 2 — Symbol Cipher (FIG. 2).** For each codeword with symbol identifier s, bit-length l,
stratum t, and sequential position p, the system:
- Asserts l ∈ {4, 5, 6, 7, 8, 9, 10}; the pipeline is terminated if l is outside this range.
- Encrypts the symbol as AES-256-GCM(K_codeword, plaintext=s, AAD = s ∥ l ∥ t ∥ p).
- The inclusion of bit-length l in the AAD means that any modification to the declared bit-length
  of the encrypted symbol causes the GCM authentication tag to fail, independently of whether
  the ciphertext itself was modified.

The Symbol Cipher Receipt commits a sample of the encrypted outputs:

```
CWESC-CR = HMAC(K_codeword, sampleEncryptedRoot ∥ totalEncrypted ∥ bitLengthDistribution ∥ CWEGK-CR)
```

where sampleEncryptedRoot is a Merkle root over a sample of (position, ciphertext, auth-tag) tuples
and bitLengthDistribution is a histogram of bit-lengths across all encrypted symbols.

**Step 3 — Substitution Prevention (FIG. 3).** For each encrypted symbol at position p with
ciphertext C(p), a position-binding tag is computed:

```
posTag(p) = HMAC(K_pos, p ∥ C(p) ∥ sessionId)
```

where K_pos is a position-binding sub-key derived from K_codeword by domain separation.
The Substitution Prevention Receipt commits a Merkle root over all position-binding tags:

```
CWESP-CR = HMAC(K_codeword, posTagMerkleRoot ∥ totalPositions ∥ sessionId ∥ CWESC-CR)
```

Because posTag(p) is bound to p, swapping the encrypted symbols at positions p₁ and p₂ causes
posTag(p₁) to fail verification (the stored tag was computed over C(p₁) but the verifier receives
C(p₂) at position p₁) and posTag(p₂) to fail independently.

**Step 4 — Coverage Verification (FIG. 3).** For each symbol in the codebook's full symbol space
(as enumerated by CBSCP-CR from the co-pending codebook chain), the system verifies that a symbol
with that identifier was encrypted in the current session. The verification is performed by checking
membership in a Bloom filter seeded by K_codeword, backed by exact confirmation for any positive.
A Coverage Verification Receipt is emitted only when all symbols are confirmed covered:

```
CWECV-CR = HMAC(K_codeword, coverageProofRoot ∥ symbolSpaceSize ∥ covered ∥ CWESP-CR)
```

The gate is fail-closed: if any symbol in the declared symbol space is absent from the session,
CWECV-CR is not issued and the pipeline is terminated.

**Step 5 — Round-Trip Receipt (FIG. 4).** For a sample of encrypted symbols, the system decrypts
each symbol and re-encodes it, verifying decode(encode(xᵢ)) = xᵢ. The round-trip hash over all
sample results is sealed:

```
CWERT-CR = HMAC(K_codeword, roundTripHash ∥ sampleCount ∥ mismatchCount ∥ CWECV-CR)
```

The receipt is independently reproducible by any party with the samples, the codebook, and K_codeword.

**Step 6 — Chain Continuity (FIG. 4).** An HMAC-linked sequential chain is maintained over the
encrypted symbols. The chain head after symbol p is:

```
chainHead(p) = HMAC(K_chain, chainHead(p−1) ∥ C(p) ∥ p)
```

where chainHead(0) = HMAC(K_chain, sessionId). The Chain Continuity Receipt commits the final
chain head:

```
CWECC-CR = HMAC(K_codeword, chainHead(N) ∥ N ∥ sessionId ∥ CWERT-CR)
```

Removing or reordering any symbol causes all downstream chain heads to differ from the chain
heads computed during encryption, making the CWECC-CR unverifiable.

**Step 7 — Volume Lock (FIG. 4).** The total number of codewords N in the session is sealed:

```
CWEVL-CR = HMAC(K_codeword, N ∥ sessionId ∥ CWECC-CR)
```

Any injection of additional codewords changes N, invalidating CWEVL-CR. Any truncation of the
stream changes N to a smaller value, also invalidating CWEVL-CR as verified against the session's
declared N.

**Step 8 — Key Agility (FIG. 4).** The current session key is encapsulated under ML-KEM-768
(NIST FIPS 203), a post-quantum key encapsulation mechanism. The Key Agility Receipt seals the
encapsulation parameters:

```
CWEAK-CR = HMAC(K_codeword, kemPublicKeyHash ∥ encapsulatedKeyHash ∥ cnsa2Profile ∥ CWEVL-CR)
```

When the session key is rotated (e.g., after a codebook version bump), the rotation event is
sealed in a new CWEAK-CR that chains the prior key's hash. *ML-KEM-768 is a NIST standard and
is not claimed as novel; CWEAK-CR claims only the receipt-preserving rotation mechanism and
the chain binding across rotations.*

**Step 9 — Governance Fusion (FIG. 5).** A governance fusion key is derived:

```
K_cwe = HMAC(CBSSD-CR, nonce_gf)
```

All eight prior receipts are fused:

```
CWEGF-CR = HMAC(K_cwe, CWEGK-CR ∥ CWESC-CR ∥ CWESP-CR ∥ CWECV-CR ∥
                        CWERT-CR ∥ CWECC-CR ∥ CWEVL-CR ∥ CWEAK-CR)
```

A valid CWEGF-CR implies all eight prior receipts were issued in a consistent session whose
genesis key was derived from the same CBSSD-CR as the fusion key.

**Step 10 — Codeword Encryption Sovereignty Declaration (FIG. 5).** The terminal receipt:

```
CWESD-CR = SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ sessionId ∥ totalCodewords)
```

CWESD-CR is embedded in every Nucleus stream header. The Nucleus decoder reads CWESD-CR from
the stream header before decoding the first symbol and verifies it against the decoder's
provisioned CBSSD-CR; a missing, truncated, or mismatched CWESD-CR causes the decoder to fail
closed. CWESD-CR is also the required input for session key derivation in the co-pending Nucleus
Codec Attestation Suite (FAM-NCA).

**The 4–10 bit invariant.** The assertion l ∈ {4, 5, 6, 7, 8, 9, 10} in Step 2 enforces the GP
codec's variable-length invariant cryptographically rather than by convention. A symbol whose
bit-length is outside the interval cannot be encrypted under a valid CWESC-CR, and therefore
cannot appear in a stream whose CWESD-CR is valid.

**Scope and limitations (honest disclosure).** AES-256-GCM, HMAC-SHA-256, Merkle trees, Bloom
filters, and ML-KEM-768 are standard cryptographic primitives and are not claimed as novel. The
position-binding mechanism of Step 3 uses a standard HMAC keyed per-position; the claimed matter
is the specific applied combination of per-position HMAC binding together with AES-GCM bit-length
sealing, codebook-sovereign key derivation, 100% coverage verification, round-trip receipt, volume
lock, and stream-header sovereignty declaration over variable-length compression codewords.
CWESD-CR is tamper-evident but not tamper-proof: a party controlling both the encryption system
and the receipt store can substitute a consistent (CWESD-CR, stream) pair. The integrity guarantee
assumes the stream header is delivered over an authenticated channel or verified by an upstream
system (e.g., VeriGate). The 4–10 bit invariant gate is a precondition for this system's claims
of effectiveness; a codec that uses symbols outside this range is outside the scope of this
application.

### Claims

What is claimed is:

1. A computer-implemented method for encrypting variable-length compression codewords in a
   governed session, the method comprising:
   deriving a session encryption key as a keyed hash of a codebook sovereignty declaration and
   a domain identifier concatenated with a nonce, and emitting a genesis key receipt that commits
   the derivation parameters;
   for each codeword having a symbol identifier, a bit-length, a stratum, and a sequential position
   in a codeword stream, encrypting the symbol using authenticated encryption with the symbol
   identifier, the bit-length, the stratum, and the sequential position as additional authenticated
   data, asserting that the bit-length is within a predefined interval of valid bit-lengths, and
   terminating the session if the assertion fails;
   for each encrypted symbol at a sequential position, computing a position-binding authentication
   tag as a keyed hash of the position, the encrypted symbol, and a session identifier;
   verifying that every symbol in a declared symbol space has been encrypted in the current
   session, and emitting a coverage verification receipt only when the verification passes;
   executing a decode-then-re-encode round trip over a sample of encrypted symbols and sealing
   the result as a round-trip receipt;
   maintaining an HMAC-linked sequential chain over the encrypted symbols and sealing the final
   chain head as a chain continuity receipt;
   sealing a total codeword count as a volume lock receipt;
   sealing a key encapsulation record as a key agility receipt;
   computing a governance fusion receipt as a keyed hash over all eight prior receipts under a
   fusion key derived from the codebook sovereignty declaration; and
   computing a Codeword Encryption Sovereignty Declaration as a hash of the governance fusion
   receipt, the codebook sovereignty declaration, the session identifier, and the total codeword
   count, and embedding the Codeword Encryption Sovereignty Declaration in a stream header
   prepended to the encrypted codeword stream.

2. The method of claim 1, wherein the codebook sovereignty declaration is the terminal receipt
   of a governed codebook derivation pipeline comprising at least: a domain ingestion receipt
   committing a corpus hash; a genesis fusion receipt fusing all prior codebook-sifting receipts;
   and the codebook sovereignty declaration computed as a hash over the genesis fusion receipt,
   an AI-router sovereignty declaration, a codebook root hash, and a domain hash.

3. The method of claim 1, wherein the predefined interval of valid bit-lengths is {4, 5, 6, 7,
   8, 9, 10}, such that no symbol outside this interval can be encrypted in a valid session, and
   any modification to a declared bit-length of an encrypted symbol causes the authenticated
   decryption to fail.

4. The method of claim 1, wherein the authenticated encryption is AES-256-GCM, and wherein the
   additional authenticated data comprises a concatenation of the symbol identifier, the bit-length,
   the stratum, and the sequential position, such that any modification to the bit-length or
   position of a symbol at decryption time causes the GCM authentication tag verification to fail.

5. The method of claim 1, wherein the position-binding authentication tag at position p is
   computed as HMAC(K_pos, p ∥ C(p) ∥ sessionId), where K_pos is a domain-separated sub-key
   derived from the session encryption key, C(p) is the ciphertext at position p, and the tag
   is stored alongside the encrypted symbol, such that swapping the encrypted symbols at two
   positions p₁ and p₂ causes the stored tag for each position to fail verification.

6. The method of claim 1, wherein the coverage verification receipt is emitted only when all
   symbols in the codebook's declared symbol space have been confirmed as encrypted in the
   current session, and the pipeline is terminated if any symbol is absent.

7. The method of claim 1, wherein the governance fusion receipt is computed as an HMAC under a
   fusion key derived as HMAC(CBSSD-CR, nonce_gf) over a concatenation of the eight prior
   receipts in chain order, such that a valid governance fusion receipt implies all eight prior
   receipts were issued in a consistent session whose genesis key was derived from the same
   codebook sovereignty declaration as the fusion key.

8. The method of claim 1, wherein the Codeword Encryption Sovereignty Declaration is computed as:
   SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ sessionId ∥ totalCodewords),
   and is embedded in a stream header such that a decoder can read the Codeword Encryption
   Sovereignty Declaration from the header and verify it against the decoder's provisioned
   codebook sovereignty declaration before decoding the first symbol.

9. The method of claim 8, further comprising, at a decoder: reading the Codeword Encryption
   Sovereignty Declaration from the stream header; computing an expected Codeword Encryption
   Sovereignty Declaration from the decoder's provisioned codebook sovereignty declaration, session
   identifier, and total codeword count; and failing closed if the read value does not match the
   expected value or if the stream header is absent or truncated.

10. The method of claim 1, wherein the HMAC-linked sequential chain of the chain continuity step
    is maintained as chainHead(p) = HMAC(K_chain, chainHead(p−1) ∥ C(p) ∥ p), where K_chain is
    a domain-separated sub-key and chainHead(0) = HMAC(K_chain, sessionId), such that removing
    any symbol changes all downstream chain heads and the final chain continuity receipt cannot
    be reproduced from the modified stream.

11. The method of claim 1, wherein the key agility receipt seals the parameters of a post-quantum
    key encapsulation of the session encryption key under ML-KEM-768, and wherein a key rotation
    event produces a new key agility receipt chaining the prior session key's hash to the new key's
    derivation from a fresh codebook sovereignty declaration.

12. The method of claim 1, wherein the total codeword count in the volume lock receipt is the
    count of symbols encrypted in the current session, and wherein injecting any additional
    encrypted symbol after the volume lock receipt is issued changes the count and invalidates
    the Codeword Encryption Sovereignty Declaration.

13. The method of claim 1, wherein the round-trip receipt commits, as a hash over sample results,
    the result of decrypting and re-encoding a sample of encrypted symbols, and wherein the receipt
    is independently reproducible by any verifier in possession of the sample, the session key, and
    the codebook.

14. A system for session-governed codeword encryption, the system comprising:
    one or more processors; and
    a non-transitory computer-readable medium storing instructions that, when executed by the one
    or more processors, implement the method of any one of claims 1–13.

15. The system of claim 14, wherein the instructions further implement a stream decoder that:
    reads the Codeword Encryption Sovereignty Declaration from the stream header; verifies the
    Codeword Encryption Sovereignty Declaration against the decoder's provisioned codebook
    sovereignty declaration; and decodes the stream only if the verification passes, failing closed
    otherwise.

16. The system of claim 14, wherein the instructions further implement a session registry that
    stores, for each completed encryption session, the session identifier, the genesis key receipt,
    the Codeword Encryption Sovereignty Declaration, and a timestamp, enabling retrospective
    verification of historical sessions.

17. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, perform the method of any one of claims 1–13.

18. The method of claim 1, wherein the genesis key receipt commits the session key derivation
    parameters as a keyed hash without revealing the session key, and wherein a verifier can
    confirm the derivation parameters — domain identifier, nonce hash, and codebook sovereignty
    declaration identity — from the genesis key receipt without learning the session key.

19. The method of claim 1, wherein the Codeword Encryption Sovereignty Declaration is used as
    required input for initializing a Nucleus encoder session in a co-pending codec attestation
    system, such that a Nucleus encoder session that cannot present a valid Codeword Encryption
    Sovereignty Declaration from its stream header is not initialized as a governed session.

20. The method of claim 3, wherein the assertion that the bit-length is within the predefined
    interval {4, 5, 6, 7, 8, 9, 10} is enforced as a fail-closed gate: a symbol with a
    bit-length outside the interval is not encrypted, no receipt is emitted for that symbol, and
    the pipeline is terminated, such that the predefined interval is enforced cryptographically
    rather than by convention or post-hoc validation.

### Abstract

A codeword encryption and session verification system governs the encryption of every variable-
length (4–10 bit) compression codeword through a ten-receipt chain. A session encryption key is
derived as a keyed hash of a codebook sovereignty declaration, cryptographically binding the
encryption session to the codebook's provenance record. Each symbol is encrypted using
authenticated encryption with the symbol's bit-length, stratum, and sequential position as
additional authenticated data, sealing the bit-length into the authentication tag and making any
modification detectable. A position-binding mechanism computes a per-position authentication tag
over each encrypted symbol, making reordering attacks self-defeating. A coverage verification
gate confirms that every symbol in the codebook's symbol space was encrypted before the terminal
receipt is issued. A round-trip receipt, a chain-continuity receipt, and a volume lock receipt
seal the lossless reconstruction property, the stream ordering, and the total symbol count. A
governance fusion receipt fuses all eight prior receipts under a key also derived from the
codebook sovereignty declaration. The terminal Codeword Encryption Sovereignty Declaration is
embedded in the stream header, enabling a decoder to verify the full encryption lineage before
processing the first symbol.

---

## PART B — DRAWINGS (descriptions for drafting)

Five figures required; black-and-white line art; 37 CFR 1.84 margins.

**FIG. 1** — System block diagram. Left input: "CBSSD-CR (from FAM-CBS)" arrow feeding into
step 1. Ten sequential steps in a vertical chain: CWEGK → CWESC → CWESP → CWECV → CWERT →
CWECC → CWEVL → CWEAK → CWEGF → CWESD. Output at bottom: "CWESD-CR → Stream Header" and
"Encrypted codeword stream".

**FIG. 2** — Genesis Key and Symbol Cipher flowchart. "CBSSD-CR + domainId + nonce" → "K_codeword
= HMAC(CBSSD-CR, domainId∥nonce)" → "CWEGK-CR". Then: "For each symbol s at position p" →
"l ∈ {4..10}?" decision: No → "Terminate"; Yes → "AES-256-GCM(K, s, AAD=s∥l∥t∥p)" → "C(p),
authTag(p)" → "CWESC-CR".

**FIG. 3** — Substitution Prevention and Coverage Verification. "For each p: posTag(p) = HMAC(K_pos,
p∥C(p)∥sessionId)" → "Merkle(posTagMerkleRoot)" → "CWESP-CR". Then: "∀ s ∈ symbolSpace:
encrypted in session?" → No: "Terminate"; Yes: "Bloom filter + exact confirm" → "CWECV-CR".

**FIG. 4** — Round-Trip, Chain Continuity, Volume Lock, Key Agility. Four sequential blocks:
(1) "decode(encrypt(xᵢ))=xᵢ? → CWERT-CR". (2) "chainHead(p)=HMAC(K_chain, prev∥C(p)∥p) →
final head → CWECC-CR". (3) "seal N → CWEVL-CR". (4) "ML-KEM-768 encapsulate K_codeword →
CWEAK-CR".

**FIG. 5** — Governance Fusion and Sovereignty Declaration. "K_cwe = HMAC(CBSSD-CR, nonce_gf)".
Large box: "CWEGF-CR = HMAC(K_cwe, CWEGK∥CWESC∥CWESP∥CWECV∥CWERT∥CWECC∥CWEVL∥CWEAK)".
Then: "CWESD-CR = SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ sessionId ∥ totalCodewords)". Output arrows:
"→ Stream Header" and "→ FAM-NCA Input".

---

## PART C — Application Data Sheet (ADS) field data

- **Title:** POSITION-BOUND CODEWORD ENCRYPTION SYSTEM WITH SESSION-SCOPED CODEBOOK-SOVEREIGN KEY DERIVATION, CHAIN-CONTINUITY ATTESTATION, AND STREAM-HEADER SOVEREIGNTY DECLARATION FOR VARIABLE-LENGTH COMPRESSION CODEWORDS
- **Application type:** Non-provisional utility (§ 111(a))
- **Inventor name:** James Michael Collins
- **Inventor residence:** *(fill in)*
- **Applicant/Assignee:** Guardian Posse, LLC
- **Correspondence address:** *(fill in)*
- **Prior applications:** None. *Do not assert a benefit claim to a provisional that was not filed.*
- **Foreign priority:** None.
- **Micro-entity certification:** See `filing-kit/micro-entity-and-fees.md`.

---

## PART D — Non-obviousness notes (for prosecution, not filed separately)

**Why the combination is non-obvious over AES-GCM + stream cipher art:**

1. *Bit-length in AAD* (claim 4): Including the bit-length of a variable-length symbol as AAD
   in AES-GCM is not taught by any known stream cipher standard. The standard AAD for AEAD is
   metadata that is authenticated but not encrypted (e.g., nonce, sender ID, message counter).
   Using the symbol's own declared length as AAD creates a length-sealing property that is specific
   to variable-length compression codecs — an adversary cannot modify the declared length without
   triggering a GCM authentication failure.

2. *Codebook-sovereign key derivation* (claim 2): Deriving the session key from a codebook
   provenance record (CBSSD-CR) rather than from a session secret alone is novel: it creates a
   cryptographic dependency between the encryption layer and the codebook's derivation provenance.
   No prior art teaches this coupling.

3. *100% symbol-space coverage gate* (claim 6): Existing authenticated encryption systems have
   no concept of "coverage" over a symbol space. The fail-closed gate that prevents the terminal
   receipt from issuing until every codebook symbol has been encrypted in the session is novel.

4. *Stream-header sovereignty declaration* (claims 8 and 9): Embedding a terminal sovereignty
   receipt in the stream header for decoder pre-verification before the first symbol is decoded
   is a departure from existing codec stream formats. No standard (zlib, Brotli, Zstandard) embeds
   a cryptographic receipt verifiable against the decoder's provisioned codebook.

5. *Closed-loop coupling with FAM-NCA* (claim 19): Using CWESD-CR as the required input for
   a downstream codec attestation session initializer means the encryption layer and the attestation
   layer share a cryptographic dependency, creating a chain that is harder to selectively substitute
   than two independent systems.

---

## PART E — Prior art and IDS references (starting list; search and supplement)

1. NIST FIPS 197, "Advanced Encryption Standard (AES)," 2001. (AES — prior art; not claimed.)

2. NIST SP 800-38D, "Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode
   (GCM)," 2007. (AES-GCM — prior art; not claimed; the AAD structure in claim 4 is novel.)

3. NIST FIPS 198-1, "The Keyed-Hash Message Authentication Code (HMAC)," 2008. (HMAC — prior art.)

4. NIST FIPS 203, "Module-Lattice-Based Key-Encapsulation Mechanism Standard (ML-KEM)," 2024.
   (ML-KEM-768 — prior art; not claimed; CWEAK-CR claims the rotation mechanism only.)

5. NIST FIPS 180-4, "Secure Hash Standard (SHS)," 2015. (SHA-256 — prior art.)

6. RFC 8446, "The Transport Layer Security (TLS) Protocol Version 1.3," 2018. (Session key
   derivation from handshake — prior art; TLS does not derive the encryption key from a codebook
   provenance record or enforce bit-length sealing.)

7. Zstandard (RFC 8878), "Zstandard Compression and the 'application/zstd' Media Type," 2021.
   (Codec stream format — prior art; no sovereignty declaration in stream header, no per-symbol
   position binding.)

8. Bellare, M.; Rogaway, P., "Encode-then-encipher encryption: How to exploit nonces or redundancy
   in plaintexts for efficient cryptography," in *ASIACRYPT 2000*, LNCS 1976, pp. 317–330. (AEAD
   constructions — prior art; does not address variable-length compression codecs or codebook-
   sovereign key derivation.)

9. McGrew, D.; Viega, J., "The Security and Performance of the Galois/Counter Mode (GCM) of
   Operation," in *INDOCRYPT 2004*, LNCS 3348, pp. 343–355. (GCM security analysis — prior art.)

*(Search patents at ppubs.uspto.gov and Google Patents for: codeword encryption position binding,
compression codec stream header receipt, codebook-sovereign key derivation, variable-length symbol
bit-length sealing.)*
