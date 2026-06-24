# Non-Provisional Utility Application Packet — #12 ARCOS-aligned Assurance Case

> Source disclosure: `inventions/12-arcos-assurance-case.md`. Honesty rules per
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
PER-RUN ASSURANCE-CASE GRAPH WITH A PER-NODE PROVED/ATTESTED/SELF-ASSERTED GROUNDING LADDER FOLDED UNDER DOMAIN-SEPARATED DIGESTS INTO A CASE ROOT CRYPTOGRAPHICALLY BOUND TO A COMPLIANCE-BUNDLE ROOT

### Cross-Reference to Related Applications
Not applicable.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to machine-readable assurance arguments for
computational processes, and more particularly to constructing, committing, and verifying a
per-run claim-argument-evidence graph whose nodes are individually grounded and whose whole
structure is cryptographically bound to the body of evidence the graph argues over.

**The problem.** A computational run — for example an automated legal-analysis run — may emit
several independently verifiable evidence artifacts, such as a citation-integrity attestation
chain, a calibrated-confidence certificate, a Merkle-rooted evidence bundle, and a regulatory
mapping. What remains absent is an explicit, reviewable *argument* connecting a top-level
trust claim to those concrete artifacts in a form an assurance reviewer can read, export, and
machine-check. Three failure modes follow from this absence. First, the reasoning from "this
run is trustworthy within its stated scope" down to the underlying artifacts is implicit and
human-narrated rather than expressed as a structured graph, so a reviewer cannot trace which
sub-claim each artifact supports. Second, where an argument is presented, the basis of each
node — whether a node is backed by a machine-checked theorem, by a cryptographic artifact the
run actually produced, or merely by an authored process commitment — is frequently conflated,
so a reviewer cannot distinguish a proved node from an aspirational one. Third, when an
argument graph is authored separately from the evidence it describes, the graph can be edited
after the fact, or re-pointed at the evidence of a different and more favorable run, with
nothing in the artifacts detecting the substitution. There is a need for a per-run argument
representation in which each node's grounding is explicitly typed, and in which the argument
as a whole is bound to its specific evidence so that editing a node, or transplanting the
argument onto a different evidence body, is detectable.

### Brief Summary of the Invention

A per-run assurance case is represented as an ordered set of typed nodes forming a
claim-argument-evidence graph in notation aligned with Goal Structuring Notation (GSN) and the
OMG Structured Assurance Case Metamodel (SACM). Each node carries an explicit grounding
status drawn from a three-rung ladder — `proved` (backed by a named, sorry-free machine-checked
theorem), `attested` (backed by a cryptographic artifact the run actually produced), or
`self-asserted` (an authored process claim with no machine evidence) — together with a basis
string, an optional evidence hash, and an optional calibrated confidence attached only where a
calibrated number is meaningful. Each node is reduced to a domain-separated node digest over a
fixed-order, NUL-joined serialization of its fields. The node digests are absorbed, in
canonical order, by a left fold whose accumulator is **seeded from the run's compliance-bundle
root**, producing a single case root that is a function of both the argument and its bound
evidence bundle. Consequently, editing any node changes that node's digest and hence the case
root, and re-pointing the same argument at a different bundle changes the seed and hence the
case root, so the argument cannot be silently rewritten or transplanted onto a different
evidence bundle undetectably. The committed graph is re-shaped, without re-deriving trust,
into GSN-aligned and SACM-aligned export views, each carrying an explicit notation-alignment
(not conformance-certification) note.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of a run producing evidence artifacts and a compliance-bundle
  root, an assurance-case builder consuming them, and a client verifier re-deriving the case
  root in a browser.
- FIG. 2 illustrates the typed claim-argument-evidence graph: a top goal decomposed by a
  strategy into four pillar goals, each supported by a solution node, with context, assumption,
  and justification nodes in context of the top goal.
- FIG. 3 illustrates the per-node grounding ladder, showing the `proved`, `attested`, and
  `self-asserted` status assigned to representative nodes and the basis backing each.
- FIG. 4 is a diagram of the domain-separated fold: a seed derived from the bound bundle root,
  followed by sequential absorption of each node digest, yielding the case root.
- FIG. 5 is a flowchart of client re-verification: recompute each node digest, re-seed from the
  bound bundle root, re-fold, and compare to the published case root, with a tamper toggle
  showing case-root divergence on any node edit or bundle swap.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** A computational run identified by a run identifier `runId`
