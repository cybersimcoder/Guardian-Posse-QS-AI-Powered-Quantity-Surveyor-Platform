# Guardian Posse Regulatory-to-Invention Portfolio Boundary Memo

**Internal planning docket:** GP-MEZA-00  
**Portfolio candidate series:** GP-MEZA-01 through GP-MEZA-40  
**Prepared:** 2026-08-19  
**Status:** Internal invention-planning memorandum — not filed, not a legal opinion, and not a patentability determination.

> **Important:** This memo is a technical portfolio-planning aid. It does not establish
> inventorship, ownership, freedom to operate, patentability, eligibility, or compliance.
> A registered patent practitioner should review every candidate before disclosure or
> filing. Do not use “Patent Pending” for any GP-MEZA docket unless a corresponding
> application has actually been filed.

---

## 1. Purpose and operating rule

Guardian Posse should use regulations as an **engineering signal**, not as an invention
claim. A regulation can identify an auditable operational problem. The patent candidate is
the specific technical mechanism that solves a concrete failure mode more reliably,
efficiently, securely, or deterministically than an ordinary implementation.

**The operating rule is:**

`regulatory intent → technical failure mode → GP implementation mechanism → measurable technical effect → claim set → evidence package`

This protects the distinction between:

1. a required result, such as preserving evidence or limiting access;
2. a generic implementation, such as storing a log or applying encryption; and
3. a potentially protectable GP mechanism, such as a specific deterministic chain,
   authority gate, reconciliation routine, or resource-bounded local execution path.

The first two are not, by themselves, inventions. Every GP-MEZA candidate must articulate
the third category before it receives a provisional filing budget.

---

## 2. Filing posture: frugal U.S. provisional-first sequence

The requested posture is a U.S. provisional-first strategy. The U.S. Patent and Trademark
Office states that a provisional application can be filed without formal claims, an oath or
declaration, or an information disclosure statement; it establishes an early effective filing
date only for subject matter adequately supported in a later nonprovisional application.
Its 12-month pendency cannot be extended.

### 2.1 What “frugal” means here

- File only candidates that pass the GP-MEZA novelty, enablement, and business-use gates.
- Do not combine unrelated ideas merely to reduce the number of filings. A single broad
  packet should contain one coherent inventive center and its properly supported variants.
- Use five four-candidate chains to share definitions, drawings, and evidence while keeping
  each candidate capable of standing on its own.
- Preserve lower-priority or trade-secret-sensitive detail as internal notes until counsel
  selects the filing boundary.
- Schedule a 9-month review for every filed provisional so the team can decide whether to
  abandon, consolidate, convert, or pursue foreign rights before the 12-month deadline.

### 2.2 Minimum provisional packet for a selected candidate

1. A precise title and one-sentence technical problem.
2. An enabling technical narrative, including at least one concrete embodiment.
3. A component/data-flow diagram and a method-flow diagram.
4. Defined inputs, outputs, state, error paths, resource constraints, and alternatives.
5. A written inventor contribution record and public-disclosure review.
6. A prior-art search brief and a claim-boundary hypothesis for counsel.
7. A dated GP source/evidence index. This is provenance support, not a claim that a source
   tree proves inventorship or patentability.

---

## 3. Regulatory source map

The following sources are the first-pass design anchors. They do not create a certification
claim and must be checked against the actual contract, system boundary, and effective
version at filing or deployment time.

