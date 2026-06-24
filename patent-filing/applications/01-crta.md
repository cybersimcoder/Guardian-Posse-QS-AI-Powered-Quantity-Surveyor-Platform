# Non-Provisional Utility Application Packet — #01 CRTA (Codeword Round-Trip Attestation)

> Source disclosure: `inventions/01-crta-codeword-roundtrip-attestation.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated

---

## PART A — SPECIFICATION

### Title of the Invention
KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING DECODER CODEBOOK IDENTITY TO CONSUMED CODEWORD BITS

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to data integrity and authentication for systems
that transmit data as compact codewords decoded against a shared codebook, such as
dictionary/codebook compaction of telemetry over constrained communication links.

**The problem.** In codebook-based compaction, a payload is transmitted as codeword bits and
reconstructed by looking those bits up in a codebook identified by a particular identifier and
version. An integrity check computed over the *decoded* payload can confirm that the decoded
bytes are internally consistent, yet still fail to detect a codebook-substitution or
codebook-drift condition: when a decoder applies a codebook of the wrong version, the same
codeword bits may decode to a different but structurally valid payload. Such a payload can
satisfy schema, range, and checksum validation while being silently incorrect, producing a
confident-but-wrong reconstruction at the receiving end. There is a need to detect, at the
decode boundary, that the codebook a decoder actually used matches the codebook the encoder
used to produce the codeword, in a manner resistant to forgery by a party lacking a shared
secret.

### Brief Summary of the Invention

An encoder associates each codeword block with a compact keyed authentication tag computed
over a canonical serialization of a tuple comprising a codebook identifier, a codebook
version, the codeword bits of the block, and a monotonic block sequence number. At a decode
window, a verifier holding a shared secret recomputes the keyed tag from the codeword bits it
consumed and the codebook identifier and version it used to decode, and accepts the decoded
payload only when the recomputed tag equals the received tag. Because the tag is keyed, a
party without the shared secret cannot forge a matching tag; consequently a substituted or
drifted codebook, or tampered codeword bits, are detected even when the resulting decode is
structurally valid, and the sequence number binds block ordering to resist replay. In an
optional embodiment, the tag input further includes the previous block's tag, forming a
chain that makes block replay detectable without the verifier retaining per-stream state.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of an encoder, communication link, and verifier embodying the
  round-trip attestation.
- FIG. 2 is a flowchart of the decode-window verification method.
- FIG. 3 illustrates the codebook-substitution failure mode: identical codeword bits decoded
  under two different codebooks yielding two different structurally valid payloads and a tag
  mismatch.
- FIG. 4 is a diagram of the optional chained-tag embodiment binding each block to the
  preceding block's tag.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** An encoder compacts a payload into a codeword block of bits by
reference to a codebook having a codebook identifier (`codebookId`) and a codebook version
(`codebookVersion`). The codeword block is transmitted over a communication link to a
verifier that decodes the block by reference to a codebook the verifier holds. Encoder and
verifier share a secret key provisioned out of band (for example, per communication link).

**Tag computation.** The encoder computes, for each codeword block, a keyed message
authentication tag:

```
tag = HMAC-SHA256( key, Canonical({
        codebookId,        // identifier of the codebook used to encode
        codebookVersion,   // version of that codebook
        bits,              // the codeword block of bits
        sequence           // a monotonic block sequence number
}) )
```

where:
- `Canonical(...)` is a canonical serialization with a stable, deterministic field ordering,
  so that the byte string subjected to the keyed function is reproducible bit-for-bit by both
  encoder and verifier from identical field values. In the implemented embodiment this is a
  canonical (stable key order) JSON serialization.
- `HMAC-SHA256` is a keyed hash message authentication code using SHA-256 as the underlying
  hash; any keyed message authentication code with equivalent unforgeability properties may be
  substituted.
- `key` is the shared secret.
- `sequence` is a per-stream monotonically increasing integer.

The encoder transmits, per block, the codeword bits and the associated `tag`.

**Verification at the decode window (FIG. 2).** The verifier:
1. receives a codeword block and its associated received tag;
2. decodes the block using a codebook the verifier holds, having identifier
   `codebookId_v` and version `codebookVersion_v`;
3. recomputes `tag_v = HMAC-SHA256( key, Canonical({ codebookId_v, codebookVersion_v,
   bits_consumed, sequence }) )` from the codebook identity it actually used, the codeword
   bits it actually consumed, and the block sequence number; and
4. accepts the decoded payload only if `tag_v == received tag`; otherwise rejects the block.

**Fault model detected.** The acceptance condition detects, under the shared-secret
assumption: (a) a codebook identifier/version mismatch between encoder and verifier
(substitution or drift), (b) tampering of the codeword bits, and (c) out-of-order or replayed
blocks via a sequence mismatch or non-monotonic sequence. Because the tag is keyed, the
mechanism detects *forgery of the codeword-to-codebook binding*, not merely random corruption
that a non-keyed checksum already detects.

**Worked example (FIG. 3, best mode).** A smart-meter gateway compacts advanced-metering
telemetry into codewords against a codebook `ami` of version `v7`. For each block the encoder
emits the codeword bits and `tag = HMAC-SHA256(key, Canonical({"ami","v7",bits,n}))`. A
downstream verifier loaded with a drifted codebook `ami` version `v6` decodes the same bits to
a valid-looking but incorrect reading; its recomputed tag uses `v6` and therefore differs from
the transmitted `v7` tag, so the block is rejected before the incorrect reading is relied upon.
The best mode uses HMAC-SHA256 over a canonical JSON serialization of the four fields, with
per-link keys provisioned out of band and a per-stream monotonic sequence number.

**Optional chained-tag embodiment (FIG. 4).** The tag input is extended to include the
previous block's tag:

```
tag_N = HMAC-SHA256( key, Canonical({ codebookId, codebookVersion, bits_N, sequence_N,
                                      prevTag: tag_{N-1} }) )
