# Non-Provisional Utility Application — GP-NP-59 (FAM-ACA)
# ATTESTATION COMPOSITION ALGEBRA EXTENSIONS: TEMPORAL DECAY, CROSS-DOMAIN NORMALIZATION, DEPENDENCY-PROPAGATED FLOORS, FORWARD-INTEGRITY REVOCATION, SELECTIVE PARTIAL ACCUMULATOR PROOF, MUTUAL JOINT ATTESTATION, POLICY-INDEXED SUB-COMPOSITES, RECEIPT CHAIN COMPRESSION, AND REGULATORY MAPPING SUB-COMPOSITES FOR OFFLINE-RE-DERIVABLE TRUST SCORES

> **Attorney/Agent:** Pro se (inventor). **Docket:** GP-NP-59.
> **Relates to:** GP-NP-28 (Attestation Composition Algebra / Trust Monoid — the ⊕ monoid, Merkle
> carrier, no-laundering floor, and adversarial-verifier duality), GP-NP-02 (VeriGate dual-gate),
> GP-NP-01 (CRTA keyed round-trip). This application extends and claims specific systems derived from
> the algebraic foundation of GP-NP-28 that are NOT claimed therein.
>
> **Honesty rules per `_TEMPLATE.md`.** This packet is filing-preparation assistance, not legal advice.

---

## FILING CHECKLIST

- [ ] Utility Patent Application Transmittal (PTO/AIA/15)
- [ ] Application Data Sheet (PTO/AIA/14) — data in PART C
- [ ] Specification + claims + abstract (this PART A)
- [ ] Drawings — `59-aca-extensions-drawings.pdf` (6 sheets; 37 CFR 1.84 compliant)
- [ ] Inventor's Oath or Declaration — PTO/AIA/01
- [ ] Micro-Entity Certification — PTO/SB/15A
- [ ] Fee payment; receipt saved; STATUS.md updated
- [ ] Abstract ≤ 150 words (verify below)
- [ ] Antecedent basis check passed
- [ ] IDS (PTO/SB/08) prepared; file within 3 months of filing date

---

## PART A — SPECIFICATION

### TITLE OF THE INVENTION

ATTESTATION COMPOSITION ALGEBRA EXTENSIONS: TEMPORAL DECAY, CROSS-DOMAIN NORMALIZATION,
DEPENDENCY-PROPAGATED FLOORS, FORWARD-INTEGRITY REVOCATION, SELECTIVE PARTIAL ACCUMULATOR PROOF,
MUTUAL JOINT ATTESTATION, POLICY-INDEXED SUB-COMPOSITES, RECEIPT CHAIN COMPRESSION, AND REGULATORY
MAPPING SUB-COMPOSITES FOR OFFLINE-RE-DERIVABLE TRUST SCORES

---

### CROSS-REFERENCE TO RELATED APPLICATIONS

This application claims priority to and is a continuation-in-part of the co-pending application
directed to deterministic, order-independent composition of cryptographically content-addressed
attestation receipts (Attorney Docket GP-NP-28), the entire disclosure of which is incorporated
herein by reference. The ⊕ composition operator, accumulator structure, Merkle carrier,
no-laundering severity floor, and adversarial-verifier duality defined in GP-NP-28 are used as
foundations herein without re-claiming them. This application is also related to GP-NP-01 (keyed
codeword round-trip attestation) and GP-NP-02 (dual-gate edge attestation system), each incorporated
herein by reference.

---

### STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT

Not applicable.

---

### BACKGROUND OF THE INVENTION

**Field of the Invention.** The present invention relates to verifiable-computing and attestation
systems, and more particularly to nine extension systems that operate over the attestation
composition algebra of related application GP-NP-28 to address temporal validity, cross-organizational
trust normalization, causal dependency propagation, revocation with forward-integrity, selective
disclosure of partial evidence, multi-party quorum attestation, multi-policy simultaneous
sub-compositing, receipt sequence compression, and regulatory-control sub-compositing.

**Problem 1 — Time-Blind Composition.** The composition algebra of GP-NP-28 treats all receipts as
equally valid regardless of when they were emitted. A receipt for a codebook version check performed
30 days ago is composed identically with a receipt emitted one second ago. An attacker who cannot
break a live check may substitute a legitimate but aged receipt from a prior compliant state. A
temporal decay system is needed in which a receipt's effective reliability degrades as a function
of elapsed time since emission, subject to the constraint that the no-laundering floor is preserved
at all ages so that an arbitrarily old receipt does not outvote a fresh hard failure.

**Problem 2 — Incommensurable Domain Floors.** In a federated deployment spanning multiple
organizations or subsystems — each with its own calibrated ε_hard floor and weight scale — direct
composition of domain-local receipt accumulators is mathematically unsound: a receipt with
r = ε_hard_A from domain A is not comparable to one with r = ε_hard_B from domain B when
ε_hard_A ≠ ε_hard_B. A cross-domain normalization that maps domain-local accumulators to a common
floor and scale before composition is needed, with the property that a domain-local hard failure
maps to the global floor in the normalized composite.

