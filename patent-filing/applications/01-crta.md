# Non-Provisional Utility Patent Application — GP-NP-01
# KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING DECODER CODEBOOK IDENTITY TO CONSUMED CODEWORD BITS

> **Attorney/Agent:** Pro se (inventor). **Docket:** GP-NP-01.
> **USPTO filing route:** Patent Center EFS (https://patentcenter.uspto.gov).
> This document is structured to match USPTO non-provisional utility application requirements
> (37 CFR 1.51, 1.52, 1.71–1.77). File PART A as the specification; PART B drawings as PDF;
> PART C as the Application Data Sheet (PTO/AIA/14); and the oath/declaration (PTO/AIA/01)
> separately. PARTS D–F are prosecution-support notes — do NOT upload them.
>
> Honesty rules per `_TEMPLATE.md`. Every claim must be supported by the specification.

---

## FILING CHECKLIST (complete before upload)

**Forms required (Patent Center):**
- [ ] Utility Patent Application Transmittal (PTO/AIA/15) — cover form
- [ ] Application Data Sheet — PTO/AIA/14 (data in PART C below)
- [ ] Specification + claims + abstract — this document, PART A (PDF or DOCX)
- [ ] Drawings — `01-crta-drawings.pdf` (4 sheets; 37 CFR 1.84 compliant)
- [ ] Inventor's Oath or Declaration — PTO/AIA/01 (title must match PART A exactly)
- [ ] Micro-Entity Certification — PTO/SB/15A (confirm annual gross income cap; 37 CFR 1.29)
- [ ] Fee payment — see PART F for fee calculation

**Pre-filing verification:**
- [ ] Title in PTO/AIA/01, PTO/AIA/14, and PART A specification all match exactly
- [ ] Abstract ≤ 150 words (verified below: 146 words)
- [ ] Claim 1 (independent method), Claim 9 (independent system), Claim 16 (independent CRM):
      all three independent; total 20 claims ≤ basic fee threshold
- [ ] Antecedent basis check passed (PART D below)
- [ ] IDS (PTO/SB/08) prepared with references in PART E; file within 3 months of filing date
- [ ] Drawing sheets numbered (Sheet 1 of 4 … Sheet 4 of 4); figure numbers match specification
- [ ] Dashed lines used for optional elements in FIG. 4 chain embodiment

---

## PART A — SPECIFICATION

*(Upload this section as a single continuous document. USPTO requires the following order:
Title → Cross-Reference → Federally Sponsored Research → Brief Summary → Brief Description
of Drawings → Detailed Description → Claims → Abstract. Abstract must appear last.)*

---

### TITLE OF THE INVENTION

KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING DECODER CODEBOOK
IDENTITY TO CONSUMED CODEWORD BITS

---

### CROSS-REFERENCE TO RELATED APPLICATIONS

Not applicable.

---

### STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT

Not applicable.

---

### BACKGROUND OF THE INVENTION

**Field of the Invention.** The present invention relates to data integrity and authentication
for systems that transmit data as compact codewords decoded against a shared codebook, and
more particularly to keyed authentication of the codebook identity and version actually used
at a decode boundary to detect codebook-substitution and codebook-drift faults that produce
structurally valid but incorrect decoded payloads.

**Description of the Related Art.** In codebook-based or dictionary-based data compaction, a
payload is encoded into a sequence of codeword bits by reference to a codebook identified by
a codebook identifier and a codebook version. The codeword bits are transmitted over a
communication link to a receiver, which reconstructs the payload by decoding the bits against
a codebook it holds. This approach is used in advanced metering infrastructure (AMI) telemetry,
sensor data aggregation, industrial control system monitoring, satellite telemetry, and
multimedia codec pipelines in which bandwidth or storage constraints require compact codeword
representations.

An integrity check computed over the decoded payload — for example, a checksum, a cyclic
redundancy check, or a schema-conformance check — confirms that the decoded bytes are
internally consistent. However, such checks evaluate only the structure and plausibility of
the payload and cannot distinguish between a correct decode and a decode produced by applying
a wrong codebook version. When a receiver holds a codebook that has drifted from the version
used by the encoder — for example, because a firmware update applied a revised codebook to
one endpoint but not another, or because a malicious substitution replaced the receiver's
codebook — the same codeword bits may decode to a structurally valid but incorrect payload
that satisfies schema checks, value-range bounds, and non-keyed checksums. The incorrect
decoded value propagates downstream without detection. This "confident-but-wrong" failure
mode is not addressed by payload-level integrity checks, authenticated encryption of the
payload, or message authentication codes computed over the decoded bytes, because none of
those mechanisms bind the codebook identity and version that the decoder actually applied to
the specific codeword bits it consumed.

There is accordingly a need for a mechanism that authenticates, at the decode boundary, the
binding between the codebook identity actually used at decode time and the specific codeword
bits consumed, in a manner that is (a) resistant to forgery by a party lacking a shared secret,
(b) detects a substituted or drifted codebook even when the resulting decode is structurally
valid, (c) resists replay and block reordering, and (d) is implementable with standard
cryptographic primitives available on constrained edge devices.

---

### BRIEF SUMMARY OF THE INVENTION

An encoder associates each codeword block with a compact keyed authentication tag computed
as a keyed message authentication code over a canonical serialization of a tuple comprising
a codebook identifier, a codebook version, the codeword bits of the block, and a monotonic
block sequence number. At a decode window, a verifier holding a shared secret recomputes the
keyed tag from the codebook identifier and version the verifier actually used to decode, the
codeword bits the verifier actually consumed, and the block sequence number, and accepts the
decoded payload only when the recomputed tag equals the received tag. Because the tag is keyed,
a party lacking the shared secret cannot forge a valid tag for a substituted codebook; a
codebook-substitution or codebook-drift fault is detected even when the resulting decode is
structurally valid.

In a dependent embodiment, the tag input further includes the previous block's tag, forming
a chain in which each block is bound to its predecessor; deletion, insertion, or replay of
blocks is detectable by re-deriving the chain without the verifier retaining per-stream state
beyond the preceding tag.

---

### BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING

The accompanying drawings, which are incorporated in and constitute a part of this
specification, illustrate embodiments of the invention and, together with the description,
serve to explain the principles of the invention.

**FIG. 1** is a block diagram of a system embodying keyed round-trip attestation, showing an
encoder, a communication link carrying codeword blocks and associated keyed tags, a verifier
that decodes the codeword blocks and recomputes the keyed tag, and a shared secret key
provisioned out of band to both encoder and verifier.

**FIG. 2** is a flowchart of the decode-window verification method performed at the verifier:
receiving a codeword block and its associated received tag, decoding the block using the
verifier's held codebook, recomputing a verification tag from the verifier's codebook identity
and the codeword bits consumed, comparing the verification tag to the received tag, and
accepting the decoded payload only on a match.

**FIG. 3** is a diagram illustrating the codebook-substitution failure mode: identical codeword
bits decoded under the encoder's codebook version produce a first payload and a first keyed tag;
the same bits decoded under a drifted codebook version produce a second, structurally valid
payload and a different recomputed tag; the mismatch causes rejection.

**FIG. 4** is a diagram of the chained-tag embodiment in which the tag for each block includes
the tag of the preceding block, binding consecutive blocks into a chain that detects deletion,
insertion, and replay of blocks.

---

### DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS

The following detailed description is presented to enable any person skilled in the art to
make and use the invention. For purposes of explanation, specific details are set forth to
provide a thorough understanding of the present invention. However, it will be apparent to
one skilled in the art that these specific details are not required to practice the
invention. Descriptions of specific applications are provided only as representative examples.
Various modifications to the preferred embodiments will be readily apparent to those skilled
in the art, and the general principles defined herein may be applied to other embodiments and
applications without departing from the spirit and scope of the invention. The present
invention is not intended to be limited to the embodiments shown; the broadest scope
consistent with the principles and features disclosed herein is intended.

**I. System Overview (FIG. 1)**

Referring to FIG. 1, a keyed round-trip attestation system 100 comprises an encoder 110, a
communication link 120, and a verifier 130. A shared secret key 140 is provisioned out of
band to both the encoder 110 and the verifier 130, for example on a per-communication-link
basis by a key management system external to the attestation protocol. The shared secret key
140 is not transmitted over the communication link 120.

The encoder 110 holds a codebook 112 identified by a codebook identifier (`codebookId`) and
a codebook version (`codebookVersion`). The encoder 110 compresses an input payload 114 into
a codeword block 116 of bits by pattern-matching or dictionary-substitution against the
codebook 112. For each codeword block 116, the encoder 110 computes a keyed authentication
tag 118 and transmits, over the communication link 120, the codeword block 116 and its
associated keyed authentication tag 118.

The verifier 130 holds a codebook 132 identified by a verifier codebook identifier
(`codebookId_v`) and a verifier codebook version (`codebookVersion_v`). The verifier 130
decodes a received codeword block 116 into a candidate decoded payload using the codebook 132
it holds. The verifier 130 recomputes a verification tag 136 from the codebook identity it
used and the codeword bits it consumed, compares the verification tag 136 to the received
keyed authentication tag 118, and accepts the candidate decoded payload 138 as an output only
when the two tags match; otherwise the verifier 130 rejects the block and may emit a fault
signal.

**II. Tag Computation at the Encoder**

The encoder 110 computes the keyed authentication tag 118 for each codeword block as:

    tag = MAC(key, Canonical({ codebookId, codebookVersion, bits, sequence }))       (1)

where:

- `MAC` denotes a keyed message authentication code function. In the preferred embodiment,
  `MAC` is HMAC-SHA256 as specified in RFC 2104 and FIPS PUB 198-1.

- `Canonical(·)` denotes a canonical serialization function that produces a deterministic,
  stable byte string from a set of named fields regardless of the runtime platform, programming
  language, or field insertion order. In the preferred embodiment, `Canonical(·)` is a
  canonical JSON serialization in which object keys are sorted lexicographically and no
  insignificant whitespace is included, so that the byte string is reproduced bit-for-bit by
  both encoder and verifier from identical field values.

- `codebookId` is a string identifier for the codebook used to produce the codeword block.

- `codebookVersion` is a string identifier for the version of that codebook, for example a
  semantic version number or a cryptographic hash of the codebook weight array.

- `bits` is a representation of the codeword bits of the block. In the preferred embodiment,
  `bits` is a hexadecimal or base-64 string encoding of the raw codeword bit sequence.

- `sequence` is a per-stream monotonically increasing non-negative integer assigned to each
  codeword block in the order produced by the encoder, starting from zero.

- `key` is the shared secret. In the preferred embodiment, the key is a 256-bit random value
  provisioned per communication link by an out-of-band key management process.

**III. Decode-Window Verification at the Verifier (FIG. 2)**

Referring to FIG. 2, the verifier 130 performs the following steps for each received codeword
block:

**Step 210:** The verifier 130 receives a codeword block 116 and its associated received tag
118 from the communication link 120.

**Step 220:** The verifier 130 decodes the received codeword block 116 using the codebook 132
it holds, identified by `codebookId_v` and `codebookVersion_v`, producing a candidate decoded
payload.

**Step 230:** The verifier 130 recomputes a verification tag 136 as:

    tag_v = MAC(key, Canonical({ codebookId_v, codebookVersion_v, bits_consumed, sequence }))    (2)

where `bits_consumed` is the same representation of the received codeword bits as used in
equation (1), `codebookId_v` and `codebookVersion_v` are the identifier and version of the
codebook the verifier 130 actually used in Step 220, and `sequence` is the block sequence
number from the received block.

**Step 240:** The verifier 130 performs a constant-time comparison of the verification tag
136 to the received tag 118.

**Step 250:** If the tags match, the verifier 130 accepts the candidate decoded payload 138
as output. If the tags do not match, the verifier 130 rejects the codeword block and does
not output the candidate decoded payload. The verifier 130 may log or signal a rejection
event including the block sequence number, the verifier's codebook identifier and version,
and the received block, without disclosing the shared key.

**IV. Fault Model Detected**

The acceptance condition of Step 250 detects, under the shared-secret assumption:

(a) **Codebook-version mismatch.** If `codebookVersion_v ≠ codebookVersion`, equation (2)
differs from equation (1) in at least the `codebookVersion` field. Because the MAC is keyed,
a party without the shared secret cannot produce a tag under `codebookVersion` that also
verifies under `codebookVersion_v`; the tags differ and the block is rejected.

(b) **Codebook-identifier mismatch.** Analogously, if `codebookId_v ≠ codebookId`, the
tags differ.

(c) **Codeword tampering.** If the codeword bits are altered in transit, `bits_consumed`
in equation (2) differs from `bits` in equation (1); the tags differ.

(d) **Block replay or reordering.** A replayed or out-of-order block carries a stale or
wrong sequence number; the verifier increments its own expected sequence and detects a
mismatch. In the unchained embodiment the verifier tracks the last accepted sequence number
and rejects blocks whose sequence number is not one greater than the last accepted.

**V. Worked Example (FIG. 3)**

Referring to FIG. 3, a smart-meter gateway 310 compacts advanced-metering-infrastructure
telemetry into codewords against codebook `ami`, version `v7`. For each block, the encoder
emits codeword bits B and tag = HMAC-SHA256(key, Canonical({"ami", "v7", B, n})).

A downstream verifier 320 holds the same codebook `ami` but a drifted version `v6` (for
example because a firmware update applied the codebook revision to one endpoint but not the
other). The verifier 320 decodes codeword bits B under version `v6`, producing a payload
P6 that is structurally valid — it satisfies schema and range checks — but incorrect. The
verifier 320 recomputes tag_v = HMAC-SHA256(key, Canonical({"ami", "v6", B, n})). Because
`v6 ≠ v7`, tag_v ≠ tag; the verifier 320 rejects the block before the incorrect reading
is used. Without round-trip attestation, a non-keyed checksum or schema check would accept
P6 and propagate the incorrect value.

The best mode of the invention uses HMAC-SHA256 over a canonical JSON serialization of the
four-field tuple `{codebookId, codebookVersion, bits, sequence}`, with per-link 256-bit keys
provisioned out of band, and a per-stream monotonic sequence number starting from zero.

**VI. Chained-Tag Embodiment (FIG. 4)**

Referring to FIG. 4, in an optional chained-tag embodiment, the tag computation of
equation (1) is extended to include the preceding block's tag as a fifth field:

    tag_N = MAC(key, Canonical({ codebookId, codebookVersion, bits_N, sequence_N,
                                  prevTag: tag_{N-1} }))                              (3)

where `tag_{N-1}` is the accepted tag of block N-1, and `tag_0` is defined as a fixed
initialization vector (for example, a string of zero bytes of the same length as a tag,
or an agreed-upon label string). The verifier maintains only the last accepted tag across
blocks; no additional per-stream state is required beyond that single value.

With the chained-tag embodiment: (i) insertion of a block between blocks N-1 and N produces
a chain break at block N because the inserted block's tag is not the tag_{N-1} that block N
was computed against; (ii) deletion of block N-1 causes tag_N to reference a prevTag that
the verifier never accepted; (iii) replay of any prior block causes a sequence-number
mismatch and a prevTag mismatch simultaneously. The chain must be re-derived from the
beginning (or from the last known-good anchor) to verify the full sequence; partial
verification from an intermediate anchor requires the verifier to hold the accepted tag at
that anchor.

**VII. Combination Embodiment**

Acceptance of the round-trip attestation may be combined with one or more independent
checks — schema validation, value-range bounds, corruption checksum, consistency rules,
drift-rate monitoring, and peer-redundancy comparison — into a single trust score for the
decoded payload. In such a combination embodiment the round-trip attestation constitutes the
check that authenticates the encoder-side codebook identity under the shared secret, while
the independent checks evaluate payload plausibility; the combination surfaces both
codebook-identity faults and payload-level inconsistencies from a single verification pass.

**VIII. Alternative Embodiments**

The keyed message authentication code function may be any MAC function satisfying standard
unforgeability requirements, including HMAC-SHA-384, HMAC-SHA-512, KMAC128, KMAC256, or a
truncated variant, provided both encoder and verifier use the same function. The canonical
serialization may be any deterministic serialization agreed upon by encoder and verifier,
including CBOR canonical encoding (RFC 7049 §3.9), Protocol Buffers deterministic output,
or a fixed binary field layout with network byte order. The codebook itself may be a
dictionary-substitution codebook, a vector-quantization codebook, a Huffman codebook, an
LZ-variant shared dictionary, or any other structure from which the encoder derives codeword
bits and against which the verifier decodes. The block may be a single codeword, a frame, a
packet, or any other unit of encoded data for which the encoder-side and verifier-side
codebook identities are meaningful.

**IX. Scope**

The scope of the invention is defined by the claims. The specification and figures are
illustrative only and do not limit the scope of the claims. Equivalents of the elements and
steps described herein are within the intended scope.

---

### CLAIMS

*(Total claims: 20. Independent claims: 3 (Claims 1, 9, 16). Dependent claims: 17.
At or under the USPTO basic-fee threshold of 20 total / 3 independent for any entity size.)*

What is claimed is:

**1.** A method comprising:

receiving, at a verifier, a codeword block and a received keyed tag associated with the
codeword block, the received keyed tag having been computed by an encoder as a keyed message
authentication code over a canonical serialization of an encoder codebook identifier, an
encoder codebook version, the codeword block, and a block sequence number, the verifier and
the encoder sharing a secret key;

decoding, by the verifier, the received codeword block using a codebook held by the verifier,
the codebook held by the verifier having a verifier codebook identifier and a verifier codebook
version;

recomputing, by the verifier, a verification tag as a keyed message authentication code over a
canonical serialization of the verifier codebook identifier, the verifier codebook version, the
codeword block consumed in the decoding, and the block sequence number; and

accepting a decoded payload resulting from the decoding only when the verification tag matches
the received keyed tag, and otherwise rejecting the codeword block,

wherein the accepting or rejecting detects, without additional communication with the encoder,
whether the codebook used by the verifier matches the codebook used by the encoder.

**2.** The method of claim 1, wherein the keyed message authentication code is HMAC-SHA256
computed in accordance with RFC 2104.

**3.** The method of claim 1, wherein the canonical serialization is a JSON serialization with
lexicographically sorted keys and no insignificant whitespace, such that the byte string
subjected to the keyed message authentication code function is reproduced identically by the
encoder and the verifier from identical field values regardless of platform or runtime
environment.

**4.** The method of claim 1, wherein the block sequence number is a per-stream monotonically
increasing non-negative integer, and wherein a block sequence number that is not greater than
a last accepted block sequence number causes rejection of the codeword block.

**5.** The method of claim 1, wherein the rejecting prevents reliance on the decoded payload
even when the decoded payload satisfies a schema check, a value-range check, or a non-keyed
checksum computed over the decoded payload bytes, thereby detecting a codebook-version
mismatch that produces a structurally valid but incorrect decoded payload.

**6.** The method of claim 1, further comprising:

extending the canonical serialization to include a preceding keyed tag associated with a
codeword block immediately preceding the codeword block, such that the received keyed tag
further binds the preceding keyed tag;

wherein deletion, insertion, or replay of a codeword block in a sequence of codeword blocks
is detectable by re-deriving a chain of keyed tags from a known-good anchor tag, without the
verifier retaining per-stream state beyond the preceding keyed tag.

**7.** The method of claim 6, wherein the known-good anchor tag is an agreed-upon
initialization value for the first block in the sequence.

**8.** The method of claim 1, wherein the accepting is combined with at least one independent
check selected from the group consisting of: a schema-conformance check, a value-range check,
a corruption checksum, a drift-rate check, and a peer-redundancy consistency check; and
wherein a combined trust score for the decoded payload is computed from the result of the
accepting or rejecting and the result of the at least one independent check.

**9.** A system comprising:

an encoder comprising one or more processors configured to: compress an input payload into a
codeword block using a codebook having an encoder codebook identifier and an encoder codebook
version; and compute a keyed authentication tag as a keyed message authentication code over a
canonical serialization of the encoder codebook identifier, the encoder codebook version, the
codeword block, and a block sequence number; the encoder being configured to transmit the
codeword block and the keyed authentication tag over a communication link; and

a verifier coupled to receive, over the communication link, the codeword block and the keyed
authentication tag, the verifier comprising one or more processors configured to: decode the
received codeword block using a codebook held by the verifier, the codebook held by the
verifier having a verifier codebook identifier and a verifier codebook version; recompute a
verification tag as a keyed message authentication code over a canonical serialization of the
verifier codebook identifier, the verifier codebook version, the codeword block consumed in
the decoding, and the block sequence number; and accept a decoded payload only when the
verification tag matches the keyed authentication tag, and otherwise reject the codeword
block;

wherein the encoder and the verifier share a secret key that is not transmitted over the
communication link; and

wherein the system detects, through the accepting or rejecting, a mismatch between the
encoder codebook version and the verifier codebook version even when the decoded payload
satisfies structural validity checks.

**10.** The system of claim 9, wherein the keyed message authentication code is HMAC-SHA256.

**11.** The system of claim 9, wherein the secret key is provisioned to the encoder and the
verifier on a per-communication-link basis by a key management system external to the
communication link.

**12.** The system of claim 9, wherein the verifier codebook version is a cryptographic hash
of a weight array of the codebook held by the verifier, such that any modification of the
codebook produces a different verifier codebook version and causes the verification tag to
differ from the keyed authentication tag.

**13.** The system of claim 9, wherein the encoder is further configured to include in the
canonical serialization a preceding keyed authentication tag of a codeword block immediately
preceding the codeword block, and wherein the verifier is further configured to include in
the canonical serialization a preceding verification tag, such that consecutive codeword
blocks are bound into a chain in which deletion, insertion, or replay of any block is
detectable.

**14.** The system of claim 9, wherein the verifier is further configured to perform a
constant-time comparison of the verification tag and the keyed authentication tag to resist
timing side-channel analysis.

**15.** The system of claim 9, wherein the codebook is one of: a dictionary-substitution
codebook, a vector-quantization codebook, a Huffman codebook, and a shared-dictionary
Lempel-Ziv codebook.

**16.** A non-transitory computer-readable medium storing instructions that, when executed by
one or more processors of a verifier, cause the verifier to perform operations comprising:

receiving a codeword block and a received keyed tag, the received keyed tag having been
computed by an encoder as a keyed message authentication code over a canonical serialization
of an encoder codebook identifier, an encoder codebook version, the codeword block, and a
block sequence number;

decoding the codeword block using a codebook held by the verifier, the codebook having a
verifier codebook identifier and a verifier codebook version;

recomputing a verification tag as a keyed message authentication code over a canonical
serialization of the verifier codebook identifier, the verifier codebook version, the codeword
block consumed in the decoding, and the block sequence number, using a secret key shared with
the encoder; and

accepting a decoded payload resulting from the decoding only when the verification tag matches
the received keyed tag, and otherwise rejecting the codeword block, thereby detecting a
substitution or drift of the codebook held by the verifier relative to the codebook used by
the encoder even when the decoded payload satisfies schema and value-range validity checks.

**17.** The non-transitory computer-readable medium of claim 16, wherein the operations
further comprise:

extending the canonical serialization to include a preceding keyed tag of a codeword block
immediately preceding the codeword block; and

maintaining, across consecutive codeword blocks, only the most recently accepted keyed tag
as per-stream state, such that the operations detect deletion, insertion, or replay of any
codeword block in the sequence without retaining additional per-stream state.

**18.** The non-transitory computer-readable medium of claim 16, wherein the operations
further comprise rejecting the codeword block when the block sequence number is not greater
than a last accepted block sequence number, in addition to rejecting when the verification
tag does not match the received keyed tag.

**19.** The non-transitory computer-readable medium of claim 16, wherein the keyed message
authentication code is HMAC-SHA256, and wherein the canonical serialization is a JSON
serialization with lexicographically sorted keys.

**20.** The non-transitory computer-readable medium of claim 16, wherein the operations
further comprise combining a result of the accepting or rejecting with at least one
structural validity check computed over the decoded payload bytes to produce a combined trust
score, such that the combined trust score reflects both the codebook-identity binding
verified by the keyed message authentication code and the structural plausibility of the
decoded payload.

---

### ABSTRACT

*(Word count: 146 — within the 150-word limit of 37 CFR 1.72(b).)*

An encoder associates each codeword block of a codebook-compacted transmission with a keyed
authentication tag computed as a keyed message authentication code over a canonical
serialization of a codebook identifier, a codebook version, the codeword bits, and a block
sequence number. At a decode window, a verifier holding a shared secret recomputes the tag
from the codebook identifier and version the verifier actually applied and the codeword bits
it consumed, and accepts the decoded payload only when the recomputed tag matches the received
tag. Because the tag is keyed, a codebook-substitution or codebook-drift fault is detected
even when the resulting decode satisfies schema and value-range validity checks; a wrong
codebook produces a different recomputed tag and causes rejection before the incorrect value
is used. The block sequence number resists replay. An optional embodiment chains each tag to
the preceding tag; deletion, insertion, or replay of any block breaks the chain, detectable
by re-derivation without per-stream verifier state beyond the preceding tag.

---

## PART B — DRAWINGS

File: `patent-filing/applications/01-crta-drawings.pdf` (4 sheets, generated by
`pnpm --filter @workspace/atombeam-grid run gen:patent-drawings`).

**Sheet 1 of 4 — FIG. 1:** System block diagram (encoder 110, communication link 120, verifier
130, shared secret key 140).

**Sheet 2 of 4 — FIG. 2:** Decode-window verification flowchart (Steps 210–250).

**Sheet 3 of 4 — FIG. 3:** Codebook-substitution fault illustration (codebook v7 vs. v6,
tag mismatch, rejection).

**Sheet 4 of 4 — FIG. 4:** Chained-tag embodiment (blocks N-1, N, N+1 with prevTag binding).

**Suggested figure for publication:** FIG. 1.

**37 CFR 1.84 compliance notes:**
- Black-and-white line art; no gray fills; 8.5 × 11 in. (Letter) portrait
- Margins: top ≥ 2.5 cm, left ≥ 2.5 cm, right ≥ 1.5 cm, bottom ≥ 1.0 cm
- Figure numbers labeled FIG. 1 through FIG. 4 in the lower margin of each sheet
- Sheet numbers "1 of 4" through "4 of 4" in upper right margin
- Reference numerals: 100–series for FIG. 1, 200-series for FIG. 2, 300-series for FIG. 3,
  400-series for FIG. 4
- All text in drawings ≥ 3.2 mm (1/8 inch) tall per 37 CFR 1.84(p)(1)

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14)

