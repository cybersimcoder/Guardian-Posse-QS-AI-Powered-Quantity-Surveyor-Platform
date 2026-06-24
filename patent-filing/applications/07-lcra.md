# Non-Provisional Utility Application Packet — #07 LCRA (Legal Citation Round-Trip Attestation)

> Source disclosure: `inventions/07-legal-citation-attestation.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.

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
CORPUS-BOUND KEYED CITATION ROUND-TRIP ATTESTATION CHAIN BINDING EACH GROUNDED CITATION TO A RETRIEVAL-TIME CORPUS PASSAGE HASH AND TO A RUN QUERY HASH WITHIN AN ORDERED KEYED TAG CHAIN

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to data integrity and authentication for
machine-generated documents that cite source authorities, and more particularly to
verifying, after the fact, that each cited authority in an automatically generated answer
was grounded against a specific document of a retrieval corpus at the time the answer was
produced, and that the recorded grounding has not since changed.

**The problem.** Automated legal-analysis systems generate answers that reference legal
authorities. One approach reduces unsupported references by "grounding" each generated
authority against a retrieval corpus: an authority that matches a corpus passage is labeled
as grounded, and the label is recorded in a stored receipt. A grounding label recorded in a
receipt, however, does not by itself remain bound to what the corpus actually contained at
the moment of generation. Three failure modes can therefore leave a stored receipt that
looks valid while no longer corresponding to reality. First, in *corpus drift*, the cited
document is later updated, superseded, or removed from the corpus, so the recorded grounding
no longer reflects the corpus body that was actually retrieved. Second, in *citation
reordering*, the citations are shuffled after generation — for example by a downstream
display layer or an intermediary — and the stored receipt carries no proof of the order in
which the authorities were generated. Third, in *citation forgery*, a receipt asserts that an
authority was grounded when that authority was not in fact present in the corpus at the
relevant time, because the receipt was fabricated or tampered. There is a need to detect,
at audit time, each of these conditions in a manner that a party lacking a shared secret
cannot forge, and to bind each individual citation — rather than only the whole document —
to the specific corpus content it was grounded against and to the specific run that produced
it.

### Brief Summary of the Invention

For each grounded citation in a generated answer, an encoding system computes a compact
keyed authentication tag over a canonical serialization of a tuple comprising a run query
hash, a corpus document identifier, a content hash of the corpus passage body as it existed
at retrieval time, a normalized authority identifier, and a zero-indexed position of the
citation in the answer; in a chain variant the tuple further includes the tag of the
preceding grounded citation, so the per-citation tags form an ordered chain. The set of
per-citation tags is stored as an attestation record alongside the answer. At audit time, a
verifier holding the shared secret retrieves each cited corpus document by its identifier,
recomputes the content hash from the current passage body, recomputes the keyed tag from the
stored fields and the recomputed content hash, and reports a discrepancy whenever a
recomputed tag does not equal the stored tag. Because the tag is keyed, corpus drift (a
changed content hash), citation reordering (a broken chain link), and citation forgery (an
authority with no matching corpus content) are each independently detectable, and a party
without the shared secret cannot forge a matching tag. The binding is tamper-evident under
the keyed-function security assumption rather than tamper-proof, and is a structural binding
to the passage bytes rather than a semantic binding to the passage meaning.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of an encoding system, a stored attestation record, and an audit
  verifier embodying the corpus-bound citation round-trip attestation.
- FIG. 2 is a flowchart of the per-citation tag computation, including the optional chain
  binding to the preceding citation's tag.
- FIG. 3 is a flowchart of the audit-time verification method that retrieves each cited
  document, recomputes the content hash and tag, and reports drift, reordering, or forgery.
- FIG. 4 illustrates the corpus-drift failure mode: a corpus passage that is updated after
  the run, producing a changed content hash and therefore a tag mismatch at audit.
- FIG. 5 is a diagram of the chained-tag embodiment, in which each citation tag is bound to
  the tag of the preceding grounded citation to make reordering detectable.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary
skill to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** An encoding system produces an answer that references one or
more legal authorities. For each referenced authority that is determined to be grounded — by
matching the authority against a passage of a retrieval corpus — the encoding system computes
a keyed attestation tag and stores the tag, together with the fields over which it was
computed, as an attestation record (an `LcraAttestation` set) alongside the answer or its
verification receipt. An audit verifier, holding the same shared secret used by the encoding
system, later re-derives the tags from the corpus as it then exists and compares them with
the stored tags. The encoding system and the audit verifier share a secret key provisioned
out of band on a per-deployment basis; the demonstration embodiment co-locates a 32-byte
hexadecimal key with both roles, while a production deployment provisions per-deployment keys
out of band.

**Definitions of fields and constants.** The following symbols are used:
- `key` — the shared secret, in the implemented embodiment a 32-byte value expressed in
  hexadecimal (the demonstration key is `lcra-demo-v1`, a co-located non-production secret).
- `question` — the natural-language legal question of the run.
- `jurisdiction` — the jurisdiction parameter of the run.
- `effectiveConfig` — the effective configuration of the run (for example model, corpus, and
  threshold parameters), optionally including a matter identifier so that the resulting tag
  is per-matter.
- `queryHash` — a digest computed as `SHA-256(question || jurisdiction || effectiveConfig)`,
  where `||` denotes concatenation under a fixed encoding; `queryHash` binds each tag to the
  specific run so that a receipt cannot be re-attributed to a different run.
- `docId` — the corpus document identifier of the cited document (in the implemented
  embodiment a numeric string drawn from the legal-corpus database).
- `passageBody` — the body text of the corpus passage that grounded the citation, as it
  existed at retrieval time.
- `contentHash` — a digest computed as `SHA-256(passageBody)` at retrieval time; if the
  corpus document is later updated, `contentHash` recomputed at audit differs and the tag
  fails.
- `citationText` — the normalized authority identifier (for example `"42 U.S.C. § 1983"`).
- `position` — the zero-indexed position of the citation within the verified answer.
- `prevTag` — in the chain variant, the tag of the immediately preceding grounded citation;
  omitted for the first citation.
- `canonical(·)` — a canonical serialization producing a byte string with a deterministic,
  recursively key-sorted field ordering, so that the encoding system and the audit verifier
  derive the identical byte string from identical field values. In the implemented embodiment
  this is a JSON serialization in which object keys are sorted recursively.
- `HMAC-SHA256(key, m)` — a keyed message authentication code over message `m` under `key`;
  any keyed message authentication code with equivalent unforgeability properties may be
  substituted.

**Tag computation (FIG. 2).** For each grounded citation, the encoding system computes:

```
lcraTag = HMAC-SHA256( key, canonical({
        queryHash:    SHA-256(question || jurisdiction || effectiveConfig),
        docId:        corpus document identifier,
        contentHash:  SHA-256(passageBody at retrieval time),
        citationText: normalized authority identifier,
        position:     0-indexed citation position in the answer
        // prevTag:   tag of the preceding grounded citation (chain variant)
}) )
```

In the base variant the canonical input contains exactly the five fields `queryHash`,
`docId`, `contentHash`, `citationText`, and `position`. In the chain variant the field
`prevTag` is added to the canonical input for every citation after the first, so that the
tags form an iterative chain:

```
tag_0 = HMAC-SHA256( key, canonical({ queryHash, docId_0, contentHash_0, citationText_0, position=0 }) )
tag_1 = HMAC-SHA256( key, canonical({ queryHash, docId_1, contentHash_1, citationText_1, position=1, prevTag: tag_0 }) )
tag_N = HMAC-SHA256( key, canonical({ queryHash, docId_N, contentHash_N, citationText_N, position=N, prevTag: tag_{N-1} }) )
```

The encoding system stores, per grounded citation, an attestation record comprising the tag
and the fields `citationText`, `docId`, `contentHash`, `position`, the optional `prevTag`,
and a flag indicating whether the chain variant was used.

**Audit-time verification (FIG. 3).** The audit verifier, holding `key`:
1. for each stored attestation record, retrieves the corpus document identified by the
   stored `docId`;
2. recomputes `contentHash' = SHA-256(currentPassageBody)` from the corpus document body as
   it then exists;