| Source | What it signals | GP invention question |
|---|---|---|
| **32 CFR Part 170 — CMMC Program** | Evidence, assessment, protection of sensitive information, and defined program/assessment expectations. | Can a system construct, bind, reconcile, or present control evidence in a technically distinct way rather than merely storing documents? |
| **Applicable DFARS cybersecurity clauses in the award** | Contract-specific safeguarding, incident, assessment, and information-flow obligations. | Can GP prevent a concrete loss of provenance, authorization, or timeliness at the system boundary? |
| **NIST SP 800-171 Rev. 3** | Protection of CUI in nonfederal systems and organizations. | Can a control be rendered as a machine-evaluable, resource-bounded, evidence-producing mechanism? |
| **NIST CSF 2.0** | Govern, Identify, Protect, Detect, Respond, and Recover outcomes. | Can an operational state change produce a verifiable, actionable, and bounded response path? |
| **NIST AI RMF 1.0** | Govern, Map, Measure, and Manage trustworthy AI risks. | Can AI action authority, human oversight, evaluation, and traceability be made technically enforceable at runtime? |
| **NIST SSDF and AI-related SSDF guidance** | Secure development practices and software supply-chain evidence. | Can build, deployment, and rollback conditions be linked to an independently checkable execution or evidence state? |
| **CISA Zero Trust guidance** | Explicit verification, least privilege, continuous evaluation, and visibility. | Can local/edge trust signals be reconciled with cloud policy without exposing or trusting a single opaque view? |

### 3.1 Source discipline

- Treat NIST frameworks as guidance unless an agreement, rule, or customer requirement makes
  a particular version binding.
- Treat CMMC and DFARS applicability as contract-specific. Do not state that a product is
  “CMMC compliant” or “certified” solely because it maps to a practice.
- Preserve citations, version dates, and the exact language used to derive each technical
  failure mode in the candidate’s counsel-review record.
- Monitor proposed AI profiles and draft overlays, but do not represent drafts as settled
  regulation.

---

## 4. GP IP, naming, and third-party boundary

### 4.1 GP-only scope

This portfolio is limited to Guardian Posse / GP intellectual property and candidate
implementation contexts, including:

- Guardian Posse and GP Cybersecurity;
- Gov^rnd and **AI Governor** (spelled with “e”);
- GP_RTOS, GP_PCM^4, PCM^RTOS, and related real-time governance mechanisms;
- Nucleus and its GP-owned compression variants;
- Sovereign Desktop / LSOA, SpiderClaw, local evidence, and authorized telemetry concepts.

### 4.2 Exclusions that are mandatory

- **Do not include AtomBeam or NeurPac.** Do not reuse their code, claimed inventions,
  patent numbers, naming, terminology, or supposed rights as a foundation for a GP filing.
- When describing Nucleus, use **compression**, not “compaction.” Any Nucleus packet must
  stay within GP’s own technical record and must not imply ownership of third-party patents.
- Do not use “CPWE AI” in filing-facing or product-facing material.
- Do not list a software product as a patent merely because it is a product or service line.
- Do not invent USPTO application numbers, filing dates, ownership percentages, agency
  approvals, test results, or certifications.

### 4.3 Status and disclosure discipline

Every GP-MEZA docket in this memo is **in preparation**. It is not filed and is not “Patent
Pending.” Before public demonstrations, sales decks, customer exports, conference talks, or
open-source releases, the team should apply a disclosure hold to candidate material selected
for possible filing.

### 4.4 Team and device posture

“Watching each other’s backs” is a mission principle, not permission for hidden monitoring.
A SpiderClaw or Sovereign Desktop safety feature should be operator-controlled, visibly
enrolled, scoped to approved data sources, auditable, and revocable. Candidate telemetry
mechanisms should protect team members through explicit authority, integrity, and
privacy-preserving visibility—not covert surveillance.

---

## 5. GP-MEZA first-twenty candidate portfolio: five chains of four

The following are **candidate invention themes**, not claims and not filing-ready
specifications. Each must clear the gates in Section 6 before counsel assigns a provisional
filing docket.