**Problem 3 — Independence Assumption Breaks Causal Chains.** The flat-multiset composition of
GP-NP-28 assumes receipts are independent evidence. In practice, receipt B is causally derived from
receipt A when B's verified payload was produced by processing A's verified output. If A is floored
(hard failure), then B's reliability, regardless of its nominal value, cannot exceed A's floor:
the pipeline that produced B's payload was compromised at A. No existing composition operator
propagates such causal floor contamination through a dependency graph.

**Problem 4 — Revocation After Composition.** A receipt may be issued validly and then subsequently
revoked — the signing key was compromised, the codebook version was recalled, or the attesting node
was found tampered. Once a composite root is published, it incorporates the now-revoked receipt.
Without a mechanism to prove forward-integrity — that the composite was valid at the time of
composition and the revocation occurred afterward — any relying party must reject the composite
entirely, destroying the historical integrity record. A time-ordered root chain and revocation
witness mechanism is needed.

**Problem 5 — All-or-Nothing Disclosure.** The offline re-derivation property of GP-NP-28 requires
the verifier to hold all leaf receipt objects to re-derive the root. An auditor who needs to verify
compliance for one regulatory framework must be given all receipts, including those for unrelated
systems. Selective disclosure — proving that a subset of receipts contributed correctly to the root
without disclosing other receipts — is not provided.

**Problem 6 — Single-Party Composition Cannot Express Quorum.** A composite produced by one party
from its own receipts cannot cryptographically express a quorum requirement: "this composite is
valid only if Party A independently passed threshold τ_A AND Party B independently passed τ_B." A
two-party (or multi-party) joint attestation protocol is needed in which each party's sub-composite
is independently evaluated before the joint root is formed, and the joint root is invalid if either
party's sub-composite fails its own threshold.

**Problem 7 — Single Composite Cannot Serve Multiple Policies.** Different downstream consumers of
an attestation may require different subsets of receipts to satisfy different policy thresholds.
Computing a separate composite for each consumer requires exposing all receipts to all consumers.
A policy-indexed structure that simultaneously commits to multiple policy sub-composites from a
single leaf set — so each consumer receives only the receipts relevant to its policy — is not
provided.

**Problem 8 — Unbounded Leaf Growth in Long-Running Chains.** In a continuously-operating system,
the leaf set grows without bound as receipts accumulate over days and months. An offline verifier
must then store and replay the entire history. A receipt chain compression mechanism — replacing a
closed window of k receipts with a single summary receipt that carries their composite accumulator,
proves no-laundering held within the window, and participates in future compositions identically to
the original window — is needed.

**Problem 9 — Flat Composite Obscures Per-Control Evidence.** Regulatory auditors require not merely
a global composite score but proof that a specific regulatory control is satisfied: "provide the
sub-composite over the receipts that evidence CMMC L2 AC.1.001." A flat composite that mixes
receipts for all controls cannot answer a per-control query without exposing all receipts and
requiring the auditor to filter them.

---

### BRIEF SUMMARY OF THE INVENTION

The present invention provides nine extension systems layered over the attestation composition
algebra of GP-NP-28.

**System 1 — Temporal Decay Composition.** Each receipt carries an emission timestamp. When composed
at current time t_now, the effective reliability is attenuated by a decay function φ(Δt, τ_decay)
that equals one at Δt = 0 and decays monotonically toward ε_hard as Δt → ∞, ensuring the
no-laundering floor is preserved at all ages.

**System 2 — Cross-Domain Normalization.** Domain-local receipt accumulators are mapped to a
canonical global accumulator by a normalization function that maps the domain-local reliability
ratio r/ε_hard_i to the global scale r̃/ε_hard_global, preserving the relative ordering of
reliabilities and mapping a domain-local hard failure to the global floor.

**System 3 — DAG Dependency Contamination.** Receipts are annotated with causal dependency edges
forming a directed acyclic graph. When a receipt A is floored, every receipt causally downstream of
A inherits an effective reliability no greater than the composite floor of A's subtree, computed by
a topological traversal of the dependency DAG.

**System 4 — Forward-Integrity with Revocation.** Composite roots are chained in a time-ordered
sequence, each embedding the prior root's hash. A revocation witness proves that a specific receipt
was included in a historical root before the revocation was issued, establishing forward-integrity
of the historical composite.

**System 5 — Selective Partial Accumulator Proof.** Given a disclosed subset of leaf receipts, a
prover generates a partial accumulator proof comprising the disclosed receipts' accumulator and a
Merkle sibling path proving their contribution is correctly embedded in the root, enabling a verifier
to confirm the sub-composite of disclosed receipts without receiving undisclosed receipts.

**System 6 — Mutual Joint Attestation.** Two independent parties each produce a sub-composite
from disjoint receipt sets. A joint root is formed by composing the sub-composites. The joint root
carries quorum certificates asserting that each sub-composite independently passed its own threshold
before the joint root was formed; a joint root without valid quorum certificates is invalid.

**System 7 — Policy-Indexed Sub-Composites.** A policy manifest defines predicates over receipt
proof-obligation identifiers. For each policy, a policy sub-composite accumulator is derived by
composing only the receipts whose proof-obligation identifier satisfies the policy predicate. A
nested Merkle structure commits simultaneously to all policy sub-composites and the global
composite from the same leaf set.

