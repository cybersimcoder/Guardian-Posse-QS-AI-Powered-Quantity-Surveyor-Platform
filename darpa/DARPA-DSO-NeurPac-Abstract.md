# Codebook-Native Information Transport for Assured Autonomy in Contested, Bandwidth-Denied Environments

**Program concept codename: NEURPAC-DEFEND**

> Elevating a learned codebook from a data-compaction *product* into a foundational, self-forming, provably-secure information-transport *primitive* for the contested tactical edge.

---

## Submission Cover Data

| Field | Detail |
|---|---|
| **Solicitation** | HR001125S0013 — DARPA Defense Sciences Office (DSO) Office-wide BAA |
| **Submission pathway** | Abstract (per DSO encouragement to submit an Abstract before a Full Proposal) |
| **Award pathway requested** | Accelerated Award Option (seedling, total cost < $2M) |
| **Deadline targeted** | On or before 2 June 2026, 4:00 PM EDT |
| **Prime organization (performer)** | **Energration, LLC** |
| **Core technology partner** | AtomBeam Technologies — **NeurPac** codebook compaction (SDK + Silicon IP) |
| **Proposal preparation** | Guardian Posse, LLC (BAA capture & proposal development) |
| **Proposed verification-gate provider (Leap C)** | Guardian Posse, LLC — **kojie.works** multi-agent verification platform (proposed; adaptation work scoped in Section 11) |
| **Proposed integration lead (reference drone deployment)** | Guardian Posse, LLC — encoder/decoder + verification-gate integration into a UAS/drone-network reference deployment (proposed; SME & platform/waveform access dependencies in Section 11) |
| **DSO thematic alignment** | Computation; Autonomy; Collective Intelligence; Sensing; AI-enabled science |
| **BAA coordinator (for reference)** | HR001125S0013@darpa.mil |

---

## 1. Executive Summary

Modern defense autonomy is starved at the last tactical mile. Sensors, drones, undersea nodes, and dispersed C2 generate orders of magnitude more data than contested RF links can carry. The standard responses — buy more spectrum, add satellites, or lossy-throw-away data — are incremental, and DSO rightly excludes incremental engineering.

We propose a different premise: **treat the wire not as a byte pipe but as a learned, shared latent channel.** AtomBeam's NeurPac already demonstrates the seed of this idea as a fielded compaction product — machine learning discovers recurring payload patterns and **self-generates a codebook**, replacing *sourceblocks* with 3–10-bit *codewords* via that codebook, stateless per packet, lossless, with microsecond-class encode/decode, deployed in a distributed **Trainer → Encoder (edge) → Decoder (headend)** topology. In 100%-lossless SDA testing it delivered **68.6%–92.1% reduction (3.2×–12.6× added bandwidth)**; on a Link 16 / JREAP sample (L3Harris PCAP, 1,465 packets) it averaged **58% reduction (2×+ bandwidth)**; and on remote-oilfield telemetry it achieved **~70% reduction, enabling 100% data delivery** over bandwidth-limited satellite/cellular links that previously had to drop data — all with bit-exact reconstruction.

That is a remarkable product. The revolutionary leap NEURPAC-DEFEND pursues is to ask — and answer with proofs and instrumented demonstrations — three questions no compression product has answered:

1. **Can the codebook *form itself in the field*?** Today codebooks already *self-form* — ML generates them from payload patterns (partner-demonstrated) — but only via a **central, offline Trainer**. We will build codebooks that **co-evolve across a disconnected swarm** under intermittent links, tracking *never-before-seen* payload distributions (new emitters, new mission data) **without a headend round-trip** — collective intelligence at the information layer.
2. **Can one transform deliver compression + confidentiality + integrity as a single, provable information-theoretic primitive?** AtomBeam's asymmetric dual-codebook makes the wire "look like noise." We will move that to a **formal indistinguishability bound** with a quantified attacker advantage — establishing whether codebook transport is genuinely *harvest-now-decrypt-later* immune because there is **no factorable algebraic structure on the wire**.
3. **Can decoded data be *certified* fast enough to trust autonomy?** A proposed **multi-agent verification gate** at the headend will detect codebook drift, adversarial mismatch injection, and silent corruption — turning raw throughput into **assured** throughput.

If we succeed, a contested edge node moves **8–10× more trusted data over the same denied link**, with cryptographic-grade obfuscation and certified integrity, inside a footprint that fits on a Cortex-M-class MCU. That is a revolutionary, measurable leap in the *physics of getting information off the battlefield* — exactly the high-risk/high-payoff territory DSO funds.

---

## 2. The Hard National Security Problem

- **Spectrum is the binding constraint of modern warfare.** Peer adversaries jam, degrade, and surveil RF. Bandwidth at the tactical edge is not just scarce — it is *contested and observed*.
- **Autonomy multiplies the demand.** UAS swarms, undersea and maritime ISR, distributed sensing, and edge AI all produce high-rate telemetry precisely where backhaul is weakest.
- **The current trade is unacceptable.** Operators today either (a) throw away data (losing the very signal autonomy depends on), (b) wait for more space/spectrum assets (slow, expensive, attackable), or (c) bolt compression + encryption + integrity together as three separate, latency-stacking, attack-surface-multiplying layers.
- **The adversary is patient.** "Harvest-now, decrypt-later" means today's intercepted tactical data is tomorrow's compromise once cryptanalysis (classical or quantum) matures.