3. recomputes `lcraTag' = HMAC-SHA256( key, canonical({ queryHash, docId, contentHash',
   citationText, position [, prevTag] }) )` using the stored `queryHash`, `docId`,
   `citationText`, `position`, and optional `prevTag`, and the recomputed `contentHash'`; and
4. reports a discrepancy for the record whenever `lcraTag' ≠ storedTag`, and otherwise treats
   the record as verified.

**Fault model detected.** Under the keyed-function security assumption, the comparison
detects: (a) *corpus drift* — a cited passage body that has changed since retrieval, because
`contentHash'` differs from the `contentHash` bound into the stored tag; (b) *citation
reordering* — a re-ordered set of citations, because in the chain variant a tag depends on
the preceding tag and on `position`, so producing a valid chain in a different order requires
recomputing every tag from the reordering point forward, which requires `key`; and (c)
*citation forgery* — an asserted authority that has no corresponding corpus content at audit
time, because no current passage body reproduces the bound `contentHash`. Because the tag is
keyed, the mechanism detects forgery of the citation-to-corpus binding by a party lacking the
shared secret, not merely accidental corruption.

**Worked example (best mode).** A legal-analysis deployment answers the question
"Does qualified immunity bar this claim?" for jurisdiction "US-Federal" under a recorded
effective configuration, yielding `queryHash = SHA-256(question || jurisdiction ||
effectiveConfig)`. The answer cites two grounded authorities. For the first, the encoding
system reads the corpus document `docId = "1842"`, computes `contentHash_0 =
SHA-256(passageBody_0)`, and emits `tag_0 = HMAC-SHA256(key, canonical({queryHash,
docId:"1842", contentHash_0, citationText:"42 U.S.C. § 1983", position:0}))`. For the second
grounded citation at `position:1` with `docId = "1907"`, it emits `tag_1 = HMAC-SHA256(key,
canonical({queryHash, docId:"1907", contentHash_1, citationText:"Harlow v. Fitzgerald",
position:1, prevTag: tag_0}))`. The two attestation records are stored with the answer. Some
weeks later the corpus passage behind `docId = "1842"` is amended. At audit, the verifier
retrieves `docId = "1842"`, recomputes `contentHash_0' ≠ contentHash_0`, recomputes `tag_0'
≠ tag_0`, and reports corpus drift for the first citation; the broken chain further flags the
dependent records. The best mode uses HMAC-SHA256 as the keyed function and SHA-256 as the
content and query digest, a canonical JSON serialization with recursively sorted keys, a
per-deployment key provisioned out of band, the chain variant binding each citation to the
preceding citation's tag, and a `queryHash` that incorporates a matter identifier so each
attestation record is per-matter.