**System 8 — Receipt Chain Compression.** A closed window of k sequential receipts is compressed
into a summary receipt carrying the window's composite accumulator, a snapshot Merkle root of the
window's leaves, a no-laundering validity certificate, and a compression metadata field. The summary
receipt participates in subsequent compositions identically to the original window.

**System 9 — Regulatory Mapping Sub-Composites.** Each receipt's proof-obligation identifier is
extended with a list of regulatory control references. A regulatory accumulator function computes,
for each (framework_id, control_id) pair, the sub-composite of receipts referencing that control.
A compliance manifest commits to all per-control sub-composites and their satisfaction thresholds.

---

### BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING

**FIG. 1** is a system architecture overview showing the nine extension modules layered over the
GP-NP-28 composition core: temporal decay pre-processor, cross-domain normalizer, and DAG
contamination resolver feeding the ⊕ operator; forward-integrity root chain and revocation witness
module; selective partial accumulator proof generator; mutual joint attestation protocol with quorum
gate; policy-indexed sub-composite extractor; receipt chain compressor; and regulatory mapping
sub-composite module — all feeding into the ACASD-CR sovereignty declaration terminal receipt.

**FIG. 2** is a diagram of System 1 (Temporal Decay) showing a receipt timeline with emission
timestamps, the decay function φ(Δt) graph from 1.0 at Δt = 0 to ε_hard as Δt → ∞, and the
resulting attenuated accumulator fed into the ⊕ operator alongside non-decayed receipts.

**FIG. 3** is a diagram of Systems 2 and 3 (Cross-Domain Normalization and DAG Dependency
Contamination): the normalization function mapping domain-local (r_i, ε_hard_i) to global (r̃_i,
ε_hard_global); and the dependency DAG with floor contamination propagation — a floored receipt A
capping all downstream receipt reliabilities in the topological traversal.

**FIG. 4** is a diagram of Systems 4 and 5 (Forward-Integrity Revocation and Selective Partial
Accumulator Proof): the time-ordered root chain R_0 → R_1 → R_k with each root embedding the
previous root's hash; the revocation witness proof showing a receipt was included in R_t before
revocation at t_rev > t; and the Merkle sibling path proof enabling a verifier holding a disclosed
subset to verify its accumulator's contribution to the root.

**FIG. 5** is a diagram of Systems 6 and 7 (Mutual Joint Attestation and Policy-Indexed
Sub-Composites): Party A and Party B each computing sub-composites independently, the quorum gate
asserting both pass thresholds τ_A and τ_B, and the joint root formed by ⊕; and the policy manifest
with predicates over proof-obligation IDs, the per-policy sub-composites computed by filtering the
leaf set, and the nested Merkle structure committing to all policies simultaneously.

**FIG. 6** is a diagram of Systems 8 and 9 (Receipt Chain Compression and Regulatory Mapping
Sub-Composites): the window W = [r_1, …, r_k] compressed into a summary receipt carrying
(Acc(W), snapshot root, validity cert); the compressed receipt participating in future compositions;
and the regulatory mapping table showing (framework_id, control_id) pairs mapped to sub-composites,
the compliance manifest committing all per-control sub-composites.

---

### DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS

The following embodiments presuppose the receipt object, accumulator (S, W), composition operator
⊕, Merkle carrier, no-laundering floor ε_hard, and offline re-derivation property defined in
GP-NP-28 and incorporated herein by reference. All nine systems operate as pre-processors,
post-processors, or parallel projections over the GP-NP-28 composition core without modifying its
fundamental algebraic properties.

---

**I. System 1 — Temporal Decay Composition (ACATD-CR) (FIG. 2)**

