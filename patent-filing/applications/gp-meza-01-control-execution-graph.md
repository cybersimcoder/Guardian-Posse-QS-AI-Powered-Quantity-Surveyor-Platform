# U.S. PROVISIONAL APPLICATION DRAFT — Regulation-Aware Control Execution Graph

**Internal docket:** GP-MEZA-01  
**Candidate series:** GP-MEZA-01  
**Chain:** Control-to-Evidence  
**Status:** In preparation — not filed — counsel review required  
**Inventor:** James Collins  
**Applicant / proposed assignee:** Guardian Posse  
**Entity posture:** Micro entity — user supplied as verified; counsel/USPTO verification required

> This is a technical invention disclosure and provisional-quality draft for review by a
> registered patent practitioner. It is not a legal opinion, patentability determination,
> filing receipt, or representation that an application has been filed. Do not use “Patent
> Pending” for this docket until a corresponding application is actually filed.

---

## Filing checklist

- [ ] Counsel reviewed title, inventorship, ownership, and public-disclosure history.
- [ ] PART A specification finalized for a provisional application.
- [ ] PART B drawing PDF reviewed against the specification.
- [ ] Applicant/entity data verified in the USPTO filing system.
- [ ] Micro-entity basis verified and supporting certification prepared if applicable.
- [ ] Inventor declaration and any assignment documents completed as counsel directs.
- [ ] Prior-art search and information-disclosure review completed.
- [ ] Actual filing receipt saved and docket status updated.

## PART A — Specification

### Title of the Invention

Regulation-Aware Control Execution Graph

### Cross-Reference to Related Applications

Not applicable at this drafting stage. No domestic benefit or priority claim is asserted
because no prior GP-MEZA provisional filing information was supplied.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on the information supplied for this draft. Counsel should confirm
whether any government funding, customer contract, or sponsored research agreement affects
this statement or ownership.

### Field of the Invention

The invention relates to control-to-evidence, including computer-implemented systems that
preserve technical context, constrain a decision, and produce a reviewable integrity record.

### Background and Technical Problem

CMMC and NIST control evidence must be scoped to a system boundary and a versioned control interpretation. A conventional repository, status flag, or isolated event log may show that a
record exists without preserving the context needed to determine whether the record is
usable for the requested operation. The resulting failure can be a silent pass, an
unbounded action, an untraceable handoff, an invalid real-time transition, or a misleading
closure state.

The technical problem addressed by this disclosure is how to perform the requested
operation while preserving the relevant predecessor context, decision boundary, and
failure state in a machine-readable record.

### Brief Summary of the Invention

The disclosed system provides a control intent graph that compiles a selected control interpretation into ordered predicates, evidence dependencies, and unresolved-state edges before an execution run is allowed. The system separates input context,
technical decision, and resulting verification state while retaining links between them.
The compiler keeps control meaning, executable predicates, and evidence dependencies linked by stable node identifiers; an unresolved dependency produces a non-satisfying state rather than silently passing. The system does not assert regulatory certification; it supplies a technical
mechanism that can produce evidence for a separately evaluated system boundary.

### Brief Description of the Several Views of the Drawing

- FIG. 1 illustrates the Control Intent Graph and its relationship to the remaining Control-to-Evidence components.
- FIG. 2 illustrates the ordered Regulation-Aware Control Execution Graph method steps and the fail-closed or bounded decision point.
- FIG. 3 illustrates the receipt chain binding the input context, technical decision, and resulting verification state.

### Detailed Description of the Invention

#### System components and data

The system includes the following logical components:

1. **Control Intent Graph:** receives the scoped request, source context, or
   predecessor record and rejects an input that is outside the declared boundary.
2. **Decision context:** contains the policy/version, authority, timing, resource, or
   transport context applicable to this candidate.
3. **Predicate Compiler:** applies the candidate-specific mechanism to the
   decision context.
4. **Evidence Dependency Set:** carries the constraint or verification condition
   that must be resolved before the operation can be accepted.
5. **Receipt record:** stores the input digest, candidate identifier, decision state,
   failure reason when applicable, and a digest of the predecessor receipt. The record is
   append-oriented and does not change a past result by overwriting a status field.

Additional implementation components include a clock or declared time window where timing
matters, an authorization provider where authority matters, and a durable store for
receipts. The implementation may run on a local host, an edge node, a protected service, or
an authorized combination of those environments. These deployment choices do not replace
the disclosed decision and receipt relationships.

#### Operation

An embodiment performs the following ordered operations:

1. **Receive a control interpretation and boundary context.**
2. **Normalize the interpretation into typed graph nodes.**
3. **Compile predicates and evidence dependencies.**
4. **Evaluate prerequisites and unresolved edges.**
5. **Emit a signed execution receipt and evidence request.**

The decision component must preserve an explicit unresolved, denied, deferred, degraded, or
expired state when the required condition cannot be established. It must not convert an
unknown condition into an approval merely because another record is newer, more complete,
or available from a different source.

#### Candidate-specific technical center

The inventive center for this candidate is a Control Intent Graph that compiles a selected control interpretation into ordered predicates, evidence dependencies, and unresolved-state edges before an execution run is allowed. The relationship among the
components is constrained by the following technical effect: The compiler keeps control meaning, executable predicates, and evidence dependencies linked by stable node identifiers; an unresolved dependency produces a non-satisfying state rather than silently passing.