No amount of standard engineering optimization closes this gap. It requires a new information-transport primitive.

---

## 3. The Non-Obvious Technical Insight

**A learned codebook is not a compressor — it is a private, shared coordinate system for meaning.**

Once two endpoints share a codebook trained on the *structure* of their data, the bits on the wire are pointers into a learned latent space rather than the data itself. Three properties fall out of that single idea, and they are normally three separate stacks:

| Conventional stack | Codebook-native consequence |
|---|---|
| **Compression** (gzip/zlib, stateful, cross-packet) | Stateless per-packet sourceblock→codeword substitution; a dropped packet never corrupts the next decode. |
| **Encryption** (algebraic, factorable, HNDL-exposed) | Without the codebook the wire is structureless noise — **no factorable algebraic structure to attack**. |
| **Integrity / assurance** (CRC, MAC, after the fact) | A mismatch-probability fallback plus a verification gate makes corruption and adversarial injection *detectable at the semantic layer*. |

The **non-obvious** part — and the reason this is research, not product — is that *collapsing these three into one learned transform is only safe and useful if the codebook can adapt in the field and if the security can be proven, not asserted.* That is the open scientific frontier NEURPAC-DEFEND attacks.

---

## 4. Technical Approach

### 4.1 Baseline we build from — NeurPac today

- **Self-forming codebook (ML-generated):** codebooks are not hand-designed — machine learning analyzes representative payloads, discovers recurring patterns, and **assigns codewords automatically** to optimize compaction. Deployed in a distributed **Trainer → Encoder (edge) → Decoder (headend/cloud)** topology.
- **Mechanism:** encoder replaces sourceblocks with 3–10-bit codewords via the codebook; decoder reverse-lookup restores data **bit-exactly**; a mismatch-probability fallback handles never-seen payloads so the wire never silently reverts to raw bytes.
- **Footprint / latency:** SDK for MCUs and Silicon IP for SoCs; **microsecond-class** encode/decode on capable hardware (~1 ms on low-end MCUs); operates entirely **inside the payload layer** (zero protocol changes); stateless per packet, so a dropped packet never corrupts the next decode.
- **Throughput (measured, 100% lossless):** ~**75% reduction (~4×)** typical, with per-scenario SDA test results spanning **68.6%–92.1% reduction (3.2×–12.6× added bandwidth)**; a Link 16 / JREAP sample (L3Harris PCAP, 1,465 packets, 30–450 B) at **58% reduction (2×+ bandwidth)**; and remote-oilfield telemetry at **~70% reduction**, enabling **100% data delivery** over bandwidth-limited satellite/cellular (9.5 MB/min → 2.8 MB/min).
- **Security seed:** asymmetric **dual-codebook** so an attacker who compromises an edge encoder still cannot decode the wire; no original data is transmitted (only codewords), giving deep obfuscation; codewords can additionally be encrypted; inherent quantum-resistance from the absence of algebraic wire structure.
- **IP estate:** ~70 issued U.S. patents, 110+ pending, incl. US 11,232,076 B2 and US 11,700,013 B2 (codebook/sourceblock architecture), US 12,407,364 B2 / US 12,566,548 B2 (asymmetric dual-codebooks), US 11,687,241 B2 (mismatch-probability fallback), US 12,199,643 B1 (VQ-VAE + LSTM neural modes).

### 4.2 The proposed research — three revolutionary leaps

**Leap A — Self-forming, mission-adaptive codebooks under contested links.**
NeurPac already self-generates codebooks via ML and runs a distributed Trainer/Encoder/Decoder topology (Section 4.1) — but training is **central and offline**. The leap is to move codebook formation **into the field**: **distributed, online codebook co-evolution** across a swarm experiencing intermittent connectivity and packet loss. Research questions: How fast can a shared codebook converge on a *novel* payload distribution without a central-Trainer/headend round-trip? What is the residual-reduction penalty versus an oracle static codebook? How do nodes reconcile divergent codebooks after a comms blackout without a re-sync handshake?

**Leap B — From "looks like noise" to a proven indistinguishability bound.**
Formally characterize the asymmetric dual-codebook construction. Deliver a **security reduction** quantifying an attacker's distinguishing advantage given partial codebook compromise, and validate the wire output against NIST-class randomness batteries. Establish the conditions (codebook size, refresh cadence, sourceblock entropy) under which codebook transport is provably **HNDL-immune**.