produces a set of evidence artifacts and a compliance-bundle data structure (referred to here
as the bundle), the bundle exposing a Merkle-style commitment value `bundleRoot`, an optional
predecessor root `prevRoot`, a chained head `chainedHead`, and a set of labeled leaves. In the
implemented embodiment the bundle is the subject of a separate construction (designated #11)
that commits, under one root, six per-run compliance artifacts including a citation-integrity
attestation-chain head (`lcra-head`), a calibrated-confidence certificate (`confidence-cert`),
and a regulatory-evidence map (`regulatory-map`). An assurance-case builder consumes a run
source record and the bundle and emits an assurance case. A client verifier, executing for
example in a web browser, re-derives the case root from the published case using the same
hash primitive as the builder, so that the verdict requires no trust in the server.

**Run source record.** The builder is deterministic in a source record having at least the
following fields: `runId`; `jurisdiction`; `engineVersion`; `modelId`; `source` (one of `ai`
or `curated`); `verdict`; `rawConfidence`; `confidence` (the calibrated confidence in the
range [0,100]); `calibrationApplied` (a label identifying the calibration applied);
`citationCount`; `groundedCitationCount`; `regulatoryItemCount`; and `bundle` (the bundle that
the case argues over and binds to). Determinism means the same source record always yields the
same node graph and the same case root, so the binding to the bundle is exact and reproducible.

**Typed node model (FIG. 2).** Each node of the graph is a record with these fields:
- `id` — a stable identifier (also part of the digest preimage), e.g. `G0`, `S0`, `G1`, `Sn1`.
- `gsnType` — one of `goal`, `strategy`, `solution`, `context`, `assumption`, `justification`
  (GSN-aligned roles).
- `sacmType` — one of `Claim`, `ArgumentReasoning`, `ArtifactReference`, `AssertedContext`,
  `AssertedAssumption`, `AssertedJustification` (SACM-aligned roles).
- `statement` — the claim, strategy, context, assumption, or justification text.
- `status` — the grounding rung: `proved`, `attested`, or `self-asserted`.
- `basis` — what backs the node: theorem identifier(s), an artifact field plus its hash, or an
  authored process note.
- `evidenceHash` — the evidence artifact value (a hash, tag, or root) the node commits to, or
  `null`.
- `confidence` — the calibrated confidence on this node when, and only when, the node is a
  confidence claim; otherwise `null`.
- `supportedBy` — the GSN `supportedBy` edges (to sub-goals, strategies, or solutions).
- `inContextOf` — the GSN `inContextOf` edges (to context, assumption, or justification nodes).
- `digest` — the domain-separated digest of the node's content, recomputable by the client.

Edges are GSN `supportedBy` (goal → strategy → solution) and `inContextOf` (goal →
context / assumption / justification).

**The grounding ladder (FIG. 3).** Each node's `status` is exactly one of three rungs, never
blended:
- **`proved`** — grounded in a named, sorry-free machine-checked theorem (in the implemented
  embodiment, Isabelle/HOL theorems such as citation-chain integrity (#07), calibration
  monotonicity and boundedness (#08), domain-agnostic certification (#09), and compliance-bundle
  binding (#11)).
- **`attested`** — grounded in a cryptographic artifact the run actually produced (for example
  the bundle root, the attestation-chain head, or a leaf value).
- **`self-asserted`** — an authored process claim with no machine evidence (for example a
  statement that a licensed professional reviews output before reliance, or that the adequacy
  of a regulatory framework mapping is authored rather than certified). A `self-asserted` node
  is not evidence and is never presented as `proved` or `attested`.

Calibrated confidence is attached only to the nodes where a calibrated number is meaningful —
the calibrated-confidence claim and its solution — and is `null` elsewhere, so the case never
sprays a confidence number across nodes for which it has no meaning and never invents a number.

**Constants and domain-separation prefixes.** The construction uses three fixed
domain-separation prefixes, each terminated by a NUL byte (`\u0000`, written `\0` below):

```
NODE_PREFIX = "AC-NODE-v1\0"
FOLD_PREFIX = "AC-FOLD-v1\0"
SEED_PREFIX = "AC-SEED-v1\0"
```

`SHA-256` denotes the SHA-256 hash function returning a 64-character lowercase hexadecimal
string; any collision-resistant hash with equivalent properties may be substituted. The NUL
byte keeps a node preimage from colliding with a fold or seed preimage; because fold operands
are fixed-length 64-hex digests, their concatenation is unambiguous (the same hardening as the
bundle scheme it binds to).

**Node preimage and node digest.** The node preimage is a fixed-order, NUL-joined string of
the node's stable fields, chosen so a browser client can reproduce it byte-for-byte without a
canonical-JSON dependency:

```
nodePreimage(n) = n.id          \0 n.gsnType        \0 n.sacmType   \0 n.status
                  \0 (n.evidenceHash ?? "-")        \0 (n.confidence === null ? "-" : String(n.confidence))
                  \0 n.supportedBy.join(",")        \0 n.inContextOf.join(",")
                  \0 n.statement  \0 n.basis

nodeDigest(n)   = SHA-256( NODE_PREFIX ‖ nodePreimage(n) )
```

where `??` substitutes the literal sentinel `"-"` for a `null` evidence hash, `String(...)`
is the decimal rendering of a confidence number, and `join(",")` is comma-separated
concatenation of an edge list in its declared order.

**Seed, fold, and case root (FIG. 4).** The case root is computed by seeding a left fold from
the bound bundle root and then absorbing each node digest in the canonical (declared) node
order:

```
seed       = SHA-256( SEED_PREFIX ‖ boundBundleRoot )          (binds the case to the #11 bundle)
acc_0      = seed
acc_{i+1}  = SHA-256( FOLD_PREFIX ‖ acc_i ‖ nodeDigest_i )     (absorb node i in canonical order)
caseRoot   = acc_n                                              (after all n node digests)
```

Because `seed` is a function of `boundBundleRoot`, the case root is a function of *both* the
argument (through the node digests) and the evidence bundle (through the seed): editing any
node changes its digest and therefore changes the case root, and pointing the same argument at
a different bundle changes the seed and therefore changes the case root. This is the mechanism
that makes node edits and bundle transplants detectable.

**Canonical node order (best mode embodiment).** In the implemented best mode the node set is
declared in a fixed canonical order that also fixes the fold sequence: a top goal `G0`; its
context `C0`, assumption `A0`, and justification `J0`; a decomposition strategy `S0`; and four
assurance pillars, each a goal and its supporting solution — citation integrity (`G1`, `Sn1`),
confidence soundness (`G2`, `Sn2`), evidence binding (`G3`, `Sn3`), and regulatory mapping
(`G4`, `Sn4`). Representative grounding assignments are: `G0`, `C0`, `A0`, `J0` —
`self-asserted` (the top claim is an argument, not a single proof; context, assumption, and
justification are authored framings); `S0` — `attested` (evidence is the bundle root); `G1`,
`Sn1`, `G2`, `Sn2`, `G3`, `Sn3` — `proved` (each backed by named theorems and committing to a
leaf or root value); `G4` — `self-asserted` (the regulatory map is deterministic and
hash-committed, but the adequacy/completeness of the framework mapping is authored, not
certified); and `Sn4` — `attested` (the hash attests the map is exactly this run's, while
framework adequacy remains self-asserted at `G4`). The assumption node `A0` records the
explicit hypothesis under which the proved theorems are stated — that SHA-256 is
collision-resistant and HMAC is a secure pseudorandom function — and notes that the formal
proofs are stated relative to that hypothesis and do not prove the hardness of SHA-256 itself.

**Worked example.** Consider a run with `runId = R-1`, `jurisdiction = United States
(general)`, `verdict = COMPLIANT`, `rawConfidence = 80`, `confidence = 72`,
`calibrationApplied = platt-v1`, `groundedCitationCount = 3`, `regulatoryItemCount = 5`, and a
bundle whose `root` is the 64-hex value `B` and whose leaves include `lcra-head = H`,
`confidence-cert = K`, and `regulatory-map = M`. The builder forms `G1` with status `proved`,
statement "All 3 grounded citations in this run are round-trip bound to the corpus content
they were verified against," `evidenceHash = H`, `confidence = null`, `supportedBy = ["Sn1"]`,
and a basis citing the citation-integrity theorems. It forms `G2` with status `proved`,
statement reporting the calibrated confidence "(72, raw 80)", `evidenceHash = K`,
`confidence = 72`. Each of the ten nodes is digested as `nodeDigest(n) = SHA-256(NODE_PREFIX ‖
nodePreimage(n))`. The fold computes `seed = SHA-256(SEED_PREFIX ‖ B)`, then
`acc_1 = SHA-256(FOLD_PREFIX ‖ seed ‖ nodeDigest(G0))`, and so on through `nodeDigest(Sn4)`,
yielding `caseRoot`. A reviewer who later receives the published case re-derives each
`nodeDigest`, re-seeds from `B`, re-folds, and accepts only if the recomputed `caseRoot` equals
the published one. If an adversary edits the statement of `G2` (say, raising the confidence
number), `nodeDigest(G2)` changes, the fold from that node onward changes, and the recomputed
case root no longer matches the published one. If instead the adversary leaves all nodes intact
but re-points the case at a different run's bundle root `B'`, then `seed` changes and the entire
fold diverges, so the case root again fails to match. The best mode uses SHA-256 over the
fixed-order NUL-joined preimages described above, with the fold seeded from the live #11 bundle
root, and a browser client that recomputes the same digests using a dependency-free SHA-256
identical to the server's.

**Exports.** The committed graph is re-shaped — without re-deriving trust — into two
notation-aligned views: a GSN-aligned JSON (typed nodes plus `supportedBy` / `inContextOf`
edges) and a SACM-aligned JSON (`Claim` / `ArgumentReasoning` / `ArtifactReference` assertions
plus asserted-inference and asserted-context relations). Both carry an explicit note that the
alignment is notation alignment only and is not a conformance certification.

**Server- and client-side verification (FIG. 5).** Verification recomputes, for each node, the
node digest from the node's fields and confirms it equals the stored `digest`, then recomputes
the case root by re-seeding from `boundBundleRoot` and re-folding the node digests in order,
and confirms it equals the stored `root`; any mismatch rejects the case. The client verifier
mirrors the server exactly and runs in the browser, so a reviewer can re-verify that a
published case root folds from exactly those nodes over exactly that compliance bundle without
trusting any server.

**Formal properties.** The construction's binding properties are machine-checked in
Isabelle/HOL with no `sorry` items (in the implemented embodiment,
`formal/LegalVerify/Assurance_Case_Properties.thy`), under an explicit collision-resistance
hypothesis stated as a locale that idealizes SHA-256 collision resistance plus fixed-length,
domain-separated encoding as injective `seed` / `step` / `ndig` operators. The proved
statements include: that the left fold is injective in the accumulator seed and the
node-digest sequence over equal-length sequences (`acc_inj`); that the case root uniquely
determines both the bound bundle root and the node-digest sequence (`case_root_inj`); that
editing any node changes the case root (`case_binding`); that rebinding the same argument to a
different bundle root changes the case root, so the argument cannot be transplanted onto
different evidence undetected (`seed_binding`); and that editing node *content* changes the
case root, by lifting `case_binding` through injective per-node digesting
(`node_edit_detectable`). Consistency of the hypotheses is witnessed by a free-datatype
interpretation, so the properties are not vacuously true.

**Scope and limitations (honest disclosure).** The construction is **single-writer** and
**tamper-evident, not tamper-proof**: a writer who controls the store can rewrite the entire
case; what the construction prevents is exhibiting an edited node, or a different bound bundle
root, that still folds to a *previously published* case root. GSN/SACM notation, SHA-256, and
hash folds are classical primitives that are individually known; the invention resides in the
specific combination — a per-run assurance-case graph in GSN/SACM-aligned notation, with an
explicit per-node proved/attested/self-asserted grounding ladder and calibrated confidence
attached only where meaningful, folded under domain-separated digests into a single case root
seeded from and bound to the compliance-bundle root. The labels "ARCOS-methodology-aligned"
and "GSN/SACM-aligned" describe methodology and notation alignment only; the construction is
not an ARCOS certification, not a DO-178C credit, and not an OMG SACM or GSN Community Standard
conformance certification, and ARCOS issues no pass/fail credit. The `self-asserted` nodes are
authored process claims and are not evidence. The case does not certify that the underlying
analysis is correct; it binds and structures the *argument* over the evidence artifacts, whose
correctness is the responsibility of their respective constructions. The formal properties hold
**under the stated collision-resistance hypothesis**; they prove the structural binding the
construction relies on, not the computational hardness of SHA-256. In a prototype the run
facts and bundle may be demonstration values; a production deployment consumes the live run
source record and the live compliance bundle.

### Claims

What is claimed is:

1. A method for committing and verifying a per-run assurance case bound to a body of run
   evidence, the method comprising:
   constructing, for a computational run that produced a compliance bundle exposing a bundle
   root, an ordered set of typed nodes forming a claim-argument-evidence graph in notation
   aligned with Goal Structuring Notation and the Structured Assurance Case Metamodel, each
   node comprising an identifier, a Goal-Structuring-Notation role type, a Structured-Assurance-
   Case-Metamodel role type, a statement, a grounding status selected from a three-rung ladder
   consisting of a proved status backed by a named machine-checked theorem, an attested status
   backed by a cryptographic artifact produced by the run, and a self-asserted status of an
   authored process claim, a basis, an evidence hash or a null sentinel, a calibrated confidence
   value or a null sentinel, a set of supported-by edges, and a set of in-context-of edges;
   computing, for each node, a node digest as a hash, under a node domain-separation prefix, of
   a fixed-order serialization in which the fields of the node are joined by a separator byte;
   deriving a seed as a hash, under a seed domain-separation prefix, of the bundle root of the
   compliance bundle;
   folding the node digests in a canonical node order by a left fold that initializes an
   accumulator to the seed and, for each node digest in turn, replaces the accumulator with a
   hash, under a fold domain-separation prefix, of a concatenation of the accumulator and the
   node digest, the final accumulator being a case root; and
   verifying the assurance case by recomputing each node digest and the case root and accepting
   the assurance case only when each recomputed node digest equals the stored digest of the
   corresponding node and the recomputed case root equals a stored case root, such that editing
   any node or rebinding the assurance case to a different bundle root yields a different case
   root and is thereby detectable.

2. The method of claim 1, wherein the hash is SHA-256, the node digests and the accumulator are
   each a fixed-length hexadecimal string, and the separator byte and the domain-separation
   prefixes are terminated by a NUL byte such that a node preimage does not collide with a fold
   preimage or a seed preimage.

3. The method of claim 1, wherein the fixed-order serialization of a node joins, in order, the
   identifier, the Goal-Structuring-Notation role type, the Structured-Assurance-Case-Metamodel
   role type, the grounding status, the evidence hash or its null sentinel, the calibrated
   confidence value or its null sentinel, a separator-joined rendering of the supported-by
   edges, a separator-joined rendering of the in-context-of edges, the statement, and the basis.

4. The method of claim 1, wherein a node having the proved status is grounded in a named,
   sorry-free machine-checked theorem, a node having the attested status is grounded in a
   cryptographic artifact value produced by the run and committed in the node's evidence hash,
   and a node having the self-asserted status carries no evidence hash representing machine
   evidence and is not presented as proved or attested.

5. The method of claim 1, wherein the calibrated confidence value is non-null only on a node
   that is a calibrated-confidence claim or its supporting solution and is the null sentinel on
   every other node.

6. The method of claim 1, wherein the ordered set of typed nodes comprises a top goal, a
   context node, an assumption node, and a justification node in context of the top goal, a
   strategy node supported by the top goal, and a plurality of pillar goals each supported by a
   respective solution node, the pillar goals comprising a citation-integrity goal, a
   confidence-soundness goal, an evidence-binding goal, and a regulatory-mapping goal.

7. The method of claim 6, wherein the assumption node states an explicit cryptographic
   hypothesis under which the proved nodes are grounded, and wherein the basis of the assumption
   node records that the machine-checked theorems are stated relative to that hypothesis and do
   not establish the computational hardness of the hash.

8. The method of claim 1, further comprising re-shaping the committed graph, without
   re-deriving trust, into a Goal-Structuring-Notation-aligned export of typed nodes and
   supported-by and in-context-of edges and a Structured-Assurance-Case-Metamodel-aligned export
   of claim, argument-reasoning, and artifact-reference assertions, each export carrying a note
   that the alignment is notation alignment only and not a conformance certification.

9. The method of claim 1, wherein the compliance bundle further exposes a chained head derived
   from a predecessor bundle root, and wherein a solution node supporting the evidence-binding
   goal commits in its evidence hash to the chained head, so that the case root binds the
   assurance case to a position in a chain of runs.

10. The method of claim 1, wherein the verifying is performed by a client in a web browser that
    recomputes each node digest and the case root using a hash implementation identical to a
    server-side implementation, such that acceptance of the assurance case requires no trust in
    a server.

11. The method of claim 1, wherein constructing the assurance case is deterministic in a run
    source record and the compliance bundle, such that identical run facts and an identical
    bundle yield an identical node graph and an identical case root.

12. The method of claim 1, wherein a node having the attested status commits in its evidence
    hash to a leaf value of the compliance bundle, and a recomputation of the case root using a
    different leaf value yields a different case root.

13. The method of claim 1, wherein a regulatory-mapping goal has the self-asserted status to
    reflect that adequacy of a framework mapping is authored, while a solution node supporting
    the regulatory-mapping goal has the attested status and commits in its evidence hash to a
    deterministic regulatory-evidence map of the run.

14. The method of claim 1, wherein the citation-integrity goal carries a statement that, when no
    citation of the run grounded to a corpus, recites an absent-evidence sentinel and a vacuous
    holding of the binding property, and otherwise recites a count of grounded citations that
    are round-trip bound to corpus content.

15. A system for committing and verifying a per-run assurance case bound to a body of run
    evidence, the system comprising one or more processors and memory storing instructions that,
    when executed, cause the system to perform the method of claim 1.

16. The system of claim 15, wherein the instructions further cause the system to derive the seed
    from the bundle root under the seed domain-separation prefix and to detect, by a mismatch in
    the recomputed case root, both an edit to any node and a rebinding of the assurance case to a
    different bundle root.

17. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause the one or more processors to perform the method of claim 1.

18. The non-transitory computer-readable medium of claim 17, wherein the hash is SHA-256, the
    domain-separation prefixes are distinct and each terminated by a NUL byte, and each node
    carries a grounding status selected from the proved, attested, and self-asserted rungs.

### Abstract of the Disclosure

A per-run assurance case is represented as an ordered set of typed nodes forming a
claim-argument-evidence graph in Goal-Structuring-Notation- and Structured-Assurance-Case-
Metamodel-aligned notation. Each node carries a grounding status from a three-rung ladder —
proved by a named machine-checked theorem, attested by a cryptographic artifact the run
produced, or self-asserted as an authored process claim — and a calibrated confidence only
where meaningful. Each node is reduced to a domain-separated digest over a fixed-order
serialization of its fields. The digests are absorbed by a left fold whose accumulator is
seeded from the run's compliance-bundle root, yielding a case root that is a function of both
the argument and its bound evidence. Editing any node, or re-pointing the argument at a
different bundle, changes the case root, so the argument cannot be silently rewritten or
transplanted. A browser client re-derives the case root, trusting no server.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Block diagram: run → evidence artifacts + compliance-bundle root → assurance-case
  builder → published case; client verifier re-derives case root in a browser. Label the
  bundle-root seed input and the no-server-trust verification path.
- **FIG. 2** The typed claim-argument-evidence graph: top goal `G0`; context `C0`, assumption
  `A0`, justification `J0` in context of `G0`; strategy `S0` supported by `G0`; four pillar
  goals `G1`–`G4`, each supported by a solution `Sn1`–`Sn4`. Label `supportedBy` and
  `inContextOf` edges.
- **FIG. 3** The grounding ladder: a table/column view tagging representative nodes `proved`,
  `attested`, or `self-asserted`, with the basis backing each rung.
- **FIG. 4** The domain-separated fold: `seed = SHA-256(SEED_PREFIX ‖ bundleRoot)`, then
  `acc_{i+1} = SHA-256(FOLD_PREFIX ‖ acc_i ‖ nodeDigest_i)`, ending at `caseRoot`.
- **FIG. 5** Flowchart of client re-verification: recompute each node digest → re-seed from the
  bound bundle root → re-fold → compare to published case root → accept/reject, with a tamper
  toggle showing case-root divergence on node edit or bundle swap.

Total drawing sheets: 5. Suggested figure for publication: **FIG. 2**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** PER-RUN ASSURANCE-CASE GRAPH WITH A PER-NODE PROVED/ATTESTED/SELF-ASSERTED GROUNDING LADDER FOLDED UNDER DOMAIN-SEPARATED DIGESTS INTO A CASE ROOT CRYPTOGRAPHICALLY BOUND TO A COMPLIANCE-BUNDLE ROOT
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-12
- **Domestic benefit:** none (no provisional filed — Cross-Reference is "Not applicable.")
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW risk.** The claims recite concrete cryptographic operations (a
domain-separated node digest over a fixed-order serialization, a seed derived from a bundle
root under a distinct prefix, a domain-separated left fold producing a case root, and a
recompute-and-compare verification) producing a concrete technical effect: making any edit to
an argument node, or any transplant of the argument onto a different evidence bundle,
detectable by a case-root mismatch that a browser client can confirm without trusting a
server. This is a practical application that improves the integrity and reviewability of
machine-readable assurance arguments, not the abstract idea of arguing. The inventive concept
(Step 2B) is the specific applied combination: a per-node proved/attested/self-asserted
grounding ladder and a domain-separated fold seeded from and bound to a live compliance-bundle
root. Argue Step 2A prong 2 (practical application) and 2B (inventive concept) on the concrete
operations and the transplant/edit-detection effect, tied to a browser re-verification
environment. The §101 posture is the same low-risk cryptographic-attestation posture as the
related inventions #01, #04, #07, and #11. Honesty note: SHA-256, hash folds, and GSN/SACM
notation alone are not patentable; the system that grounds each node, folds the digests, and
binds the fold to the evidence bundle is the invention.

**Controlling legal authorities (quoted).**

*35 U.S.C. § 101* — "Whoever invents or discovers any new and useful process, machine,
manufacture, or composition of matter, or any new and useful improvement thereof, may obtain a
patent therefor, subject to the conditions and requirements of this title." The judicial
exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena, and abstract ideas are
not patentable."

*35 U.S.C. § 103* — "A patent for a claimed invention may not be obtained, notwithstanding that
the claimed invention is not identically disclosed as set forth in section 102, if the
differences between the claimed invention and the prior art are such that the claimed invention
as a whole would have been obvious before the effective filing date of the claimed invention to
a person having ordinary skill in the art to which the claimed invention pertains. Patentability
shall not be negated by the manner in which the invention was made."

*35 U.S.C. § 112(a)* — "The specification shall contain a written description of the invention,
and of the manner and process of making and using it, in such full, clear, concise, and exact
terms as to enable any person skilled in the art to which it pertains, or with which it is most
nearly connected, to make and use the same, and shall set forth the best mode contemplated by
the inventor or joint inventor of carrying out the invention." Enablement and best mode are met
here: PART A discloses the fixed domain-separation prefixes (`NODE_PREFIX`, `FOLD_PREFIX`,
`SEED_PREFIX`), the exact NUL-joined node preimage and field order, the seed/fold recurrence
producing the case root, the canonical ten-node order of the best-mode embodiment, and a worked
example, in terms sufficient for a person of ordinary skill to make and use the invention.

*Alice step one (Enfish).* Under *Enfish, LLC v. Microsoft Corp.*, 822 F.3d 1327, 1335-36 (Fed.
Cir. 2016), step one "asks whether the focus of the claims is on the specific asserted
improvement in computer capabilities … or, instead, on a process that qualifies as an 'abstract
idea' for which computers are invoked merely as a tool." The claims here focus on a specific
asserted improvement: a per-node proved/attested/self-asserted grounding ladder reduced to
domain-separated node digests and a left fold seeded from the run's compliance-bundle root, so
that any edit to an argument node or any transplant of the argument onto a different evidence
bundle is detectable by a case-root mismatch a browser client can confirm without trusting a
server. The claims are not directed to the abstract idea of arguing or of assurance-case
notation; they are directed to that concrete technical improvement in the integrity and
reviewability of machine-readable assurance arguments.

*Alice step two (Alice/Mayo).* Under *Alice Corp. v. CLS Bank Int'l*, 573 U.S. 208, 217-18
(2014), step two is "a search for an 'inventive concept'—i.e., an element or combination of
elements that is 'sufficient to ensure that the patent in practice amounts to significantly more
than a patent upon the [ineligible concept] itself.'" *Mayo Collaborative Servs. v. Prometheus
Labs., Inc.*, 566 U.S. 66, 72 (2012), requires "more than simply state the law of nature while
adding the words 'apply it.'" The inventive concept here is the specific applied combination —
the per-node grounding ladder honestly typing each node as machine-proved, cryptographically
attested, or self-asserted, calibrated confidence attached only where meaningful, the
domain-separated node digest over a fixed-order NUL-joined preimage, and the left fold whose
accumulator is *seeded from the bound bundle root* — which is significantly more than the bare
notation or the bare hash. *DDR Holdings, LLC v. Hotels.com, L.P.*, 773 F.3d 1245, 1257 (Fed.
Cir. 2014): the claimed solution is "necessarily rooted in computer technology in order to
overcome a problem specifically arising in the realm of computer networks" — namely that an
assurance argument authored separately from its evidence can be silently edited or re-pointed at
a more favorable run's evidence, a problem that arises only because the argument and evidence are
machine-stored artifacts and that is solved by cryptographically binding the fold to the
evidence bundle and re-deriving it in the browser.

*Graham / KSR.* *Graham v. John Deere Co.*, 383 U.S. 1, 17-18 (1966): "Under § 103, the scope
and content of the prior art are to be determined; differences between the prior art and the
claims at issue are to be ascertained; and the level of ordinary skill in the pertinent art
resolved. Against this background, the obviousness or nonobviousness of the subject matter is
determined. Such secondary considerations as commercial success, long felt but unsolved needs,
failure of others, etc., might be utilized to give light to the circumstances surrounding the
origin of the subject matter sought to be patented." The Graham factual inquiries are worked in
the **§103 Graham analysis** immediately below (scope/content, differences, level of ordinary
skill, and secondary considerations — none established to date) and are not repeated here.
*KSR Int'l Co. v. Teleflex Inc.*, 550 U.S. 398, 416 (2007): "The combination of familiar
elements according to known methods is likely to be obvious when it does no more than yield
predictable results." That bar is not met here: seeding a domain-separated fold of *typed
argument-node digests* from the *evidence-bundle root* does not yield a merely predictable
result, because nothing in argument-authoring practice binds the argument to a specific evidence
body and nothing in evidence-commitment practice carries a per-node proved/attested/self-asserted
grounding ladder; the combination closes the specific failure mode (silent argument edit or
evidence transplant) the separate elements leave open. Honest scope reminder: the claimed matter
is the specific applied combination, not SHA-256, hash folds, or GSN/SACM notation, which are
classical primitives; the construction is tamper-evident, not tamper-proof, is single-writer, and
its formal properties hold only under the stated collision-resistance hypothesis.

**§103 Graham analysis.**
1. *Scope/content of prior art:* the GSN Community Standard and OMG SACM (notations/metamodels
   for assurance arguments); DARPA ARCOS (a methodology/program for evidence-driven software
   certification and associated open tooling such as RACK); assurance-case authoring/editing
   tools (e.g. ASCE, AdvoCATE, Astah GSN); claims-arguments-evidence (CAE) and evidential tool
   bus concepts; and Merkle/hash-fold commitments generally, including the related
   compliance-bundle construction (#11).
2. *Differences:* the cited notations and tools structure and edit human-curated arguments but
   provide no per-node grounding ladder distinguishing machine-proved, cryptographically
   attested, and self-asserted nodes, and provide no cryptographic binding of the argument to
   the specific evidence it argues over; the compliance bundle (#11) binds the evidence
   *artifacts* but not the *argument over* them; and no cited reference folds typed argument-node
   digests over a seed derived from the evidence-bundle root so that both node edits and bundle
   transplants are detectable.
3. *Level of ordinary skill:* a practitioner in software assurance / safety cases with working
   knowledge of GSN/SACM and of cryptographic hash commitments.
4. *Secondary considerations:* none established to date; a long-felt-need argument is available
   on the technical gap — assurance arguments authored separately from evidence can be edited or
   re-pointed at different evidence undetected, and existing tooling does not honestly type each
   node's grounding — but assert it as the unaddressed failure mode, not as market success.

**Why non-obvious (KSR-proof).** The closest art treats the assurance argument and its evidence
as separable: notations/tools render and edit the argument, while commitments bind the
evidence. Seeding a domain-separated fold of *typed argument-node digests* from the
*evidence-bundle root* makes the case root a joint function of the argument and its evidence, so
that re-pointing an unchanged argument at a different bundle is detectable — a result the
separate elements do not predictably yield, because nothing in argument-authoring practice
binds the argument to a specific evidence body, and nothing in evidence-commitment practice
carries a per-node proved/attested/self-asserted grounding ladder. The combination closes the
specific failure mode (silent argument edit or evidence transplant) the separate elements leave
open. The examiner inquiry to anticipate: whether binding an assurance graph to its evidence by
seeding a fold from the bundle root is obvious over generic Merkle commitments plus GSN/SACM
tooling — distinguish on the seed-from-bundle-root binding, the per-node grounding ladder, and
the transplant-detection property proved under the explicit collision-resistance hypothesis.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Goal Structuring Notation Community Standard, Version 3 (GSN), The Assurance Case Working Group
  (ACWG) / Safety-Critical Systems Club, 2021 (NPL — attach copy).
- OMG Structured Assurance Case Metamodel (SACM), Version 2.2, Object Management Group, document
  formal/2024 (confirm exact version/date on the OMG specification page before filing) (NPL —
  attach copy).
- DARPA Automated Rapid Certification Of Software (ARCOS) program — Broad Agency Announcement
  HR001119S0089 and associated RACK (Rapid Assurance Curation Kit) open-source documentation,
  Defense Advanced Research Projects Agency, 2019 (NPL — attach copy; methodology alignment only,
  not a certification).
- Assurance-case tooling literature/manuals: ASCE (Adelard), AdvoCATE (NASA Ames), Astah GSN
  (Change Vision) (NPL — search & add).
- T. Kelly and R. Weaver, "The Goal Structuring Notation — A Safety Argument Notation,"
  Proceedings of the DSN 2004 Workshop on Assurance Cases, 2004, and the Claims-Arguments-
  Evidence (CAE) / evidential-tool-bus literature (NPL — search & add).
- NIST FIPS PUB 180-4 — Secure Hash Standard (SHS), National Institute of Standards and
  Technology, August 2015 (NPL — attach copy; classical primitive, not claimed).
- R. C. Merkle, "A Certified Digital Signature," Advances in Cryptology — CRYPTO '89, LNCS 435,
  Springer, 1990 (Merkle trees), and literature/patents on hash-chain commitments for
  tamper-evident logs (NPL — search & add).
- Applicant's related disclosures: the Verifiable Compliance Bundle (#11) and the citation-
  integrity, calibration, and certification constructions (#07/#08/#09) that ground the
  proved/attested nodes (cross-reference as related applications if filed).
- **Applicant's own public disclosure (NPL — attach capture + date):** the Verified Legal AI
  demo page (https://kojie.works/verified-legal-ai/demo) and this monorepo describing the per-run
  GSN/SACM-aligned assurance-case graph, the proved/attested/self-asserted grounding ladder,
  browser re-verification with a tamper toggle, and GSN/SACM JSON export, first publicly disclosed
  2026-06-23 (see the invention's public disclosure log; one-year U.S. bar date 2027-06-23).
  Capture a dated PDF/screenshot on filing day; the 35 U.S.C. § 102(b)(1)(A) grace period applies
  but the disclosure must still be listed in the IDS.