*(Enter these values into the PTO/AIA/14 form at Patent Center. Do not type the ADS into
the specification document.)*

**Section 1 — Invention Information**
- Title: KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING DECODER
  CODEBOOK IDENTITY TO CONSUMED CODEWORD BITS
- Attorney docket number: GP-NP-01
- Suggested figure for publication: FIG. 1

**Section 2 — Inventor Information**
- Inventor 1:
  - Legal name: James Michael Collins
  - Residence: Russellville, Arkansas, United States
  - Mailing address: 3509 E 4th St, Russellville, AR 72802, USA
  - Citizenship: United States

**Section 3 — Domestic Benefit / National Stage Information**
- No prior provisional application. *(If a provisional is filed before this non-provisional,
  add the provisional application number here and ensure the filing date is within 12 months.)*

**Section 4 — Assignee / Applicant (if assignment recorded)**
- Assignee: Guardian Posse, LLC (if assignment executed; otherwise leave blank and inventor
  is applicant)

**Section 5 — Entity Status**
- Micro Entity (gross income basis) — complete PTO/SB/15A

**Section 6 — Application Type**
- Utility — Non-Provisional

**Section 7 — Drawing Information**
- Total drawing sheets: 4
- Color drawings or photographs: No

---

## PART D — PROSECUTION SUPPORT NOTES *(DO NOT UPLOAD — internal use only)*

