# Non-Provisional Utility Application Packet — #53 Gating Key Material Against an Existing but Unread Minimum-Entropy Estimate Before Use as HMAC Material

> Source disclosure: `inventions/53-pegka-puf-entropy-gated-key-admission.md`. Honesty rules
> per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `53-pegka-puf-entropy-gated-key-admission-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR ADMITTING PHYSICALLY-UNCLONABLE-FUNCTION-DERIVED KEY
MATERIAL FOR USE BASED ON A PREVIOUSLY-COMPUTED MINIMUM-ENTROPY ESTIMATE AND A CONFIGURABLE FLOOR

### Cross-Reference to Related Applications
Not applicable. *(This application relates to a co-pending application directed to the base
physically-unclonable-function key derivation process that computes the minimum-entropy estimate
this construction gates on.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to admission control for cryptographic key material
derived from a physically unclonable function, where the derivation process computes, but no
downstream consumer inspects, a minimum-entropy estimate for the derived key.

**Problem.** When a key derivation process produces, alongside key material, a numeric estimate of
that key's minimum entropy, and every process that subsequently consumes the key material for a
cryptographic operation does so without inspecting the estimate, a derived key whose estimated
entropy falls below a security-relevant threshold is used identically to a key with ample entropy,
because the computed estimate performs no gating function at any consumption site.

### Brief Summary of the Invention
Key material is admitted for use in a cryptographic operation only if its previously-computed
minimum-entropy estimate meets or exceeds a caller-specified floor; otherwise it is rejected. The
admission decision may be re-evaluated against a different floor without re-executing the key
derivation process, using the same previously-computed estimate. An admission decision may be
incorporated into an existing keyed-material record without altering that record's structure when
no admission decision is supplied. Two properties are established: the admission decision always
exactly matches the comparison it purports to perform, and raising the floor can only convert a
previously-admitted key into a rejected one, never the reverse.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram showing a previously-computed minimum-entropy estimate and a
caller-supplied floor feeding an admission module producing an admit-or-reject determination.

**FIG. 2** is a sequence diagram showing re-evaluation of a single previously-computed estimate
against two different floors without re-invoking the underlying key derivation process, and the
resulting monotonic relationship between the two admission outcomes.

### Detailed Description of the Invention

**Admission gate.** For key material having a previously-computed minimum-entropy estimate `e` and
a caller-supplied floor `f`:

    admitted(e, f) = true   if e >= f
    admitted(e, f) = false  otherwise

**PEGKA.1 (proved, admission soundness).** The admission decision produced for any estimate and
floor always exactly agrees with the numeric comparison it is defined to perform; there is no
divergence between the returned boolean and the underlying inequality. Formalized in
`formal/LeapB/PufEntropyGatedKeyAdmission_Properties.thy` (Isabelle/HOL, no sorrys).

**Floor re-evaluation.** A previously-computed estimate `e` may be re-evaluated against a second
floor `f2` without recomputing `e`, by applying the same admission gate to the stored estimate and
the new floor.

**PEGKA.2 (proved, floor anti-tone monotonicity).** For any two floors `f1 <= f2`, if key material
is admitted at floor `f2`, it is also admitted at floor `f1`; equivalently, if key material is
rejected at floor `f1`, it is also rejected at every floor `f2 >= f1`. Consequently, for any
non-decreasing sequence of floors, admission at the strictest floor implies admission at every
laxer floor in the sequence.

**Non-invasive record extension.** An admission decision and the floor applied may be added as
additional fields to an existing keyed-material record; when no admission decision is supplied,
the resulting record is identical to the unextended record.

**Best mode.** A default floor value, corresponding to a conventional symmetric-key security
target, is provided so that callers may omit selecting a floor value independently.

**Embodiments.** (a) Tightening a deployed floor over time and re-evaluating already-derived keys
via floor re-evaluation without re-deriving them. (b) Recording, for a rejected key, both its
estimate and the floor it failed, for audit purposes. (c) Applying distinct floors to the same
underlying derived-key population for different downstream consumers with differing security
requirements.

### Claims

**Claim 1.** A computer-implemented method for admitting key material derived from a physically
unclonable function for use in a cryptographic operation, comprising: obtaining a
previously-computed minimum-entropy estimate associated with the key material; comparing the
minimum-entropy estimate against a caller-specified floor value; and admitting the key material for
use when the minimum-entropy estimate meets or exceeds the floor value, and rejecting the key
material otherwise.

**Claim 2.** The method of claim 1, further comprising: re-evaluating the admission of the key
material against a second floor value different from the caller-specified floor value, using the
same previously-computed minimum-entropy estimate without recomputing it.

**Claim 3.** The method of claim 2, wherein, for a second floor value less than or equal to the
caller-specified floor value, key material admitted at the caller-specified floor value is also
admitted at the second floor value.

**Claim 4.** The method of claim 1, further comprising: incorporating the admission determination
and the floor value into a keyed-material record, wherein the keyed-material record is unchanged
from a corresponding record lacking an admission determination when no admission determination is
supplied.

**Claim 5.** The method of claim 1, wherein the floor value defaults to a predetermined value
corresponding to a conventional symmetric-key security target when not otherwise specified.

**Claim 6.** A system comprising one or more processors and memory storing instructions that, when
executed, cause the system to perform the method of claim 1.

**Claim 7.** The method of claim 1, further comprising: recording, responsive to a rejection, an
audit record identifying the minimum-entropy estimate and the floor value that caused the
rejection.

### Abstract
Key material derived from a physically unclonable function carries a previously-computed
minimum-entropy estimate. Before the key material is used in a cryptographic operation, the
estimate is compared against a caller-specified floor value; the key material is admitted only when
the estimate meets or exceeds the floor. The admission decision may be re-evaluated against a
different floor without re-deriving the key, and raising the floor can only convert a previously
admitted key into a rejected one, never the reverse — closing a gap in which a computed entropy
estimate exists but performs no gating function at any point where the key material is actually
used.

---

## PART B — DRAWINGS
See attached `53-pegka-puf-entropy-gated-key-admission-drawings.pdf` (2 sheets).
FIG. 1: admission gate block diagram. FIG. 2: floor re-evaluation sequence diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-53 · **Inventor:** James Michael Collins · **Entity:** Micro entity