**Combination embodiment.** The attestation records may be produced within a two-pass
generation-and-verification system in which a first pass generates the answer and a second
pass grounds and audits the cited authorities, the per-citation attestation constituting the
component that binds each grounded citation to its corpus content and run identity. A
groundedness measure derived from the grounded citations (for example a fraction of cited
authorities that are grounded) may be reported alongside the attestation records as one
signal among others; that measure is not itself claimed here.

**Scope and limitations (honest disclosure).** The mechanism requires encoding-system
cooperation (the encoding system must emit the tags) and a shared secret; it authenticates a
binding under a shared secret and is not a public-key digital signature, and it is a
single-writer construction. The binding is **tamper-evident, not tamper-proof**: its
unforgeability follows from the security of the keyed function under the key (an HMAC-SHA256
pseudo-random-function assumption under the key), and quantum resistance is not evaluated.
`contentHash = SHA-256(passageBody)` is a **structural, not semantic, binding**: a paraphrase
or semantically equivalent rewording of a passage produces a different content hash and is
reported as drift, while the mechanism does not detect that two differently worded passages
mean the same thing. The chain variant binds ordering but does not, without buffering
per-stream state, independently verify that a stated `prevTag` was in fact the tag of the
actual preceding grounded citation (the same limitation as the chain binding of the related
codeword attestation). The mechanism does **not** verify that a cited authority is good law,
that the legal analysis is correct, or that the authority supports the proposition for which
it is cited; those determinations are made, if at all, by a separate audit layer. The classical
cryptographic primitives used as building blocks — HMAC, SHA-256, keyed message authentication
codes generally, and Merkle/hash-chain constructions generally — are not themselves claimed;
the claimed subject matter is the specific applied combination of binding an individual
grounded citation to a retrieval-time corpus passage hash and to a run query hash within an
ordered keyed tag chain evaluated round-trip at audit time. Any alignment of terminology to
external methodologies or notations is for description only and is not a certification by, or
an endorsement of, any such body. In a prototype the corpus passages and key may be
co-located demonstration values; a production deployment provisions per-deployment keys out of
band and binds the actual retrieval corpus.

