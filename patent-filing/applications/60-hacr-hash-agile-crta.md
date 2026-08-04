# Non-Provisional Utility Application Packet — #60 Algorithm-Tagged HMAC Tag Format for Hash-Agile CRTA Chain Migration

> Source: `inventions/60-hacr-hash-agile-crta.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `60-hacr-hash-agile-crta-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
ALGORITHM-TAGGED MESSAGE AUTHENTICATION CODE FORMAT FOR BACKWARD-COMPATIBLE HASH-ALGORITHM MIGRATION IN CRYPTOGRAPHIC RECEIPT CHAINS

### Cross-Reference to Related Applications
This application relates to co-pending applications for the underlying Codeword Round-Trip
Attestation (CRTA) chain (related application: GP-NP-01) and Attestation Composition Algebra
(related application: GP-NP-28). Claims the specific algorithm-tagged tag format and
downgrade-prevention mechanism described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to message authentication code formats for
hash-chained cryptographic receipt systems, specifically an algorithm-tagging scheme that
enables migration from one hash algorithm to another without breaking existing chain
verification.

**Problem.** Hash-chained audit and compliance receipt systems encode the integrity of each
record as a bare hexadecimal HMAC digest. The digest carries no information about which
algorithm produced it. When NIST's CNSA 2.0 guidance or a future deprecation event requires
migration from SHA-256 to SHA-384 or SHA-512, every existing verifier must be updated
simultaneously — a "flag day" migration that is operationally impractical for distributed
systems with long-lived audit records. A further problem is that a bare-hex format permits a
downgrade attack: an attacker who can relabel a digest as produced by a weaker algorithm has
no technical barrier beyond the label itself.

### Brief Summary of the Invention
An algorithm-tagged HMAC tag format prefixes any existing CRTA or audit-chain tag with a
one-byte algorithm identifier and a colon separator (`algId:hexDigest`), where 0=SHA-256,
1=SHA-384, 2=SHA-512. A tag lacking the prefix is treated as algorithm 0 (SHA-256) by
definition, preserving full backward compatibility: no existing receipt, chain, or verifier
changes unless it opts in. A second property prevents downgrade by relabeling: the digest
itself encodes the full algorithm's output length, so a SHA-256 digest cannot pass SHA-384
verification regardless of the prefix label.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram showing tag production: `hacrTag(algId, key, payload)` →
`algId:HMAC(key, payload)`, and tag verification: extract algId prefix → route to
algorithm-specific HMAC verifier → compare; unprefixed input → route to SHA-256 verifier.

**FIG. 2** is a migration state diagram: Chain head at epoch T uses algId=0 (SHA-256);
operator elects migration; subsequent records use algId=1 (SHA-384); verifier accepts both
until old records age out; diagram shows the no-flag-day property.

### Detailed Description of the Invention

**Tag format.** A Hash-Agile CRTA (HACR) tag is a string of the form `algId:hexDigest` where
`algId` is a decimal integer (0, 1, or 2) identifying the hash function and `hexDigest` is the
lowercase hexadecimal encoding of HMAC(key, payload) under that function. An HACR tag lacking
the colon prefix is a legacy tag, treated identically to algId=0.

**`hacrTag(algId, key, payload)` procedure.** Compute H = HMAC-A(key, payload) where A is the
algorithm identified by algId. Return `String(algId) + ":" + hexEncode(H)`. For algId=0,
`hacrTag(0, key, payload)` produces a string that verifies correctly against existing bare-hex
HMAC-SHA-256 implementations, since stripping the `0:` prefix yields the same digest.

**`verifyHacrTag(tag, key, payload)` procedure.** Parse the tag: if it contains a colon,
extract algId and hexDigest; otherwise treat algId=0 and hexDigest=tag. Recompute
HMAC-algId(key, payload) and compare to hexDigest in constant time.

**HACR.1 (algorithm binding, downgrade prevention).** A digest produced by HMAC-A cannot
pass `verifyHacrTag` with algId identifying a different algorithm B ≠ A, because the output
length of HMAC-A differs from HMAC-B for A=SHA-256 vs B=SHA-384 or B=SHA-512, and the
hexadecimal encodings of digests of different lengths cannot match.

**HACR.2 (backward compatibility).** A legacy bare-hex tag T produced by the existing CRTA
system verifies correctly under `verifyHacrTag(T, key, payload)` because the absence of a
colon prefix routes verification to algId=0 (SHA-256), the algorithm used to produce T.

