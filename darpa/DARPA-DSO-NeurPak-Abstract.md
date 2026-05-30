# Codebook-Native Information Transport for Assured Autonomy in Contested, Bandwidth-Denied Environments

**Program concept codename: NEURPAK-DEFEND**

> Elevating a learned codebook from a data-compaction *product* into a foundational, self-forming, provably-secure information-transport *primitive* for the contested tactical edge.

---

## Submission Cover Data

| Field | Detail |
|---|---|
| **Solicitation** | HR001125S0013 — DARPA Defense Sciences Office (DSO) Office-wide BAA |
| **Submission pathway** | Abstract (per DSO encouragement to submit an Abstract before a Full Proposal) |
| **Award pathway requested** | Accelerated Award Option (seedling, total cost < $2M) |
| **Deadline targeted** | On or before 2 June 2026, 4:00 PM EDT |
| **Lead organization** | Guardian Posse, LLC — *Verified AI Systems* (Russellville, AR) |
| **Core technology partner** | AtomBeam Technologies — **NeurPak** codebook compaction (SDK + Silicon IP) |
| **DSO thematic alignment** | Computation; Autonomy; Collective Intelligence; Sensing; AI-enabled science |
| **Primary point of contact** | Guardian Posse, LLC · kojie@kojie.works |
| **BAA coordinator (for reference)** | HR001125S0013@darpa.mil |

> **Note on figures.** Quantitative results attributed to AtomBeam below are drawn from AtomBeam's reported government validations and issued-patent record. Consistent with Guardian Posse's *independent-verification* discipline, every baseline figure carried into this effort will be **re-measured by the proposing team under instrumented, adversarial conditions** before it is reported as a program result. We mark each number as **[Demonstrated — partner]** or **[Proposed — to be proven]** so DARPA sees exactly where the science risk lives.

---

## 1. Executive Summary

Modern defense autonomy is starved at the last tactical mile. Sensors, drones, undersea nodes, and dispersed C2 generate orders of magnitude more data than contested RF links can carry. The standard responses — buy more spectrum, add satellites, or lossy-throw-away data — are incremental, and DSO rightly excludes incremental engineering.

We propose a different premise: **treat the wire not as a byte pipe but as a learned, shared latent channel.** AtomBeam's NeurPak already demonstrates the seed of this idea as a fielded compaction product — replacing 64/128/200-bit *sourceblocks* with 3–10-bit *codewords* via a trained codebook, stateless per packet, lossless, in ~1 ms on a microcontroller. In U.S. Space Development Agency validation it reduced Link 16 satellite-tactical streams by **86–89%**, multiplying effective RF throughput **7–9×** with bit-exact reconstruction **[Demonstrated — partner]**.

That is a remarkable product. It is **not yet science**, and we will not pretend it is. The revolutionary leap NEURPAK-DEFEND pursues is to ask — and answer with proofs and instrumented demonstrations — three questions no compression product has answered:

1. **Can the codebook *form itself in the field*?** Today codebooks are trained offline from representative samples. We will build codebooks that **co-evolve across a disconnected swarm** under intermittent links, tracking *never-before-seen* payload distributions (new emitters, new mission data) **without a headend round-trip** — collective intelligence at the information layer.
2. **Can one transform deliver compression + confidentiality + integrity as a single, provable information-theoretic primitive?** AtomBeam's asymmetric dual-codebook makes the wire "look like noise." We will move that from an empirical claim to a **formal indistinguishability bound** with a quantified attacker advantage — establishing whether codebook transport is genuinely *harvest-now-decrypt-later* immune because there is **no factorable algebraic structure on the wire**.
3. **Can decoded data be *certified* fast enough to trust autonomy?** Guardian Posse's multi-agent *verified-AI* gate will sit at the headend to detect codebook drift, adversarial mismatch injection, and silent corruption — turning raw throughput into **assured** throughput.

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
| **Integrity / assurance** (CRC, MAC, after the fact) | A mismatch-probability fallback + verified-AI gate makes corruption and adversarial injection *detectable at the semantic layer*. |

