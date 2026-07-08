# Non-Provisional Utility Application Packet — #49 Cryptographically Binding Identity Metadata Carried Alongside a Codeword's Encoded Payload

> Source disclosure: `inventions/49-aitb-ais-identity-transition-binding.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `49-aitb-ais-identity-transition-binding-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt paid

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHICALLY BINDING SOURCE-IDENTITY METADATA CARRIED OUTSIDE AN ENCODED PAYLOAD INTO A CHAINED AUTHENTICATION TAG

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the base
chained-tag authentication scheme and its geometric-state binding variant this construction is a
sibling extension of.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to authenticated, chained-tag verification of a data
stream in which each unit carries a source-identity field and a status field alongside — but
outside of — its encoded payload bytes.

**Problem.** A chained authentication tag that binds only the encoded bytes of a data unit's
payload provides no protection against substitution of a source-identity or status field carried
in an adjacent, unencoded field, whenever the encoding of the payload bytes is invariant to that
metadata. An adversary who substitutes the identity or status field while leaving the payload
bytes unchanged produces a data unit whose payload-only authentication tag still verifies, making
the substitution undetectable to a verifier relying on that tag alone.

### Brief Summary of the Invention
A tagging scheme explicitly incorporates a source-identity field and a status field, together
with a hash of the payload content, a sequence number, and an optional link to the immediately
preceding tag, into each data unit's authentication tag. A reserved sentinel value for the
identity field is defined and rejected by both tag computation and verification, preventing an
unpopulated identity field from being silently accepted into a live authenticated chain. Two
formal properties are proved: distinct identity/status pairs always yield distinct tags for
otherwise identical inputs, and the scheme closes a substitution gap present in a payload-only
authentication scheme.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: an identity field, a status field, a payload content hash, a
sequence number, and an optional preceding tag feeding a tag-computation module producing a
chained authentication tag.

**FIG. 2** is a comparison diagram showing a payload-only authentication scheme failing to
distinguish two data units with substituted identity fields and identical payload bytes, against
the disclosed scheme correctly distinguishing them.

### Detailed Description of the Invention

**Tag computation.**

    tau_n = HMAC(key, canon({identity, status, payloadHash, sequence[, prevTag]}))

where `identity` and `status` are carried in fields separate from the payload's own encoded
bytes.

**Sentinel guard.** A reserved sentinel value for `identity` (e.g. zero, for a numeric identity
field in a domain where zero is not a valid assigned identifier) is rejected by both the tag
computation function and the verification function, causing an attempt to compute or verify a
tag with an unpopulated identity field to fail explicitly rather than silently produce a
technically valid tag.

**AITB.1 (proved, identity-state binding).** For fixed values of the payload content hash,
sequence number, chain key, and preceding tag, any two distinct `(identity, status)` pairs
produce distinct authentication tags. Formalized in
`formal/LeapB/AisIdentityTransitionBinding_Properties.thy` (Isabelle/HOL, no sorrys).

**AITB.2 (proved, gap closure).** A payload-only authentication tag computed without the
identity and status fields cannot distinguish two data units having identical payload bytes but
different identity/status pairs, while the disclosed scheme's tag, per AITB.1, always does.

**Best mode.** The identity field is a numeric vessel identifier and the status field is one of a
fixed enumeration of navigational status values, drawn from a maritime Automatic Identification
System message; the payload content hash is computed over the position/kinematic payload bytes
independently of the identity and status fields.

**Embodiments.** (a) Detection of a status-only substitution when the identity field is
unchanged. (b) Chaining successive tags via the preceding-tag field so that an identity
substitution is independently detectable as a chain break. (c) Application of the same binding
construction to non-maritime source-identity metadata carried alongside an encoded payload in
other domains.

### Claims

**Claim 1.** A computer-implemented system for authenticating a stream of data units each
carrying a source-identity field and a status field outside of an encoded payload, comprising: a
tagging module configured to compute an authentication tag for a data unit by applying a keyed
cryptographic function to a combination including the source-identity field, the status field, a
hash of the data unit's encoded payload, and a sequence number.

**Claim 2.** The system of claim 1, wherein the tagging module rejects computation of an
authentication tag when the source-identity field equals a reserved sentinel value.

**Claim 3.** The system of claim 1, wherein the authentication tag further incorporates a
preceding data unit's authentication tag, forming a chained sequence of tags.

**Claim 4.** The system of claim 1, wherein two data units having identical encoded payload
bytes but differing in the source-identity field, the status field, or both, produce distinct
authentication tags.

**Claim 5.** A method for detecting substitution of source-identity metadata carried outside an
encoded payload, comprising: computing, for a data unit, an authentication tag by applying a
keyed cryptographic function to a combination including a source-identity field, a status field,
a hash of the data unit's encoded payload, and a sequence number; and rejecting computation or
verification of the authentication tag when the source-identity field equals a reserved sentinel
value.

**Claim 6.** The method of claim 5, wherein the authentication tag is chained to a preceding data
unit's authentication tag, such that a substitution of the source-identity field or the status
field on an earlier data unit is detectable through a break in the chain.

### Abstract
A tagging scheme for a stream of data units each carrying source-identity and status metadata
outside of an encoded payload. Each data unit's authentication tag binds the identity field, the
status field, a hash of the payload, and a sequence number, optionally chained to a preceding
tag. A reserved sentinel identity value is rejected by both tag computation and verification.
Distinct identity/status pairs always yield distinct tags for otherwise identical inputs, closing
a substitution gap present in payload-only authentication schemes, as proved by two formal
properties in a mechanized proof assistant.

---

## PART B — DRAWINGS
See attached `49-aitb-ais-identity-transition-binding-drawings.pdf` (2 sheets).
FIG. 1: identity-binding tag block diagram. FIG. 2: substitution-detection comparison diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-49 · **Inventor:** James Michael Collins · **Entity:** Micro entity