**HACR.3 (no-flag-day migration).** An operator may begin producing algId=1 tags on new
records while old records carry algId=0 tags. Both verify correctly under `verifyHacrTag`.
A chain containing mixed-algorithm tags is internally consistent provided each tag's
`prevTag` field holds the actual tag (including its prefix) of the preceding record.

**Best mode.** Production deployment using algId=0 initially; operator configures
`AUDIT_HMAC_ALG=sha384` environment variable; new records use algId=1 from that point;
existing verifiers continue operating without change until all pre-migration records age out
of the audit window.

**Scope limit.** HACR addresses algorithm migration for HMAC-based chains only. It does not
address key rotation, key derivation, or cipher suite migration for asymmetric signatures.

### Claims

**Claim 1.** A computer-implemented method for producing a hash-algorithm-agile message
authentication code tag for a cryptographic receipt chain, comprising: receiving an algorithm
identifier selecting one of a plurality of hash functions; computing a message authentication
code of a payload under the selected hash function and a key; and producing a tag comprising
the algorithm identifier concatenated with a separator and the hexadecimal encoding of the
message authentication code, such that a tag lacking the separator is treated as produced
under a default algorithm identifier.

**Claim 2.** The method of claim 1, wherein the tag verification step extracts the algorithm
identifier from the tag prefix, recomputes the message authentication code under the extracted
algorithm, and compares the recomputed code to the extracted hexadecimal encoding in constant
time.

**Claim 3.** The method of claim 1, wherein a tag produced under a first hash function having
a first output length cannot pass verification under a second hash function having a different
output length, regardless of the algorithm identifier prefix, because the hexadecimal
encodings of digests of different lengths cannot match.

**Claim 4.** The method of claim 1, wherein a tag produced without the separator prefix
verifies correctly under the default algorithm identifier without modification to the
verification procedure.

**Claim 5.** A system for backward-compatible migration of hash algorithms in a hash-chained
compliance receipt log, comprising: a tag production module configured to produce, for each
new record, a tag comprising an algorithm identifier prefix, a separator, and a message
authentication code computed under the algorithm identified by the prefix; and a verification
module configured to verify both prefixed and unprefixed tags against a configurable
algorithm, treating an absent prefix as identifying a default algorithm.

### Abstract of the Disclosure
An algorithm-tagged HMAC tag format enables hash-algorithm migration in cryptographic receipt
chains without requiring simultaneous update of all producers and verifiers. A tag of the form
`algId:hexDigest` prefixes a decimal algorithm identifier to an existing HMAC digest. A tag
lacking the prefix is treated as the default algorithm (SHA-256) for full backward
compatibility. A digest produced under one hash function cannot pass verification relabeled as
another, because output lengths differ. Operators may begin producing tags under a new
algorithm on new records while old records continue verifying under the original algorithm,
eliminating the need for a flag-day migration.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): Tag production and verification block diagram with legacy-compatibility
path. **FIG. 2** (Sheet 2): No-flag-day migration state diagram showing mixed-algorithm chain.
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** ALGORITHM-TAGGED MESSAGE AUTHENTICATION CODE FORMAT FOR BACKWARD-COMPATIBLE HASH-ALGORITHM MIGRATION IN CRYPTOGRAPHIC RECEIPT CHAINS
- **Docket:** GP-NP-60 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific data structure (the tagged HMAC string)
  that solves a concrete migration problem; not abstract idea alone.
- **§103:** No prior art known combining algorithm-tagged HMAC with CRTA chain backward
  compatibility and downgrade prevention via output-length mismatch. Algorithm tagging exists
  in TLS cipher suites but not in append-only compliance receipt chains with legacy
  compatibility guarantees.
- **KSR:** The specific combination of (prefix-based algorithm identification) + (output-length
  downgrade prevention) + (no-flag-day chain migration) produces a non-obvious technical
  effect not predictable from combining known HMAC and TLS practices.

---

## PART E — IDS REFERENCES
- RFC 2104 (HMAC) — NPL
- NIST SP 800-107r1 (Recommendation for hash functions in HMAC) — NPL
- NIST CNSA 2.0 Suite (NSA IA-2022-166) — NPL
- GP prior disclosures: GP-NP-01 (CRTA), GP-NP-28 (Trust Monoid) — NPL