| Docket | Chain | Working candidate title | Regulatory signal | Specific mechanism to investigate |
|---|---|---|---|---|
| GP-MEZA-01 | Control-to-Evidence | Regulation-Aware Control Execution Graph | CMMC / NIST 800-171 evidence | Compiles a scoped control intent into versioned executable checks, evidence inputs, and dependency edges with fail-closed unresolved states. |
| GP-MEZA-02 | Control-to-Evidence | Evidence Freshness and Competence Gate | Assessment evidence quality | Derives an evidence-use decision from provenance, collection context, expiry, collection authority, and cryptographic predecessor state. |
| GP-MEZA-03 | Control-to-Evidence | Dual-View Compliance Reconciliation Engine | CMMC / CSF operational truth | Reconciles inside-node and outside-service observations, emits a bounded disagreement state, and routes the disagreement to a specific verification action. |
| GP-MEZA-04 | Control-to-Evidence | Auditor-Scoped Proof Package Composer | Assessment and least disclosure | Creates a least-disclosure export whose manifest binds requested controls, permitted evidence slices, redactions, hashes, and verification instructions. |
| GP-MEZA-05 | AI Governor | Policy-Bounded AI Action Compiler | AI RMF Govern / Manage | Converts a requested agent action into an authority graph with explicit policy predicates, resource ceilings, and a deterministic deny path. |
| GP-MEZA-06 | AI Governor | Human-Oversight Intervention Receipt | Human oversight | Binds a human hold, approval, override, or escalation to the model/action context, policy version, and post-action verification state. |
| GP-MEZA-07 | AI Governor | Multi-Agent Separation-of-Duty Gate | Least privilege / AI governance | Prevents one agent identity from satisfying incompatible proposal, authorization, execution, and attestation roles within a bounded action chain. |
| GP-MEZA-08 | AI Governor | Offline AI Decision Reproducibility Capsule | AI traceability / resilience | Captures a resource-bounded local replay capsule with model/config identity, approved context digest, tool results, and a reproducibility verdict. |
| GP-MEZA-09 | Real-Time Sovereignty | GP_RTOS Task Provenance Scheduler | SSDF / safety assurance | Emits scheduler-bound provenance only after binding task identity, priority, declared capability, resource use, and predecessor execution state. |
| GP-MEZA-10 | Real-Time Sovereignty | PCM^RTOS Authorized State Transition Gate | Integrity / least privilege | Authorizes a persistent-state transition only when a task, policy, state predecessor, and permitted write class jointly satisfy a deterministic gate. |
| GP-MEZA-11 | Real-Time Sovereignty | Deadline-Aware Governance Evidence Pipeline | Resilience / response | Separates hard real-time control paths from deferred evidence work while proving which evidence operations were skipped, delayed, or completed. |
| GP-MEZA-12 | Real-Time Sovereignty | Cross-Layer Fault Containment Receipt | Safety and recovery | Creates a chained containment record that binds detected fault, affected task/node, isolation action, recovery condition, and independently observed release state. |
| GP-MEZA-13 | Nucleus Sovereignty | Nucleus Context-Bounded Compression Selector | Constrained communications | Selects a GP-owned compression mode from declared bandwidth, latency, evidence priority, and decoding-risk constraints without relying on third-party codec IP. |
| GP-MEZA-14 | Nucleus Sovereignty | Compression-Aware Evidence Priority Transport | CUI/evidence availability | Schedules evidence fields into a constrained local link according to a verifiable priority policy and emits a loss/degradation explanation. |
| GP-MEZA-15 | Nucleus Sovereignty | Nucleus Codebook Integrity Recovery Protocol | Integrity / recovery | Detects a locally defined Nucleus codebook divergence, selects an approved recovery path, and binds recovery evidence to the affected message window. |
| GP-MEZA-16 | Nucleus Sovereignty | Multi-Node Compression Consensus Gate | Reliability / availability | Requires a bounded set of GP-controlled nodes to agree on permitted compression/decompression context before accepting a high-consequence evidence payload. |
| GP-MEZA-17 | Sovereign Watchback | Operator-Controlled Device Safety Posture Mesh | Continuous verification | Collects only approved local posture signals, exposes their sources to the operator, and derives an action recommendation with a revocable consent state. |
| GP-MEZA-18 | Sovereign Watchback | Local Agent Authority and Handoff Chain | Action accountability | Links a local agent’s delegated authority, requested tool action, required approval, execution result, and secure handoff/rollback state. |
| GP-MEZA-19 | Sovereign Watchback | Inside/Outside Telemetry Divergence Resolver | Zero trust / incident response | Converts disagreement between local and cloud/Pi observations into a ranked verification plan rather than silently choosing one data source. |
| GP-MEZA-20 | Sovereign Watchback | Incident-to-Remediation Closure Proof | Detect / respond / recover | Binds an incident, containment, corrective action, validation evidence, remaining risk, and authorized closeout into a verifiable lifecycle record. |