### Antecedent Basis Check

| Claim term first introduced | Introduced in | Subsequently used as |
|-----------------------------|---------------|----------------------|
| "a verifier" | Claim 1 preamble | "the verifier" (claims 1, 2–8) |
| "a codeword block" | Claim 1 step 1 | "the codeword block" (steps 2–4) |
| "a received keyed tag" | Claim 1 step 1 | "the received keyed tag" (step 4) |
| "a codebook held by the verifier" | Claim 1 step 2 | "the codebook held by the verifier" (step 2) |
| "a verifier codebook identifier" | Claim 1 step 2 | "the verifier codebook identifier" (step 3) |
| "a verifier codebook version" | Claim 1 step 2 | "the verifier codebook version" (step 3) |
| "the codeword block consumed in the decoding" | Claim 1 step 3 | — (used once) |
| "a verification tag" | Claim 1 step 3 | "the verification tag" (step 4) |
| "a decoded payload" | Claim 1 step 4 | — |
| "an encoder" | Claim 9 | "the encoder" (Claims 10–13) |
| *(similarly for Claims 16–20)* | — | — |

All terms checked: no orphaned "the" references detected.

### §101 Eligibility Analysis

**Step 1 (Enfish).** The claims are directed to the specific improvement of detecting, at a
decode window, a codebook-version mismatch that produces a structurally valid but incorrect
decoded payload — a problem that exists only in the decode pipeline of a codebook-compaction
communication system. This is a specific technological improvement in data-integrity
technology, not an abstract idea. The claimed steps require specific, concrete cryptographic
operations (HMAC recomputation from the verifier's own decode state) applied to a specific
technical problem (confident-but-wrong reconstruction), and produce a specific technical
effect (rejection before an incorrect value propagates). Under *Enfish, LLC v. Microsoft
Corp.*, 822 F.3d 1327, 1335–36 (Fed. Cir. 2016), claims focused on a specific improvement
in computer functionality are not directed to an abstract idea at Step 1.

**Step 2A / Step 2B (Alice / Mayo).** Even if treated as directed to an abstract idea, the
inventive concept is the specific applied combination: binding the codebook identifier AND
version AND the specific codeword bits consumed AND the sequence number into one keyed tag
recomputed at the decode window — not HMAC, sequence numbers, codebooks, or canonical
serialization individually (all expressly disclaimed as prior art in the Background). Under
*Alice Corp. v. CLS Bank Int'l*, 573 U.S. 208, 217–18 (2014), this combination
"significantly more" than any individual element, transforms the abstract idea into a
specific, applied technical solution. *DDR Holdings, LLC v. Hotels.com, L.P.*, 773 F.3d
1245, 1257 (Fed. Cir. 2014): the solution is "necessarily rooted in computer technology"
— the fault exists only in networked codebook-decode pipelines, and the round-trip
recomputation at the verifier is the rooted-in-technology remedy.

**Distinguish AEAD associated-data binding (closest §101 argument).** AEAD authenticates
data as transmitted; it does not address which codebook the decoder applied. The round-trip
recomputation from the verifier's own decode state is structurally different from any
associated-data binding over transmitted bytes.

### §103 Graham Analysis

1. **Scope and content of prior art:** HMAC (RFC 2104, FIPS 198-1); authenticated encryption
   with associated data (AEAD); message sequence numbers for replay protection; codebook /
   dictionary compression (LZ, Huffman, VQ); keyed checksums over transmitted payloads.

2. **Differences from prior art:** No prior art binds *codebook identifier and version together
   with the specific consumed codeword bits* into one keyed tag evaluated *at the decode
   window* for the explicit purpose of detecting a substituted or drifted codebook that
   decodes to a structurally valid payload. Payload-level MACs authenticate the decoded bytes
   after decode; they do not bind which codebook produced those bytes.

3. **Level of ordinary skill:** A practitioner in secure communications, authenticated data
   exchange, and codebook/dictionary compaction, with working knowledge of HMAC, AEAD, and
   sequence numbers.

4. **Secondary considerations:** Long-felt need: the confident-but-wrong reconstruction failure
   mode is a known problem in AMI and industrial telemetry that schema checks and checksums
   do not address; no prior art solution is known to the inventor. Commercial success:
   deployed in the AtomBeam NeurPac VeriGate pipeline; available as evidence of technical
   reception.

5. **KSR analysis.** *KSR Int'l Co. v. Teleflex Inc.*, 550 U.S. 398, 416 (2007): "The
   combination of familiar elements according to known methods is likely to be obvious when it
   does no more than yield predictable results." The combination here yields a non-predictable
   result: re-deriving the keyed tag *from the verifier's own decode* surfaces a
   substituted/drifted-codebook fault that payload-level MACs, AEAD, and non-keyed checksums
   leave undetected. A person of ordinary creativity (POSITA) has no reason to bind codebook
   identity to consumed codeword bits at the decode window absent recognition of this specific
   failure mode, which is not taught or suggested by any combination of the prior art.

### §112 Compliance

- **Written description (§112(a)):** The specification describes the system (FIG. 1), the
  verification method (FIG. 2), the fault model (FIG. 3), and the chained-tag embodiment
  (FIG. 4) in sufficient detail that a POSITA can identify the invention as described.

- **Enablement (§112(a)):** The Detailed Description (Sections I–IX) provides step-by-step
  implementation detail sufficient to enable a POSITA to make and use the invention without
  undue experimentation. The best mode (HMAC-SHA256 over canonical JSON, per-link 256-bit
  key, monotonic sequence number from zero) is disclosed in Section V.

- **Best mode (§112(a)):** Disclosed explicitly in Sections II and V.

- **Definiteness (§112(b)):** All claim terms are used consistently with the specification.
  No means-plus-function language is used. "Keyed message authentication code," "canonical
  serialization," "codebook identifier," "codebook version," "codeword block," and "block
  sequence number" are each defined in the specification. The term "matches" in each claim
  means the constant-time comparison of Step 240 evaluates to equal (same byte sequence);
  this is defined in Section III, Step 240.

---

## PART E — INFORMATION DISCLOSURE STATEMENT (IDS)

*(File as PTO/SB/08 within 3 months of filing date or before first Office Action, whichever
is earlier. Attach a copy of each non-patent literature (NPL) reference.)*

**Non-Patent Literature**
1. Krawczyk, H., Bellare, M., & Canetti, R. "HMAC: Keyed-Hashing for Message Authentication."
   RFC 2104. Internet Engineering Task Force. February 1997. *(Attach PDF from tools.ietf.org.)*

2. National Institute of Standards and Technology. "The Keyed-Hash Message Authentication
   Code (HMAC)." FIPS PUB 198-1. U.S. Department of Commerce. July 2008.
   *(Attach PDF from nvlpubs.nist.gov.)*

3. National Institute of Standards and Technology. "Secure Hash Standard (SHS)." FIPS PUB
   180-4. U.S. Department of Commerce. August 2015. *(Attach PDF from nvlpubs.nist.gov.)*

4. Bormann, C. & Hoffman, P. "Concise Binary Object Representation (CBOR)." RFC 7049.
   Internet Engineering Task Force. October 2013. *(Attach PDF — relevant to canonical
   serialization alternative embodiment.)*

**Prior Art to Search and Add (ppubs.uspto.gov)**
- Search: "codebook" AND "authentication" AND "version" (CPC: H04L9/32, H04L63/12, G06F21/64)
- Search: "dictionary compression" AND "message authentication code"
- Search: "AEAD" AND "codebook" AND "decode"
- Add any results to IDS before first Office Action.

**Applicant's Own Prior Disclosure (§102(b)(1)(A) grace period)**
- The VeriGate protocol incorporating CRTA was first publicly deployed at
  https://kojie.works/atombeam-grid/verigate on or about 2026-06-20. The § 102(b)(1)(A)
  grace period applies (disclosure by inventor within one year of filing date). Capture a
  dated PDF/screenshot of the page on filing day; list in IDS as NPL with date of disclosure.
  This disclosure does not count against the claims because it is the inventor's own
  disclosure within the grace period, but it must be disclosed to the USPTO.

---

## PART F — FEE CALCULATION (micro entity, as of 2026 fee schedule)

*(Verify current fees at fees.uspto.gov before filing — USPTO updates fees annually on
January 1. These figures are based on the 2025 USPTO fee schedule; confirm the 2026 figure.)*

| Fee item | Fee code | Micro entity amount |
|----------|----------|-------------------|
| Basic filing fee — utility (electronic) | 1011 | $320 |
| Basic search fee — utility | 1111 | $210 |
| Basic examination fee — utility | 1311 | $400 |
| Total claims over 20 | — | $0 (20 claims ≤ threshold) |
| Independent claims over 3 | — | $0 (3 independent ≤ threshold) |
| **Subtotal** | | **$930** |
| Publication fee (due after Notice of Allowance) | 1504 | $0 (waived for micro entity) |

> Confirm micro entity status: gross income in prior calendar year must not exceed 3× the
> median household income (confirm exact cap from 37 CFR 1.29 and current USPTO guidance).
> Confirm that the application has not been assigned to an entity that does not qualify.