Each receipt object is augmented with an emission timestamp t_e (a Unix epoch millisecond recorded
at receipt generation time and committed within the receipt's content-address hash). When a
composition is performed at current time t_now, an attenuation pre-processor computes the
time-elapsed duration Δt = t_now − t_e for each receipt and applies a decay function
φ: [0, ∞) → [ε_hard, 1] satisfying: (i) φ(0) = 1 (no attenuation at emission); (ii) φ is
non-increasing in Δt (older receipts are never amplified); (iii) lim_{Δt → ∞} φ(Δt) = ε_hard
(an infinitely old receipt degrades to the hard floor, the same value a hard failure would assign,
preventing substitution of arbitrarily old receipts to avoid a floor). The effective reliability
fed to the accumulator is r_eff = max(ε_hard, r · φ(Δt, τ_decay)), where r is the nominal
reliability and τ_decay is a configured decay half-life. Because r_eff ≥ ε_hard for all Δt,
the no-laundering floor property of GP-NP-28 is preserved: a temporally attenuated receipt can
never elevate the composite above the bound imposed by any co-present hard-failed receipt.

In the preferred embodiment, φ is exponential: φ(Δt, τ_decay) = exp(−λ · Δt) where
λ = ln(2) / τ_decay and τ_decay is specified per receipt type in a decay policy manifest. The
decay policy is committed within the composition metadata and covered by the Merkle root; a verifier
with the emission timestamps and decay policy can re-derive all attenuated accumulators offline.
The ACATD-CR receipt records the decay function identifier, τ_decay, the emission timestamps used,
and the resulting attenuated accumulators.

---

**II. System 2 — Cross-Domain Normalization (ACAXN-CR) (FIG. 3)**

In a federated deployment, each domain D_i has a configured (ε_hard_i, defaultWeight_i). The
normalization function N_i maps a domain-local receipt accumulator contribution (w_i · ln r_i) to
a normalized contribution (w̃_i · ln r̃_i) in the global domain (ε_hard_global, defaultWeight_global)
by the transform:

```
r̃_i = ε_hard_global ^ ( ln(r_i) / ln(ε_hard_i) )
w̃_i = w_i · ( ln(ε_hard_i) / ln(ε_hard_global) )
```

This ensures: (a) N_i(ε_hard_i) = ε_hard_global — a domain-local hard failure maps to the global
floor; (b) N_i(1) = 1 — a domain-local perfect pass maps to a global perfect pass; (c) the
normalized composite score exp(Σ w̃_i · ln r̃_i / Σ w̃_i) equals the score that would result if
all domains shared the same global floor; and (d) the commutative-monoid homomorphism property is
preserved for normalized accumulators, enabling offline re-derivation. The ACAXN-CR receipt records
the domain identifiers, per-domain normalization parameters, and the canonical global floor applied.

---

**III. System 3 — DAG Dependency Contamination (ACADG-CR) (FIG. 3)**

Each receipt object may carry a set of dependency edges naming the receipt identifiers of receipts
whose verified outputs were consumed to produce the payload that the current receipt attests.
These edges define a directed acyclic graph (DAG) over the receipt set. A topological traversal
(post-order, leaves first) computes a contaminated reliability for each receipt: a receipt with no
incoming dependency edges uses its nominal r; a receipt with at least one dependency edge uses
r_contaminated = min(r, min over all causal ancestors of their composite floor), where the composite
floor of an ancestor is computed by the no-laundering bound formula of GP-NP-28 applied to the
ancestor's sub-DAG. This contaminated reliability is substituted for r in the accumulator
contribution before composition.

The effect is that a hard failure at any node in the dependency DAG bounds the composite score
of all downstream nodes, regardless of their own nominal reliabilities, as a direct implication
of the data-provenance fact that their payloads were derived from a compromised computation.
The ACADG-CR receipt records the DAG adjacency for the composed set, the set of detected
contamination paths, and the resulting contaminated reliabilities applied.

---

**IV. System 4 — Forward-Integrity with Revocation (ACAFI-CR) (FIG. 4)**

Composite roots are organized into a time-ordered sequence R_0, R_1, …, R_k where each root is
computed over the receipts active at time t_i and each root record embeds the SHA-256 hash of the
prior root record (R_0 has a zero-valued predecessor hash), forming a hash-linked sequence. The
root record for R_t includes: the root hash, the composed accumulator, a set of receipt identifiers
included, and the predecessor root hash.

When a receipt r_j is revoked at time t_rev, a revocation record is published containing: the
receipt identifier, the revocation timestamp t_rev, and a signed revocation assertion. A forward-
integrity proof for a historical root R_t (where t < t_rev) consists of: (a) the root record for
R_t; (b) a Merkle inclusion proof showing r_j was a leaf of R_t; (c) the revocation record showing
t_rev > t; and (d) the hash chain connecting R_t to the current root R_k, proving the chain was
not retroactively altered.

Any verifier holding these four components can establish that: the composite at time t included r_j
as a leaf (proven by Merkle inclusion), the composite was formed before the revocation
(t < t_rev), and the chain from R_t to the current root is intact (hash chain). This is forward-
integrity: historical composites are provably valid in the period before revocation even after
revocation. The ACAFI-CR receipt records the root sequence position, predecessor hash, and the
set of revocation records known at composition time.

---

**V. System 5 — Selective Partial Accumulator Proof (ACASP-CR) (FIG. 4)**

Given a composite Merkle root R over leaf receipts L = {r_1, …, r_n}, a prover P holding all
of L generates a selective disclosure proof for a disclosed subset L_sub ⊂ L as follows: (a)
compute Acc(L_sub) = ⊕ over receipts in L_sub; (b) for each r_i ∈ L_sub, generate a standard
Merkle sibling path from the leaf hash of r_i to R; (c) emit a partial accumulator proof package
comprising Acc(L_sub), the set of leaf hashes for L_sub, and the set of Merkle sibling paths.

A verifier V holding only L_sub verifies the package by: (i) for each r_i ∈ L_sub, independently
computing the leaf hash and verifying the sibling path terminates at R; (ii) independently
re-computing Acc(L_sub) from the r_i ∈ L_sub and confirming it matches the prover's Acc(L_sub).
Upon success, V has confirmed that every receipt in L_sub is a genuine leaf of R and their
declared accumulator contributions are correct, without receiving or computing any information
about L \ L_sub. The ACASP-CR receipt records the root R used, the leaf set identifiers of L_sub,
and a commitment to the partial accumulator.

---

**VI. System 6 — Mutual Joint Attestation (ACAMJ-CR) (FIG. 5)**

Two parties A and B each compute a sub-composite C_A = exp(S_A / W_A) over their disjoint receipt
sets L_A and C_B = exp(S_B / W_B) over L_B, independently and without sharing receipts. Each party
generates a quorum certificate: a signed assertion that their own sub-composite satisfies their own
threshold (C_A ≥ τ_A and C_B ≥ τ_B respectively). The two parties then disclose their accumulated
sub-composites (Acc_A, Acc_B) — but not their individual leaf receipts — to a joint composition
service, which computes the joint accumulator Acc_AB = Acc_A ⊕ Acc_B and the joint root by
including the quorum certificates as additional leaves.

The joint composite is valid only if both quorum certificates are present and valid. A verifier of
the joint root can confirm: (i) the joint accumulator correctly reflects both sub-composites; (ii)
Party A independently certified C_A ≥ τ_A; (iii) Party B independently certified C_B ≥ τ_B; and
(iv) neither party's failure can be compensated by the other's passing receipts, because the quorum
check gates the joint root formation, not the final score computation. The ACAMJ-CR receipt records
both sub-composite accumulators, the quorum thresholds, and the quorum certificate hashes.

---

**VII. System 7 — Policy-Indexed Sub-Composites (ACAPX-CR) (FIG. 5)**

A policy manifest P = {P_1, …, P_m} defines, for each policy P_k, a predicate π_k over receipt
proof-obligation identifiers. For each policy P_k, the policy sub-composite accumulator is:

```
Acc_{P_k} = ⊕ { Acc(r_i) : π_k(r_i.proofObligationId) = true }
```

A nested Merkle structure is constructed with the global composite accumulator and all policy
sub-composite accumulators as simultaneous leaves. The root R_nested commits to both the global
composition (via the outer Merkle node) and every policy sub-composite simultaneously. A policy-
specific verifier seeking to confirm policy P_k is satisfied at threshold τ_k: (a) receives only
the receipts r_i such that π_k(r_i.proofObligationId) = true; (b) re-derives Acc_{P_k} from those
receipts; (c) verifies the Merkle inclusion of Acc_{P_k} in R_nested; and (d) confirms
exp(Acc_{P_k}.S / Acc_{P_k}.W) ≥ τ_k. The verifier receives no receipts irrelevant to its policy.
The ACAPX-CR receipt records the policy manifest hash, all per-policy accumulators, and the nested
Merkle root.

---

**VIII. System 8 — Receipt Chain Compression (ACACC-CR) (FIG. 6)**

A window W = [r_1, r_2, …, r_k] of sequential receipts, chronologically ordered by emission
timestamp and closed (no new receipts will be appended to the window), is compressed into a summary
receipt r_W as follows: (a) compute the window composite accumulator Acc(W) = ⊕ over all r_i in W;
(b) compute the window snapshot Merkle root M_W over the leaf hashes of all r_i; (c) compute a
no-laundering validity certificate asserting that the no-laundering floor property held throughout W
(by checking, for each hard-failed receipt in W, that the window composite satisfies the
no-laundering bound); (d) record the window boundaries [t_first, t_last] and receipt count k.

The summary receipt r_W participates in subsequent compositions by contributing its Acc(W) directly
via the ⊕ operator, identically to composing all k individual receipts. The snapshot Merkle root M_W
allows any verifier holding the original k receipts to verify the summary by recomputing Acc(W) and
M_W and confirming they match. Compression is lossless with respect to the composite score but
prevents the original k leaves from being required for future compositions. The ACACC-CR receipt
records Acc(W), M_W, k, the time window, and the no-laundering validity certificate.

---

**IX. System 9 — Regulatory Mapping Sub-Composites (ACARM-CR) (FIG. 6)**

Each receipt object's proof-obligation identifier is extended with a regulatory controls field: a
list of (framework_id, control_id) pairs, where framework_id identifies a compliance framework
(e.g., "CMMC-L2", "FedRAMP-Moderate", "NERC-CIP", "NIST-AI-RMF") and control_id identifies a
specific control within that framework (e.g., "AC.1.001", "AC-2", "CIP-007-6 R2"). The regulatory
accumulator function agg_reg(L, F, C) computes:

```
Acc_{F,C} = ⊕ { Acc(r_i) : (F, C) ∈ r_i.regulatoryControls }
```

A compliance manifest M_reg maps each (framework_id, control_id) pair to its sub-composite
accumulator, a configured satisfaction threshold τ_{F,C}, and a boolean satisfied flag indicating
whether exp(Acc_{F,C}.S / Acc_{F,C}.W) ≥ τ_{F,C}. The manifest is itself Merkle-committed alongside
the global composite root, so the per-control satisfaction claims are tamper-evident and derivable
offline by any party holding the receipts for the relevant controls.

An auditor seeking evidence for a specific control (F, C) receives only the receipts whose
regulatoryControls field includes (F, C), re-derives Acc_{F,C}, and verifies the Merkle inclusion
of the compliance manifest in the global root. The ACARM-CR receipt records the framework mapping,
all per-control accumulators, the compliance manifest hash, and the global root incorporating the
manifest.

---

**X. ACASD-CR — Attestation Composition Algebra Sovereignty Declaration**

The ACASD-CR receipt is the terminal receipt of the FAM-ACA family, binding all nine extension
systems into a single sovereignty declaration:

```
ACASD-CR = SHA-256(
  ACATD-CR  ∥  temporal decay accumulator
  ACAXN-CR  ∥  cross-domain normalization parameters
  ACADG-CR  ∥  DAG contamination paths
  ACAFI-CR  ∥  forward-integrity chain head
  ACASP-CR  ∥  selective disclosure root
  ACAMJ-CR  ∥  joint quorum certificates
  ACAPX-CR  ∥  policy-indexed nested root
  ACACC-CR  ∥  compression window summary
  ACARM-CR  ∥  regulatory compliance manifest
)
```

The ACASD-CR receipt serves as the entry point for any independent verifier seeking to audit the
complete composition algebra implementation, providing a single content-addressed handle from which
all nine extension receipts, and transitively the GP-NP-28 base composition, are derivable offline.

---

### CLAIMS

What is claimed is:

1.  A computer-implemented method for temporally-decayed attestation composition, comprising:
    augmenting each of a plurality of receipt objects with an emission timestamp committed within
    a content-address hash of the receipt object; at a composition time, computing, for each
    receipt object, a time-elapsed duration equal to a difference between the composition time and
    the emission timestamp; applying a decay function to the nominal reliability value of each
    receipt object, the decay function mapping time-elapsed duration and a decay half-life to an
    effective reliability value, wherein the decay function equals one at zero elapsed time, is
    non-increasing in elapsed time, and approaches a hard floor value from above as elapsed time
    increases without bound; clamping each effective reliability value to at least the hard floor
    value; and composing the resulting effective reliability values using an associative,
    commutative, unital accumulator operator to produce a composite score, wherein the
    no-laundering property of the composite is preserved at all elapsed times.

2.  The method of claim 1, wherein the decay function is exponential: φ(Δt) = exp(−(ln 2 / τ) · Δt)
    where τ is the configured decay half-life, the decay function is committed in a decay policy
    manifest covered by a Merkle root over the composed receipts, and a verifier holding emission
    timestamps and the decay policy manifest re-derives all effective reliability values offline.

3.  A computer-implemented method for cross-domain normalization of attestation accumulators,
    comprising: maintaining, for each of a plurality of attestation domains, a domain-local hard
    floor value and a domain-local weight scale; for each receipt object originating in a domain,
    applying a normalization function that maps the domain-local reliability value and domain-local
    hard floor to a normalized reliability value and normalized weight in a global domain having a
    global hard floor, the normalization function satisfying: (i) a domain-local hard failure maps
    to the global hard floor; (ii) a domain-local perfect pass maps to one; and (iii) the
    commutative-monoid accumulator homomorphism is preserved for the normalized accumulators;
    and composing the normalized accumulators using the accumulator operator.

4.  A computer-implemented method for dependency-propagated floor contamination in attestation
    composition, comprising: annotating each receipt object with a set of causal dependency edge
    identifiers naming prior receipt objects whose verified outputs were consumed in producing
    the payload attested by the current receipt object, the dependency edges defining a directed
    acyclic graph over the receipt set; performing a topological traversal of the dependency graph
    in post-order, computing for each receipt object a contaminated reliability equal to a minimum
    of the nominal reliability and a minimum over all causal ancestors of their respective composite
    floor values computed by a no-laundering bound formula; and composing the contaminated
    reliability values using the accumulator operator, such that a hard failure in any ancestor
    receipt bounds the composite contribution of all causally downstream receipts.

5.  The method of claim 4, wherein the no-laundering bound formula for an ancestor receipt
    computes a composite floor as an exponential of a ratio of the ancestor's weight times the
    logarithm of the hard floor to the sum of weights of the ancestor's sub-graph, and the
    contaminated reliability of each downstream receipt is set to a minimum of the nominal
    reliability and this computed floor.

6.  A computer-implemented method for forward-integrity attestation with receipt revocation,
    comprising: maintaining a time-ordered sequence of composite root records, each root record
    comprising a root hash over a Merkle tree of leaf receipt objects, a composed accumulator,
    a set of receipt identifiers included, and a SHA-256 hash of the immediately preceding root
    record; when a receipt is revoked, recording a revocation record comprising the receipt
    identifier and revocation timestamp; and generating a forward-integrity proof for a historical
    root record comprising: a Merkle inclusion proof that the revoked receipt was a leaf of the
    historical root record, the revocation record demonstrating the revocation timestamp is later
    than the historical root record's timestamp, and a hash chain connecting the historical root
    record to the current root record, proving the chain was not retroactively altered.

7.  The method of claim 6, wherein a verifier holding the forward-integrity proof confirms that
    the historical composite was valid at the time of composition without requiring replay of the
    producing pipeline and without invalidating the historical composite record due to the
    subsequent revocation.

8.  A computer-implemented method for selective partial accumulator proof, comprising: constructing,
    by a prover holding a full set of leaf receipt objects committed in a composite Merkle root,
    a partial accumulator proof for a disclosed subset by: computing a disclosed sub-composite
    accumulator by applying the accumulator operator to the disclosed subset of receipt objects;
    generating, for each receipt object in the disclosed subset, a Merkle sibling path from the
    receipt object's leaf hash to the composite root; and emitting a partial accumulator proof
    package comprising the disclosed sub-composite accumulator and the Merkle sibling paths;
    and verifying, by a verifier holding only the disclosed subset, the partial accumulator proof
    package by: independently recomputing each leaf hash, confirming each sibling path terminates
    at the composite root, and independently recomputing the disclosed sub-composite accumulator
    and confirming it matches the prover's claimed value, without requiring or receiving any
    undisclosed receipt object.

9.  A computer-implemented method for mutual joint attestation with quorum certificates, comprising:
    computing, by a first party, a first sub-composite accumulator from a first disjoint set of
    receipt objects and generating a first quorum certificate asserting the first sub-composite
    satisfies a first threshold; computing, by a second party independently, a second sub-composite
    accumulator from a second disjoint set of receipt objects and generating a second quorum
    certificate asserting the second sub-composite satisfies a second threshold; forming a joint
    composite root by applying the accumulator operator to the first and second sub-composite
    accumulators and including both quorum certificates as leaves; and invalidating the joint
    composite root when either quorum certificate is absent or invalid, such that neither party's
    passing receipts compensate for the other party's failure of its own threshold.

10. A computer-implemented method for policy-indexed sub-composites from a single leaf set,
    comprising: defining a policy manifest specifying, for each of a plurality of policies, a
    predicate over proof-obligation identifiers of receipt objects; for each policy, computing a
    policy sub-composite accumulator by applying the accumulator operator to the subset of receipt
    objects whose proof-obligation identifiers satisfy the policy predicate; constructing a nested
    Merkle structure committing simultaneously to a global composite accumulator and every policy
    sub-composite accumulator as simultaneous leaves; and enabling a policy-specific verifier
    receiving only the receipts whose proof-obligation identifiers satisfy that policy's predicate
    to: re-derive the policy sub-composite accumulator, verify its Merkle inclusion in the nested
    root, and confirm the policy threshold is satisfied, without receiving receipts irrelevant to
    the policy.

11. The method of claim 10, wherein the proof-obligation identifier of each receipt object is
    a structured identifier naming both a formal property discharged by the check and a list of
    regulatory control references, and wherein the policy predicate tests membership of a
    (framework_id, control_id) pair in the regulatory control references field.

12. A computer-implemented method for receipt chain compression, comprising: selecting a closed
    window of a plurality of sequential receipt objects ordered by emission timestamp;
    computing a window composite accumulator by applying the accumulator operator to all receipt
    objects in the window; computing a window snapshot Merkle root over leaf hashes of all receipt
    objects in the window; computing a no-laundering validity certificate asserting that for each
    hard-failed receipt in the window, the window composite satisfies the no-laundering bound;
    forming a summary receipt comprising the window composite accumulator, the window snapshot
    Merkle root, the no-laundering validity certificate, and the window boundaries; and
    composing the summary receipt in subsequent compositions by contributing the window composite
    accumulator via the accumulator operator, identically to composing all original window receipt
    objects.

13. The method of claim 12, wherein a verifier holding the original window receipt objects verifies
    the summary receipt by independently recomputing the window composite accumulator and the
    window snapshot Merkle root and confirming they match the summary receipt's declared values.

14. A computer-implemented method for regulatory mapping sub-composites, comprising: extending
    the proof-obligation identifier of each receipt object with a regulatory controls field
    specifying a list of (framework_id, control_id) pairs; for each (framework_id, control_id)
    pair present across the receipt set, computing a regulatory sub-composite accumulator by
    applying the accumulator operator to the subset of receipts whose regulatory controls field
    includes that pair; constructing a compliance manifest mapping each (framework_id, control_id)
    pair to its regulatory sub-composite accumulator and a configured satisfaction threshold;
    Merkle-committing the compliance manifest alongside the global composite root; and enabling a
    regulatory auditor receiving only the receipts whose regulatory controls field includes a
    specific (framework_id, control_id) pair to re-derive that pair's regulatory sub-composite
    accumulator and verify its Merkle inclusion in the compliance manifest root.

15. The method of claim 14, wherein the compliance manifest further records a boolean satisfied
    flag for each (framework_id, control_id) pair indicating whether the exponential of the ratio
    of the regulatory sub-composite accumulator's first component to its second component meets
    or exceeds the configured satisfaction threshold.

16. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to: apply a temporal decay function to receipt object reliability values based
    on emission timestamps, preserving a no-laundering floor; normalize receipt objects from
    heterogeneous attestation domains to a common floor and weight scale using a normalization
    function that maps domain-local hard failures to a global floor; propagate floor contamination
    through a dependency directed acyclic graph over receipt objects; maintain a hash-chained
    time-ordered sequence of composite root records enabling forward-integrity proofs for
    historical composites after receipt revocation; generate selective partial accumulator proofs
    enabling disclosure of sub-composite contributions without disclosing all leaf receipts;
    enforce quorum certificates in a mutual joint attestation protocol; compute policy-indexed
    sub-composites from a single leaf set under a policy manifest; compress sequential receipt
    windows into summary receipts; and compute per-regulatory-control sub-composites from
    extended proof-obligation identifiers.

17. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause performance of any one of the methods of claims 1, 3, 4, 6, 8, 9,
    10, 12, or 14.

---

### ABSTRACT OF THE DISCLOSURE

Nine extension systems layer over an attestation composition algebra foundation to address temporal
validity, cross-domain comparability, causal contamination, revocation integrity, selective
disclosure, quorum attestation, policy-indexed compositing, historical compression, and regulatory
evidence. A temporal decay pre-processor attenuates receipt reliability with age while preserving
the no-laundering floor. A cross-domain normalizer maps incommensurable domain floors to a global
scale. A DAG traversal propagates floor contamination through causal receipt dependencies. A
hash-chained root sequence enables forward-integrity proofs after revocation. A selective partial
accumulator proof allows subset disclosure without exposing all leaves. A mutual joint attestation
protocol enforces per-party quorum certificates. Policy-indexed sub-compositing derives per-policy
accumulators from a single leaf set. Receipt chain compression replaces historical windows with
summary receipts. Regulatory mapping sub-composites provide per-control evidence from extended
proof-obligation identifiers.

*(Abstract: 120 words)*

---

## PART B — DRAWINGS (6 sheets; file as `59-aca-extensions-drawings.pdf`)

- FIG. 1: System overview — nine ACA extension modules feeding the ⊕ composition core and terminating in ACASD-CR
- FIG. 2: Temporal decay — emission timestamps, φ(Δt) decay graph, attenuated accumulator
- FIG. 3: Cross-domain normalization map + DAG dependency contamination traversal
- FIG. 4: Forward-integrity root chain + revocation witness + selective partial accumulator proof
- FIG. 5: Mutual joint attestation with quorum gate + policy-indexed nested Merkle sub-composites
- FIG. 6: Receipt chain compression window + regulatory mapping compliance manifest

Total drawing sheets: **6**. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA

- **Title:** (as above)
- **Inventor:** James Michael Collins — 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-59
- **Domestic benefit:** Relates to GP-NP-28 (provisional + non-provisional, filed 2026-07-07)
- **Drawing sheets:** 6 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — DO NOT file)*