### 5.1 Chain relationship

Each four-candidate chain should share a vocabulary and drawing grammar, but should not share
the same inventive center:

1. **Control-to-Evidence:** control semantics, evidence fitness, reconciliation, and
   least-disclosure audit export.
2. **AI Governor:** authority compilation, human intervention, separation of duties, and
   offline reproducibility.
3. **Real-Time Sovereignty:** task provenance, persistent state authorization, timing-aware
   evidence, and fault containment.
4. **Nucleus Sovereignty:** GP-owned compression selection, evidence prioritization, recovery,
   and multi-node acceptance.
5. **Sovereign Watchback:** consented device posture, agent authority handoff, cross-view
   telemetry reconciliation, and lifecycle closure.

### 5.2 Fixed forty-candidate architecture

GP-MEZA-01 through GP-MEZA-20 form the first five chains. GP-MEZA-21 through GP-MEZA-40
form five additional chains covering Network Knowledge Fabric, Sovereign Video Codec,
Graph-to-Outcome Intelligence, Networked Video Edge, and Cross-Domain Media Evidence. The
single portfolio architecture is maintained in `GP-MEZA-01-40-CONNECTION-MAP.md`.

Across all ten chains, the shared technical spine is:

`scoped authority and context → constrained technical transformation → explicit accepted or reason-coded non-accepted state → append-oriented receipt → independently reviewable next action`

The shared spine is connective tissue, not one omnibus invention. Each candidate must remain
capable of standing on its own technical disclosure. Typed predecessor and successor receipts
may explain how a candidate participates in a larger system, but they do not establish
priority, merge claim scope, determine inventorship, or make every adjacent candidate a
required claim element.

Within the AI Governor chain, **agent alignment** means technical agreement on role,
authority, context, timing, and receipt state. It is not a representation that an agent is
inherently safe, correct, intent-aligned, compliant, or certified. Within the Real-Time
Sovereignty chain, GP_RTOS, GP_PCM^4, and PCM^RTOS references must remain tied to the
specific scheduler, authorized state-transition, deadline-aware evidence, or cross-layer
fault boundary actually disclosed.

---

## 6. Candidate selection gates

A GP-MEZA candidate advances to a provisional drafting packet only when all gates below are
addressed in writing.

| Gate | Required answer |
|---|---|
| Technical problem | What measurable system failure exists without the mechanism? |
| Specific mechanism | What data structures, state transitions, constraints, and algorithms distinguish the implementation from a policy statement? |
| Technical effect | What latency, integrity, determinism, fault isolation, privacy, or resource effect follows from the mechanism? |
| Enablement | Can a skilled engineer build at least one embodiment from the disclosure and figures? |
| Claim boundary | What is the narrowest defensible core, and what variants belong in dependent claims or a sibling packet? |
| Prior art | What search terms, publications, patents, products, and existing GP disclosures were checked? |
| Ownership/inventorship | Who contributed to conception, and are employment, customer, government, open-source, or partner rights implicated? |
| Disclosure risk | Has public disclosure been paused until counsel decides on filing? |
| Portfolio fit | Does it differ materially from existing GP-NP packets and from the other GP-MEZA candidates? |

If the candidate cannot describe a specific technical mechanism and technical effect, it
should remain a product capability, trade secret, or design requirement—not a patent filing.

---

## 7. First 90-day portfolio sequence

### Days 0–15: establish the record