**Leap C — Verified-AI assurance gate for decoded autonomy data (proposed solution).**
Design and demonstrate a **multi-agent consensus** verification gate at the headend that certifies each decoded payload: detect codebook drift, adversarial mismatch/codeword-injection, and silent corruption, emitting a confidence-scored, cryptographically receipted attestation — within a **<1 ms added latency** budget so autonomy loops are not broken. The proposed solution **adapts a team-owned, operational verification platform — Guardian Posse, LLC's kojie.works multi-agent verification system** — whose pattern maps directly onto this gate: independent adversarial agents reaching consensus, a *deterministic reconciliation layer* that caps confidence on any agent failure (the AI cannot override the assurance logic), Platt-calibrated confidence fitted to a golden eval set, content-addressable **SHA-256 attestation receipts**, and **replay-stability** checks. The **research delta** is twofold: (1) **re-grounding** the consensus from a document/text corpus to *decoded telemetry integrity* — protocol, physics, and codebook-consistency checks rather than citation grounding; and (2) meeting the tactical latency budget via **tiered verification** — a lightweight deterministic fast path inline, with the heavyweight multi-agent consensus running as a *deferred deep-check* off the hot path. The platform de-risks this leap from a green-field build to an adaptation of demonstrated software. **A working prototype now implements both deltas** at the kojie.works edge tier: the consensus is **re-grounded** from citation/document checks onto *decoded-telemetry integrity* — codebook id/version, schema, value-range, decode-size drift, and **cross-field protocol/physics consistency** rules (soft-caveat or hard-reject) — and the **two-tier latency split** runs end-to-end, with a deterministic edge fast path measured **sub-millisecond against an explicit microsecond budget** (per-payload within-budget reporting) and the multi-agent core consensus deferred off the hot path, independently re-deriving the verdict from the payload rather than trusting the edge receipt. What **remains to be proven** is the operating point on **fielded** Link 16/UAS telemetry and target MCU/SoC hardware — today's prototype runs on **synthetic** streams with a **measured-on-host** budget (not a fielded real-time guarantee), its consensus agents are **deterministic heuristics** rather than an LLM-grounded panel at scale, the receipt digest is a **non-keyed** checksum (tamper-evidence, not authentication), and the **keyed CRTA round-trip is designed but not yet built** (Section 11).

**Codeword Round-Trip Attestation (CRTA) — proposed by Guardian Posse, LLC.** Beyond certifying the *decoded payload*, the gate will add a check that the codebook **codeword** consumed by the decoder is **bit-identical** to the codeword the encoder emitted — closing the gap in which a drifted or substituted codebook decodes to a *structurally valid* payload that silently differs from the source and passes every payload-level check. The encoder stamps each codeword block with a compact **keyed** tag over `(codebook id, codebook version, codeword bits, sequence)`; at the **decode window** — in real time, not against an at-rest artifact — the multi-agent layer recomputes the tag from the codeword *actually* consumed and requires `encoder-tag == decoder-recomputed-tag`, rejecting any mismatch at the decode boundary before autonomy acts. **A working prototype of this check now exists** — `checkCodewordRoundtrip` in the kojie.works edge tier implements the full HMAC-SHA256 keyed tag recomputation, verified against RFC 4231 known-answer vectors (7 test cases), with hard-fail on tag mismatch and soft-caveat on missing key. The remaining research delta is encoder-side cooperation (the encoder must emit the tag) and field key-management for the shared per-link key (out-of-band provisioning); these are scoped in Section 11.

**Integration:** A contested-RF emulation testbed (configurable loss, jitter, jamming windows) carrying a representative defense workload (Link 16-class telemetry and/or UAS mission/ISR streams) exercises all three leaps end-to-end, instrumented for throughput, fidelity, security, and assurance simultaneously.

### 4.5 Cybersecurity coverage mapped to regulatory frameworks

Assurance claims in this proposal are not free-floating — Guardian Posse maintains a hand-curated, deterministic compliance map (no LLM, no inference) that pins each cybersecurity control claim to a specific standard and states, per claim, whether the posture **governs** (the customer's system must comply and NeurPac/kojie.works is a component inside it), is **evidenced** (Guardian Posse's own mechanism produces supporting evidence, never a certification), or is **gated** (applies only to certified/flight-critical paths not claimed without separate written validation). This is the same honesty discipline used across the Guardian Posse product line and is directly reusable as the program's compliance-traceability artifact:

| Regulatory framework | Relevant leap | Present posture (self-assessed, not certified) |
|---|---|---|
| **CMMC 2.0 Level 2** / **NIST SP 800-171** (CUI handling, access control, audit) | Leap C (verification gate), CRTA | *Evidenced* — attestation receipts, keyed HMAC audit-origin binding (Section 4.2), and the readiness ladder used on adjacent Guardian Posse programs give a self-assessed control-family mapping; no CMMC assessment has been performed. |
| **NIST SP 800-53 / FIPS 140-3** (cryptographic module validation) | Leap B (indistinguishability), CRTA keying | *Gated* — the CRTA tag construction is HMAC-SHA256, verified against RFC 4231 known-answer vectors; this is a keyed-tag primitive, not a FIPS-140-3-validated cryptographic module, and is not claimed as one. |
| **NIST AI Risk Management Framework** | Leap C (multi-agent verification) | *Evidenced* — the deterministic-reconciliation-layer pattern (no agent, including the AI, can override the assurance logic) is the same governance pattern Guardian Posse documents against the NIST AI RMF for its verified-AI legal product; re-grounded here onto telemetry integrity rather than document grounding. |
| **DoD Zero Trust reference architecture** | Leap A (per-node codebook state), Leap C (per-payload attestation) | *Evidenced* — every decoded payload carries an independent, content-addressable attestation rather than a one-time link-level trust decision, consistent with continuous per-transaction verification rather than perimeter trust. |
| **FedRAMP** | Reference deployment (Section 4.3), if hosted headend/GCS services are cloud-delivered | *Governs, not yet pursued* — flagged as an access/programmatic gap (Section 11) if any headend component is cloud-hosted rather than on-prem GCS equipment. |

This mapping is a **compliance-traceability aid, not a certification substitute**: no item above claims CMMC, FedRAMP, or FIPS-140-3 certification. It exists so a program reviewer can see, per control family, exactly which claim is backed by a runtime mechanism (keyed tag, attestation receipt, deterministic reconciliation) versus which remains a self-assessment — and it gives the program a ready-made traceability matrix to update as Leap C matures from prototype to fielded gate.

