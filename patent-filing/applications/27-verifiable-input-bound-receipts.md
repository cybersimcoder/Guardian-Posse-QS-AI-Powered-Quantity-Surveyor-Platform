# Non-Provisional Utility Application Packet — #27 Input-Bound, Protocol-Versioned Cryptographic Receipts for AI-Assisted Records

> Source disclosure: `inventions/27-verifiable-input-bound-receipts.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope / honesty note (load-bearing).** The receipt proves **integrity and binding** (output ↔
> model/source ↔ inputs ↔ protocol version), **not semantic correctness** of the AI output. The
> receipts are **unkeyed SHA-256** and therefore assume a **trusted receipt store** — a party able to
> rewrite both the stored payload and the stored receipt can forge a self-consistent record; the
> mechanism is **tamper-evident, not tamper-proof** (a keyed/HMAC or signed variant would
> strengthen it). The **deterministic fallback** emits an identically-structured envelope but is a
> **local computation** — it does **not** reproduce or prove the remote model's output; the
> source/model field records which path ran. "S144 / Sovereign 144" is the protocol-version token;
> no trade-secret "Sovereign Constant" numeric values appear. The claimable inventions are the
> specific applied combinations, not the commodity primitives (SHA-256, canonical JSON, weighted
> scoring, rule classification, dedupe, state machines, import parsing, graceful degradation).
>
> **Overlap note.** Relates to co-pending #01 (CRTA round-trip attestation) and #11 (verifiable
> compliance bundle); keep claims to the record-management receipt-layer combination. Confirm with
> counsel before filing.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `27-verifiable-input-bound-receipts-drawings.pdf`)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **Overlap note:** confirm scope vs. #01 (round-trip attestation) and #11 (compliance bundle) with counsel before filing.
- [ ] **§102(b) note:** confirm first public-disclosure date of the deployed platform and file within 12 months.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR GENERATING INPUT-BOUND, PROTOCOL-VERSIONED CRYPTOGRAPHIC RECEIPTS THAT PROVE THE PROVENANCE OF AI-ASSISTED OUTPUTS IN A RECORD-MANAGEMENT SYSTEM, WITH A DETERMINISTIC FALLBACK THAT PRESERVES THE RECEIPT CHAIN AND ENTRY-TIME COMPLIANCE-DRIVEN RECORD ROUTING

### Cross-Reference to Related Applications
Not applicable. *(May cross-reference related platform applications. This application relates to
co-pending applications #01 (codeword round-trip attestation) and #11 (verifiable compliance
bundle); it claims only the record-management receipt-layer combination described herein and not
the subject matter of those applications.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to record-management systems in which AI models make or
influence consequential decisions, and more particularly to producing a portable,
third-party-verifiable proof that an output was produced from given inputs, by a given model/source,
under a given protocol version, and to governing how such records enter the system.

**The problem.** When an AI output drives a business decision there is normally no durable,
tamper-evident proof of which model produced what output from which inputs, so a later challenge
cannot be answered with proof the output was genuine and unaltered. Systems dependent on a remote AI
service hard-fail when it is unavailable or silently substitute a different result with no equivalent
proof. And records enter a CRM/ATS through ad-hoc paths that bypass deduplication, classification,
and audit logging, treating regulatory exposure as a downstream concern rather than a first-class
signal computed at record creation.

### Brief Summary of the Invention

Every AI-assisted output is wrapped in a portable **receipt envelope** binding, in one object, the
output, an identifier of the producing model/source, a protocol-version token, and — critically — an
**independent input digest** computed over a canonicalized representation of the exact inputs.
Canonicalization (sorted keys, `undefined`→`null`, stable serialization) makes semantically
identical payloads byte-identical; the canonical form is embedded in a protocol-versioned string and
hashed, so a verifier in possession of the inputs can recompute and confirm the output was produced
from those inputs, by that model, under that protocol version, and is unaltered. The envelope is
applied as a uniform cross-cutting layer over heterogeneous endpoints and reflects upstream
success/failure. When a remote AI service is unavailable, the system computes a **deterministic local
equivalent** and wraps it in an **identically-structured** envelope, the source/model field
distinguishing provenance, so availability never breaks auditability. On ingest of an
externally-asserted event, the server **independently recomputes** the protocol hash and sets a
persisted verified status by comparison. A single governed entry path deduplicates (merge on match),
**computes a compliance-fit score at entry**, **receipts that classification**, writes an audit row,
gates stage transitions through a state machine, and **consumes the compliance-fit score as the
highest-weighted prioritization factor**. The technical effect is durable, recomputable
provenance/tamper-evidence for AI-assisted records together with governed, audited record entry.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — System overview: inputs + model → uniform receipt layer → portable envelope → durable
  store; a verifier (and an inbound machine-to-machine event) recompute the protocol hash and
  compare (recompute-to-verify / recompute-to-trust).
- FIG. 2 — Input-bound receipt envelope construction and verification: canonicalize the output
  bound to model/source and the inputs separately; protocol-bound hash each; bind output receipt +
  input digest + model/source + protocol token in one portable envelope.
- FIG. 3 — Deterministic fallback that preserves the proof: remote reachable → remote output; else →
  deterministic local equivalent; both wrapped in an identical envelope with provenance
  distinguishable by source/model field.
- FIG. 4 — Governed compliance-driven record entry: dedupe/merge → entry-time compliance profile +
  fit score → receipt the classification + audit row → canonical entry stage + state-machine
  escalation → downstream prioritization weights the compliance-fit score highest.

### Detailed Description of the Invention

*Input-bound receipt envelope.* The base primitive computes a receipt over a canonicalized payload:
object keys are sorted, `undefined` is normalized to `null`, and the result is serialized to a stable
string, guaranteeing byte-identical canonical forms for semantically identical payloads. The
canonical string is embedded in a protocol-versioned envelope string and hashed with SHA-256; the
protocol token names the protocol and binds the hash to a specific version, so changing the version
changes every resulting hash. The higher-level wrapper computes a first receipt over the output
bound to the producing source and model, and, when inputs are supplied, a **second digest over the
canonicalized inputs**, stored as an input-digest field on the envelope. The envelope
`{ output, source, model, inputDigest, protocol, … }` is applied uniformly across discovery,
scoring, agent, talent, and machine-to-machine endpoints, and reflects an upstream failure status so
a consumer never mistakes an error for a verified result. Verification re-runs the identical
canonicalization and protocol-bound hashing and compares to the stored values; equality proves the
payload is unaltered and was receipted under the same protocol version.

*Deterministic fallback that preserves the proof.* When the remote AI fleet is unreachable the
system computes a deterministic local equivalent for the requested operation and returns it through
the identical receipt envelope, decoupling availability from auditability; the source/model fields
record which path produced the output. The fallback is a local computation and does not reproduce or
prove the remote model's output.

*Inbound recompute-to-trust.* An externally-asserted event carries a self-declared protocol hash
over its data. On ingest the server independently recomputes the protocol-bound hash over the
canonicalized data and sets a persisted verified boolean by comparing recomputed to declared,
extending the same primitive to externally-asserted events.

*Governed compliance-driven entry.* A single governed creation path deduplicates against a
normalized identifier (merge on match); classifies regulatory exposure and computes a numeric
compliance-fit score before insertion; receipts that classification and persists the receipt hash,
frameworks, risk tier, score, and protocol version on the record; writes an initial audit row at a
canonical entry stage; and gates any stage promotion through a state machine that writes a further
audit row, leaving a blocked transition at the safe entry stage. A downstream multi-factor
prioritization engine consumes the compliance-fit score as its highest-weighted single factor.

*Honesty/scope.* The receipt proves integrity and binding, not correctness; being unkeyed it assumes
a trusted receipt store and is tamper-evident, not tamper-proof; a keyed/signed variant would
strengthen it. The fallback preserves the proof structure, not the remote answer.

### Claims

1. A computer-implemented method for producing a verifiable record of an AI-assisted output in a
   record-management system, comprising: receiving a set of inputs; obtaining an output from a model;
   computing a first cryptographic receipt over a canonicalized representation of the output bound to
   an identifier of the model and a protocol-version token; computing a second cryptographic digest
   over a canonicalized representation of the inputs; and storing, in a single portable envelope, the
   output, the first receipt, the second digest, the identifier of the model, and the protocol-version
   token, such that a party in possession of the inputs can later recompute the second digest and the
   first receipt to verify that the output was produced from the inputs, by the model, under the
   protocol version, and has not been altered.
2. The method of claim 1, wherein computing each canonicalized representation comprises sorting
   object keys, normalizing undefined values to null, and serializing to a stable string such that
   semantically identical payloads produce byte-identical canonical forms.
3. The method of claim 1, wherein the protocol-version token is bound to the first receipt by
   embedding the canonicalized representation in a protocol-versioned string prior to hashing, such
   that a change in the protocol-version token changes the first receipt.
4. The method of claim 1, further comprising applying the envelope uniformly across a plurality of
   heterogeneous endpoints of the record-management system, and reflecting an upstream failure status
   in the envelope so that a consumer does not mistake an error for a verified result.
5. The method of claim 1, further comprising, responsive to a remote model service being
   unavailable, computing a deterministic local-equivalent output and wrapping the local-equivalent
   output in a second envelope having a structure identical to the envelope, wherein the identifier
   of the model in the second envelope distinguishes the local-equivalent provenance from a remote
   provenance, whereby a verifiable-record chain is preserved independent of availability of the
   remote model service.
6. The method of claim 1, further comprising receiving an externally-asserted event comprising data
   and a declared hash over the data; independently recomputing a hash over a canonicalized
   representation of the data using the protocol-version token; and setting a persisted verified
   status of the event by comparing the recomputed hash to the declared hash.
7. The method of claim 1, further comprising, at creation of a record through a single governed entry
   path: deduplicating the record against a normalized identifier and merging the record with a
   matching record; computing, prior to insertion, a classification of regulatory exposure of the
   record and a numeric compliance-fit score; computing a receipt over the classification and
   persisting the receipt, the classification, and the compliance-fit score on the record; and
   writing an audit row at a canonical entry stage.
8. The method of claim 7, further comprising gating a promotion of the record to a later stage
   through a state machine that writes a further audit row, wherein a blocked transition leaves the
   record at the canonical entry stage.
9. The method of claim 7, further comprising prioritizing the record in a downstream multi-factor
   scoring engine using the compliance-fit score as a highest-weighted factor.
10. The method of claim 1, wherein the second digest is stored as an input-digest field of the
    envelope and a truncated human-readable form is derived from the first receipt for display.
11. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1, and further configured to perform the
    deterministic fallback of claim 5 and the recompute-to-trust verification of claim 6.
12. A non-transitory computer-readable medium storing instructions that, when executed by one or more
    processors, cause performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 system overview with recompute-to-verify and recompute-to-trust; FIG. 2 input-bound receipt
envelope construction and verification; FIG. 3 deterministic fallback preserving the receipt chain;
FIG. 4 governed compliance-driven record entry and prioritization. Total sheets: 4. Suggested
publication figure: FIG. 2. *(Black-and-white line art generated to
`27-verifiable-input-bound-receipts-drawings.pdf` via `gen:patent-drawings`.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-27`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** anchor to the concrete acts — binding an output, its producing model/source,
  an independent recomputable input digest, and a protocol-version token in **one portable envelope**
  and recomputing to verify; recompute-to-trust on ingest; and a single governed entry path that
  receipts a compliance classification, writes audit rows, and routes by the receipted score. Do
  **not** rest eligibility on SHA-256 or weighted scoring alone (commodity/abstract). The improvement
  is to the **tamper-evidence, provenance, and governed auditability of a machine's record path**.