```

so that each block is bound to its predecessor, making deletion, insertion, or replay of
blocks detectable by re-deriving the chain, without the verifier retaining per-stream state
beyond the previous tag.

**Combination embodiment.** The acceptance of the round-trip attestation may be combined with
one or more independent checks (for example, schema validity, value-range bounds, corruption
checksum, drift, and consistency rules) into a single trust score for the decoded payload, the
round-trip attestation constituting the check that authenticates the encoder-side codebook
identity under the shared secret.

**Scope and limitations (honest disclosure).** The mechanism requires encoder cooperation
(the encoder must emit the tag) and a shared secret; it authenticates a binding under a shared
secret and is not a public-key digital signature. HMAC, message sequence numbers for replay
protection, and codebook/dictionary compaction are individually known; the invention resides
in the specific combination of binding the codebook identity and version together with the
specific consumed codeword bits into one keyed tag evaluated at the decode window to detect
codebook-substitution faults that yield structurally valid payloads. In a prototype the
codeword bits may be synthetic stand-ins and a demonstration key may be co-located with the
encoder and verifier; a production deployment provisions per-link keys out of band and
integrates the encoder's actual codeword emission.

### Claims

What is claimed is:

1. A method for verifying a codebook-decoded payload, the method comprising:
   receiving, at a verifier holding a shared secret, a codeword block and an associated keyed
   tag, the keyed tag having been computed by an encoder as a keyed message authentication code
   over a canonical serialization of a codebook identifier, a codebook version, the codeword
   block, and a block sequence number;
   decoding the codeword block at the verifier using a codebook having a verifier codebook
   identifier and a verifier codebook version;
   recomputing, at the verifier, a keyed message authentication code over a canonical
   serialization of the verifier codebook identifier, the verifier codebook version, the
   codeword block consumed, and the block sequence number; and
   accepting the decoded payload only when the recomputed keyed message authentication code
   equals the received keyed tag, and otherwise rejecting the codeword block.

2. The method of claim 1, wherein the keyed message authentication code is HMAC-SHA256.

3. The method of claim 1, wherein the canonical serialization is a serialization having a
   deterministic field ordering that is reproduced identically by the encoder and the verifier.

4. The method of claim 1, wherein the block sequence number is monotonic per stream, and
   wherein a sequence-number mismatch or a non-monotonic sequence number causes rejection of
   the codeword block.

5. The method of claim 1, wherein the keyed tag is further computed over a tag of a preceding
   codeword block, such that deletion, insertion, or replay of a codeword block is detectable
   by re-deriving a chain of tags without the verifier retaining per-stream state beyond the
   preceding tag.

6. The method of claim 1, wherein accepting the decoded payload comprises combining the result
   of the verifying with one or more independent checks selected from a schema check, a
   value-range check, a corruption checksum, a drift check, and a consistency check, into a
   single trust score for the decoded payload.

7. The method of claim 1, wherein the shared secret is provisioned out of band on a per-link
   basis.

8. The method of claim 1, wherein the decoded payload satisfies schema and value-range
   validation under the verifier codebook version while differing from a payload that would be
   produced under the codebook version used by the encoder, and wherein the rejecting prevents
   reliance on the decoded payload.

9. A system for verifying a codebook-decoded payload, comprising one or more processors and
   memory storing instructions that, when executed, cause the system to perform the method of
   claim 1.

10. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

### Abstract of the Disclosure

An encoder associates each codeword block of a codebook-compacted transmission with a keyed
authentication tag computed over a canonical serialization of a codebook identifier, a
codebook version, the codeword bits, and a block sequence number. At a decode window, a
verifier holding a shared secret recomputes the tag from the codebook identity it used and the
codeword bits it consumed, and accepts the decoded payload only if the recomputed tag matches
the received tag. Because the tag is keyed, a substituted or drifted codebook, or tampered
codeword bits, are detected even when the decode is structurally valid, and the sequence
number resists replay. An optional embodiment chains each tag to the preceding tag to detect
block deletion, insertion, or replay without per-stream verifier state.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~4 sheets)

- **FIG. 1** Block diagram: encoder (codebook → codeword + tag) → communication link →
  verifier (recompute tag → compare → accept/reject). Label `key` provisioned out of band.
- **FIG. 2** Flowchart of the decode-window check: receive block+tag → decode with held
  codebook → recompute tag → compare → accept/reject.
- **FIG. 3** The codebook-substitution fault: same bits, codebook v7 vs v6, two payloads, one
  tag mismatch.
- **FIG. 4** Chained-tag embodiment: `tag_N` includes `tag_{N-1}`.

Total drawing sheets: 4. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING DECODER CODEBOOK IDENTITY TO CONSUMED CODEWORD BITS
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-01
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 4 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW risk.** The claims recite concrete cryptographic operations (a keyed
message authentication code over a specific tuple, recomputation at a decode window, an
accept/reject decision) producing a concrete technical effect (detecting a structurally-valid
but wrong codebook decode and preventing reliance on it). This is a practical application
improving data-integrity technology, not an abstract idea; the inventive concept is the
specific binding evaluated at the decode boundary. Argue Step 2A prong 2 (practical
application) and 2B (inventive concept) on the concrete operations and effect.

**Controlling legal authorities (quoted).** The following statutory text and case holdings are
reproduced verbatim from `filing-kit/legal-authorities.md` (re-verify each quote and pin-cite
against the official source before filing).

*35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this
title." The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena,
and abstract ideas are not patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been
obvious before the effective filing date of the claimed invention to a person having ordinary
skill in the art to which the claimed invention pertains. Patentability shall not be negated by
the manner in which the invention was made."

*35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant here because the
Detailed Description sets out an enabling implementation and the best mode — HMAC-SHA256 over a
canonical JSON serialization of the four-field tuple, per-link keys provisioned out of band, a
per-stream monotonic sequence number): "The specification shall contain a written description
of the invention, and of the manner and process of making and using it, in such full, clear,
concise, and exact terms as to enable any person skilled in the art to which it pertains, or
with which it is most nearly connected, to make and use the same, and shall set forth the best
mode contemplated by the inventor or joint inventor of carrying out the invention."

*Alice step one (Enfish, 822 F.3d at 1335-36).* The first step "asks whether the focus of the
claims is on the specific asserted improvement in computer capabilities … or, instead, on a
process that qualifies as an 'abstract idea' for which computers are invoked merely as a tool."
The claims here are directed to the *specific asserted improvement* of detecting, at the decode
window, a structurally-valid-but-wrong codebook decode — recomputing a keyed message
authentication code from the codebook identity the verifier actually used and the codeword bits
it actually consumed, then accepting the decoded payload only on a tag match — not to the bare
idea of authentication. Under Enfish that focus is non-abstract at step one.

*Alice/Mayo step two (Alice, 573 U.S. at 217-18, quoting Mayo).* Even if treated as directed to
an abstract idea, step two is "a search for an 'inventive concept'—i.e., an element or
combination of elements that is 'sufficient to ensure that the patent in practice amounts to
significantly more than a patent upon the [ineligible concept] itself.'" Mayo, 566 U.S. at 72:
"to transform an unpatentable law of nature into a patent-eligible application of such a law,
one must do more than simply state the law of nature while adding the words 'apply it.'" Here
the inventive concept is the *specific applied combination* — binding the codebook identifier
and version together with the specific consumed codeword bits and a block sequence number into
one keyed tag evaluated at the decode boundary — which is "significantly more" than the bare
keyed-MAC primitive (which is expressly disclaimed as individually known). The claimed matter
is the applied combination, never HMAC or SHA-256 standing alone.

*DDR Holdings, 773 F.3d at 1257.* The claimed solution is "necessarily rooted in computer
technology in order to overcome a problem specifically arising in the realm of computer
networks": the confident-but-wrong reconstruction caused by codebook substitution/drift over a
codeword-compacted link is a fault that exists only in the decode pipeline of a networked
codebook-compaction system, and the round-trip recomputation at the verifier is the rooted-in-
technology remedy for it.

*Graham factual inquiries (Graham, 383 U.S. at 17-18).* "Under § 103, the scope and content of
the prior art are to be determined; differences between the prior art and the claims at issue
are to be ascertained; and the level of ordinary skill in the pertinent art resolved. Against
this background, the obviousness or nonobviousness of the subject matter is determined. Such
secondary considerations as commercial success, long felt but unsolved needs, failure of
others, etc., might be utilized to give light to the circumstances surrounding the origin of
the subject matter sought to be patented." The four Graham factors are applied to this
invention in the **§103 Graham analysis** immediately below (and are not repeated here).

*KSR (KSR, 550 U.S. at 416).* "The combination of familiar elements according to known methods
is likely to be obvious when it does no more than yield predictable results." The combination
here does *more* than yield predictable results: re-deriving the keyed tag *from the verifier's
own decode* (rather than over the data as transmitted) surfaces a substituted/drifted-codebook
fault that payload-level signatures, AEAD-of-the-payload, and non-keyed checksums leave
undetected — a non-predictable technical effect, not the expected output of bolting a MAC onto
a payload. Per KSR, 550 U.S. at 421, "[a] person of ordinary skill is also a person of ordinary
creativity, not an automaton," but ordinary creativity does not supply a reason to bind codebook
identity to consumed codeword bits at the decode window absent recognition of this specific
failure mode.

**§103 Graham analysis.**
1. *Scope/content of prior art:* HMAC (RFC 2104); authenticated encryption / AEAD
   associated-data binding; message sequence numbers for replay protection; codebook /
   dictionary compression generally.
2. *Differences:* the prior art authenticates a payload or binds associated data generally;
   none binds the *codebook identifier and version together with the specific consumed codeword
   bits* into one keyed tag evaluated *at the decode window* for the explicit purpose of
   catching a substituted/drifted codebook that decodes to a structurally valid payload.
3. *Level of ordinary skill:* a practitioner in secure communications/coding with working
   knowledge of MACs and codebook compaction.
4. *Secondary considerations:* none established to date; a long-felt-need argument is available
   on the technical gap — payload-level signatures and checksums do not detect a
   structurally-valid wrong-codebook decode — but assert it as the unaddressed failure mode,
   not as market success.

**Why non-obvious (KSR-proof).** The closest art (AEAD associated-data binding) authenticates
data *as transmitted*; it does not address the round-trip identity question of *which codebook
the decoder actually applied*. Binding codebook id+version+bits as keyed associated data and
re-deriving it *from the verifier's own decode* is a non-predictable use that solves a fault
the separate elements leave open. The attorney/examiner inquiry to anticipate: whether binding
codebook id+version+bits as keyed associated data at decode time is obvious over AEAD
associated-data practice — distinguish on the decode-window round-trip and the specific
structurally-valid-wrong-codebook fault.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Krawczyk, H., Bellare, M., & Canetti, R., "HMAC: Keyed-Hashing for Message Authentication,"
  RFC 2104, IETF, February 1997 (NPL — attach copy).
- National Institute of Standards and Technology, "The Keyed-Hash Message Authentication Code
  (HMAC)," FIPS PUB 198-1, July 2008 (NPL — attach copy).
- National Institute of Standards and Technology, "Secure Hash Standard (SHS)," FIPS PUB 180-4,
  August 2015 (NPL — attach copy).
- Literature/patents on authenticated encryption with associated data (AEAD) (search & add).
- Literature on dictionary/codebook compression and replay protection via sequence numbers
  (search & add).
- **Applicant's own public disclosure (NPL — attach capture + date):** the AtomBeam VeriGate
  public page at https://kojie.works/atombeam-grid/verigate (canonical site
  https://kojie.works/atombeam-grid/) and this monorepo describing the CRTA keyed-HMAC tag,
  chain binding, and round-trip attestation protocol, first publicly deployed 2026-06-20 (see
  the invention's public disclosure log). Capture a dated PDF/screenshot on filing day; the
  35 U.S.C. § 102(b)(1)(A) grace period applies but the disclosure must still be listed in the
  IDS.
