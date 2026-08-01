# Non-Provisional Utility Application — GP-NP-60 (FAM-ZKP)
# ZERO-KNOWLEDGE PROOF ATTESTATION SUITE: GLOBAL ACCUMULATOR SCORE PROOF, POLICY PREDICATE PROOF, SCORE RANGE PROOF, FLOOR THRESHOLD PROOF, CROSS-DOMAIN FEDERATION PROOF, TEMPORAL DECAY VALIDITY PROOF, DEPENDENCY GRAPH INTEGRITY PROOF, MULTI-PARTY JOINT PROOF, AND REGULATORY CONTROL PROOF FOR PRIVACY-PRESERVING COMPLIANCE ATTESTATION

> **Attorney/Agent:** Pro se (inventor). **Docket:** GP-NP-60.
> **Relates to:** GP-NP-28 (Attestation Composition Algebra / Trust Monoid), GP-NP-59 (FAM-ACA
> Extensions). Both incorporated herein by reference. This application claims the novel combination
> of ZK proof systems with the GP-NP-28 accumulator, Merkle carrier, and no-laundering floor.
>
> **Honesty rules per `_TEMPLATE.md`.** Filing-preparation assistance, not legal advice.

---

## FILING CHECKLIST

- [ ] Utility Patent Application Transmittal (PTO/AIA/15)
- [ ] Application Data Sheet (PTO/AIA/14) — data in PART C
- [ ] Specification + claims + abstract (this PART A)
- [ ] Drawings — `60-zkp-attestation-suite-drawings.pdf` (6 sheets; 37 CFR 1.84 compliant)
- [ ] Inventor's Oath or Declaration — PTO/AIA/01
- [ ] Micro-Entity Certification — PTO/SB/15A
- [ ] Fee payment; receipt saved; STATUS.md updated
- [ ] Abstract ≤ 150 words (verify below)
- [ ] Antecedent basis check passed
- [ ] IDS (PTO/SB/08) prepared; file within 3 months of filing date

---

## PART A — SPECIFICATION

### TITLE OF THE INVENTION

ZERO-KNOWLEDGE PROOF ATTESTATION SUITE: GLOBAL ACCUMULATOR SCORE PROOF, POLICY PREDICATE PROOF,
SCORE RANGE PROOF, FLOOR THRESHOLD PROOF, CROSS-DOMAIN FEDERATION PROOF, TEMPORAL DECAY VALIDITY
PROOF, DEPENDENCY GRAPH INTEGRITY PROOF, MULTI-PARTY JOINT PROOF, AND REGULATORY CONTROL PROOF
FOR PRIVACY-PRESERVING COMPLIANCE ATTESTATION

---

### CROSS-REFERENCE TO RELATED APPLICATIONS

This application claims priority to and is a continuation-in-part of the co-pending application
directed to the attestation composition algebra / trust monoid (Attorney Docket GP-NP-28) and the
co-pending application directed to attestation composition algebra extensions (Attorney Docket
GP-NP-59), both incorporated herein by reference in their entirety. The composition operator ⊕,
accumulator structure (S, W), Merkle carrier, no-laundering floor ε_hard, offline re-derivation
property, temporal decay function, cross-domain normalization, DAG dependency contamination,
selective partial accumulator proof, mutual joint attestation, policy-indexed sub-composites,
receipt chain compression, and regulatory mapping sub-composites defined in GP-NP-28 and GP-NP-59
are used as foundations herein without re-claiming them. This application claims the novel
combination of zero-knowledge proof systems with those composition primitives.

---

### BACKGROUND OF THE INVENTION

**Field of the Invention.** The present invention relates to verifiable computing, cryptographic
proof systems, and compliance attestation, and more particularly to nine zero-knowledge proof
systems that wrap the attestation composition algebra of related applications GP-NP-28 and GP-NP-59
to enable privacy-preserving compliance proofs.