The mechanism may use cryptographic digests, signatures, secure transport, authenticated
storage, or other implementation techniques as supporting elements. Those techniques are
not asserted here as the inventive center by themselves. The candidate is the applied
combination of the named context, decision boundary, failure behavior, and receipt
relationship.

#### Worked embodiment

In one embodiment, an operator or authorized service submits a scoped request with a
context identifier and a predecessor digest. The intake component checks the scope and
passes the request to the decision component. The decision component applies the declared
control-to-evidence constraint and produces either an accepted state or a reason-coded
non-accepted state. The receipt store records the input, decision, relevant context, and
next verification action. A later reviewer can verify the relationship without requiring
the system to rewrite the earlier decision.

This embodiment is illustrative. Alternatives may distribute the components across local
and remote nodes, use different durable stores, or represent the receipt in a different
serialization format, provided the same technical relationships and failure behavior are
preserved.

#### Scope limits and honest posture

This disclosure does not claim that the mechanism automatically makes a system compliant,
certified, secure, deterministic, or patentable. It does not claim ownership of third-party
technology. Nucleus references, when applicable, refer only to GP-owned compression
implementations and do not incorporate third-party codec or patent material. Any
performance value, test result, deployment status, or customer outcome must be added only
when supported by a dated record.

## Illustrative claim concepts for counsel review

These are optional provisional drafting aids, not a final claim set:

1. The system of Regulation-Aware Control Execution Graph comprising an intake boundary, a Control Intent Graph, a decision component configured to a control intent graph that compiles a selected control interpretation into ordered predicates, evidence dependencies, and unresolved-state edges before an execution run is allowed., and a receipt store configured to preserve the decision with its predecessor context.
2. A computer-implemented method for Regulation-Aware Control Execution Graph, comprising: receiving an input context; normalize the interpretation into typed graph nodes; compile predicates and evidence dependencies; and emit a signed execution receipt and evidence request.
3. The system of claim concept 1, wherein the decision component preserves an explicit
   non-accepted state with a reason code and predecessor digest.
4. The method of claim concept 2, further comprising invalidating the decision when the
   declared context, authority, timing window, or predecessor state is no longer valid.
5. The system of claim concept 1, wherein a later receipt references the earlier receipt
   without modifying the earlier receipt.
6. The method of claim concept 2, wherein a verifier receives an export containing the
   decision state, relevant context, and instructions for independently checking the chain.

## Abstract of the Disclosure

An apparatus, system, and computer-implemented method preserve a scoped technical context
while applying a candidate-specific decision boundary and producing a reviewable receipt.
The system receives an input and predecessor context, evaluates declared authority, policy,
timing, resource, transport, or verification conditions, and emits an accepted, denied,
deferred, degraded, expired, or unresolved state when the conditions are not established.
The receipt binds the input, decision, relevant context, and subsequent verification state
without rewriting an earlier result. The mechanism may operate across local, edge, and
authorized service components. The disclosure concerns a technical implementation and does
not itself assert regulatory compliance, certification, performance, or patentability.

---

## PART B — Drawings

**Total drawing sheets:** 3  
**Suggested publication figure:** FIG. 1

The accompanying PDF contains black-and-white conceptual line drawings. Figure text uses
the component names and ordered steps in this specification. The drawings do not assert
that the system has been built, tested, certified, or deployed.

---

## PART C — Application Data Sheet data

- **Title:** Regulation-Aware Control Execution Graph
- **Inventor:** James Collins; residence and mailing address: TODO for counsel
- **Applicant:** Guardian Posse; legal entity suffix and address: TODO for counsel
- **Attorney docket:** `GP-MEZA-01`
- **Domestic benefit:** None supplied; counsel to confirm before filing
- **Entity posture:** Micro entity — user supplied as verified; counsel/USPTO verification required
- **Public disclosures:** None known as of the user-supplied disclosure history; counsel review required
- **Drawing sheets:** 3
- **Suggested publication figure:** FIG. 1

---

## PART D — Non-obviousness and eligibility record (not part of the filing specification)

- **§101 eligibility:** Counsel should evaluate the concrete implementation, including the
  input boundary, candidate-specific decision operation, failure state, and receipt
  relationship. The draft should not be reduced to a business rule, audit result, or
  abstract organizational practice.
- **§103 Graham analysis:** Scope and content of relevant art, differences, level of ordinary
  skill, and any secondary considerations remain to be researched. No secondary
  consideration is established by this draft.
- **Why non-obvious:** The working hypothesis is that the combination preserves the
  decision context and explicit non-acceptance state at the same technical boundary where
  the operation is constrained, rather than adding a detached log after the fact. Counsel
  must test this hypothesis against the search record.
- **Disclosure boundary:** No AtomBeam or NeurPac technology, code, terminology, or patent
  rights are included. GP-owned product names are used only to identify implementation
  context, not to establish patent ownership.

---

## PART E — IDS / prior-art search starter record

This starter record is not an IDS and must be expanded by counsel:

- 32 CFR Part 170, current eCFR text: https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170
- NIST SP 800-171 Rev. 3: https://csrc.nist.gov/pubs/sp/800/171/r3/final
- NIST Cybersecurity Framework 2.0: https://www.nist.gov/cyberframework
- NIST AI RMF 1.0 where relevant: https://www.nist.gov/itl/ai-risk-management-framework
- NIST SSDF where relevant: https://csrc.nist.gov/Projects/ssdf
- USPTO provisional guidance: https://www.uspto.gov/patents/basics/apply/provisional-application
- Candidate-specific prior art, patent publications, products, standards, and GP internal
  disclosures: TODO for counsel search and inventor review