- **§103 Graham analysis:** (1) scope/content — content-provenance standards (e.g. C2PA/content
  credentials); model attestation / model cards; data-lineage and confidence tagging; HMAC/keyed-hash
  message authentication; CRM/ATS dedupe, pipeline state machines, and weighted scoring; (2)
  differences — binding an **independent recomputable input digest** with output + model/source +
  protocol token in **one portable cross-cutting envelope** applied uniformly; a **fallback that
  emits an identically-structured receipt** with provenance distinguishable in-envelope; **inbound
  recompute-to-trust**; and **entry-time receipted compliance classification consumed as the
  top-weighted routing factor**; (3) ordinary skill — a distributed-systems / application-security
  engineer; (4) secondary considerations — none established yet.
- **Why non-obvious (KSR-proof):** prior provenance schemes attest content or a model in isolation;
  none binds output↔model↔an independent input digest↔protocol as a uniform record-management layer
  whose fallback preserves the same proof and whose record entry receipts compliance and routes by
  it. **Honest caveat:** receipts are unkeyed (trusted-store assumption); a keyed/signed variant
  strengthens claims. **Overlap caution:** keep claims distinct from #01 (round-trip attestation) and
  #11 (compliance bundle).

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Content-provenance standards (C2PA / content credentials) and media provenance literature — NPL.
- Model attestation / model cards / AI-output provenance literature — NPL.
- Data provenance / lineage and confidence-tagging patents (USPTO classes 706, 707) — patents.
- HMAC / keyed-hash message authentication (e.g. RFC 2104) and digital-signature art — NPL/patents.
- Co-pending applications #01 (codeword round-trip attestation) and #11 (verifiable compliance
  bundle) — related applications.
- Applicant's own public disclosure of the deployed platform (mark § 102(b) date; copy attached).