### 4.3 Reference integration — drone-network encoder/decoder deployment (Guardian Posse as integrator)

To make the three leaps concrete — and reviewable by a subject-matter expert — we anchor the program in a single, detailed reference deployment: installing a NeurPac **encoder** and **decoder** across a tactical **UAS (drone) network**, with the kojie.works verification gate inline at the decode point. This subsection is written as a standalone integration artifact a UAS-datalink/autonomy SME can review.

**Topology.**

- **Airborne edge (encoder):** the NeurPac encoder SDK runs on each drone's mission/flight computer (Cortex-M / SoC class), operating **inside the payload layer** of the existing datalink (MAVLink / STANAG 4586 C2 and Link 16-class ISR), so no waveform or radio change is required. It compacts position/attitude/health telemetry, EO/IR/SAR detection tracks, and mission/C2 messages into 3–10-bit codewords before they reach the contested RF link, and stamps each codeword block with the **CRTA keyed tag** (Section 4.2).
- **Ground/headend (decoder + verification gate):** the NeurPac decoder at the Ground Control Station (GCS) or forward C2 node restores payloads bit-exactly; the kojie.works **edge verification tier** runs inline at the decode window (deterministic fast path, <1 ms target), recomputes the CRTA tag, and emits a confidence-scored attestation receipt per payload. Rejected/flagged payloads and receipts route to the **deferred core tier** (multi-agent consensus) for audit and threshold feedback off the hot path.
- **Swarm codebook plane (Leap A):** drones co-evolve a shared codebook peer-to-peer under intermittent links; the decoder and verification gate track codebook id/version drift and reject on CRTA mismatch before autonomy acts on the data.

**Data classes carried (representative):** C2 uplink commands; position/attitude/health telemetry; EO/IR/SAR detection tracks (Link 16/JREAP-class); and mission/ISR sensor streams.

**Integration interfaces an SME would review:** datalink/waveform and message schemas (MAVLink / STANAG 4586 / Link 16 / JREAP); airborne MCU/SoC compute and latency budget; field key-management/enclave for the asymmetric dual-codebook and CRTA keys; the GCS decode-and-verify insertion point; and the instrumentation taps for throughput, fidelity, security, and assurance.

**Guardian Posse, LLC as integrator (Kojie).** Beyond providing the Leap C gate, Guardian Posse is proposed as the **integration lead** for this reference deployment: packaging the airborne encoder, standing up the GCS decode-and-verify node, implementing CRTA keying and key management, instrumenting the swarm codebook plane, and building the end-to-end contested-RF test harness that exercises all three leaps together. This positions kojie.works as the **assurance-and-integration layer** that turns the AtomBeam/Energration transport primitive into a fielded, certified drone-network capability. The integration role, teaming, and statement of work are **proposed** (Section 11), and the deployment requires **SME and platform/waveform access** the team does not yet hold (Section 11).

### 4.4 How kojie.works advances the exact DSO mission

The DSO Office-wide BAA (HR001125S0013) seeks *revolutionary* advances for national security and explicitly excludes incremental or evolutionary engineering. kojie.works maps onto the BAA's named thrusts as the assurance layer that makes high-risk autonomy *trustworthy* — not as a compression add-on:

- **Autonomy.** Autonomy can only act on data it can trust. kojie.works converts raw decoded throughput into **assured** throughput — every payload carries a confidence-scored, content-addressable attestation, and the **proposed** CRTA round-trip (Section 4.2; designed, not yet built) would close the encoder→decoder codeword-integrity gap so a drifted/substituted codebook cannot silently feed corrupted data into an autonomy loop.
- **Collective intelligence.** The verification gate is itself a collective-intelligence mechanism: **independent adversarial agents reaching consensus** under a deterministic reconciliation layer that no single agent (or the AI) can override. It pairs naturally with the swarm's distributed codebook co-evolution (Leap A) — collective intelligence applied to both the *channel* and its *trust*.
- **Computation.** **Tiered verification** — a deterministic <1 ms fast path inline plus a deferred heavyweight multi-agent consensus — is a new computation pattern for assurance at the tactical edge, where the trust decision must fit inside an autonomy cycle on constrained hardware. This pattern is now **prototyped**: the deterministic fast path (with telemetry/protocol/codebook-consistency re-grounding) and the deferred consensus tier run end-to-end in the kojie.works platform, the edge path measured **sub-millisecond on commodity hardware** — on synthetic telemetry, with the fielded operating point still to be proven (Section 11).
- **Sensing / AI-enabled science.** By certifying decoded sensor/ISR payloads before they are consumed, kojie.works grounds downstream sensing and AI on **verified** inputs, with calibrated confidence and replayable, auditable receipts — directly supporting trustworthy AI-enabled science.

**Why this is revolutionary, not incremental.** This is not a CRC/MAC bolt-on after the fact; it is a **semantic-layer, multi-agent assurance primitive co-designed with the codebook transport**, operating at the decode boundary inside the latency budget of autonomy. The existing, operational kojie.works platform de-risks it from a green-field build — the *science* is the telemetry re-grounding, the <1 ms tiering, and the CRTA round-trip guarantee (all scoped in Section 11).

---

## 5. Heilmeier Catechism

**1. What are you trying to do? (plain language)**
Move far more battlefield data over jammed, watched, narrow radio links — and make that data both *unreadable to the enemy* and *trustworthy to our own autonomy* — by letting both ends share a learned "codebook" that turns data into tiny, noise-like pointers, and by letting that codebook reshape itself in the field.