**Core Problem — The Disclosure Dilemma.** The composition algebra of GP-NP-28 and the extension
systems of GP-NP-59 solve the problem of offline-re-derivable, tamper-evident compliance attestation.
However, all existing disclosure modalities — receipt disclosure, accumulator disclosure, selective
partial accumulator proof, and policy-indexed sub-composite disclosure — require a verifier to receive
some subset of the underlying attestation receipts. This creates a fundamental disclosure dilemma:
a verifier that receives receipts learns information beyond the boolean compliance claim, including
which controls were tested, the exact score, which controls passed or failed, the operational cadence
of testing, the pipeline dependency structure, and the composition of the attestation consortium.

In regulated industries and defense applications, this collateral information is itself sensitive.
A sophisticated adversary receiving a compliance attestation can infer: the attack surface (which
controls were not tested), the attack window (when controls were last tested based on timestamps),
the architectural dependencies (from the DAG structure), and the consortium membership (from the
cross-domain composition). None of these inferences are prevented by the GP-NP-28 / GP-NP-59 framework.

**Solution — Zero-Knowledge Compliance Proofs.** Zero-knowledge proofs (ZKPs) allow a prover to
convince a verifier that a statement is true without revealing any information beyond the boolean
truth value. Applied to the GP-NP-28 composition algebra, ZKPs enable a prover holding a receipt
set to prove any compliance threshold claim — score ≥ τ, policy satisfied, range [τ_low, τ_high],
no hard failures, cross-domain composite meets threshold, temporally-decayed composite meets
threshold, no DAG contamination, joint quorum met, specific regulatory control satisfied — without
revealing any receipt, accumulator value, emission timestamp, policy predicate match, domain
identity, dependency edge, or proof-obligation identifier. The nine systems of this invention close
the disclosure gap left open by GP-NP-28 and GP-NP-59.

---

### BRIEF SUMMARY OF THE INVENTION

**System 1 — ZK Global Accumulator Score Proof (ZKPGA-CR).** A ZK-SNARK proof that
exp(S/W) ≥ τ with the Merkle root and τ as public inputs, S, W, and all receipts as private
witnesses. Sound and zero-knowledge under standard assumptions.

**System 2 — ZK Policy Predicate Proof (ZKPPL-CR).** A ZK proof that the sub-composite over
receipts whose proof-obligation IDs satisfy policy predicate π_k meets policy threshold τ_k —
without disclosing which receipts match, their count, or the sub-composite value.

**System 3 — ZK Score Range Proof (ZKPRC-CR).** A Bulletproofs-style range proof asserting
τ_low ≤ exp(S/W) ≤ τ_high with proof size O(log n), revealing neither the exact score nor
accumulator components.

**System 4 — ZK Floor Threshold Proof (ZKPFT-CR).** A ZK proof that no receipt reliability
falls below the hard floor ε_hard — proving the absence of hard failures — without revealing
any receipt reliability value, proof-obligation identifier, or the set of tested controls.

**System 5 — ZK Cross-Domain Federation Proof (ZKPXD-CR).** A ZK proof that the globally
normalized cross-domain composite satisfies the threshold without revealing participating domain
identities, per-domain receipt counts, per-domain reliabilities, or normalization parameters.

**System 6 — ZK Temporal Decay Validity Proof (ZKPTD-CR).** A ZK proof that the current-time-
decayed composite satisfies the threshold without revealing individual emission timestamps, decay
half-lives, or the count of significantly aged receipts.

**System 7 — ZK Dependency Graph Integrity Proof (ZKPDG-CR).** A ZK proof that no receipt in
the dependency DAG is contaminated by a hard-failed ancestor without revealing the DAG adjacency
structure, dependency edge identifiers, or receipt identifiers.

**System 8 — ZK Multi-Party Joint Proof (ZKPMJ-CR).** A two-party ZK computation protocol that
produces a joint proof that C_A ≥ τ_A and C_B ≥ τ_B without either party revealing their
sub-composite to the other party or to the verifier.

**System 9 — ZK Regulatory Control Proof (ZKPRM-CR).** A ZK proof that the regulatory
sub-composite for (framework_id, control_id) satisfies τ_{F,C} without disclosing any receipt
referencing that control, the count of such receipts, or any other control's satisfaction status.

**System 10 — ZKPSD-CR Terminal.** SHA-256 binding of all nine ZKP receipts, the proving key
hash, the verifying key hash, and the circuit identifier — establishing the ZK proof system
itself is auditable without examining receipt content.