### Claims

What is claimed is:

1. A method for round-trip attestation of grounded citations against a retrieval corpus,
   the method comprising: for each grounded citation of a plurality of grounded citations in
   a generated answer, computing, by an encoding system holding a shared secret, a keyed
   message authentication code over a canonical serialization of a tuple comprising a query
   hash that is a digest of a question, a jurisdiction, and an effective configuration of a
   run, a corpus document identifier of a cited corpus document, a content hash that is a
   digest of a body of a corpus passage of the cited corpus document as the corpus passage
   existed at a retrieval time, a normalized authority identifier, and a zero-indexed position
   of the grounded citation in the generated answer; storing, as an attestation record, the
   keyed message authentication code together with the corpus document identifier, the content
   hash, the normalized authority identifier, and the position; and at an audit time,
   retrieving the cited corpus document by the corpus document identifier, recomputing the
   content hash from a current body of the corpus passage, recomputing the keyed message
   authentication code over the canonical serialization of the stored query hash, the stored
   corpus document identifier, the recomputed content hash, the stored normalized authority
   identifier, and the stored position, and reporting a discrepancy for the attestation record
   when the recomputed keyed message authentication code does not equal the stored keyed
   message authentication code.

2. The method of claim 1, wherein the tuple for each grounded citation after a first grounded
   citation further comprises a preceding tag that is the keyed message authentication code of
   an immediately preceding grounded citation, such that the keyed message authentication
   codes form an ordered chain and a reordering of the grounded citations causes a recomputed
   keyed message authentication code to differ from a stored keyed message authentication code.

3. The method of claim 1, wherein the keyed message authentication code is HMAC-SHA256 and
   the content hash and the query hash are each computed with SHA-256.

4. The method of claim 1, wherein the canonical serialization has a deterministic field
   ordering in which object keys are sorted recursively, the deterministic field ordering being
   reproduced identically by the encoding system and by an audit verifier.

5. The method of claim 1, wherein the reported discrepancy distinguishes a corpus-drift
   condition, in which the current body of the corpus passage differs from the body bound into
   the stored content hash, from a citation-forgery condition, in which no current corpus
   passage of the cited corpus document reproduces the stored content hash.

6. The method of claim 2, wherein the reported discrepancy further identifies a
   citation-reordering condition detected by a broken link of the ordered chain.

7. The method of claim 1, wherein the query hash is computed from an effective configuration
   that includes a matter identifier, such that each attestation record is bound to a
   particular matter.

8. The method of claim 1, wherein the shared secret is a per-deployment key provisioned out
   of band, and wherein the content hash binds the body of the corpus passage structurally
   such that a paraphrase of the corpus passage is reported as a discrepancy.

9. The method of claim 1, wherein the reporting prevents reliance on a stored grounding label
   that no longer corresponds to the current body of the corpus passage.

10. The method of claim 1, wherein the plurality of attestation records is produced within a
    two-pass system in which a first pass generates the answer and a second pass grounds the
    citations against the retrieval corpus, the keyed message authentication code authenticating
    a binding of each grounded citation to its corpus passage and to the run under the shared
    secret.

11. The method of claim 1, wherein an unforgeability of the keyed message authentication code
    under the shared secret renders the attestation record tamper-evident such that a party
    lacking the shared secret cannot produce a matching keyed message authentication code for a
    different content hash, corpus document identifier, normalized authority identifier, or
    position.

12. A system for round-trip attestation of grounded citations against a retrieval corpus,
    comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1.

13. The system of claim 12, wherein the instructions further cause the system to compute, for
    each grounded citation after a first grounded citation, the keyed message authentication
    code over a tuple that further comprises a preceding tag of an immediately preceding
    grounded citation, forming an ordered chain in which a reordering of the grounded citations
    is detectable.

14. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

15. The non-transitory computer-readable medium of claim 14, wherein the instructions further
    cause the one or more processors to compute the keyed message authentication code as
    HMAC-SHA256 over a canonical serialization in which object keys are sorted recursively, and
    to include in the tuple, for each grounded citation after a first grounded citation, a
    preceding tag of an immediately preceding grounded citation.

### Abstract of the Disclosure

