# Non-Provisional Utility Application Packet — #51 Binding a Continuous Interpolation Coordinate's Discrete Rung Into an Existing Digital Norm-Binding Chain

> Source disclosure: `inventions/51-adnb-analog-digital-norm-bridge.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `51-adnb-analog-digital-norm-bridge-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR BINDING A DISCRETE RUNG DERIVED FROM A CONTINUOUS INTERPOLATION COORDINATE INTO A DIGITAL NORM-BINDING AUTHENTICATION CHAIN

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the base
digital norm-binding chain builder and the analog interpolation codec this construction
composes.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to cryptographic authentication chains for storage
media codecs that support both a discrete (digital) encoding path and a continuous (analog)
interpolation path over the same underlying storage cells.

**Problem.** When a discrete encoding path's authentication material is bound into a
cryptographic chain based on a norm of the discrete data (such as a Hamming weight), while a
separate continuous interpolation path produces a quantized coordinate that is never bound into
any chain, a verifier checking only the discrete chain has no cryptographic means of detecting
whether a reported continuous coordinate is the value that was actually used to produce a given
interpolated reconstruction. The continuous coordinate — despite determining the reconstructed
output — is left entirely outside any tamper-evidence mechanism.

### Brief Summary of the Invention
A discrete rung is derived deterministically from a continuous quantized interpolation
coordinate and a fixed resolution parameter, using a rounding operation whose result is provably
bounded within the valid rung range without requiring a defensive range clamp. This discrete rung,
together with the resolution parameter and an index identifying which interpolation bracket
produced it, is optionally incorporated as additional material into an existing norm-binding
authentication material builder. When no continuous companion value is supplied for a given
discrete block, the material produced is byte-identical to the material the unmodified builder
would have produced — the extension is purely additive. A companion bound establishes that the
rounding operation never deviates from the true continuous coordinate by more than half of one
resolution step, allowing a verifier holding an independently measured coordinate to bound the
plausibility of an asserted quantized value before it is admitted into any chain.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram showing a continuous interpolation coordinate and a resolution
parameter feeding a rung-derivation module, whose output feeds an authentication material
builder alongside an existing discrete norm value, the material builder's output being
conditionally identical to its own output absent the rung.

**FIG. 2** is a flow diagram showing a verifier comparing an independently measured coordinate
against an asserted quantized coordinate using a fixed step-bound derived from the resolution
parameter, to accept or flag the asserted value prior to chain admission.

### Detailed Description of the Invention

**Rung derivation.** For a continuous coordinate `alpha` normalized to the interval [0, 1] and a
resolution parameter `L` (a positive integer number of discrete rungs):

    levelIndex = round(alpha * (L - 1))

**ADNB.1 (proved, level boundedness).** For any `alpha` in [0, 1] and `L` ≥ 1, `levelIndex`
already lies within `[0, L - 1]` without requiring a subsequent range clamp — a property of the
rounding operation applied to a coordinate confined to that interval. Formalized in
`formal/LeapB/AnalogDigitalNormBridge_Properties.thy` (Isabelle/HOL, no sorrys).

**ADNB.2 (proved, quantization step bound).** For `L` ≥ 2, letting `quantizedAlpha = levelIndex /
(L - 1)`, the deviation `|alpha - quantizedAlpha|` never exceeds `1 / (2 · (L - 1))` — one half of
one resolution step. A verifier holding an independently obtained value for `alpha` can therefore
bound how far a reported `quantizedAlpha` is permitted to lie from that value.

**Material extension.** An existing authentication material builder that accepts a codeword
descriptor, a norm binding, and a previous chain tag to produce a canonical material string is
extended to accept an optional continuous-companion value. When the optional value is omitted,
the builder's output is unchanged from its original definition. When supplied, the builder appends
the derived rung, the resolution parameter, and a bracket-identifying index as additional fields
to the material prior to serialization, such that the material — and therefore any tag computed
over it — differs whenever the derived rung differs, while remaining identical whenever the
underlying discrete fields are identical and no continuous companion is supplied.

**Best mode.** The resolution parameter and bracket index are read directly from the interpolation
codec's own output structure; no additional enrollment or calibration step is required beyond
what the interpolation codec already performs.

**Embodiments.** (a) Chains that mix blocks with and without a continuous companion value,
where only companioned blocks receive the additional binding. (b) A verifier-side plausibility
check performed prior to chain admission, using an independently measured coordinate and the
proved step bound to flag an implausible asserted value. (c) Extension to resolution parameters
other than the one reduced to practice, using the same derivation and bound formulas
parameterized by the resolution value.

### Claims

**Claim 1.** A computer-implemented method for authenticating a data block having both a discrete
representation and a continuous interpolation coordinate, comprising: deriving a discrete rung
value by applying a rounding operation to the product of the continuous interpolation coordinate
and a quantity one less than a resolution parameter; and incorporating the discrete rung value,
the resolution parameter, and a bracket-identifying index as additional material into an
authentication material string that, absent the continuous interpolation coordinate, would
consist of a discrete norm value and chain-linkage data for the discrete representation.

**Claim 2.** The method of claim 1, wherein the authentication material string, when the
continuous interpolation coordinate is not supplied, is identical to the authentication material
string that would be produced by omitting the discrete rung value, the resolution parameter, and
the bracket-identifying index entirely.

**Claim 3.** The method of claim 1, wherein the derived discrete rung value is bounded within a
range from zero to one less than the resolution parameter for any continuous interpolation
coordinate confined to a normalized interval, without applying a subsequent range-clamping
operation to enforce the bound.

**Claim 4.** The method of claim 1, further comprising: computing a quantized coordinate from the
discrete rung value and the resolution parameter; and determining that a deviation between the
continuous interpolation coordinate and the quantized coordinate does not exceed one half of a
step size determined by the resolution parameter.

**Claim 5.** A system comprising one or more processors and memory storing instructions that,
when executed, cause the system to perform the method of claim 1.

**Claim 6.** The method of claim 1, wherein the authentication material string is used to compute
a keyed authentication tag that differs whenever the discrete rung value differs from a previously
computed discrete rung value for a data block otherwise identical in its discrete representation.

### Abstract
A discrete rung is derived from a continuous, quantized interpolation coordinate and a resolution
parameter, provably bounded within the valid rung range. The derived rung, together with the
resolution parameter and a bracket-identifying index, is optionally added as additional material
to an existing discrete norm-binding authentication chain builder; omitting the continuous
companion value leaves the builder's output unchanged. A quantization step bound allows a
verifier holding an independently measured coordinate to assess the plausibility of an asserted
quantized coordinate prior to chain admission.

---

## PART B — DRAWINGS
See attached `51-adnb-analog-digital-norm-bridge-drawings.pdf` (2 sheets).
FIG. 1: rung-derivation and material-extension block diagram. FIG. 2: verifier plausibility-check
flow.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-51 · **Inventor:** James Michael Collins · **Entity:** Micro entity