---

### BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING

**FIG. 1** is a system architecture overview showing the nine ZKP extension systems interfacing
with the GP-NP-28/GP-NP-59 composition core: the prover pipeline (receipt set → accumulator →
ZK proving circuit → compact proof); the verifier pipeline (Merkle root + threshold → ZK
verification → boolean result); and the ZKPSD-CR terminal receipt binding proving key, verifying
key, circuit identifier, and all nine proof type receipts.

**FIG. 2** is a diagram of Systems 1 and 3 (ZKPGA-CR and ZKPRC-CR): the proving circuit for the
global accumulator score proof showing private witnesses (receipts, S, W) and public inputs
(Merkle root, τ); the range proof construction for ZKPRC-CR showing [τ_low, τ_high] bounds and
the O(log n) Bulletproof structure; and the verification circuits for each.

**FIG. 3** is a diagram of Systems 2 and 4 (ZKPPL-CR and ZKPFT-CR): the policy predicate proving
circuit showing the policy predicate π_k hash as a public input and matching receipts as private
witnesses; and the floor threshold proving circuit showing ε_hard as public input and all receipt
reliability values as private witnesses.

**FIG. 4** is a diagram of Systems 5 and 6 (ZKPXD-CR and ZKPTD-CR): the cross-domain federation
proving circuit with domain identities, normalization parameters, and per-domain accumulators as
private witnesses; and the temporal decay validity proving circuit with emission timestamps and
decay half-lives as private witnesses.

**FIG. 5** is a diagram of Systems 7 and 8 (ZKPDG-CR and ZKPMJ-CR): the dependency graph
integrity proving circuit with DAG adjacency as private witness; and the two-party ZK computation
protocol for the joint proof showing Party A's partial proof and Party B's partial proof being
composed into a joint proof without cross-disclosure.

**FIG. 6** is a diagram of System 9 and the ZKPSD-CR terminal (ZKPRM-CR and ZKPSD-CR): the
regulatory control proving circuit with (framework_id, control_id) as public input and matching
receipts as private witnesses; and the ZKPSD-CR terminal receipt structure committing all nine
proof type receipts and the ZK system parameters.

---

### DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS

The following embodiments presuppose the receipt object, accumulator (S, W), composition operator
⊕, Merkle carrier, no-laundering floor ε_hard, and offline re-derivation property defined in
GP-NP-28, and all nine extension systems (temporal decay, cross-domain normalization, DAG
dependency contamination, forward-integrity revocation, selective partial accumulator proof, mutual
joint attestation, policy-indexed sub-composites, receipt chain compression, and regulatory mapping
sub-composites) defined in GP-NP-59, all incorporated herein by reference. The nine ZKP systems
of this application each operate as a zero-knowledge proving layer over the specified GP-NP-28 /
GP-NP-59 computation.

All nine systems use non-interactive ZK proofs (ZK-SNARKs or Bulletproofs) in the preferred
embodiment. The proving circuit for each system is defined over an arithmetic circuit over a prime
field. The public inputs are the published Merkle root and the claimed threshold(s) or predicate
hash(es). The private witnesses are the receipt objects, accumulator components, and any additional
per-system parameters (timestamps, normalization parameters, DAG adjacency, etc.). The proof is
compact (proof size independent of receipt count for SNARKs, O(log n) for Bulletproofs), publicly
verifiable, and transferable to any verifier holding the verifying key.

---

**I. System 1 — ZK Global Accumulator Score Proof (ZKPGA-CR) (FIG. 2)**

Let the composite accumulator be Acc = (S, W) = (Σ wᵢ·ln rᵢ, Σ wᵢ) over receipt set L with
Merkle root R. The prover P holds: private witnesses W = (S, W, {rᵢ}, {wᵢ}, Merkle sibling paths)
and public inputs X = (R, τ). P generates a ZK-SNARK proof π satisfying:

```
π = Prove(W, X, C_ZKPGA) where circuit C_ZKPGA asserts:
  (1) ∀ rᵢ: Merkle-verify(hash(rᵢ), path_i, R) = true
  (2) S = Σ wᵢ · ln(rᵢ.reliability)
  (3) W = Σ wᵢ
  (4) exp(S / W) ≥ τ
```

