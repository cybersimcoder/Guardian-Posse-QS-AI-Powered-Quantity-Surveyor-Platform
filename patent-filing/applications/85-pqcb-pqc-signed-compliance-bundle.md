# Non-Provisional Utility Application Packet — #85 Post-Quantum Cryptographically Signed AI Compliance Bundle Receipt

> Source: `inventions/85-pqcb-pqc-signed-compliance-bundle.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `85-pqcb-pqc-signed-compliance-bundle-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
POST-QUANTUM DIGITAL SIGNATURE BINDING FOR AI COMPLIANCE RECEIPT CHAIN BUNDLES USING MODULE-LATTICE DIGITAL SIGNATURE ALGORITHM

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA chain binding),
GP-NP-28 (Attestation Composition Algebra), GP-NP-55 (PCM Compliance Evidence Binding),
GP-NP-60 (Hash-Agile CRTA), and GP-NP-61 through GP-NP-74 (AI governance receipt family).
Claims the specific ML-DSA-65 signing construction, chain head commitment, and public-key-
only verification described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to long-term integrity assurance for AI governance
compliance receipt bundles, specifically the application of post-quantum digital signatures
to seal the active state of a hash-chained compliance receipt system against future
cryptanalytic threats.

**Problem.** AI compliance receipt chains rely on HMAC-SHA-256 as the primary integrity
primitive. HMAC under quantum attack requires breaking the underlying hash function
preimage resistance, which is currently considered quantum-resistant. However, AI compliance
records are long-lived: a system certified today may be audited under regulatory review ten
to twenty years from now. A compliance bundle whose integrity relies solely on HMAC provides
no long-term quantum-resistant signature that an offline verifier can check without the
original HMAC key. Furthermore, the HMAC key is a shared secret — its compromise invalidates
all HMAC verification. A digital signature scheme with a publicly verifiable key permits
verification by any party without key disclosure. No prior system applies a post-quantum
digital signature to the chain head of an AI governance CRTA receipt bundle.

### Brief Summary of the Invention
A PQC-Signed Compliance Bundle Receipt (PQCB) system produces, at configurable intervals,
a receipt that takes the current AI-governance CRTA chain head and all compliance receipt
chain identifiers, signs a bundle digest with ML-DSA-65 (FIPS 204), and seals the signature
hash into a HMAC CRTA chain receipt. The resulting PQCB receipt provides: (1) HMAC-based
chain linkage for immediate integrity checks using the shared key; (2) an ML-DSA-65
signature over the chain head, providing post-quantum durable, publicly verifiable
integrity without the shared key; and (3) chain head commitment, ensuring that every
compliance receipt upstream of the PQCB is covered by the signature.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a construction diagram: active CB receipt chain → compute cbChainHead →
compute bundleDigest = SHA-256(modelId ∥ cbChainHead ∥ cbReceiptIds[]) → ML-DSA-65 sign
bundleDigest → compute mlDsaPublicKeyHash → PQCB-n = HMAC(key, modelId ∥ cbChainHead ∥
bundleDigest ∥ mlDsaPublicKeyHash ∥ issuedAt ∥ prevPqcbTag) → persist {receipt, mlDsaSig,
mlDsaPublicKey}.

**FIG. 2** is a verification diagram: offline verifier receives {PQCB receipt, mlDsaSig,
mlDsaPublicKey} → recompute bundleDigest → ML-DSA-65 verify(bundleDigest, mlDsaSig,
mlDsaPublicKey) → pass/fail without shared key access.

### Detailed Description of the Invention

**PQCB tag construction.** Given HMAC key K and ML-DSA-65 signing key pair (sk, pk):

    bundleDigest = SHA-256(modelId ∥ cbChainHead ∥ serialize(cbReceiptIds))
    mlDsaSig     = ML-DSA-65-Sign(sk, bundleDigest)
    PQCB-n       = HMAC(K, modelId ∥ cbChainHead ∥ bundleDigest
                            ∥ SHA-256(pk) ∥ issuedAt ∥ prevPqcbTag)

where `modelId` identifies the AI model or system; `cbChainHead` is the HMAC tag of the most
recent compliance receipt in the active chain, committing all upstream receipts;
`cbReceiptIds` is the ordered list of compliance receipt identifiers covered by this bundle;
`issuedAt` is the bundle issuance timestamp; and `prevPqcbTag` chains PQCB receipts.

**Chain head commitment (PQCB.2).** The `cbChainHead` field in `bundleDigest` is the HMAC
tag of the most recent compliance receipt. Any tampered compliance receipt causes its own
HMAC tag to diverge, which changes the chain head, which changes `bundleDigest`, which
invalidates the ML-DSA signature.

**Signature verification (PQCB.3).** An offline verifier in possession of the ML-DSA
public key `pk` recomputes `bundleDigest` from the stored fields and verifies
ML-DSA-65-Verify(bundleDigest, mlDsaSig, pk). This check requires no access to the HMAC
key K. Forging a valid signature requires breaking ML-DSA-65, whose security is based on
module lattice problems currently believed resistant to quantum attack.