For each grounded citation in a generated answer, an encoding system computes a keyed
authentication tag over a canonical serialization of a run query hash, a corpus document
identifier, a content hash of the corpus passage body at retrieval time, a normalized
authority identifier, and a citation position; in a chain variant the tag also covers the
preceding citation's tag, forming an ordered chain. The tags are stored with the answer. At
audit time, a verifier holding the shared secret retrieves each cited document, recomputes
the content hash from the current passage body, recomputes the tag, and reports a discrepancy
when a recomputed tag differs from the stored tag. Corpus drift, citation reordering, and
citation forgery are thereby independently detectable, and a party lacking the shared secret
cannot forge a matching tag. The binding is tamper-evident under the keyed-function
assumption and is structural rather than semantic.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Block diagram: encoding system (grounded citation + corpus passage → content
  hash → keyed tag) → stored attestation record → audit verifier (retrieve doc → recompute
  content hash → recompute tag → compare → report). Label `key` provisioned out of band.
- **FIG. 2** Flowchart of per-citation tag computation, showing the five base fields
  (`queryHash`, `docId`, `contentHash`, `citationText`, `position`) and the optional `prevTag`
  in the chain variant.
- **FIG. 3** Flowchart of audit-time verification: for each record retrieve `docId` →
  recompute `contentHash'` → recompute tag → compare → report drift / reorder / forgery.
- **FIG. 4** Corpus-drift fault: passage updated after the run, `contentHash` changes, tag
  mismatch at audit.
- **FIG. 5** Chained-tag embodiment: `tag_N` includes `tag_{N-1}`; reordering breaks the chain.

Total drawing sheets: 5. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** CORPUS-BOUND KEYED CITATION ROUND-TRIP ATTESTATION CHAIN BINDING EACH GROUNDED CITATION TO A RETRIEVAL-TIME CORPUS PASSAGE HASH AND TO A RUN QUERY HASH WITHIN AN ORDERED KEYED TAG CHAIN
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-07
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW risk.** The claims recite concrete cryptographic operations (a keyed
message authentication code computed over a specific named tuple, storage of an attestation
record, retrieval of a cited corpus document, recomputation of a content hash from the
current passage body, recomputation of the tag, and a compare-and-report decision) that
produce a concrete technical effect: detecting that a stored grounding receipt no longer
corresponds to the corpus content actually retrieved (drift), that the citations have been
reordered (reorder), or that an asserted grounding never existed (forgery), and preventing
reliance on a stale or forged grounding label. This is a practical application improving the
integrity technology of machine-generated documents, not an abstract idea; under Step 2A
prong 2 the cryptographic operations and the round-trip audit against the live corpus
integrate any underlying concept into a practical application, and under Step 2B the
inventive concept is the specific per-citation binding to a retrieval-time corpus passage
hash and run query hash within an ordered keyed chain evaluated round-trip at audit. The
classical primitives (HMAC, SHA-256, keyed MACs, hash-chain/Merkle constructions) are
expressly **not** claimed in the abstract; the claimed matter is the specific applied
combination, which is where the practical application and inventive concept reside.

**Controlling legal authorities (quoted).** The statutory text, quoted verbatim from the
controlling sources (re-verify each quote and pin-cite against the official source before
filing):

- **35 U.S.C. § 101 — Inventions patentable:** "Whoever invents or discovers any new and
  useful process, machine, manufacture, or composition of matter, or any new and useful
  improvement thereof, may obtain a patent therefor, subject to the conditions and
  requirements of this title."
- **35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:** "A patent
  for a claimed invention may not be obtained, notwithstanding that the claimed invention is
  not identically disclosed as set forth in section 102, if the differences between the
  claimed invention and the prior art are such that the claimed invention as a whole would
  have been obvious before the effective filing date of the claimed invention to a person
  having ordinary skill in the art to which the claimed invention pertains. Patentability
  shall not be negated by the manner in which the invention was made."
- **35 U.S.C. § 112(a) — Written description / enablement / best mode** (relevant because the
  Detailed Description discloses an enabling embodiment and the best mode contemplated — the
  use of HMAC-SHA256 as the keyed function and SHA-256 as the content and query digest, a
  canonical JSON serialization with recursively sorted keys, a per-deployment key provisioned
  out of band, the chain variant, and a per-matter `queryHash`): "The specification shall
  contain a written description of the invention, and of the manner and process of making and
  using it, in such full, clear, concise, and exact terms as to enable any person skilled in
  the art to which it pertains, or with which it is most nearly connected, to make and use the
  same, and shall set forth the best mode contemplated by the inventor or joint inventor of
  carrying out the invention."