**2. How is it done today, and what are the limits?**
Today: discard data, add satellites/spectrum, or stack separate compression + encryption + integrity layers. Limits: lossy compression destroys mission signal; new RF assets are slow, costly, and attackable; stacked layers add latency and attack surface; conventional encryption is exposed to harvest-now-decrypt-later; and all codebook/compression schemes assume a *static, pre-trained* model that fails on novel, contested data.

**3. What is new, and why will it succeed?**
New: (A) codebooks that **self-form across a disconnected swarm** (extending today's central, offline ML codebook generation into the contested field), (B) a **formal security proof** that one transform delivers compression+confidentiality+integrity, (C) a **verification gate** that certifies decoded data. Why it will succeed: the underlying codebook primitive is already **fielded and government-validated** — 100%-lossless SDA tests reaching up to 12.6× and a Link 16/JREAP sample at 2×+ — so we are not betting on the primitive existing; we are advancing it from product to provable, adaptive, assured science.

**4. Who cares? What difference if it works?**
Every bandwidth-denied mission: UAS swarms, undersea/maritime ISR, SDA/space data links, contested C2, and dual-use critical-infrastructure (grid/utility OT). Difference: **8–10× more trusted data per link**, HNDL-immune, certified for autonomy, on a microcontroller — without buying spectrum or aircraft.

**5. What are the risks?**
Scientific: field codebook convergence may be too slow or unstable under heavy loss (Leap A); the indistinguishability bound may require impractical codebook refresh rates (Leap B); the verification gate may not fit the latency budget (Leap C). Each risk has an explicit go/no-go (Section 6) and a graceful fallback to the demonstrated static-codebook baseline. Programmatic gaps are consolidated in Section 11.

**6. Midterm and final "exams"?**
Section 6 metrics. Midterm: self-forming codebook converges on a novel distribution under ≥10% loss with quantified residual reduction; security proof sketch + randomness-battery pass. Final: ≥8× effective throughput on contested-RF emulation with bit-exact reconstruction, formal indistinguishability bound, and ≥99% adversarial-injection detection at <1 ms added latency.

---

## 6. Measurable Objectives & Go/No-Go Metrics

| # | Objective | Baseline | Program target (revolutionary leap) | Go/No-Go gate |
|---|---|---|---|---|
| M1 | Effective throughput on **contested/degraded** RF emulation, bit-exact | ~4× typical; up to 12.6× (92.1% reduction — already **> 90%**) in favorable, high-redundancy clean-link SDA scenarios | **≥ 8×**, with **≥ 90% reduction sustained** on the highest-redundancy payload classes (repetitive telemetry/health frames), under ≥10% loss + jamming windows | ≥6× by midterm; ≥90%-reduction operating point identified and reproduced under loss by midterm |
| M2 | **Self-forming** codebook adaptation to a novel payload distribution, no headend retrain | static, offline-trained | Converge within a bounded packet budget; **≤15%** residual-reduction penalty vs. oracle static codebook | Convergence demonstrated under ≥10% loss |
| M3 | **Formal security**: attacker distinguishing advantage with partial codebook compromise | empirical "looks like noise" | Proven indistinguishability bound; pass NIST-class randomness battery | Proof sketch + battery pass at midterm |
| M4 | **Verification gate**: adversarial mismatch/injection detection | none | **≥ 99%** detection, **< 1%** false-positive, **< 1 ms** added latency | ≥95% detection at midterm |
| M5 | **Edge footprint**: encoder on representative defense MCU (Cortex-M class) | ~1 ms on MCU | Maintain **≤ 1 ms** with adaptive codebook enabled | No latency regression vs. static |

---

## 7. Program Plan, Schedule & Cost

**Structure:** Accelerated Award seedling, **total < $2M**, **12-month base + 6-month option**.

- **Base, Months 1–4 — Feasibility & instrumentation.** Stand up contested-RF emulation testbed; integrate NeurPac baseline; independently re-measure partner throughput numbers; define adversary model.
- **Base, Months 5–8 — Leaps A & B.** Prototype self-forming distributed codebook; first security-reduction sketch; randomness batteries. **Midterm exam (M2, M3 gates).**
- **Base, Months 9–12 — Leap C & integration.** Stand up the verification gate; end-to-end contested demo; **Base final exam (M1, M4, M5).**
- **Option, Months 13–18 — Hardening & field/HIL.** Hardware-in-the-loop on the **drone-network reference deployment** (Section 4.3; Link 16-class and/or UAS telemetry), led by Guardian Posse as integrator; transition packaging; independent red-team.

**Cost basis (seedling):** small core team (PI + research engineers + a verification engineer), testbed/emulation compute, representative MCU/SoC hardware, and partner (AtomBeam) NeurPac SDK/IP engineering support. Detailed Cost Volume to follow per BAA template upon Abstract encouragement.

---

## 8. Team & Roles

- **Energration, LLC (Prime / performer):** holds the award, leads program execution, integration, and the contested-RF testbed; owns delivery of the three research leaps and the program metrics.
- **AtomBeam (core technology partner):** the codebook primitive itself — fielded SDK + Silicon IP, ~70 issued U.S. patents / 110+ pending, and government-validated results (SDA Link 16, 86–89% reduction, contract expanded). This removes the "does the core thing even work" risk so program dollars are spent on genuine science.
- **Guardian Posse, LLC (proposal preparation; proposed Leap C verification-gate provider *and* integration lead):** BAA capture and proposal development for this submission; via its **kojie.works** multi-agent verification platform, the proposed provider of the Leap C assurance gate (independent adversarial agents, deterministic confidence caps, calibrated confidence, SHA-256 attestation receipts, replay stability); and the proposed **integration lead** for the drone-network reference deployment (Section 4.3) — airborne encoder packaging, GCS decode-and-verify node, CRTA keying/key-management, swarm-codebook instrumentation, and the end-to-end contested-RF test harness. The platform is operational today; since this Abstract's first draft a prototype now **re-grounds the consensus onto decoded-telemetry integrity** (protocol/physics/codebook-consistency checks) and implements the **two-tier latency split** (deterministic edge fast path measured sub-millisecond on commodity hardware + deferred core consensus). Independent re-measurement on **fielded** telemetry and target hardware, the LLM-grounded consensus panel at scale, the keyed **CRTA** round-trip, and integration teaming are scoped as research and dependencies in Section 11.

---

## 9. Transition & Dual-Use

- **Defense:** SDA/space data links, UAS/swarm autonomy, undersea/maritime ISR, contested C2 — drop-in at the payload layer (zero protocol changes), so transition does not require re-architecting radios.
- **Civil/critical infrastructure:** grid and industrial OT backhaul (substations, DERs, smart metering) — directly relevant to homeland resilience and an active commercial pursuit for the NeurPac primitive.
- **Acquisition fit:** Silicon IP + SDK packaging suits both program-of-record integration and rapid OT-agreement seedling-to-scale paths.

---

## 10. Risk & Mitigation Summary

| Risk | Likelihood | Impact | Mitigation / fallback |
|---|---|---|---|
| Field codebook convergence too slow/unstable under heavy loss (Leap A) | Med | High | Bounded-budget convergence target; graceful fallback to demonstrated static codebook (still 4×+). |
| Indistinguishability bound needs impractical refresh cadence (Leap B) | Med | Med | Characterize the cost curve; deliver the *bound* even if the operating point is conservative. |
| Verification gate exceeds latency budget (Leap C) | Med | Med | Tiered verification (fast path + deferred deep check); quantify the assurance/latency Pareto front. |

---

## 11. Gaps & Substantiation Status

*This section consolidates every open item, unproven claim, and unsourced capability so reviewers see the program's risk honestly in one place. Key caveats are also flagged inline where they arise (Sections 4.2–4.4, 7, 8); this section gathers them so nothing is hidden.*

**Partner-reported figures not yet independently verified by the team.**
All quantitative NeurPac results in this Abstract — ~4× typical reduction, the 68.6%–92.1% / 3.2×–12.6× SDA test spread, the 58% / 2×+ Link 16/JREAP (L3Harris) sample, ~70% oilfield reduction, microsecond/~1 ms latency, and ~70 issued / 110+ pending patents — are AtomBeam-reported (primary source: the AtomBeam NeurPac / Energration technical deck, 2026, plus the SDA validation). They have **not** yet been re-measured by the proposing team. Program Months 1–4 independently re-measure each figure under instrumented, adversarial conditions before it is reported as a program result.

**Capabilities that do not exist today (core research risk).**
- *Self-forming distributed codebook (Leap A):* Partner evidence (the technical deck) demonstrates **ML-generated codebooks** and a **distributed Trainer/Encoder/Decoder** topology with 100%-lossless multi-scenario results. What remains **unproven** is *online, in-field codebook co-evolution across a disconnected swarm without a central-Trainer/headend round-trip*, and its convergence/stability under packet loss. Demonstrated training is offline/centralized; the contested-edge online adaptation is the research delta.
- *Formal indistinguishability bound (Leap B):* security is presently an empirical "looks like noise" claim; **no formal proof exists**, and quantum-resistance is asserted from the absence of algebraic structure rather than proven. TRL 2–3.
- *Verification gate (Leap C):* the proposed provider is **Guardian Posse, LLC (kojie.works)**, contributing an **operational** multi-agent verification platform — a real de-risking versus a green-field build. The platform's original application grounds in a **document/text corpus** at human timescales. **Since this Abstract's first draft, a working prototype now implements both Leap C deltas** on synthetic telemetry: (1) the consensus is **re-grounded** from citations onto *decoded-telemetry integrity* — codebook id/version, schema, value-range, decode-size drift, and **cross-field protocol/physics consistency** (soft-caveat or hard-reject rules) — with the core independently **re-deriving the verdict from the payload** rather than trusting the edge receipt; and (2) the **latency tiering** is built — a deterministic edge fast path with an **explicit microsecond budget and per-payload within-budget reporting**, plus a deferred multi-agent core consensus off the hot path. **What remains unproven** (the Leap C research): the operating point on **fielded** Link 16/UAS telemetry and target MCU/SoC hardware — today's edge fast path is **measured sub-millisecond on commodity hardware against a synthetic stream**, a measured-on-host target and *not* a fielded <1 ms real-time guarantee; the prototype's consensus agents are **deterministic heuristics**, not an LLM-grounded multi-agent panel at scale; calibration is an honest pass-through; the receipt digest is a **non-keyed** checksum (tamper-evidence, not authentication); and the **keyed CRTA codeword round-trip** is **now prototyped** — `checkCodewordRoundtrip` is built and RFC 4231-verified — but still requires encoder-side tag emission and field key-management (Section 11). Independent re-measurement under instrumented, adversarial conditions is Program Months 1–4.

**Cybersecurity/regulatory mapping and proof/patent evidence are self-assessed, not certifying.**
The regulatory mapping (Section 4.5) and the formal-proofs/patent-portfolio evidence (Appendix B) are Guardian Posse's own, already-built artifacts — real, machine-checked, and filed where stated — but none of it substitutes for the independent verification this program performs. Specifically: no CMMC/FedRAMP/FIPS-140-3 assessment has been performed (Section 4.5 marks each item *evidenced* or *gated*, never *certified*); the Leap B/C Isabelle theories still carry 4 total open `sorry` items marking the unproved research frontier (Appendix B.1); and the 36-invention patent portfolio (15 USPTO-submitted, 20 in preparation) evidences Guardian Posse's R&D velocity on adjacent primitives, not a completed Leap A/B/C proof or a NeurPac core-algorithm patent position (that estate is AtomBeam's, Appendix A).

**Sourcing / staffing gaps.**
- *Leap C provider* is proposed as **Guardian Posse, LLC (kojie.works)** via subcontract, adapting its existing verification platform; final teaming and statement of work to be confirmed.
- *Integration lead* is proposed as **Guardian Posse, LLC** for the drone-network reference deployment (Section 4.3) in addition to the Leap C gate; division of labor with Energration/AtomBeam, final teaming, and statement of work to be confirmed.
- *Verification engineering* capacity is a hiring/subcontract dependency for the base period.

**Access / data gaps.**
- *Representative defense data:* the contested-RF demonstration assumes access to Link 16-class telemetry and/or UAS mission/ISR datasets; government-furnished data or a partner data path may be required.
- *Defense data-link HIL* (option period) depends on access to representative radio hardware.
- *Drone-network reference deployment (Section 4.3):* requires a **UAS datalink / autonomy subject-matter expert** to review the integration artifact, plus government-furnished or partner access to a representative drone platform, waveform, and message sets (MAVLink / STANAG 4586 / Link 16 / JREAP). The integration topology is **proposed and not yet built**.
- *CRTA keying (Section 4.2/4.3):* the round-trip codeword attestation depends on encoder-side cooperation to emit the keyed tag and on field **key management** for the shared key; neither is implemented today.

**TRL summary.**
- NeurPac primitive (clean link), incl. ML codebook generation + distributed topology: ~TRL 6–7 (partner-reported).
- Leap A *online, in-field codebook co-evolution under contested links*: TRL 2–3 (the demonstrated self-forming/distributed pieces are higher, but the headless field-adaptation delta is early).
- Leaps B and C: TRL 2–3 — this is where the program's high-risk/high-payoff science lives. (Leap C's telemetry re-grounding and latency tiering now exist as a **synthetic-data prototype**, raising the software-maturity floor; the fielded-telemetry / target-hardware operating point, the LLM-grounded consensus at scale, and the keyed CRTA round-trip remain TRL 2–3.)

---

## 12. Alignment to the DSO BAA — and What We Are *Not* Proposing

**We are proposing** a revolutionary, measurable leap with a non-obvious technical insight, a hard national-security problem, and credible scientific grounding (a government-validated primitive plus three falsifiable research leaps with go/no-go exams). This squarely fits DSO themes in **computation, autonomy, collective intelligence, and sensing**.

**We are explicitly *not* proposing** incremental compression improvements, standard engineering optimization of an existing product, or an evolutionary radio upgrade. The product (NeurPac) is the *starting line*, not the deliverable. The deliverable is the **science** of self-forming, provably-secure, assurance-certified codebook transport for the contested edge.

---

## Appendix A — Validation & IP References (partner-reported)

- **AtomBeam NeurPac technical deck (Energration, 2026):** ML-generated codebooks from payload patterns; distributed Trainer/Encoder/Decoder; microsecond-class encode/decode; deep obfuscation (only codewords on the wire; codewords can be encrypted).
- **SDA testing (100% lossless):** 9 scenarios spanning **68.6%–92.1% reduction (3.2×–12.6× added bandwidth)**; bit-exact reconstruction.
- **Link 16 / JREAP:** L3Harris PCAP sample, 1,465 TCP packets (30–450 B), **58% average reduction → 2×+** JREAP bandwidth; positioned as a seamless bandwidth upgrade to aging Link 16.
- **Remote-edge (oilfield):** **~70% reduction**, 9.5 MB/min → 2.8 MB/min, enabling **100% data delivery** over bandwidth-limited satellite/cellular.
- **Latency/footprint:** microsecond-class (≈1 ms on low-end MCUs); SDK + Silicon IP; inside the payload layer (zero protocol changes); stateless per packet.
- **Patents (representative):** US 11,232,076 B2; US 11,700,013 B2; US 12,407,364 B2; US 12,566,548 B2; US 11,687,241 B2; US 12,199,643 B1. Estate: ~70 issued U.S. / 110+ pending.

*Substantiation status for all Appendix A figures is tracked in Section 11 (Gaps).*

---

## Appendix B — Formal Proofs, Runtime Enforcement & Patent Portfolio as Program Substantiation

*This appendix answers the reviewer question "what evidence exists today, beyond assertions?" It draws only on artifacts Guardian Posse has already built, machine-checked, or filed — none of it is a claim about NeurPac's core codebook algorithm (that evidence is Appendix A, partner-reported).*

**B.1 — Machine-checked proofs (Isabelle/HOL 2024, `formal/`).**
A standing Isabelle session (`isabelle build -D formal/`) formalizes exactly the properties the BAA metrics require a *proof* for, not an assertion:

| Property proved | Theory | Status |
|---|---|---|
| VeriGate Trust Score is bounded, monotone, and severity-gated (a single hard-failing check cannot be outvoted by any number of passing checks — the "outvoting-prevention" property underlying M4) | `formal/VeriGate/VTS_Properties.thy` | **Sorry-free** — every proof step is discharged. |
| Codebook lossless round-trip (`decode(encode(p)) = p` for any in-domain payload) | `formal/LeapB/NeurPac_Codebook.thy` | Sorry-free structural lemma supporting M1's bit-exactness claim. |
| Indistinguishability game + security-reduction skeleton (M3) | `formal/LeapB/NeurPac_IndistGame.thy`, `NeurPac_SecurityReduction.thy` | Game and bound structure complete; **3 open `sorry` items mark the exact research frontier** the program would fund — stated, not hidden. |
| Distributed codebook convergence channel model (M2) | `formal/LeapA/NeurPac_LossModel.thy`, `NeurPac_Convergence.thy` | Channel model + geometric convergence bound complete; **1 open `sorry`** on the field-adaptation delta. |

Every theorem is registered in a machine-readable manifest (`formal/compliance-manifest.json`) that binds each proved property to (a) the DARPA metric it substantiates, (b) the specific runtime check family that enforces it in the shipped verification code (e.g., `vts_severity_gate` → `lib/verigate-edge/src/opm.ts`'s Outvoting-Prevention Monitor), and (c) whether enforcement is a structural guarantee or an explicit runtime clamp. This is the same discipline the program would apply to Leap B/C deliverables: **a proof is not "done" until it is wired to a runtime check**, and the manifest makes that wiring auditable rather than asserted. An independent arithmetic-core check of the underlying trust-composition monoid is additionally machine-checked by SMT (Z3) as a second, differently-tooled cross-check of the same algebraic properties.

**B.2 — Patent portfolio as evidence of executed, not aspirational, R&D.**
Guardian Posse's own applied-cryptography and verification research — the same team proposed for Leap C and the integration role — has filed **36 tracked inventions**, of which **15 have been submitted to the USPTO (filed 2026-07-07)** and 20 remain in internal preparation (none are claimed as granted). This is offered as evidence of *research velocity and reduction-to-practice discipline* on directly relevant primitives, not as prior art for NeurPac's core codebook (Appendix A, AtomBeam's independent, much larger estate of ~70 issued/110+ pending). Filings most directly relevant to this program's Leap B/C claims:

| Filing | Relevance to this program |
|---|---|
| Codeword Round-Trip Attestation (CRTA) + chain binding | Directly implements the Section 4.2 CRTA construction now prototyped (`checkCodewordRoundtrip`, RFC 4231-verified). |
| Rotor CRTA (extends CRTA to bind quaternion/geometric state) | A sibling construction showing the CRTA pattern generalizes beyond flat codewords — relevant to Leap A's swarm-state binding. |
| Outvoting-Prevention Monitor / formal-monitor pattern | The runtime enforcement referenced in B.1's manifest; the mechanism that keeps Leap C's deterministic reconciliation layer from being overridden by any single agent. |
| Assurance-case (GSN/SACM) binding to a bundle root | A pattern for folding per-run formal-proof evidence into an auditable assurance case — a candidate template for the program's own final-exam evidence package. |
| Attestation composition algebra | Formalizes how multiple independent attestations (CRTA, VTS, audit-origin HMAC) compose into one receipt without silently laundering a failure — relevant to Leap C's multi-check consensus. |
| Verified-AI confidence certification (Platt-calibrated confidence + calibration proof) | The calibration methodology Leap C's confidence score would need to graduate from an honest pass-through (today) to a certified score. |

**B.3 — "Reports": existing generation pipelines the program can reuse, not build from scratch.**
Guardian Posse already operates two machine-generated reporting pipelines against exactly this kind of proof/compliance evidence, both re-run-on-change (not hand-edited) and both applicable as templates for DARPA program deliverables: (1) an **OSCAL-format compliance export** that mirrors a readiness/control-family model into the NIST-standard machine-readable format auditors and government reviewers consume, self-asserted at the family level and explicitly never promoted past what the underlying model supports; and (2) a **whitepaper-to-PDF pipeline** that renders long-form technical/compliance narrative into a distributable, byte-faithful document from the same source of truth as the live pages. Adapting either pipeline to emit a DARPA-specific "Proof & Compliance Status Report" per programmatic milestone — proved theorems, open `sorry` items, runtime-enforcement wiring, and go/no-go metric status in one machine-generated document — is a low-risk, mostly-plumbing task, not new research, and is proposed as an in-kind program-management deliverable (Section 7) rather than a funded research line.

*Honesty note: nothing in this appendix substitutes for the independent re-measurement the program performs in Months 1–4 (Section 11). It documents that Guardian Posse's proposed verification-gate and integration role are backed by machine-checked proofs (with open research items honestly marked), filed IP, and reusable reporting tooling — not that any BAA metric is already met.*

---

*Prepared by Guardian Posse, LLC for Energration, LLC (Prime), in partnership with AtomBeam (NeurPac). For DARPA DSO Office-wide BAA HR001125S0013. Draft for internal review.*