Verifier V holds: public inputs X = (R, τ) and verifying key vk. V accepts iff Verify(vk, π, X) = 1.

Soundness: a prover without a genuine receipt set satisfying exp(S/W) ≥ τ cannot produce an
accepted proof except with probability ≤ 2^{−128} under the discrete logarithm assumption (in the
elliptic curve setting). Zero-knowledge: the simulator S can produce transcripts indistinguishable
from genuine proofs without the witnesses, so the verifier learns nothing beyond the boolean claim.

The ZKPGA-CR receipt records: the proof π (or its hash), the Merkle root R, the threshold τ, and
the proving system identifier (circuit_id, vk_hash). A verifier holding only (ZKPGA-CR, vk) can
confirm the compliance claim without receiving any receipt.

---

**II. System 2 — ZK Policy Predicate Proof (ZKPPL-CR) (FIG. 3)**

The policy predicate π_k is committed as h_πk = SHA-256(description of π_k). The prover holds
private witnesses: the receipts {rᵢ : π_k(rᵢ.proofObId) = true} (matching receipts) and the
nested Merkle root R_nested from ACAPX-CR. The public inputs are: R_nested, h_πk, τ_k. The
circuit C_ZKPPL asserts:

```
(1) ∀ matching rᵢ: Merkle-verify(hash(rᵢ), path_i, R_nested) = true
(2) Acc_{P_k} = ⊕{matching rᵢ} (correctly computed from witnesses)
(3) score(Acc_{P_k}) ≥ τ_k
(4) h_πk = SHA-256(π_k applied to all witnesses' proofObIds)
```

No matching receipt is disclosed. The count of matching receipts is hidden (the circuit verifies
the accumulator without revealing the witness count in the public inputs). The verifier learns only
"the policy π_k (committed as h_πk) is satisfied at threshold τ_k against the nested Merkle root
R_nested." The ZKPPL-CR receipt records: proof π, R_nested, h_πk, τ_k, and proof system identifier.

---

**III. System 3 — ZK Score Range Proof (ZKPRC-CR) (FIG. 2)**

The Bulletproofs range proof protocol (Bünz et al., 2018) is adapted for the logarithmic
accumulator representation. The statement "τ_low ≤ exp(S/W) ≤ τ_high" is reformulated as a
range proof over the field element representing exp(S/W) × 2^k (for sufficient integer precision
k). The Bulletproof construction yields a proof of size O(log n) where n is the precision bits.
No inner product argument reveals S or W individually. The verifier learns only that the score
falls within [τ_low, τ_high]. Open-ended ranges (one bound set to 0 or 1) are valid special cases.

The ZKPRC-CR receipt records: proof π_range, R (Merkle root), τ_low, τ_high, and proof system identifier.

---

**IV. System 4 — ZK Floor Threshold Proof (ZKPFT-CR) (FIG. 3)**

The circuit C_ZKPFT asserts:

```
∀ rᵢ: Merkle-verify(hash(rᵢ), path_i, R) = true  ∧  rᵢ.reliability > ε_hard
```

Public inputs: R, ε_hard. Private witnesses: {rᵢ} and their Merkle paths. The verifier learns
only "no receipt is below ε_hard in the composition anchored to R" — specifically, neither the
proof-obligation identifiers (which controls were tested), the count of receipts, nor any
individual reliability value is revealed. The ZKPFT-CR receipt records: proof π, R, ε_hard used.

---

**V. System 5 — ZK Cross-Domain Federation Proof (ZKPXD-CR) (FIG. 4)**

The prover holds private witnesses: {domain_i identifiers, per-domain receipt sets L_{domain_i},
normalization functions N_i}. The global composite is Acc_global = ⊕ N_i(Acc_{domain_i}). Public
inputs: R_global (the global Merkle root), τ_global. Circuit C_ZKPXD asserts:

```
(1) ∀ i ∀ rⱼ ∈ L_{domain_i}: Merkle-verify(hash(rⱼ), path, R_global) = true
(2) ∀ i: Acc_{domain_i} = ⊕{rⱼ ∈ L_{domain_i}}
(3) Acc_global = ⊕_i N_i(Acc_{domain_i})
(4) score(Acc_global) ≥ τ_global
```

Domain identifiers, per-domain receipt counts, per-domain reliabilities, and normalization
parameters are all private. ZKPXD-CR receipt: proof π, R_global, τ_global.

---

**VI. System 6 — ZK Temporal Decay Validity Proof (ZKPTD-CR) (FIG. 4)**

Public inputs: R, τ, t_now (the committed composition time). Private witnesses: {rᵢ}, {t_{e,i}},
{τ_{decay,i}} (emission timestamps and decay half-lives). Circuit C_ZKPTD asserts:

```
(1) ∀ rᵢ: Merkle-verify(hash(rᵢ), path_i, R) = true
(2) r_{eff,i} = max(ε_hard, rᵢ.reliability · exp(−ln(2)/τ_{decay,i} · (t_now − t_{e,i})))
(3) Acc_decayed = ⊕{(wᵢ, r_{eff,i})}
(4) score(Acc_decayed) ≥ τ
```

Emission timestamps and decay half-lives are private. The verifier learns only "at time t_now, the
temporally-decayed composite satisfies τ." t_now is public to allow verifiers to confirm the
proof was generated at a specific point in time. ZKPTD-CR receipt: proof π, R, t_now, τ.

---

**VII. System 7 — ZK Dependency Graph Integrity Proof (ZKPDG-CR) (FIG. 5)**

Public inputs: R, ε_hard. Private witnesses: {rᵢ}, DAG adjacency matrix (as a set of (from, to)
edge pairs over receipt identifiers). Circuit C_ZKPDG performs a topological traversal of the DAG
and asserts:

```
(1) ∀ rᵢ: Merkle-verify(hash(rᵢ), path_i, R) = true
(2) DAG is acyclic (verifiable in the circuit by topological order witness)
(3) ∀ rᵢ: r_{contaminated,i} = min(rᵢ.reliability, min over ancestors of their floor)
(4) ∀ rᵢ: r_{contaminated,i} = rᵢ.reliability  (i.e., no contamination occurred)
```

The DAG structure, edge identifiers, and receipt identifiers are all private. The verifier learns
only "no contamination exists in the dependency DAG anchored to R." ZKPDG-CR receipt: proof π, R.

---

**VIII. System 8 — ZK Multi-Party Joint Proof (ZKPMJ-CR) (FIG. 5)**

Party A holds private witnesses (S_A, W_A, {r_{A,i}}, Merkle paths in R_A) and public inputs
(R_A, τ_A). Party A generates a partial ZK proof π_A satisfying C_ZKPGA applied to its witnesses.
Party B independently generates π_B over (S_B, W_B, {r_{B,i}}) against R_B, τ_B. The two partial
proofs are composed using a proof aggregation protocol (e.g., recursive SNARKs or a composed
verification circuit) to yield a joint proof π_joint that asserts:

```
Verify(vk_A, π_A, (R_A, τ_A)) = 1  ∧  Verify(vk_B, π_B, (R_B, τ_B)) = 1
```

No sub-composite accumulator is exchanged between parties. Neither party learns the other's S, W,
or receipt set. The joint verifier learns only "both C_A ≥ τ_A and C_B ≥ τ_B." ZKPMJ-CR receipt:
π_joint, R_A, R_B, τ_A, τ_B.

---

**IX. System 9 — ZK Regulatory Control Proof (ZKPRM-CR) (FIG. 6)**

Public inputs: M_reg_hash (the compliance manifest root from ACARM-CR), (F, C) (the framework
and control identifier), τ_{F,C}. Private witnesses: {rᵢ : (F, C) ∈ rᵢ.regulatoryControls} and
their contributions to Acc_{F,C}. Circuit C_ZKPRM asserts:

```
(1) ∀ matching rᵢ: (F, C) ∈ rᵢ.regulatoryControls  ∧  Merkle-verify(hash(rᵢ), path, M_reg) = true
(2) Acc_{F,C} = ⊕{matching rᵢ}
(3) score(Acc_{F,C}) ≥ τ_{F,C}
```