*Alice/Mayo step one (Enfish).* Under *Enfish, LLC v. Microsoft Corp.*, 822 F.3d 1327, 1335-36
(Fed. Cir. 2016), the first step "asks whether the focus of the claims is on the specific
asserted improvement in computer capabilities … or, instead, on a process that qualifies as
an 'abstract idea' for which computers are invoked merely as a tool." Here the focus of the
claims is a specific technical improvement to the integrity technology of machine-generated
documents: binding each *individual* grounded citation to the content hash of the specific
corpus passage as it existed at retrieval time, to a run query hash, and to its position in
an ordered keyed chain, and re-deriving that binding round-trip against the live corpus at
audit so that corpus drift, citation reordering, and citation forgery are independently
detectable. The computer is not invoked merely as a tool to record a label; the claimed
operations are the improvement.

*Alice/Mayo step two (Alice/Mayo).* Even if a court treats the underlying notion of "checking
whether a citation matches a source" as abstract, under *Alice Corp. v. CLS Bank Int'l*, 573
U.S. 208, 217-18 (2014), step two is "a search for an 'inventive concept'—i.e., an element or
combination of elements that is 'sufficient to ensure that the patent in practice amounts to
significantly more than a patent upon the [ineligible concept] itself.'" Under *Mayo
Collaborative Servs. v. Prometheus Labs., Inc.*, 566 U.S. 66, 72 (2012), "to transform an
unpatentable law of nature into a patent-eligible application of such a law, one must do more
than simply state the law of nature while adding the words 'apply it.'" The claims here do far
more than say "apply it": the specific applied combination — the per-citation keyed tag over
`{queryHash, docId, contentHash, citationText, position[, prevTag]}`, stored as an attestation
record and recomputed round-trip from the live corpus at audit — *is* the inventive concept
that amounts to significantly more than any abstract idea of source-checking.

*DDR "rooted in computer technology."* Under *DDR Holdings, LLC v. Hotels.com, L.P.*, 773 F.3d
1245, 1257 (Fed. Cir. 2014), the claimed solution is "necessarily rooted in computer
technology in order to overcome a problem specifically arising in the realm of computer
networks." The problem solved — a stored grounding receipt that still looks valid after the
underlying retrieval corpus has drifted, after the citations have been reordered by a
downstream display or intermediary, or after a receipt has been fabricated — arises only in
networked, machine-generated, retrieval-augmented document systems, and the keyed round-trip
re-derivation against the live corpus is a computer-rooted solution to it.

*Graham / KSR (integrating with the §103 Graham analysis below).* Under *Graham v. John Deere
Co.*, 383 U.S. 1, 17-18 (1966): "Under § 103, the scope and content of the prior art are to be
determined; differences between the prior art and the claims at issue are to be ascertained;
and the level of ordinary skill in the pertinent art resolved. Against this background, the
obviousness or nonobviousness of the subject matter is determined. Such secondary
considerations as commercial success, long felt but unsolved needs, failure of others, etc.,
might be utilized to give light to the circumstances surrounding the origin of the subject
matter sought to be patented." The four Graham factual inquiries are worked through in the
"**§103 Graham analysis**" subsection immediately below (scope/content of the art;
differences; level of ordinary skill; secondary considerations — none established to date, the
long-felt-need point asserted only as the unaddressed technical gap, not as market success).
Under *KSR Int'l Co. v. Teleflex Inc.*, 550 U.S. 398, 416 (2007), "[t]he combination of
familiar elements according to known methods is likely to be obvious when it does no more than
yield predictable results." The specific, non-predictable technical reason this combination is
more than the sum of its parts is set out in "**Why non-obvious (KSR-proof)**" below: binding,
*per citation*, the retrieval-time passage content hash together with a run query hash and an
ordered chain position into one keyed tag re-derived from the live corpus at audit does not
"merely yield predictable results" — it binds elements the art kept separate (RAG grounding
labels, document-level notarization, hash chaining) to close failure modes (per-citation
corpus drift, reordering, and forgery, separated from one another) that the separate elements
leave conflated or undetected. Consistent with the honesty rules, the classical primitives
(HMAC, SHA-256, keyed MACs generally, and Merkle/hash-chain constructions generally) are not
themselves claimed; the binding is tamper-evident, not tamper-proof, and holds only under the
explicit cryptographic hypothesis; the construction is single-writer; the binding is structural
(byte-level), not semantic; and any alignment to external methodologies or notations is
descriptive only and not a certification.