1. Assign `GP-MEZA-01` through `GP-MEZA-20` only as internal candidate IDs.
2. Create one invention disclosure folder per candidate with a source index, contribution
   notes, versioned diagrams, and a public-disclosure status.
3. Run an ownership and conflict screen before sharing candidate details externally.
4. Use the regulatory source map to write a one-page problem statement per candidate.

### Days 16–45: select the first chain

1. Score all 20 candidates against the gates in Section 6.
2. Select the four strongest, most coherent candidates for the first filing chain.
3. Conduct a focused prior-art search for each selected mechanism before polishing titles.
4. Draft separate provisional-quality technical narratives; do not rely on a shared slogan or
   generic “platform” description to support four different inventions.

### Days 46–90: prepare the filing decision

1. Produce an internal Word disclosure and a black-and-white PDF drawing package for each
   selected candidate.
2. Have counsel decide whether one candidate is a single filing, a parent plus continuations,
   or two distinct applications. This is a claim-scope decision, not a branding decision.
3. File only the packets that are enabled, inventor-reviewed, ownership-cleared, and
   commercially meaningful.
4. Track the 12-month deadline from the actual filing date and record that date only after a
   receipt exists.

---

## 8. Drawing and document standard

For every selected GP-MEZA candidate:

- **Word document:** technical invention disclosure or provisional-quality specification,
  complete enough to support the intended subject matter.
- **Drawing PDF:** conceptual black-and-white line art with consistent components and figure
  labels; it must match the written description and satisfy the formatting requirements
  applicable to the filing.
- **No false status marks:** the packet may say “internal draft” or “application in
  preparation.” It may not say “Patent Pending” before a real filing.
- **No unsupported proof language:** do not label a system “certified,” “tested,” “deployed,”
  or “compliant” unless the attached record supports that exact statement.

---

## 9. Authoritative reference list

1. Electronic Code of Federal Regulations, **32 CFR Part 170 — Cybersecurity Maturity Model
   Certification Program**, current text accessed 2026-08-19:  
   https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170
2. National Institute of Standards and Technology, **SP 800-171 Rev. 3 — Protecting Controlled
   Unclassified Information in Nonfederal Systems and Organizations**:  
   https://csrc.nist.gov/pubs/sp/800/171/r3/final
3. National Institute of Standards and Technology, **Cybersecurity Framework 2.0**:  
   https://www.nist.gov/cyberframework
4. National Institute of Standards and Technology, **Artificial Intelligence Risk Management
   Framework (AI RMF 1.0)**:  
   https://www.nist.gov/itl/ai-risk-management-framework
5. National Institute of Standards and Technology, **Secure Software Development Framework
   (SSDF)**:  
   https://csrc.nist.gov/Projects/ssdf
6. U.S. Patent and Trademark Office, **Provisional Application for Patent**:  
   https://www.uspto.gov/patents/basics/apply/provisional-application

---

## 10. Decision requested for the first-tranche packets

After review of this memo, select **one** four-candidate chain for a first GP-MEZA provisional
drafting sprint. The recommended order is:

1. Control-to-Evidence (`GP-MEZA-01` to `GP-MEZA-04`) because it most directly connects
   regulatory intent, technical evidence integrity, and the current GP platform direction.
2. AI Governor (`GP-MEZA-05` to `GP-MEZA-08`) because it captures authority and
   reproducibility mechanisms that are technically distinct from a generic AI policy.
3. Real-Time Sovereignty (`GP-MEZA-09` to `GP-MEZA-12`) after a counsel review of overlap
   with existing GP_RTOS and PCM^RTOS disclosures.
4. Nucleus Sovereignty (`GP-MEZA-13` to `GP-MEZA-16`) only after a strict GP-only
   differentiation record confirms no AtomBeam/NeurPac dependency.
5. Sovereign Watchback (`GP-MEZA-17` to `GP-MEZA-20`) with explicit operator-consent and
   privacy design review.

**Recommended starting chain:** `GP-MEZA-01` through `GP-MEZA-04`.