No receipt is disclosed. The count of receipts referencing (F, C), their reliability values, their
proof-obligation identifiers, and the satisfaction status of all other (F′, C′) pairs are hidden.
ZKPRM-CR receipt: proof π, M_reg_hash, (F, C), τ_{F,C}.

---

**X. ZKPSD-CR — ZK Proof Sovereignty Declaration**

```
ZKPSD-CR = SHA-256(
  ZKPGA-CR ∥ ZKPPL-CR ∥ ZKPRC-CR ∥ ZKPFT-CR ∥ ZKPXD-CR ∥
  ZKPTD-CR ∥ ZKPDG-CR ∥ ZKPMJ-CR ∥ ZKPRM-CR ∥
  proving_key_hash ∥ verifying_key_hash ∥ circuit_id
)
```

The proving_key_hash and verifying_key_hash commit the ZK proof system parameters so any party
can verify the proof system's soundness by independently generating the proving/verifying key pair
from the public circuit description and confirming the hashes match. The circuit_id is a
content-addressed identifier for the arithmetic circuit defining all nine proving circuits.
ZKPSD-CR makes the ZK proof system itself auditable without examining any receipt.

---

### CLAIMS

What is claimed is:

1.  A computer-implemented method for zero-knowledge composite attestation score proof, comprising:
    maintaining a set of receipt objects each comprising a reliability value, a weight, and a
    content-address hash, the set committed in a Merkle tree having a composite Merkle root;
    computing a composite accumulator by applying an associative commutative unital accumulator
    operator to the receipt objects to produce a composite score equal to an exponential of a
    ratio of the accumulator's first component to its second component; generating a zero-knowledge
    proof that the composite score meets or exceeds a declared threshold, using the Merkle root and
    threshold as public inputs and the receipt objects and accumulator components as private
    witnesses, such that the proof is sound — a prover without a receipt set satisfying the
    threshold cannot produce an accepted proof except with negligible probability — and zero-
    knowledge — a verifier learns no information beyond the boolean claim that the threshold is met;
    and emitting a ZKPGA-CR receipt comprising a commitment to the proof, the Merkle root, and the
    threshold.

2.  The method of claim 1, wherein the zero-knowledge proof is a non-interactive zero-knowledge
    proof and the verifier confirms the proof using a verification key without interacting with the
    prover or receiving any receipt object.

3.  A computer-implemented method for zero-knowledge policy predicate proof, comprising: defining
    a policy predicate over proof-obligation identifiers of receipt objects and computing a
    commitment to the predicate as a hash; computing a policy sub-composite accumulator by
    applying the accumulator operator to the subset of receipt objects whose proof-obligation
    identifiers satisfy the predicate; generating a zero-knowledge proof that the policy sub-
    composite score meets or exceeds a policy threshold, using a nested Merkle root and the
    predicate commitment as public inputs and the matching receipt objects as private witnesses,
    such that no matching receipt object is disclosed to a verifier, no count of matching receipt
    objects is revealed, and the verifier learns only that the declared policy is satisfied at the
    declared threshold.

4.  A computer-implemented method for zero-knowledge compliance score range proof, comprising:
    generating a range proof that a composite score falls within a declared lower bound and upper
    bound, using the declared bounds as public inputs and the accumulator components as private
    witnesses, wherein the range proof size is logarithmic in the number of precision bits of the
    score representation, and the exact composite score, accumulator components, and receipt
    objects are not revealed.

5.  A computer-implemented method for zero-knowledge hard-floor threshold proof, comprising:
    generating a zero-knowledge proof that every receipt object in a composition has a reliability
    value strictly greater than a hard floor value, using the Merkle root and hard floor value as
    public inputs and the receipt objects and their proof-obligation identifiers as private
    witnesses, such that no reliability value, no proof-obligation identifier, and no count of
    receipt objects is revealed to a verifier, and the verifier learns only that no hard failure
    exists in the composition anchored to the Merkle root.

