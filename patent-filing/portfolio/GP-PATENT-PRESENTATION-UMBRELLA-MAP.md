# GP patent presentation umbrella map

> **Internal presentation architecture — counsel review required.** This is not a
> claim chart, filing receipt, patentability opinion, or a change to any
> application’s filing status, inventorship, priority, ownership, or scope.

## Purpose

Present Guardian Posse’s patent work as connected technical umbrellas while
keeping each application capable of standing on its own disclosed technical
decision boundary. An umbrella explains system context and evidence; it must
not merge inventions into an omnibus claim.

## Document production standard

- Application specifications are derived as separate `.docx` files from
  `PART A — SPECIFICATION` in the application Markdown. The Markdown packet,
  status notes, and drawing PDF remain unchanged.
- The verified reference format is **US letter (8.5 × 11 in.)**, with
  1 in. top/bottom and 1.25 in. left/right margins, Times New Roman, 12 pt,
  double-spaced body text, and a cover/specification/claims/abstract sequence.
- Drawing PDFs are separate USPTO-style black-and-white line-art packages.
  The drawing renderer uses letter sheets and enforces the 37 CFR 1.84
  typography/margin constraints. Do not characterize the verified reference
  as 11 × 17 in.
- An application without a drawing PDF is a document-formatting candidate,
  not a completed application presentation package.

## Current conversion wave

Derived DOCX specifications exist for:

- #58 Nucleus Codec Attestation
- #59 Attestation Composition Algebra Extensions
- #60 Zero-Knowledge Proof Attestation Suite
- #61 Nucleus KISS Sovereignty Suite
- #63, #64, #68, #73, #74, #85, #87, #88, and #89–#94

The duplicate-number packets remain **on hold** until their docket identities
are reconciled:

- `60-hacr-hash-agile-crta`
- `61-hor-human-oversight-receipt`
- `67-fam-ptr-remediation-compliance-chain`
- `67-icr-incident-closure-receipt`

## Letter I — cybersecurity-by-design, governed multi-agent evidence, and installer-enforced continuous posture

Letter I is a **counsel-review portfolio candidate**, not an application, filing, or
claim merger. Its proposed integration boundary is an installer-enforced local posture
cycle that moves bounded Pi/device observations through an enclave and governed
multi-agent evidence gate into an explicit accepted, degraded, rejected, or indeterminate
posture receipt. It must distinguish, rather than absorb, filed #11/#14/#15; preparing
#55/#67/#87; and code-only preparing FAM-PCLC/FAM-GPGV materials. See
`LETTER-I-CYBERSECURITY-BY-DESIGN-GOVERNED-MULTI-AGENT-EVIDENCE-INSTALLER-ENFORCED-CONTINUOUS-POSTURE.md`.
No CMMC, NIST, certification, deployment, partner, ownership, or filing claim is created
by this presentation entry. Counsel review is required before any application is prepared.

GP-MEZA-01 through GP-MEZA-40 are not changed by this conversion wave.

## Umbrella 1 — Nucleus codec sovereignty

Use the #56–#61 sequence as a connected **codec sovereignty** narrative:

1. Codebook sifting and governance context
2. Codeword encryption/session verification
3. Session-level Nucleus codec attestation
4. Attestation-composition extensions
5. Privacy-preserving attestation proofs
6. Nucleus KISS deployment/operation orchestration

Each presentation must keep #58’s session-level Nucleus encoder/decoder
attestation distinct from the upstream codebook and codeword-session mechanisms.
The predecessor declarations may be shown as typed inputs or architectural
context; they are not re-claimed primitives.

## Umbrella 2 — real-time sovereignty: GP_RTOS / PCM^4

Present GP_RTOS and PCM^4 as the **Real-Time Sovereignty** family, represented
by four separate technical decision boundaries:

| Candidate | Presentation role | Boundary it owns |
| --- | --- | --- |
| GP-MEZA-09 — GP_RTOS Task Provenance Scheduler | Admission and provenance | Task identity, priority, declared capability, resource use, and predecessor state |
| GP-MEZA-10 — PCM^RTOS Authorized State Transition Gate | Persistent-state integrity | Deterministic conjunction of task authority, predecessor state, write class, and policy epoch |
| GP-MEZA-11 — Deadline-Aware Governance Evidence Pipeline | Timing separation | Deferral, delay, completion, or skip of evidence work without consuming the hard real-time control path |
| GP-MEZA-12 — Cross-Layer Fault Containment Receipt | Safety closure | Detected fault, isolation, recovery condition, and independently observed release state |

The GP-RTOS Native Harness is meaningful **implementation evidence** for this
umbrella: it executes the GP NC2-LZ77 encode/decode round trip in C, verifies
receipt tags across C and TypeScript, and runs the governance sequence through
the real FreeRTOS GCC/POSIX simulator scheduler. It must not be presented as
proof of bare-metal MCU execution, WCET/footprint, FIPS certification, or
SafeRTOS/VxWorks compatibility.

## Umbrella 3 — Nucleus sovereignty

Use GP-MEZA-13 through GP-MEZA-16 as the adjacent compression-and-evidence
umbrella:

1. Context-bounded compression selection
2. Priority-aware evidence transport
3. Codebook divergence recovery
4. Bounded multi-node acceptance

This umbrella can visually connect to the codec sovereignty material, but it
uses Guardian Posse’s Nucleus compression only. Do not introduce AtomBeam,
NeurPac, or third-party codec terminology, technology, patent rights, or
ownership into these packets.

## Presentation sequence

1. State the umbrella’s technical problem and the narrow system boundary.
2. Show the four (or six) discrete decision-boundary members.
3. Show only typed handoffs between members; label them as context, not merged
   claim elements.
4. Show dated, reproducible engineering evidence at the member it supports.
5. End with the next open boundary where a future candidate can be added without
   changing the existing invention’s claimed center.

## Addition rule

A future candidate joins an umbrella only when it has:

- its own technical decision boundary,
- a complete disclosure and drawing alignment,
- a defined typed predecessor/successor handoff,
- an honest evidence basis for every implementation or performance statement,
- counsel review for novelty, overlap, priority, inventorship, and claim scope.