**§103 Graham analysis.**
1. *Scope/content of prior art:* retrieval-augmented generation grounding that labels
   citations as grounded against a corpus; tool-use systems that attach source citations to
   generated output; document-level hashing/notarization of whole documents; HMAC (RFC 2104)
   and SHA-256 as standard primitives; sequence/position numbering and hash chaining
   generally.
2. *Differences:* the cited approaches label or notarize at the whole-document or whole-output
   level, or record a grounding label without a keyed binding; none binds an *individual*
   grounded citation to (i) the *content hash of the specific corpus passage as it existed at
   retrieval time*, (ii) a *run query hash*, and (iii) its *position within an ordered keyed
   chain*, all evaluated *round-trip against the live corpus at audit* to distinguish corpus
   drift, citation reordering, and citation forgery from one another.
3. *Level of ordinary skill:* a practitioner in applied cryptography and information-retrieval
   systems with working knowledge of keyed MACs, content-addressable hashing, and
   retrieval-augmented generation.
4. *Secondary considerations:* none established to date; a long-felt-need argument is available
   on the technical gap — grounding labels and document-level notarization do not detect a
   per-citation drift, reorder, or forgery in a stored receipt — but it should be asserted as
   the unaddressed failure mode, not as market success. No commercial success, industry
   praise, or licensing is asserted.

**Why non-obvious (KSR-proof).** The closest approaches authenticate or notarize *a document
as a whole* or merely *record a grounding label*; they do not address the round-trip identity
question of whether the *specific corpus passage behind each individual citation* still
matches what was retrieved when the answer was generated. Binding, per citation, the
retrieval-time passage content hash together with a run query hash and an ordered chain
position into one keyed tag, and re-deriving that tag *from the live corpus at audit*, is a
non-predictable combination that simultaneously separates three distinct failure modes
(drift, reorder, forgery) which the separate elements leave conflated or undetected. The
examiner inquiry to anticipate is whether per-citation keyed binding is obvious over
document-level notarization plus RAG grounding; distinguish on the per-citation granularity,
the retrieval-time content hash bound round-trip against the live corpus, the run-query-hash
attribution, and the ordered chain that isolates reordering. Honesty notes for prosecution:
the binding is tamper-evident, not tamper-proof, and its formal guarantees hold only under the
explicit cryptographic hypothesis (HMAC-SHA256 PRF / SHA-256 collision-resistance), proving
the *structural binding* of the fields and not the hardness of the underlying hash; the
binding is structural (byte-level) and does not detect semantic paraphrase; the construction
is single-writer; and any alignment to external methodologies or notations is descriptive
only and not a certification.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Krawczyk, H., Bellare, M., and Canetti, R., "HMAC: Keyed-Hashing for Message
  Authentication," IETF RFC 2104, February 1997 (NPL — attach copy).
- National Institute of Standards and Technology, "The Keyed-Hash Message Authentication Code
  (HMAC)," FIPS PUB 198-1, July 2008 (NPL — attach copy).
- National Institute of Standards and Technology, "Secure Hash Standard (SHS)," FIPS PUB
  180-4, August 2015 (defining SHA-256) (NPL — attach copy).
- Literature on retrieval-augmented generation (RAG) and citation grounding for
  language-model outputs (search & add).
- Literature/patents on document hashing, notarization, and blockchain-based document
  attestation (search & add).
- Literature on hash chaining / append-only logs and position/sequence binding (search & add).
- **Applicant's own public disclosure (NPL — attach capture + date):** the Verified Legal AI
  demo page at `https://kojie.works/verified-legal-ai/demo` and this monorepo describing the
  LCRA keyed-HMAC tag construction `{queryHash, docId, contentHash, citationText, position[,
  prevTag]}`, the chain-bound badge, and the corpus-drift / reordering / forgery detection
  protocol, first publicly disclosed 2026-06-20 (bar date 2027-06-20; see the invention's
  public disclosure log). Capture a dated PDF/screenshot on filing day; the 35 U.S.C.
  § 102(b)(1)(A) grace period applies but the disclosure must still be listed in the IDS.