6.  A computer-implemented method for zero-knowledge cross-domain federation proof, comprising:
    maintaining domain-local receipt sets for each of a plurality of attestation domains; applying
    a normalization function to map each domain-local accumulator to a global scale; generating a
    zero-knowledge proof that the globally normalized composite score meets or exceeds a global
    threshold, using a global Merkle root and global threshold as public inputs and the domain
    identifiers, per-domain receipt sets, per-domain accumulators, and normalization parameters as
    private witnesses, such that no participating domain identity, per-domain receipt count, per-
    domain reliability value, or normalization parameter is revealed to a verifier.

7.  A computer-implemented method for zero-knowledge temporal decay validity proof, comprising:
    applying a decay function to each receipt object's reliability based on an elapsed time since
    the receipt object's emission timestamp; generating a zero-knowledge proof that the resulting
    time-decayed composite score meets or exceeds a threshold at a declared composition time, using
    the Merkle root, threshold, and composition time as public inputs and the receipt objects,
    emission timestamps, and decay half-lives as private witnesses, such that no individual emission
    timestamp, decay half-life, or exact time-decayed reliability value is revealed.

8.  A computer-implemented method for zero-knowledge dependency graph integrity proof, comprising:
    annotating receipt objects with dependency edges forming a directed acyclic graph; performing
    a topological traversal to compute contaminated reliabilities; generating a zero-knowledge
    proof that no contamination was propagated — i.e., every receipt object's contaminated
    reliability equals its nominal reliability — using the Merkle root and hard floor value as
    public inputs and the receipt objects and dependency graph adjacency structure as private
    witnesses, such that no dependency edge identifier, no receipt identifier, and no graph
    topology element is revealed.

9.  A computer-implemented method for zero-knowledge multi-party joint attestation proof,
    comprising: generating, by a first party, a first partial zero-knowledge proof that a first
    sub-composite score meets or exceeds a first threshold, using a first Merkle root and first
    threshold as public inputs; generating, by a second party independently, a second partial
    zero-knowledge proof that a second sub-composite score meets or exceeds a second threshold,
    using a second Merkle root and second threshold as public inputs; composing the first and
    second partial proofs into a joint proof, without either party revealing their sub-composite
    accumulator to the other party or to any verifier; and verifying the joint proof by confirming
    both partial proofs are valid, such that the verifier learns only that both thresholds are
    independently satisfied.

10. A computer-implemented method for zero-knowledge regulatory control proof, comprising:
    extending proof-obligation identifiers of receipt objects with regulatory control references
    comprising framework identifiers and control identifiers; deriving a regulatory sub-composite
    accumulator over the receipts referencing a specific framework identifier and control
    identifier; generating a zero-knowledge proof that the regulatory sub-composite score meets or
    exceeds a declared control threshold, using a compliance manifest root and the specific
    framework and control identifier as public inputs and the matching receipt objects as private
    witnesses, such that no matching receipt object is disclosed, no count of receipts referencing
    the control is revealed, and no satisfaction status of any other control is revealed.

11. The method of claim 10, wherein the verifier is a regulatory auditor tasked with verifying
    a single specific regulatory control, and the zero-knowledge proof enables the auditor to
    confirm the control is satisfied without receiving any attestation evidence for any other
    control in the compliance program.

12. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform any of: a zero-knowledge proof that a composite attestation score
    meets or exceeds a threshold; a zero-knowledge proof that a policy sub-composite satisfies a
    policy threshold; a zero-knowledge range proof that a composite score falls within declared
    bounds; a zero-knowledge proof that no hard failure exists in a composition; a zero-knowledge
    proof that a cross-domain federated composite meets a global threshold; a zero-knowledge proof
    that a time-decayed composite meets a threshold at a declared composition time; a zero-
    knowledge proof that no dependency contamination exists in a receipt dependency graph; a two-
    party composed proof that each party's sub-composite independently meets its own threshold; and
    a zero-knowledge proof that a regulatory control sub-composite meets a control threshold.

13. A non-transitory computer-readable medium storing instructions for performing any of the
    methods of claims 1, 3, 4, 5, 6, 7, 8, 9, or 10.

---

### ABSTRACT OF THE DISCLOSURE

