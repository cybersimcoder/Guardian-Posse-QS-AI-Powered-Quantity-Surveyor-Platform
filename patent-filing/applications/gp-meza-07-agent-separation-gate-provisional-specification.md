# Provisional Application Specification Draft

## MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION

**Internal docket:** GP-MEZA-07
**Inventor:** James Collins
**Applicant / proposed assignee:** Guardian Posse
**Status:** Draft for registered patent-practitioner review — not filed

> This filing-oriented manuscript contains the technical specification for this candidate.
> Before submission, counsel must verify inventorship, ownership, entity status, addresses,
> application data-sheet entries, disclosure history, funding statements, and the final
> application title. A separate three-sheet drawing PDF accompanies this manuscript.

---

## Specification

### Title of the Invention

MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION

### Cross-Reference to Related Applications

Not applicable at this drafting stage. No domestic benefit or priority claim is asserted
because no prior GP-MEZA provisional filing information was supplied.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on the information supplied for this draft. Counsel should confirm
whether any government funding, customer contract, or sponsored research agreement affects
this statement or ownership.

### Field of the Invention

The invention relates to ai governor, including computer-implemented systems that
preserve technical context, constrain a decision, and produce a reviewable integrity record.

### Background and Technical Problem

A cooperating group of agents can accidentally allow one identity to propose, approve, execute, and attest the same action. A conventional repository, status flag, or isolated event log may show that a
record exists without preserving the context needed to determine whether the record is
usable for the requested operation. The resulting failure can be a silent pass, an
unbounded action, an untraceable handoff, an invalid real-time transition, or a misleading
closure state.

The technical problem addressed by this disclosure is how to perform the requested
operation while preserving the relevant predecessor context, decision boundary, and
failure state in a machine-readable record. For this candidate, the technical boundary is
whole-chain role admission after delegated identities are expanded and forbidden role combinations are evaluated. The candidate therefore stops at that boundary rather than
absorbing the distinct decisions performed by adjacent GP-MEZA candidates.

### Brief Summary of the Invention

The disclosed system provides a separation-of-duty gate that evaluates role incompatibility across an action graph and blocks a chain when the same principal occupies forbidden authority positions. The system separates input context,
technical decision, and resulting verification state while retaining links between them.
The gate reasons over the whole action chain, including delegated identities and handoffs, rather than checking only the current request's token. The system does not assert regulatory certification; it supplies a technical
mechanism that can produce evidence for a separately evaluated system boundary.

### Brief Description of the Several Views of the Drawing

- FIG. 1 illustrates the Action Graph and its relationship to the candidate-specific AI Governor decision components.
- FIG. 2 illustrates the ordered MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION method steps and the explicit accepted or reason-coded non-accepted state.
- FIG. 3 illustrates the typed receipt handoff from predecessor context through this candidate to GP-MEZA-08.

### Detailed Description of the Invention

#### System components and data

The system includes the following logical components:

1. **Intake boundary:** receives an action graph containing proposal, authorization, intervention, execution, and attestation roles together with principal and delegation identities and rejects an input that is outside
   the declared scope.
2. **Action Graph:** preserves the primary candidate input or source state without
   collapsing it into the later decision.
3. **Role Assignment:** applies the candidate-specific transformation or comparison at
   the declared decision boundary.
4. **Incompatibility Set:** carries the constraint or verification condition that must be
   resolved before the operation can be accepted.
5. **Delegation Edge:** preserves the candidate-specific context, guard, or explicit
   intermediate state used by the decision.
6. **SoD Decision:** records the action-graph digest, expanded principal set, role assignments, incompatibility rule, detected conflict path, and allow or deny decision. The record is append-oriented
   and does not change a past result by overwriting a status field.

Additional implementation components include a clock or declared time window where timing
matters, an authorization provider where authority matters, and a durable store for
receipts. The implementation may run on a local host, an edge node, a protected service, or
an authorized combination of those environments. These deployment choices do not replace
the disclosed decision and receipt relationships.

#### Operation

An embodiment performs the following ordered operations:

1. **Construct the action role graph.**
2. **Expand delegated identities.**
3. **Evaluate incompatible role combinations.**
4. **Allow a separated chain or deny it.**
5. **Record the role-level decision.**

The decision component emits one of the candidate-specific states: SEPARATED, ROLE_CONFLICT, DELEGATION_LOOP, IDENTITY_COLLISION, UNRESOLVED_ROLE, or POLICY_EPOCH_STALE.
It must not convert an unknown, missing, expired, conflicting, or otherwise non-accepted
condition into an approval merely because another record is newer, more complete, or
available from a different source.

#### Candidate-specific technical center