**Downgrade prevention.** The PQCB HMAC tag seals `SHA-256(pk)`. An attacker substituting
a different public key would need to produce a new HMAC tag, requiring knowledge of K.

**Public key management.** The ML-DSA signing key `sk` must not be stored in the same
system as the HMAC key K. Best mode: `sk` is stored in a hardware security module or
offline key store; `pk` is published in a well-known location. The PQCB receipt's
`mlDsaPublicKeyHash` field enables an auditor to confirm which public key to use for
verification.

**Scope limit.** PQCB provides post-quantum durable integrity for the compliance bundle at
the time of issuance. It does not retroactively protect compliance receipts issued before
the PQCB system was deployed. Key management for `sk` is outside the scope of this filing.

### Claims

**Claim 1.** A computer-implemented system for producing a post-quantum durable integrity
binding for an AI governance compliance receipt chain, comprising: a bundle digest module
configured to compute a cryptographic hash of a model identifier, a chain head tag of an
active compliance receipt chain, and a list of covered receipt identifiers; a signing module
configured to produce a module-lattice digital signature over the bundle digest using a
post-quantum digital signature key; and a receipt construction module configured to compute
a message authentication code tag over a concatenation comprising the model identifier, the
chain head tag, the bundle digest, a hash of the post-quantum public verification key, an
issuance timestamp, and a preceding receipt tag.

**Claim 2.** The system of claim 1, wherein the chain head tag of the active compliance
receipt chain commits all compliance receipts produced prior to the bundle, such that
tampering with any upstream receipt changes the chain head tag, changes the bundle digest,
and invalidates the digital signature.

**Claim 3.** The system of claim 1, wherein verification of the digital signature requires
only the public verification key, enabling an offline verifier without access to the
message authentication code key to confirm the bundle's post-quantum integrity.

**Claim 4.** The system of claim 1, wherein the hash of the post-quantum public verification
key is sealed in the message authentication code tag, such that substitution of a different
public key for verification purposes requires forging a new message authentication code tag.

**Claim 5.** A method for post-quantum integrity assurance of an AI compliance receipt
bundle, comprising: computing a bundle digest over an AI system identifier and a chain head
tag of an active compliance receipt chain; producing a module-lattice digital signature over
the bundle digest; sealing the bundle digest and a hash of the signing public key into a
hash-chained message authentication code receipt; and publishing the receipt together with
the digital signature and the public key, enabling any verifier to confirm integrity without
the message authentication code key.

### Abstract of the Disclosure
A PQC-Signed Compliance Bundle Receipt (PQCB) system produces post-quantum durable integrity
assurance for AI governance compliance receipt chains. A bundle digest — covering the active
chain head and all compliance receipt identifiers — is signed with ML-DSA-65 (FIPS 204) and
the signature hash is sealed in an HMAC receipt chaining to prior PQCB receipts. Any tampered
upstream receipt changes the chain head, changes the bundle digest, and invalidates the
signature. An offline verifier needs only the public key to confirm integrity — no shared
HMAC key required. The system addresses the long-term audit admissibility requirement for AI
compliance records whose integrity must survive the 10–20 year lifecycle of regulatory review.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): PQCB construction: chain head → bundle digest → ML-DSA sign → HMAC tag.
**FIG. 2** (Sheet 2): Offline verification path (public key only, no shared key required).
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** POST-QUANTUM DIGITAL SIGNATURE BINDING FOR AI COMPLIANCE RECEIPT CHAIN BUNDLES USING MODULE-LATTICE DIGITAL SIGNATURE ALGORITHM
- **Docket:** GP-NP-85 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific post-quantum signed receipt data
  structure solving a long-term audit integrity problem; not abstract.
- **§103:** ML-DSA exists (FIPS 204). HMAC chains exist. AI compliance receipts are described
  in co-pending applications. This application's specific novelty: sealing the ML-DSA public
  key hash into the HMAC tag (preventing key substitution), and the chain-head commitment
  property tying the PQ signature to all upstream receipts.
- **KSR:** The combination of (ML-DSA over chain head) + (public key hash in HMAC tag) +
  (offline verification without shared key) + (chain head commitment covering all upstream
  receipts) is a non-obvious combination producing a non-predictable technical effect.

---

## PART E — IDS REFERENCES
- FIPS 204 (ML-DSA, Module-Lattice-Based Digital Signature Standard) — NPL
- NIST SP 800-208 (Recommendation for Stateful Hash-Based Signature Schemes) — NPL (context)
- NIST CNSA 2.0 Suite (NSA IA-2022-166) — NPL
- EU Regulation 2024/1689 (EU AI Act) Art. 17 (long-term record keeping) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-55, GP-NP-60 — NPL