**§101 eligibility.** As with GP-NP-28, do NOT rest eligibility on the algebraic constructs
alone. Anchor to the concrete systems: the emission-timestamp-committed receipt object with its
decay function committed in a manifest covered by the Merkle root (System 1); the normalization
function applied to content-addressed accumulator objects from named domain configurations (System 2);
the DAG adjacency recorded in receipt content-address fields with topological traversal producing
contaminated accumulators (System 3); the hash-linked root sequence providing machine-verifiable
forward-integrity after revocation (System 4); the Merkle sibling path proof package enabling
offline verification of subset disclosure (System 5); the quorum certificates as Merkle leaves
gating joint root validity (System 6); the nested Merkle structure committing to policy sub-composites
simultaneously (System 7); the summary receipt carrying a snapshot Merkle root and validity
certificate (System 8); and the compliance manifest Merkle-committed alongside the global root
(System 9). Each system provides a concrete technical effect beyond the mathematical abstraction.

**Why non-obvious (KSR-proof).** GP-NP-28 establishes the algebraic foundation but expressly leaves
all nine extension dimensions open. No prior art: (a) combines receipt temporal decay with the
no-laundering floor guarantee (the floor constraint on decay is non-obvious — absent it, old
receipts remain at their nominal value and violate the security model); (b) addresses incommensurable
domain floors via a normalization that provably maps local hard failures to a global floor; (c)
propagates floor contamination causally through a DAG of receipt objects; (d) provides revocation
forward-integrity via a hash-chained root sequence and Merkle inclusion proof; (e) generates
selective partial accumulator proofs enabling verifiable subset disclosure; (f) enforces cross-party
quorum via quorum certificates as Merkle leaves; (g) commits to multiple policy sub-composites
simultaneously in a nested Merkle structure from a single leaf set; (h) compresses sequential
receipt windows into summary receipts preserving no-laundering with a snapshot Merkle root and
validity certificate; or (i) extends proof-obligation identifiers with regulatory control references
enabling per-control sub-composite derivation with compliance manifest commitment.

---

## PART E — IDS REFERENCES

- GP-NP-28 (co-pending; Attestation Composition Algebra / Trust Monoid)
- GP-NP-01, GP-NP-02 (co-pending; CRTA and VeriGate dual-gate)
- Trust / reputation aggregation and score-combination literature
- Merkle tree authentication and content-provenance (C2PA)
- Verifiable credentials / selective disclosure (W3C VC Data Model, BBS+ signatures)
- Remote attestation: TPM 2.0, DICE/RIOT, IEEE 802.1AR
- NIST SP 800-137 (ISCM) and NIST AI RMF 2.0 for regulatory-mapping context
- Applicant's own public disclosures (§102(b)(1)(A) grace period applies; attach dated PDF)