The inventive center for this candidate is a Separation-of-Duty Gate that evaluates role incompatibility across an action graph and blocks a chain when the same principal occupies forbidden authority positions. The relationship among the
components is constrained by the following technical effect: The gate reasons over the whole action chain, including delegated identities and handoffs, rather than checking only the current request's token.

The mechanism may use cryptographic digests, signatures, secure transport, authenticated
storage, or other implementation techniques as supporting elements. Those techniques are
not asserted here as the inventive center by themselves. The candidate is the applied
combination of the named context, decision boundary, failure behavior, and receipt
relationship.

#### Portfolio relationship without claim merger

A separated action-chain receipt defines the authorized role context captured by GP-MEZA-08 for replay; GP-MEZA-07 does not decide whether a later model execution is reproducible.

The typed handoff preserves a technical relationship among candidates, but it does not make
the adjacent candidate a required element of this candidate, merge their inventive centers,
assert a domestic-benefit or priority claim, or determine how counsel should claim either
candidate.

#### Worked embodiment

A proposing agent delegates execution through another identifier, while both identifiers resolve to the same principal that also holds the attestation role. The gate expands the delegation edge, detects the forbidden role combination across the whole chain, emits ROLE_CONFLICT, and blocks the action without relying only on the current request token.

This embodiment is illustrative. Role incompatibilities may be expressed as sets, graph constraints, or policy predicates, provided delegated or aliased identities are resolved before admission and an unresolved identity cannot be treated as separated.

#### Scope limits and honest posture

This disclosure does not claim that the mechanism automatically makes a system compliant,
certified, secure, deterministic, or patentable. It does not claim ownership of third-party
technology. Nucleus references, when applicable, refer only to GP-owned compression
implementations and do not incorporate third-party codec or patent material. Any
performance value, test result, deployment status, or customer outcome must be added only
when supported by a dated record.

Agent alignment here means agreement on role, authority, context, timing, and receipt state. This candidate enforces role separation; it does not claim inherent agent safety, correctness, intent alignment, or certification.

## Illustrative claim concepts for counsel review

These are optional provisional drafting aids, not a final claim set:

1. A system for MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION, comprising: an intake boundary configured to receive an action graph containing proposal, authorization, intervention, execution, and attestation roles together with principal and delegation identities; an Action Graph; a Role Assignment; an Incompatibility Set; and an append-oriented receipt store; wherein the system applies whole-chain role admission after delegated identities are expanded and forbidden role combinations are evaluated and preserves the result with its predecessor context.
2. A computer-implemented method for MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION, comprising: constructing the action role graph; expanding delegated identities; evaluating incompatible role combinations; allowing a separated chain or denying it; recording the role-level decision.
3. The system of claim concept 1, wherein the decision component emits one of
   SEPARATED, ROLE_CONFLICT, DELEGATION_LOOP, IDENTITY_COLLISION, UNRESOLVED_ROLE, or POLICY_EPOCH_STALE and records the applicable reason and predecessor digest.
4. The method of claim concept 2, further comprising invalidating the decision when the
   declared context, authority, timing window, or predecessor state is no longer valid.
5. The system of claim concept 1, wherein a later receipt references the earlier receipt
   without modifying the earlier receipt.
6. The method of claim concept 2, further comprising providing an authorized verifier with
   the decision state, relevant context, and instructions for independently checking the
   receipt chain.

## Abstract of the Disclosure

A computer-implemented MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION receives an action graph containing proposal, authorization, intervention, execution, and attestation roles together with principal and delegation identities. The system provides
a separation-of-duty gate that evaluates role incompatibility across an action graph and blocks a chain when the same principal occupies forbidden authority positions. The gate reasons over the whole action chain, including delegated identities and handoffs, rather than checking only the current request's token. The decision state is selected from SEPARATED, ROLE_CONFLICT, DELEGATION_LOOP, IDENTITY_COLLISION, UNRESOLVED_ROLE, or POLICY_EPOCH_STALE,
and the receipt records the action-graph digest, expanded principal set, role assignments, incompatibility rule, detected conflict path, and allow or deny decision. The receipt is append-oriented and may
provide typed context to an authorized next action without rewriting an earlier result or
transferring authority beyond the recorded scope. The disclosure concerns a technical
implementation and does not itself assert regulatory compliance, certification, measured
performance, deployment, agent correctness, or patentability.


---

## Drawing submission note

Three accompanying black-and-white line-art drawing sheets are supplied in the matching
`gp-meza-07-agent-separation-gate-drawings.pdf` file. The drawing labels, component names, and sequence
correspond to the technical specification above. Counsel should confirm final drawing and
application formatting before submission.
