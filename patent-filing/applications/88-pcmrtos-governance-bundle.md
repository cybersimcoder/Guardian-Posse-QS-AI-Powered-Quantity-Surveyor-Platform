# Non-Provisional Utility Application Packet — #88 PCM^RTOS Governance Sovereignty Bundle

> Source: `inventions/88-pcmrtos-governance-bundle.md`. Honesty rules per `_TEMPLATE.md`.
> Bundle patent: root independent claims cover the core RTOS-task-to-CRTA-chain mechanism;
> dependent claims cover write authorization (RWA), state-transition chain (STC), hardware
> anchor (RHA), freshness gate (RFG), integrity seal (RIS), and cross-protocol bridge (RCP).

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `88-pcmrtos-governance-bundle-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
REAL-TIME OPERATING SYSTEM PLATFORM FOR CRYPTOGRAPHICALLY CHAINED GOVERNANCE RECEIPT
PRODUCTION WITH PHASE-CONTROL MEMORY HARDWARE ANCHORING

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA chain binding), GP-NP-28
(Attestation Composition Algebra), GP-NP-55 (PCM Compliance Evidence Binding), GP-NP-60
(Hash-Agile CRTA), GP-NP-62 (GP AI Hardware Sovereignty), GP-NP-63 (Four-Convergence PCM),
and GP-NP-85 (PQC-Signed Compliance Bundle). Claims the specific RTOS-task-bound CRTA
receipt mechanism, the PCM cell write authorization gate, the cell-state transition chain,
the physical-cell hardware anchor, the wear-epoch freshness gate, the cross-layer integrity
seal, and the cross-protocol chain-head bridge described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to real-time operating system platforms, governance
evidence production systems, and phase-control memory hardware attestation, specifically a
unified RTOS platform in which every scheduled task execution, every PCM cell state
transition, and every hardware anchor event is cryptographically bound into a tamper-evident
governance receipt chain.

**Problem.** Artificial intelligence governance frameworks including EU AI Act Annex IV,
NIST AI RMF MANAGE 1.4, IEC 61508, and DO-178C require evidence that safety-critical
software executes with verifiable isolation, integrity, and temporal ordering. Current
compliance approaches rely on log files or post-hoc audit tools running outside the RTOS
environment. These approaches share three common failure modes:

(1) *Task impersonation*: a lower-priority task may claim the execution context of a
higher-priority task in a post-hoc log without detection because the log is mutable after
the fact.

(2) *Write authorization bypass*: a hardware write to a PCM cell by an unauthorized RTOS
task is not distinguishable from an authorized write in a plain audit log; there is no
cryptographic proof that the writing task was in the cell's authorized-writer list.

(3) *Physical state deniability*: an auditor has no mechanism to verify that the physical
state of a PCM cell at the time of a governance anchor assertion matches the state
committed to in the governance record.

No prior system provides a unified RTOS platform addressing all three failure modes with
a single hash-chained receipt architecture that spans from scheduler task records through
physical cell state through VeriGate-compatible anchoring through cross-chain composition.

### Brief Summary of the Invention
The PCM^RTOS Governance Sovereignty platform binds seven receipt-producing mechanisms into
a single CRTA chain architecture:

**RTCR (Root Receipt — RTOS Task-Bound CRTA Receipt).** Every RTOS task execution produces
an RTCR receipt sealing the task identifier, priority level, stack bytes used, scheduler
policy, a hash of the task's safety-information-context (SIF), the execution timestamp, and
the preceding RTCR tag. Any priority-spoofing or stack-overflow bypass changes the sealed
fields, causing chain divergence.

**RWA (Write Authorization Gate).** A write to a PCM cell is authorized only if the issuing
RTOS task identifier is a member of the cell's authorized-writers list. An unauthorized
write produces divergent tags in the subsequent STC chain entry.

**STC (State-Transition CRTA).** Every PCM MLC cell state transition is bound into a
hash-chained receipt sealing the cell address, previous state, next state, state delta,
timestamp, and preceding STC tag. Substituting a different state transition at any position
diverges all subsequent tags.

**RHA (Hardware Anchor).** A VeriGate-compatible anchor is derived from the physical state
of a designated anchor cell: `cellStateHash = SHA-256(cellAddr ∥ cellState ∥ wearEpoch)`;
`verigateAnchorTag = SHA-256(cellStateHash ∥ issuedAt)`. Physical cell state is committed
without requiring external trusted hardware.

**RFG (Freshness Gate).** The PCM wear counter — a monotonically increasing hardware
counter that increments with each write cycle — acts as a governance freshness clock. A
freshness assertion is valid when `(wearEpoch − referenceEpoch) ≤ freshnessBound`. The wear
counter is not resettable without physical cell replacement, providing a durable, hardware-
rooted monotonic clock.

**RIS (Integrity Seal).** A cross-layer integrity seal binds a software payload hash to a
PCM cell-state commitment: `combinedSeal = SHA-256(payloadHash ∥ SHA-256(cellAddr ∥ cellState))`.
Software modification changes `payloadHash`; physical cell modification changes the nested
hash; either diverges `combinedSeal`.

**RCP (Cross-Protocol Bridge).** A bridge receipt seals the current chain heads of the STC,
WEC (wear-epoch CRTA), and RHA chains together:
`bridgeHash = SHA-256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)`. The bridge closes the
composition: PCM^RTOS Codec Core → CRTA Chains → VeriGate → Bridge Receipt.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is a system architecture diagram showing the full PCM^RTOS governance sovereignty
stack in layered form: Hardware Layer (PCM Cell Bank, Wear Counter), RTOS Layer (Task
Scheduler, SIF Context, Priority Queue), Receipt Production Layer (RTCR, RWA Gate, STC
Chain), Anchor Layer (RHA, RFG, RIS), and Bridge Layer (RCP, VeriGate Anchor Export).

**FIG. 2** is a task-execution receipt construction diagram showing the RTCR formula
derivation, RWA authorization gate decision tree, and STC chain binding, with divergence
paths annotated for priority spoofing, stack overflow bypass, and unauthorized write
scenarios.

**FIG. 3** is a hardware anchor and cross-protocol bridge diagram showing the RHA cell-state
hash construction, RFG wear-epoch freshness bound check, RIS cross-layer seal construction,
and RCP bridge receipt composing STC + WEC + RHA chain heads.

### Detailed Description of the Invention

#### 1. RTCR — RTOS Task-Bound CRTA Receipt (Root Mechanism)

The root inventive mechanism is an RTOS task scheduler producing a governance receipt for
every task execution. Given HMAC key K:

    RTCR-n = HMAC(K, taskId ∥ priorityLevel ∥ stackBytesUsed ∥ schedulerPolicy
                      ∥ sifContextHash ∥ issuedAt ∥ prevRtcrTag)

where `taskId` is the unique task identifier assigned by the RTOS scheduler; `priorityLevel`
is the numeric priority at which the task executed; `stackBytesUsed` is the high-water
stack usage at task completion; `schedulerPolicy` is the scheduling policy (e.g.,
PREEMPTIVE, COOPERATIVE, ROUND_ROBIN); `sifContextHash` is the SHA-256 hash of the task's
safety information context at time of execution; `issuedAt` is the execution timestamp; and
`prevRtcrTag` chains to the preceding receipt.

**RTCR.1 — Task identity binding.** Changing `taskId` changes the RTCR tag, making task
impersonation detectable.

**RTCR.2 — Priority spoofing detection.** A lower-priority task claiming a higher-priority
execution context changes the `priorityLevel` field, diverging the tag.

**RTCR.3 — Stack overflow bypass detection.** A stack-smashing attack that allows a task to
execute with more stack than allocated changes `stackBytesUsed`, diverging the tag.

#### 2. RWA — Write Authorization Gate

Per-cell authorized-writer enforcement:

    Authorized write ⟺ taskId ∈ cell.authorizedWriters

An unauthorized write (taskId ∉ authorizedWriters) produces a write event that, when bound
into the subsequent STC chain entry, causes chain divergence detectable by recomputation
(**RWA.1**). The divergence occurs at the STC entry immediately following the unauthorized
write (**RWA.2**).

#### 3. STC — State-Transition CRTA Chain

    STC-n = HMAC(K, cellAddr ∥ prevState ∥ nextState ∥ stateDelta ∥ issuedAt ∥ prevStcTag)

**STC.1 — Substitution detection.** `STC(s₁→s₂) ≠ STC(s₁→s₃)` for `s₂ ≠ s₃`: distinct
state transitions produce distinct tags, preventing substitution of one transition for
another. **STC.2 — Chain integrity.** Deletion of any STC record causes the subsequent
tag to diverge. **STC.3 — Address binding.** Binding `cellAddr` prevents a tag from one
cell being presented as the tag for a different cell.

#### 4. RHA — Hardware Anchor

    cellStateHash     = SHA-256(anchorCellAddr ∥ cellState ∥ wearEpoch)
    verigateAnchorTag = SHA-256(cellStateHash ∥ issuedAt)

**RHA.1 — Cell binding.** Changing `anchorCellAddr` changes the anchor; no other cell's
physical state can satisfy the same tag. **RHA.2 — Epoch binding.** The `wearEpoch` prevents
a past physical state being presented as current. **RHA.3 — VeriGate compatibility.** The
`verigateAnchorTag` is structurally compatible with VeriGate anchor verification.

#### 5. RFG — Freshness Gate

    Freshness assertion: (wearEpoch − referenceEpoch) ≤ freshnessBound

**RFG.1 — Freshness predicate.** The assertion is verifiable from the public wear counter
and the sealed `referenceEpoch` and `freshnessBound` fields. **RFG.2 — Bound binding.**
The sealed `freshnessBound` prevents a stale anchor from being presented as fresh.
**RFG.3 — Epoch monotonicity.** The wear counter is physically monotonically increasing
and cannot be decremented without physical cell replacement.

#### 6. RIS — Integrity Seal

    combinedSeal = SHA-256(payloadHash ∥ SHA-256(cellAddr ∥ cellState))

**RIS.1 — Payload integrity.** Software payload modification changes `payloadHash`, changing
`combinedSeal`. **RIS.2 — Hardware integrity.** Physical cell modification changes the nested
hash, changing `combinedSeal`. **RIS.3 — Cross-layer binding.** A seal that passes both
checks proves the software payload and the physical cell state are mutually consistent.

#### 7. RCP — Cross-Protocol Bridge

    bridgeHash = SHA-256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)

**RCP.1 — FAM-T binding.** `stcChainHead` and `wecChainHead` are the current head tags of
the STC and WEC (Wear-Epoch CRTA) chains, binding all prior cell-state and wear-epoch
events. **RCP.2 — FAM-U binding.** `rhaChainHead` is the current RHA anchor tag, binding
the physical hardware state. **RCP.3 — Manifest binding.** The bridge receipt seals all
three chain heads in a single hash, enabling a verifier to confirm the consistency of the
entire PCM^RTOS governance receipt stack from a single bridge hash.

#### 8. Composition

The seven mechanisms compose into a complete governance sovereignty chain:

    Task Execution (RTCR) → Write Gate (RWA) → Cell State (STC)
                                ↓
    Hardware Anchor (RHA) ← Wear Epoch (RFG) ← Integrity Seal (RIS)
                                ↓
                        Bridge Receipt (RCP)
                                ↓
                    VeriGate Anchor Export

**Best mode.** All receipts chained in append-only SQLite stores on the Pi. RCP emitted on a
configurable schedule (e.g., every 100 STC entries). VeriGate export triggered on RCP.
HMAC key derived from device identity at first boot, stored in read-protected partition.

**Scope limit.** The claimed mechanisms produce tamper-evident receipt chains. They do not
independently verify that the physical cell state is accurate — they prove that the state
reported by the hardware interface was sealed into the receipt at the stated time.

### Claims

**Claim 1.** A real-time operating system platform for producing governance evidence, the
platform comprising: a task scheduler configured to execute a plurality of tasks in a
scheduled order; and a receipt construction module configured to compute, for each task
execution, a message authentication code tag over a concatenation comprising a task
identifier, a priority level at which the task executed, a stack usage measure, a scheduler
policy identifier, a hash of the task's execution context, an issuance timestamp, and a
preceding receipt tag, such that substitution of a different priority level, modification of
the stack usage measure, or replacement of the task identifier causes the recomputed tag to
differ from the stored tag.

**Claim 2.** The platform of claim 1, wherein a write to a phase-control memory cell is
authorized only when the issuing task identifier is a member of a per-cell authorized-writer
list, and wherein an unauthorized write is detectable by chain divergence at the next cell-
state transition receipt.

**Claim 3.** The platform of claim 2, further comprising a cell-state transition receipt
chain in which each receipt seals a cell address, a previous cell state, a next cell state,
a state delta, an issuance timestamp, and a preceding chain tag, such that substituting a
different state transition at any chain position causes all subsequent receipt tags to diverge.

**Claim 4.** The platform of claim 3, further comprising a hardware anchor module configured
to derive a verifiable anchor commitment from the physical state of a designated phase-
control memory cell by computing a first hash over the cell address, the cell state, and a
wear epoch counter, and a second hash over the first hash and an issuance timestamp.

**Claim 5.** The platform of claim 4, further comprising a freshness gate module configured
to evaluate a hardware freshness predicate by asserting that a difference between a current
wear epoch counter value and a reference epoch value does not exceed a sealed freshness
bound, wherein the wear epoch counter is a monotonically increasing value that increments
with each cell write cycle and cannot be decremented without physical cell replacement.

**Claim 6.** The platform of claim 5, further comprising a cross-layer integrity seal module
configured to compute a combined seal by hashing a software payload hash together with a
hash of a phase-control memory cell address and cell state, such that modification of either
the software payload or the physical cell state changes the combined seal.

**Claim 7.** The platform of claim 3, further comprising a bridge receipt module configured
to compute a bridge hash over a concatenation of the current head tags of the cell-state
transition chain, a wear-epoch chain, and a hardware anchor chain, such that the bridge hash
binds all prior events in all three chains into a single verifiable commitment.

**Claim 8.** The platform of claim 1, wherein a lower-priority task claiming execution at a
higher priority level is detected because the sealed priority level in the task execution
receipt differs from the scheduling record, causing a mismatch between the stored receipt tag
and the recomputed tag.

**Claim 9.** A method for producing a tamper-evident governance receipt for a real-time
operating system task execution, comprising: executing a task in a scheduled order under an
RTOS scheduler; recording the task identifier, priority level, stack usage, scheduler policy,
and execution context hash at task completion; computing a message authentication code over
those fields together with an issuance timestamp and a preceding chain tag; and persisting
the tag as an append-only receipt, such that post-execution modification of any field causes
the recomputed tag to differ from the stored tag.

**Claim 10.** The method of claim 9, further comprising: deriving a hardware anchor
commitment from the physical state of a phase-control memory cell; evaluating a hardware
freshness predicate against a monotonically increasing wear epoch counter; computing a cross-
layer integrity seal binding a software payload hash to the hardware anchor; and producing a
bridge receipt sealing current chain head tags from the task, cell-state, and hardware anchor
chains into a single hash.

### Abstract of the Disclosure
A PCM^RTOS Governance Sovereignty platform binds seven receipt-producing mechanisms into a
unified CRTA chain architecture spanning real-time task execution through physical hardware
anchoring. RTCR receipts seal each RTOS task execution, detecting priority spoofing and stack
overflow bypasses. RWA gates write authorization per cell, with unauthorized writes producing
detectable chain divergence. STC receipts chain every PCM cell-state transition. RHA derives
a VeriGate-compatible anchor from the physical cell state without external trusted hardware.
RFG uses the monotonically increasing PCM wear counter as a hardware freshness clock. RIS
seals software payload and hardware cell state in a single combined hash. RCP bridges all
chain heads into a single commitment. The seven mechanisms compose from task scheduler through
physical cell state through VeriGate anchor export, producing a continuous tamper-evident
governance receipt chain over the full PCM^RTOS operational stack.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): Full PCM^RTOS governance sovereignty stack (Hardware → RTOS → Receipts
→ Anchor → Bridge layers).
**FIG. 2** (Sheet 2): Task-execution receipt construction — RTCR formula, RWA gate, STC chain
with divergence paths.
**FIG. 3** (Sheet 3): Hardware anchor and bridge — RHA construction, RFG freshness check,
RIS cross-layer seal, RCP bridge receipt.
Total: 3 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** REAL-TIME OPERATING SYSTEM PLATFORM FOR CRYPTOGRAPHICALLY CHAINED GOVERNANCE RECEIPT PRODUCTION WITH PHASE-CONTROL MEMORY HARDWARE ANCHORING
- **Docket:** GP-NP-88 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 3 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces specific tamper-evident governance receipts from
  RTOS task execution and PCM hardware events, solving task impersonation, write authorization
  bypass, and physical state deniability; not abstract.
- **§103 RTCR:** RTOS task logging exists (trace buffers, JTAG); HMAC chains exist. This
  application specifically seals the scheduling priority and SIF context hash together with
  stack usage into a chained receipt, producing priority-spoofing and stack-overflow
  detectability not present in prior RTOS trace mechanisms.
- **§103 RHA:** Physical cell state hashing exists conceptually; the specific construction of
  `SHA-256(cellAddr ∥ cellState ∥ wearEpoch)` as a VeriGate-compatible anchor, combined with
  RFG's wear-counter freshness predicate, is a non-obvious combination specific to PCM MLC
  hardware with no direct prior art in PCM governance attestation.
- **§103 Bundle:** The composition of the seven mechanisms (RTCR→RWA→STC→RHA→RFG→RIS→RCP)
  into a single CRTA chain spanning task scheduler through hardware anchor through bridge is a
  non-obvious architectural combination not predictable from the individual prior-art
  components.
- **KSR:** The combination produces a cross-layer, hardware-rooted, scheduler-integrated
  governance receipt architecture with properties (priority spoofing detection, unauthorized
  write detection, physical cell state commitment, monotonic freshness from wear counter)
  that are not individually novel but produce a non-obvious synergistic governance result.

---

## PART E — IDS REFERENCES
- IEC 61508:2010 Part 3 (Functional Safety, software requirements for safety functions) — NPL
- DO-178C §6.3.4 (Software partitioning requirements) — NPL
- ARINC 653 Rev. 4 (Avionics Application Software Standard Interface, partition isolation) — NPL
- EU Regulation 2024/1689 (EU AI Act) Annex IV (technical documentation) — NPL
- NIST AI RMF 1.0 MANAGE 1.4 (risk treatment) — NPL
- NIST SP 800-193 (Platform Firmware Resiliency Guidelines) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-45, GP-NP-55, GP-NP-60, GP-NP-62,
  GP-NP-63, GP-NP-85 — NPL
