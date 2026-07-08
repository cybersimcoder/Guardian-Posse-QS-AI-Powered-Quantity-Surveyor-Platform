# Non-Provisional Utility Application Packet — #48 Domain-Separated Sub-Keys Binding a Storage Access's Read/Write Port Into Its Authentication Tag

> Source disclosure: `inventions/48-pkpi-puf-keyed-port-isolation.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `48-pkpi-puf-keyed-port-isolation-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DOMAIN-SEPARATED SUB-KEY DERIVATION BINDING A STORAGE ACCESS PORT INTO ITS AUTHENTICATION TAG

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the base
device-derived key manager and the port classifier this construction composes.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to cryptographic authentication of accesses to a
storage medium having two logically distinct access ports (a read port and a write port), keyed
from a single device-derived root key.

**Problem.** When a single root key derived from device-specific physical characteristics is used
to authenticate every access to a storage medium regardless of which of two logical ports the
access uses, an authentication tag genuinely produced for one port carries no cryptographic
information distinguishing it from a tag for the other port. An adversary who obtains a validly
authenticated tag for one port can present that same tag as purported evidence of an access to
the other port, and a verifier checking only tag validity under the single shared key cannot
detect the substitution.

### Brief Summary of the Invention
Two independent sub-keys are derived from a single root key using a keyed pseudorandom function
applied to two distinct, fixed domain-separation labels, one per logical access port. Each access
is authenticated using the sub-key corresponding to that access's expected port rather than the
shared root key. A verifier checking whether a given access belongs to a claimed port recomputes
the authentication tag using that port's own sub-key; a tag produced under the other port's
sub-key fails this check. Two formal properties are proved: the two sub-keys are always distinct,
and a genuine tag from one port never verifies against a claim for the other port.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: a root key and two fixed domain-separation labels feeding a
sub-key derivation module producing two sub-keys, each consumed by a per-port tagging module.

**FIG. 2** is a verification flow diagram showing a claimed-port input selecting which derived
sub-key a verifier uses to recompute an access's expected tag, and the resulting match/no-match
outcome.

### Detailed Description of the Invention

**Sub-key derivation.**

    keyA = HMAC(rootKey, "PORT-A")
    keyB = HMAC(rootKey, "PORT-B")

**Access tagging.** For an access with fields (patternIndex, mode, sequence), the port is
determined by the access's mode (e.g. decode maps to Port A, encode maps to Port B), and the tag
is computed as:

    tag = HMAC(portKey, canon({patternIndex, mode, sequence}))

where `portKey` is `keyA` or `keyB` according to the determined port.

**Verification.** A verifier supplies a claimed port and recomputes the tag using that port's
derived sub-key; the access is accepted for that claimed port only if the recomputed tag matches
the presented tag.

**PKPI.1 (proved, key separation).** `keyA` and `keyB`, derived from the same root key under the
two distinct fixed labels, are always distinct. Formalized in
`formal/LeapB/PufKeyedPortIsolation_Properties.thy` (Isabelle/HOL, no sorrys).

**PKPI.2 (proved, cross-port replay rejection).** A tag genuinely produced under `keyB` fails
verification when checked against a claimed Port A designation, for any content and sequence
values, and symmetrically for a genuine `keyA` tag checked against a Port B claim.

**Best mode.** The root key is a device-derived key obtained from a physically unclonable
function reader (or an enrolled surrogate value during development); the root key itself is never
used directly to tag or verify any access — only the two derived sub-keys are.

**Embodiments.** (a) Extension of the two-label scheme to more than two logical ports via
additional fixed labels. (b) Verifier-side sub-key recomputation without possession of the root
key, given only the claimed port and the root-key-derivation capability. (c) Composition with an
independent per-access port classifier that separately flags a mode mismatch by index, the
sub-key check operating as an additional, cryptographic layer over that classifier's own
determination.

### Claims

**Claim 1.** A computer-implemented system for authenticating accesses to a storage medium having
at least two logical access ports, comprising: a key-derivation module configured to derive, from
a single root key, a first sub-key using a keyed pseudorandom function applied to a first fixed
label associated with a first logical access port, and a second sub-key using the keyed
pseudorandom function applied to a second, distinct fixed label associated with a second logical
access port; and a tagging module configured to compute an authentication tag for an access to
the storage medium using the sub-key corresponding to the logical access port expected for that
access.

**Claim 2.** The system of claim 1, further comprising a verification module configured to
recompute an authentication tag for a claimed logical access port using the sub-key corresponding
to the claimed port, and to reject the access when the recomputed tag does not match a presented
tag.

**Claim 3.** The system of claim 2, wherein an authentication tag genuinely computed using the
second sub-key is rejected by the verification module when presented with a claim designating the
first logical access port.

**Claim 4.** The system of claim 1, wherein the root key is derived from a physically unclonable
function reading of the storage medium's fabrication variance, and the root key itself is not
used to compute or verify any authentication tag.

**Claim 5.** A method for authenticating a storage access against one of at least two logical
access ports, comprising: deriving a first sub-key and a second sub-key from a single root key
using a keyed pseudorandom function applied to two distinct fixed labels; computing an
authentication tag for an access using the sub-key corresponding to the access's expected logical
port; and verifying a claimed logical port for the access by recomputing the authentication tag
using the sub-key corresponding to the claimed port and comparing the result to the presented tag.

**Claim 6.** The method of claim 5, wherein an authentication tag genuinely computed for the
second logical port fails verification when a claim designates the first logical port.

### Abstract
A key-derivation and tagging scheme for storage media having two logical access ports. Two
sub-keys are derived from a single device-derived root key using a keyed pseudorandom function
applied to two distinct, fixed domain-separation labels, one per port. Each access is
authenticated under the sub-key for its expected port; a verifier recomputes the tag under a
claimed port's sub-key to confirm the access. Two formal properties — sub-key separation and
cross-port replay rejection — are proved in a mechanized proof assistant, preventing a genuine
tag from one port from being presented as evidence of an access to the other port.

---

## PART B — DRAWINGS
See attached `48-pkpi-puf-keyed-port-isolation-drawings.pdf` (2 sheets).
FIG. 1: sub-key derivation block diagram. FIG. 2: claimed-port verification flow.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-48 · **Inventor:** James Michael Collins · **Entity:** Micro entity