The **non-obvious** part — and the reason this is research, not product — is that *collapsing these three into one learned transform is only safe and useful if the codebook can adapt in the field and if the security can be proven, not asserted.* That is the open scientific frontier NEURPAK-DEFEND attacks.

---

## 4. Technical Approach

### 4.1 Baseline we build from — NeurPak today *(demonstrated, do not re-invent)*

- **Mechanism:** offline-trained codebook; encoder replaces 64/128/200-bit sourceblocks with 3–10-bit codewords; decoder reverse-lookup restores data **bit-exactly**. **[Demonstrated — partner]**
- **Footprint / latency:** SDK for MCUs and Silicon IP for SoCs; ~**1 ms** execution on low-end microcontrollers; operates entirely **inside the payload layer** (zero protocol changes). **[Demonstrated — partner]**
- **Throughput:** ~**75% reduction (~4×)** typical; **86–89%** reduction / **7–9×** effective bandwidth on Link 16-class defense links (SDA validation, contract expanded). **[Demonstrated — partner]**
- **Security seed:** asymmetric **dual-codebook** so an attacker who compromises an edge encoder still cannot decode the wire; payload appears as random noise; claimed inherent quantum resistance. **[Demonstrated (construction) / Proposed (formal proof)]**
- **IP estate:** ~70 issued U.S. patents, 110+ pending, incl. US 11,232,076 B2 and US 11,700,013 B2 (codebook/sourceblock architecture), US 12,407,364 B2 / US 12,566,548 B2 (asymmetric dual-codebooks), US 11,687,241 B2 (mismatch-probability fallback), US 12,199,643 B1 (VQ-VAE + LSTM neural modes). **[Demonstrated — partner]**

### 4.2 The proposed research — three revolutionary leaps *(the science risk)*

**Leap A — Self-forming, mission-adaptive codebooks under contested links.**
Replace offline codebook training with **distributed, online codebook co-evolution** across a swarm experiencing intermittent connectivity and packet loss. Research questions: How fast can a shared codebook converge on a *novel* payload distribution without a headend round-trip? What is the residual-reduction penalty versus an oracle static codebook? How do nodes reconcile divergent codebooks after a comms blackout without a re-sync handshake? **[Proposed — to be proven]**

**Leap B — From "looks like noise" to a proven indistinguishability bound.**
Formally characterize the asymmetric dual-codebook construction. Deliver a **security reduction** quantifying an attacker's distinguishing advantage given partial codebook compromise, and validate the wire output against NIST-class randomness batteries. Establish the conditions (codebook size, refresh cadence, sourceblock entropy) under which codebook transport is provably **HNDL-immune**. **[Proposed — to be proven]**

**Leap C — Verified-AI assurance gate for decoded autonomy data.**
Integrate Guardian Posse's **multi-agent consensus** verification at the headend to certify each decoded payload: detect codebook drift, adversarial mismatch/codeword-injection, and silent corruption, emitting a confidence-scored, cryptographically receipted attestation — within a **<1 ms added latency** budget so autonomy loops are not broken. **[Proposed — to be proven]**

**Integration:** A contested-RF emulation testbed (configurable loss, jitter, jamming windows) carrying a representative defense workload (Link 16-class telemetry and/or UAS mission/ISR streams) exercises all three leaps end-to-end, instrumented for throughput, fidelity, security, and assurance simultaneously.

---

## 5. Heilmeier Catechism

**1. What are you trying to do? (plain language)**
Move far more battlefield data over jammed, watched, narrow radio links — and make that data both *unreadable to the enemy* and *trustworthy to our own autonomy* — by letting both ends share a learned "codebook" that turns data into tiny, noise-like pointers, and by letting that codebook reshape itself in the field.

**2. How is it done today, and what are the limits?**
Today: discard data, add satellites/spectrum, or stack separate compression + encryption + integrity layers. Limits: lossy compression destroys mission signal; new RF assets are slow, costly, and attackable; stacked layers add latency and attack surface; conventional encryption is exposed to harvest-now-decrypt-later; and all codebook/compression schemes assume a *static, pre-trained* model that fails on novel, contested data.