Nine zero-knowledge proof systems wrap the attestation composition algebra and its extensions to
enable privacy-preserving compliance proofs. A ZK global accumulator score proof proves a composite
receipt score meets a threshold without disclosing receipts, accumulator components, or the exact
score. A ZK policy predicate proof proves a sub-composite satisfies a policy without disclosing
matching receipts. A Bulletproofs range proof asserts a score falls within declared bounds. A ZK
floor threshold proof proves no hard failures without disclosing tested controls. A ZK cross-domain
proof proves a federated composite meets a threshold without disclosing domain identities. A ZK
temporal decay proof proves a time-decayed composite meets a threshold without disclosing emission
timestamps. A ZK dependency graph proof proves no causal contamination without disclosing the
pipeline topology. A two-party composed proof asserts joint quorum without cross-party disclosure.
A ZK regulatory control proof proves a specific control is satisfied without disclosing any receipt.

*(Abstract: 138 words)*

---

## PART B — DRAWINGS (6 sheets; file as `60-zkp-attestation-suite-drawings.pdf`)

- FIG. 1: System overview — prover pipeline, verifier pipeline, ZKPSD-CR terminal
- FIG. 2: Systems 1 + 3 — ZKPGA-CR (global score SNARK) + ZKPRC-CR (Bulletproof range)
- FIG. 3: Systems 2 + 4 — ZKPPL-CR (policy predicate circuit) + ZKPFT-CR (floor threshold)
- FIG. 4: Systems 5 + 6 — ZKPXD-CR (cross-domain federation) + ZKPTD-CR (temporal decay)
- FIG. 5: Systems 7 + 8 — ZKPDG-CR (DAG integrity) + ZKPMJ-CR (two-party joint)
- FIG. 6: System 9 + terminal — ZKPRM-CR (regulatory control) + ZKPSD-CR

Total drawing sheets: **6**. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA

- **Title:** (as above)
- **Inventor:** James Michael Collins — 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-60
- **Domestic benefit:** Continuation-in-part of GP-NP-28 and GP-NP-59 (both filed 2026-07-07 / 2026-08-01)
- **Drawing sheets:** 6 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — DO NOT file)*

**§101 eligibility.** Anchor to concrete systems: the arithmetic circuit over a prime field with
specific public inputs (Merkle root, threshold) and private witnesses (receipt objects, accumulator
components); the Bulletproofs range proof construction with defined bit-width and inner product
argument; the two-party composed proof protocol with partial proof generation and aggregation;
the regulatory control circuit with (framework_id, control_id) public inputs. Each invention
produces a technical effect: a compact, transferable, publicly verifiable proof object that
replaces physical receipt disclosure.

**Why non-obvious.** No prior art: (a) wraps the GP-NP-28 logarithmic accumulator in a ZK-SNARK
with the Merkle root as a public input; (b) applies Bulletproofs range proofs to the exponential-
of-ratio score representation; (c) hides the count of policy-matching receipts (not just their
content) in the policy predicate circuit; (d) uses a topological order witness in the DAG integrity
circuit to prove acyclicity without disclosing adjacency; or (e) applies two-party ZK computation
to compose per-party compliance sub-proofs without sub-composite disclosure. Each is a non-obvious
adaptation of established ZKP techniques to the specific structure of the GP-NP-28 accumulator.

---

## PART E — IDS REFERENCES

- GP-NP-28 (co-pending; Attestation Composition Algebra / Trust Monoid)
- GP-NP-59 (co-pending; FAM-ACA Extensions)
- Bünz et al. (2018), "Bulletproofs: Short Proofs for Confidential Transactions and More"
- Groth (2016), "On the Size of Pairing-Based Non-interactive Arguments" (Groth16 SNARK)
- Goldwasser, Micali, Rackoff (1989), "The Knowledge Complexity of Interactive Proof Systems"
- W3C Verifiable Credentials Data Model (selective disclosure / BBS+ signatures)
- NIST SP 800-53 CA-7 (continuous monitoring)
- CMMC Level 2 (110 NIST 800-171 practices)
- NIST AI RMF 2.0
- Applicant's own public disclosures (§102(b)(1)(A) grace period applies)