**3. What is new, and why will it succeed?**
New: (A) codebooks that **self-form across a disconnected swarm**, (B) a **formal security proof** that one transform delivers compression+confidentiality+integrity, (C) a **verified-AI gate** that certifies decoded data. Why it will succeed: the underlying codebook primitive is already **fielded and government-validated at 7–9×** on Link 16 — we are not betting on the primitive existing; we are advancing it from product to provable, adaptive, assured science.

**4. Who cares? What difference if it works?**
Every bandwidth-denied mission: UAS swarms, undersea/maritime ISR, SDA/space data links, contested C2, and dual-use critical-infrastructure (grid/utility OT). Difference: **8–10× more trusted data per link**, HNDL-immune, certified for autonomy, on a microcontroller — without buying spectrum or aircraft.

**5. What are the risks?**
Scientific: field codebook convergence may be too slow or unstable under heavy loss (Leap A); the indistinguishability bound may require impractical codebook refresh rates (Leap B); the verification gate may not fit the latency budget (Leap C). Each risk has an explicit go/no-go (Section 7) and a graceful fallback to the demonstrated static-codebook baseline.

**6. How much will it cost?**
Seedling under the Accelerated Award Option, **total < $2M** (Section 8).

**7. How long?**
**12 months base** + a **6-month option** (Section 8).

**8. Midterm and final "exams"?**
Section 7 metrics. Midterm: self-forming codebook converges on a novel distribution under ≥10% loss with quantified residual reduction; security proof sketch + randomness-battery pass. Final: ≥8× effective throughput on contested-RF emulation with bit-exact reconstruction, formal indistinguishability bound, and ≥99% adversarial-injection detection at <1 ms added latency.

---

## 6. Measurable Objectives & Go/No-Go Metrics

| # | Objective | Baseline | Program target (revolutionary leap) | Go/No-Go gate |
|---|---|---|---|---|
| M1 | Effective throughput on **contested/degraded** RF emulation, bit-exact | ~4× typical; 7–9× clean-link [partner] | **≥ 8×** under ≥10% loss + jamming windows | ≥6× by midterm |
| M2 | **Self-forming** codebook adaptation to a novel payload distribution, no headend retrain | static, offline-trained | Converge within a bounded packet budget; **≤15%** residual-reduction penalty vs. oracle static codebook | Convergence demonstrated under ≥10% loss |
| M3 | **Formal security**: attacker distinguishing advantage with partial codebook compromise | empirical "looks like noise" | Proven indistinguishability bound; pass NIST-class randomness battery | Proof sketch + battery pass at midterm |
| M4 | **Verified-AI assurance**: adversarial mismatch/injection detection | none (product) | **≥ 99%** detection, **< 1%** false-positive, **< 1 ms** added latency | ≥95% detection at midterm |
| M5 | **Edge footprint**: encoder on representative defense MCU (Cortex-M class) | ~1 ms on MCU [partner] | Maintain **≤ 1 ms** with adaptive codebook enabled | No latency regression vs. static |

---

## 7. Program Plan, Schedule & Cost

**Structure:** Accelerated Award seedling, **total < $2M**, **12-month base + 6-month option**.

- **Base, Months 1–4 — Feasibility & instrumentation.** Stand up contested-RF emulation testbed; integrate NeurPak baseline; reproduce/re-verify partner throughput numbers independently; define adversary model.
- **Base, Months 5–8 — Leaps A & B.** Prototype self-forming distributed codebook; first security-reduction sketch; randomness batteries. **Midterm exam (M2, M3 gates).**
- **Base, Months 9–12 — Leap C & integration.** Verified-AI gate at the headend; end-to-end contested demo; **Base final exam (M1, M4, M5).**
- **Option, Months 13–18 — Hardening & field/HIL.** Hardware-in-the-loop on a representative defense data link (Link 16-class and/or UAS telemetry); transition packaging; independent red-team.

**Cost basis (seedling):** small core team (PI + research engineers + a verification engineer), testbed/emulation compute, representative MCU/SoC hardware, and partner (AtomBeam) NeurPak SDK/IP engineering support. Detailed Cost Volume to follow per BAA template upon Abstract encouragement.

---

## 8. Why This Team

- **AtomBeam (technology partner):** the codebook primitive itself — fielded SDK + Silicon IP, ~70 issued U.S. patents / 110+ pending, and **government-validated** results (SDA Link 16, 86–89% reduction, contract expanded). This removes the "does the core thing even work" risk and lets the program spend its dollars on genuine science.
- **Guardian Posse, LLC (lead — *Verified AI Systems*):** multi-agent AI verification discipline (4-agent consensus, crypto-signed audit trails) applied today across nuclear decommissioning (MARSSIM/NUREG-1575), engineering, and legal-reasoning verification. This is the exact independent-verification competency Leap C requires — and the cultural reason every baseline figure in this Abstract is flagged for re-measurement rather than taken on faith.
- **Dual-use grounding:** the same primitive is already being pointed at utility/grid OT telemetry (substation IEC 61850, DERMS, AMI), giving the program a civilian transition surface alongside the defense mission.

---

## 9. Transition & Dual-Use

- **Defense:** SDA/space data links, UAS/swarm autonomy, undersea/maritime ISR, contested C2 — drop-in at the payload layer (zero protocol changes), so transition does not require re-architecting radios.
- **Civil/critical infrastructure:** grid and industrial OT backhaul (substations, DERs, smart metering) — directly relevant to homeland resilience and already an active commercial pursuit.
- **Acquisition fit:** Silicon IP + SDK packaging suits both program-of-record integration and rapid OT-agreement seedling-to-scale paths.

---

## 10. Risk & Mitigation Summary

| Risk | Likelihood | Impact | Mitigation / fallback |
|---|---|---|---|
| Field codebook convergence too slow/unstable under heavy loss (Leap A) | Med | High | Bounded-budget convergence target; graceful fallback to demonstrated static codebook (still 4×+). |
| Indistinguishability bound needs impractical refresh cadence (Leap B) | Med | Med | Characterize the cost curve; deliver the *bound* even if the operating point is conservative. |
| Verification gate exceeds latency budget (Leap C) | Med | Med | Tiered verification (fast path + deferred deep check); quantify the assurance/latency Pareto front. |
| Overstated baseline | Low | High | Independent re-measurement of every partner figure before it is reported as a program result. |

---

## 11. Alignment to the DSO BAA — and What We Are *Not* Proposing

**We are proposing** a revolutionary, measurable leap with a non-obvious technical insight, a hard national-security problem, and credible scientific grounding (a government-validated primitive plus three falsifiable research leaps with go/no-go exams). This squarely fits DSO themes in **computation, autonomy, collective intelligence, and sensing**.

**We are explicitly *not* proposing** incremental compression improvements, standard engineering optimization of an existing product, or an evolutionary radio upgrade. The product (NeurPak) is the *starting line*, not the deliverable. The deliverable is the **science** of self-forming, provably-secure, assurance-certified codebook transport for the contested edge.

---

## Appendix A — Validation & IP References (partner-reported)

- **SDA / Link 16:** 86–89% reduction of satellite-tactical data streams; 7–9× effective bandwidth on the same RF link; bit-exact reconstruction; contract expanded.
- **Latency/footprint:** ~1 ms on low-end MCUs; SDK + Silicon IP; operates inside the payload layer (zero protocol changes); stateless per packet.
- **Patents (representative):** US 11,232,076 B2; US 11,700,013 B2; US 12,407,364 B2; US 12,566,548 B2; US 11,687,241 B2; US 12,199,643 B1. Estate: ~70 issued U.S. / 110+ pending.

*All Appendix A figures are partner-reported and will be independently re-verified by the proposing team under instrumented, adversarial conditions before being reported as program results.*

---

*Prepared by Guardian Posse, LLC — Verified AI Systems — in partnership with AtomBeam (NeurPak). For DARPA DSO Office-wide BAA HR001125S0013. Draft for internal review.*
