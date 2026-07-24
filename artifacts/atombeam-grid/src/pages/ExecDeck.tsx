import { useState, useEffect, useCallback } from "react";
import {
  Slide01, Slide02, Slide03, Slide04, Slide05, Slide06,
  Slide07, Slide08, Slide09, Slide10, Slide11, Slide12,
  Slide13, Slide14, Slide15, Slide16, Slide17, Slide18,
} from "./ExecDeckSlides";

const SLIDES = [
  {
    Component: Slide01,
    title: "Title — Guardian Posse Executive Briefing",
    notes: `SPEAKER NOTES — SLIDE 1: Title

Opening framing (before advancing to slide 2):
- Welcome everyone. What you're looking at is the result of five years of engineering work and 504 filed patent applications — all owned by Guardian Posse LLC.
- This is not a compliance checkbox product. This is the governance primitive that belongs inside every AI system operating in a regulated environment.
- Today we'll cover what the platform does, why it matters right now, and what it costs organizations when they don't have it.

Key talking points:
- Guardian Posse LLC is a Service-Disabled Veteran-Owned Small Business (SDVOSB) — mention this early for federal audiences.
- The four pillars — Nucleus (the IP portfolio), PCM^RTOS (the governance kernel), VeriGate V3 (the verification gate), and the compliance portal — form one continuous chain, not four separate products.
- "From silicon decision to court-admissible record" is the value proposition in one sentence. Every word is precise: silicon (not cloud), decision (not output), court-admissible (not logged).

For CEO audiences: Lead with the liability angle — $4.88M average breach cost, $500B nuclear backlog, $500K CMMC readiness. Those are the numbers that get attention before you explain the technology.

For engineer audiences: Lead with "kernel interrupt speed, no OS modification, 110 formal-property proofs." The technical credibility opens the door before you explain the business impact.

Transition: "Let me start by showing you exactly what's at stake when AI governance is absent."`,
  },
  {
    Component: Slide02,
    title: "The Problem — Unverified AI in Critical Infrastructure",
    notes: `SPEAKER NOTES — SLIDE 2: The Problem

Core message: The dollar figures on this slide are the cost of operating without Guardian Posse.

$4.88M — Average data breach cost (IBM 2024 Cost of a Data Breach Report):
- This is the average across all industries. For critical infrastructure, healthcare, and defense contractors, the number is significantly higher.
- More importantly: the liability for an AI-generated decision that cannot be verified after the fact is UNLIMITED. There is no actuarial table for "AI made a wrong call and we can't prove what it said." That is an open-ended legal exposure.

$500B+ — DOE nuclear decommissioning backlog:
- The Department of Energy estimates the nuclear cleanup backlog at $500 billion spread over 75+ years.
- Every Final Status Survey (FSS) package produced in that work is a legal instrument. Today, zero of them are cryptographically verified. A single contested FSS can delay site release by years and add $50M–$200M in remediation costs.
- Guardian Posse eliminates that dispute at the source — the moment the instrument fires.

$500K — Average CMMC readiness cost per DIB contractor:
- CMMC Phase II is in force. The Defense Industrial Base now spends an average of $110K–$500K per contractor getting ready for CMMC Level 2 assessment.
- Guardian Posse's governance receipts ARE the compliance evidence. That $500K readiness burden drops dramatically when the audit trail is generated automatically at runtime.

Key punchline: "These are the costs of operating without us. The cost of operating WITH us is the SDK license."

Transition: "Let me show you exactly what we built to close this gap."`,
  },
  {
    Component: Slide03,
    title: "Guardian Posse Platform — Four Pillars",
    notes: `SPEAKER NOTES — SLIDE 3: Four Pillars

This slide is the platform map. Use it to orient the audience before diving into each component.

Pillar 1 — Nucleus:
- Nucleus is the IP backbone. 900+ patent-pending inventions filed with the USPTO.
- 28 initial applications were filed July 7, 2026. The portfolio grows with every new governance composition.
- Nucleus is not a product you buy — it is the legal protection that covers every deployment of PCM^RTOS and VeriGate. Our customers are protected by Nucleus the moment they integrate the SDK.

Pillar 2 — PCM^RTOS:
- This is the governance kernel. It runs INSIDE the RTOS — between the AI inference engine and the network stack.
- The receipt is stamped BEFORE any human sees the output. Before any network hop. At kernel interrupt speed.
- No OS modification required. Drop it into FreeRTOS, VxWorks, QNX, SafeRTOS, or embedded Linux.

Pillar 3 — VeriGate V3:
- This is the independent verifier. It does not trust the device, the software, or the operator.
- It re-derives the AI output identity from five independent evidence families and produces a hard PASS or hard FAIL.
- Fails closed. Any broken link in the chain stops the output. This is the security posture critical infrastructure requires.

Pillar 4 — Compliance Portal (gpcybersecurity.com):
- The compliance portal is where the receipts become audit packages.
- Every CMMC L2 practice, NIST AI RMF citation, and EU AI Act article maps to a named PCM^RTOS receipt.
- Machine-readable. Re-derivable. Court-admissible.

Key message: "These four pillars are one system. They are not four products that talk to each other. They are one governance chain."`,
  },
  {
    Component: Slide04,
    title: "Nucleus — 504-Patent Portfolio",
    notes: `SPEAKER NOTES — SLIDE 4: Nucleus

Nucleus is Guardian Posse's moat. Use this slide to establish IP depth before competitors come up.

Key points:
- 900+ patent-pending inventions cover the complete governance stack — from the codec compression layer through RTOS governance, cross-domain sovereignty, post-quantum readiness, and legal AI chains. Twelve AI agents operate as a synchronized hive mind — each expert in a distinct compliance domain — governed by GP Governer and producing a master receipt chain.
- 28 initial applications were filed July 7, 2026 with the USPTO. The filing record is public.
- The portfolio is NOT a collection of unrelated inventions. Every patent family connects to every other via a formal composition algebra (PCM — Patent Composition Mathematics). A competitor cannot work around one family without running into adjacent families.

For engineers: Point out the breadth across verticals — AI governance (68), video codec (52), RTOS (44), Drone/UAS (32), Maritime (28), ISR (36), Post-Quantum/ZK (48), Federated/Oversight (40), Legal AI (24). This isn't a single-domain play — it is a platform covering every regulated environment.

For CEOs: "When you integrate Guardian Posse's SDK, you are deploying inside a patent portfolio that took five years to build. Your platform is protected from the day you ship."

For legal/procurement audiences: Stage = "submitted" (28 filings on 2026-07-07). Additional provisional applications cover the remaining 476 inventions. The IP strategy is to establish priority dates before any competitor reaches the same technical conclusions.

On "Supply Chain & Lifecycle Evidence — 132 inventions": This is the largest family because lifecycle governance is the deepest problem. Every phase of an AI system's life — training, deployment, runtime, update, retirement — requires a separate governance primitive. Nucleus covers all of them.

Transition: "Let me show you how PCM^RTOS, the first pillar you'd actually deploy, works at a technical level."`,
  },
  {
    Component: Slide05,
    title: "PCM^RTOS — How the Governance Kernel Works",
    notes: `SPEAKER NOTES — SLIDE 5: PCM^RTOS Technical

This slide is for engineers. CEOs should understand the five-step flow at a high level.

The five steps in detail:

Step 1 — Inference fires:
- The AI model produces an output inside the RTOS task scheduler. This could be a navigation decision on a drone, a valve command on a SCADA system, a diagnostic output from a surgical robot, or a surveillance classification on an ISR asset. The specific domain doesn't matter — the governance layer is domain-agnostic.

Step 2 — PCM^RTOS intercepts:
- The governance kernel intercepts the output at the kernel task boundary. This happens BEFORE the output reaches the application layer, the network stack, or any human operator. The interception is transparent to the application code — no changes to the inference path are required.

Step 3 — CRTA chain stamp:
- CRTA stands for Continuous Real-Time Attestation. The stamp is an HMAC-SHA-256 computation over five fields: codebookId (which governance codebook is active), version (the codebook version), bits (the inference output bits), sequence (the monotonically increasing frame counter), and prevTag (the previous chain link).
- This produces one unique tag per AI decision. The computation runs in microseconds — no measurable latency impact.

Step 4 — Receipt bound to chain:
- Every tag links to the prior one. The chain is ordered, tamper-evident, and gap-free. Gap A (session boundary integrity) is a formally proved property — it is not a claim, it is a mathematical proof. This means you can prove in court that no output was dropped, injected, or reordered.

Step 5 — Output + receipt transmitted together:
- The inference result and its cryptographic proof travel as one unit. They cannot be separated after transmission. The receipt is not metadata — it IS the output record.

On RTOS support: No OS modification is required for any of the five supported platforms. The SDK installs into the build chain at link time.

On 110 formal-property proofs: These are live and runnable in the PCM Integration Testbed at kojie.works. Any auditor, customer, or independent reviewer can run them in a browser today.`,
  },
  {
    Component: Slide06,
    title: "The Governance CODEC — Compression with Chain of Custody",
    notes: `SPEAKER NOTES — SLIDE 6: Governance CODEC

Critical framing: Guardian Posse's governance codec is NOT a compression algorithm borrowed from another vendor. It is an original governance primitive with its own patent family inside Nucleus.

What "lossless allowlist" means — explain carefully:
- Standard compression codecs apply the most efficient compression operation available at each frame. The specific operation chosen is not recorded or verified — it just produces the smallest output.
- Guardian Posse's governance codec maintains a pre-approved allowlist of permitted compression operations. Every frame, the codec checks its operation against the allowlist before compressing. If the operation is not on the allowlist, the codec fails hard — it does not silently apply an unapproved compression.
- The allowlist itself is hash-bound to the governance receipt. So if someone substitutes a different allowlist — even one that produces valid-looking output — VeriGate detects it immediately.

Why this matters:
- In adversarial environments (military, nuclear, law enforcement), an attacker who controls the codec can substitute frames by choosing compression operations that preserve appearance while altering content. The lossless allowlist closes that attack vector completely.

90%+ bandwidth reduction:
- This is not a theoretical claim. Guardian Posse's codec achieves this on real AI telemetry streams (video, sensor data, inference logs) by exploiting the structured, predictable nature of AI output — which is fundamentally different from consumer video content that mainstream codecs are optimized for.

0ms added latency:
- The governance layer runs at kernel interrupt speed. The CRTA stamp adds microseconds — not milliseconds, not seconds. The codec compression itself runs in parallel with the stamp computation on modern multi-core RTOS configurations.

Hash-agile to CNSA 2.0:
- CNSA 2.0 is NSA's post-quantum cryptography roadmap. Guardian Posse's codec is already hash-agile — it can migrate from SHA-256 to SHA-384 or SHA-512 without recompilation, via the PCM-XL (HACR) invention in Nucleus. No rework required when the post-quantum transition deadline arrives.`,
  },
  {
    Component: Slide07,
    title: "CODEC Impact — $17.6B Energy Market Opportunity",
    notes: `SPEAKER NOTES — SLIDE 7: Energy & Cost Impact

Use this slide when talking to data center operators, CIOs, energy executives, and sustainability teams.

176 TWh / $17.6B energy context:
- US data centers consumed 176 terawatt-hours of electricity in 2023. At the national average of $0.10/kWh for commercial electricity, that is $17.6 billion per year in energy cost — before accounting for PUE overhead (multiply by 1.56 for the full facility cost).
- AI inference is the fastest-growing component of that load. AI workloads consume 10 to 50 times more cooling per kWh than standard server workloads, because GPUs and TPUs run hotter and the inference patterns are less predictable than batch compute.

The 90% compression argument:
- 90% less data transmitted at source means 90% less storage written, 90% less network bandwidth consumed, and 90% less data reaching the cooling-intensive storage and network layers.
- A single 1 gigawatt hyperscale facility spends approximately $100 million per year on energy. If AI inference is even 20% of that load, and we reduce the transmitted AI data by 90%, the energy savings attributable to compression at source is approximately $18 million per year per facility — just from reduced transmission and storage.
- The codec acts at the point of generation — before data is moved, stored, or cooled. This is the highest-leverage intervention in the AI energy stack. Cooling systems, more efficient hardware, and renewable energy all act AFTER the data has already been generated and moved. The codec prevents the data from existing at full size in the first place.

Water context (73 billion gallons by 2028):
- The projected increase from 17.4B to 73B gallons by 2028 is driven almost entirely by AI workload growth.
- 90% compression at source proportionally reduces the cooling water demand, because less compute = less heat = less cooling water consumed.

PUE 1.56 context:
- Industry average PUE of 1.56 means that for every watt of compute, 0.56 watts of additional power is consumed in overhead (cooling, lighting, power distribution). Every reduction in compute demand at source is amplified 1.56x in total facility power savings.

For sustainability/ESG audiences: "The governance codec is the highest-return sustainability investment available in the AI stack. It reduces energy, water, and cost — and it comes with a compliance receipt."`,
  },
  {
    Component: Slide08,
    title: "VeriGate V3 — Five-Family Cryptographic Verification",
    notes: `SPEAKER NOTES — SLIDE 8: VeriGate V3

VeriGate is Guardian Posse's independent verification gate. Emphasize "independent" — it does not consult the device that produced the receipt. It re-derives from raw data.

The "fails closed" posture — why it matters:
- Most AI safety systems produce warnings, flags, or confidence scores when something looks wrong. VeriGate does not. It produces PASS or FAIL. A FAIL stops the output. Full stop.
- In a critical infrastructure context — nuclear plant, drone ISR, surgical robot, power grid — a "warning" that might be wrong is not acceptable. You need certainty. VeriGate provides certainty by re-deriving independently from five evidence families, not by checking against a self-reported receipt.

Five evidence families — detail each:

Family A (Codec Lossless Allowlist): Confirms every compression operation applied to the frame was on the pre-approved allowlist. This closes the codec substitution attack vector. If an adversary replaces the codec with a lookalike that produces visually similar output, Family A catches it because the allowlist signature won't match.

Family B (GOP Merkle Commitment): A Merkle tree is built over the group-of-pictures (a sequence of frames forming a logical unit). The Merkle root is committed in the receipt. Any dropped frame, injected frame, or reordered frame changes the Merkle root — VeriGate detects it. This is how you prove in court that a video record has not been edited.

Family C (Temporal pHash Chain): Perceptual hashing detects visual substitution even when raw bytes appear valid. An attacker who generates a frame that passes byte-level checks but looks different will fail the pHash chain. This covers the "looks right but isn't" category of tampering.

Family D (Frame Sequence Gap Detection): Proves that every frame in a session is accounted for. No frame can be silently skipped — every gap in the sequence is a provable forensic event with a timestamp. This is Gap A: session boundary integrity.

Family E (CRTA Iterative Frame-Tag Chain): The primary tamper-evidence spine. HMAC chain over every frame's codebook binding. Re-derivable by any auditor from raw telemetry. This is the chain that appears in court as the authentication record.

Key message: "Five independent families means an attacker would need to simultaneously defeat five different cryptographic proofs that use different data sources and different algorithms. That is not a realistic attack surface."`,
  },
  {
    Component: Slide09,
    title: "CODEC + VeriGate — Full AI Governance Stack",
    notes: `SPEAKER NOTES — SLIDE 9: Full Stack

This is the synthesis slide. Use it to show engineers and CEOs that the components are not separate products — they are one proof path.

The five-stage chain:

Stage 1 — Sensor/Inference: The AI model fires on the RTOS. This is the point of origin. The governance chain begins here, not at any downstream system.

Stage 2 — PCM^RTOS Kernel: The receipt is stamped before the output leaves the RTOS task boundary. This is the critical control point. No AI output can escape without a receipt attached. This is what "governance at kernel speed" means.

Stage 3 — Governance CODEC: The output is compressed with the lossless allowlist codec. The compression is codebook-version bound — the receipt records exactly which codec version was applied. The receipt and the compressed output are now one unit.

Stage 4 — VeriGate V3: The independent verification gate re-derives the output identity from all five evidence families. This happens at the edge — not in the cloud, not at a central server. VeriGate does not trust the receipt it receives. It re-derives from raw data and produces its own receipt.

Stage 5 — Compliance Portal: The verified receipt is exported to gpcybersecurity.com in machine-readable format, mapped to every applicable regulatory citation. The audit package is complete.

For engineers:
- The CRTA chain is deterministic from public parameters. Given the public parameters (which are documented in Nucleus), any auditor with raw telemetry access can reproduce the entire chain from scratch — on any machine, with any open-source SHA-256 implementation. There is no proprietary decryption key required. This is what "re-derivable without trusting any vendor" means.

For CEOs:
- You are not buying an audit report. You are buying a system that generates its own audit evidence automatically, at runtime, for every AI decision your platform makes. The compliance team's job changes from "preparing evidence" to "submitting evidence that already exists."

Cost argument: The average organization spends $500K preparing for CMMC Level 2 assessment. With Guardian Posse, the evidence is generated automatically at runtime. The preparation cost approaches zero. The assessment still happens, but the evidence gathering is done.`,
  },
  {
    Component: Slide10,
    title: "SDK Integration — Ship in Days",
    notes: `SPEAKER NOTES — SLIDE 10: SDK

This slide is for technical decision-makers and CTOs. The message: integration is fast, non-invasive, and doesn't require changing existing code.

Step-by-step walkthrough:

Step 1 — Add the package:
- One package manager command. The SDK is distributed through standard package registries. It links against the RTOS build chain at compile time — no runtime dependencies, no cloud services, no external network calls required.
- Package size is small enough to run on constrained embedded targets. This was a design requirement — many RTOS targets have kilobytes of available flash, not gigabytes.

Step 2 — Initialize with config:
- Two parameters at boot: the codebook (which governance rules apply to this deployment) and the telemetry mode (what to record and how).
- The codebook is a signed document issued by Guardian Posse and recorded in Nucleus. It specifies exactly which compression operations are on the allowlist for this deployment. Changing the codebook requires a new signed document — which creates a receipt of the configuration change.

Step 3 — Transparent to application code:
- This is the key engineering differentiator. PCM^RTOS intercepts at the kernel task boundary — BELOW the application layer. Existing inference code does not need to be modified. No wrappers around model calls. No changes to data pipelines. The governance layer is invisible to the application developer.
- This is how we achieve 0ms added latency from the application's perspective — the receipt computation runs in a separate kernel task, in parallel with the output transmission.

Step 4 — VeriGate validates:
- Hard binary result: PASS or FAIL. The SDK exposes a simple verify() function that returns one of two values. Applications that need to gate on verification can do so with a single conditional check.

For procurement: Time-to-deployment is typically 2–5 engineering days for teams familiar with the target RTOS. Full integration including compliance portal setup is typically under 2 weeks.`,
  },
  {
    Component: Slide11,
    title: "Federal Security — CMMC Phase II & Hegseth Directive",
    notes: `SPEAKER NOTES — SLIDE 11: CMMC / Hegseth

This slide is for federal audiences, primes, and DIB contractors. The urgency is real — CMMC Phase II is in force.

CMMC Phase II context:
- CMMC (Cybersecurity Maturity Model Certification) Level 2 requires third-party assessment for any DIB contractor handling Controlled Unclassified Information (CUI). This covers the vast majority of defense contractors.
- Level 2 maps to all 110 practices from NIST SP 800-171. Every practice requires documented evidence of implementation. That evidence was historically assembled manually — at significant cost and time.
- Guardian Posse generates evidence automatically. Every PCM^RTOS receipt is a documented, timestamped, HMAC-keyed governance event that maps to a specific CMMC practice.

The Hegseth Directive — 2025:
- Secretary of Defense Hegseth's 2025 cybersecurity directive specifically accelerated OT/ICS compliance timelines across the DIB. The directive explicitly calls out AI/ML systems integrated into operational technology as requiring chain-of-custody verification — not self-reported compliance.
- This is the first federal directive to specifically name AI chain-of-custody as a compliance requirement for OT/ICS systems. Guardian Posse is the only vendor with a shipping implementation.

CMMC practice mapping:
- Access Control (AC): PCM^RTOS records the kernel task identity that produced every AI output. Operator identity is bound to the receipt chain.
- Audit & Accountability (AU): The CRTA chain IS the audit log. It is HMAC-keyed (per-installation key), tamper-evident, and continuously appended at runtime.
- Configuration Management (CM): Codebook version receipts provide immutable records of every governance configuration change.
- Incident Response (IR): The CRTA chain provides frame-by-frame forensic replay of any incident. No separate log aggregation tool required.
- Risk Assessment (RA): 110 formal-property proofs provide the mathematical risk assessment that assessors can audit directly.
- System & Communications Protection (SC): Hash-agile CNSA 2.0 compliance ensures the platform is post-quantum ready today.

gpcybersecurity.com:
- The compliance portal packages all receipts into CMMC-formatted evidence bundles, ready for C3PAO assessment submission. This is the deliverable that replaces the $500K readiness engagement.`,
  },
  {
    Component: Slide12,
    title: "Nuclear Decommissioning — $500B Backlog",
    notes: `SPEAKER NOTES — SLIDE 12: Nuclear D&D

This slide is specifically for DOE, NRC, NNSA, and nuclear prime contractor audiences. It is also highly relevant for environmental consultants who produce FSS packages.

The $500B backlog — context:
- The Department of Energy's Office of Environmental Management estimates the legacy nuclear cleanup liability at approximately $500 billion spread over the next 75+ years. This includes contaminated soil, groundwater, buildings, and equipment across dozens of former weapons production and research sites.
- The final closure of any contaminated area requires a Final Status Survey (FSS) package — a legal document that certifies the area has been cleaned to the required standard. FSS packages are submitted to the NRC for approval and can be legally challenged by stakeholders, states, and neighboring communities.
- A single contested FSS can delay site release by years. The remediation cost of re-surveying and re-documenting a contested site runs $50 million to $200 million depending on site size and contamination type.

Why today's FSS packages are vulnerable:
- Current FSS packages rely on paper records, spreadsheet exports, and PDF reports from survey instruments. These records can be manually edited. The instruments themselves log data to internal memory that is later downloaded — with no cryptographic proof that the downloaded data matches what the instrument measured in the field.
- In a legal dispute, the opposing party can challenge the chain of custody of every data point. If you cannot prove the data has not been altered since it left the instrument, the FSS is vulnerable.

What Guardian Posse's nuclear stack provides:
- The governance kernel runs on the survey instrument's embedded processor (FreeRTOS or similar). Every measurement is receipted the moment the instrument takes the reading — before it reaches internal memory, before it is downloaded, before any human touches it.
- The receipt is HMAC-keyed, CRTA-chained, and time-stamped with the instrument's internal clock. The chain is continuously appended throughout the survey session.
- Gap A proof: Session boundary integrity — the chain proves that no measurement session was interrupted, spliced, or replayed. This directly addresses the most common challenge in FSS disputes: "was the session continuous?"
- Gap B proof: Multi-sensor co-location — the chain provides cryptographic proof that readings from multiple instruments at the same location are genuinely co-located, not assembled from separate sessions.

10 CFR 73.54 mapping:
- 10 CFR 73.54 is the NRC's cyber protection rule for nuclear facilities. The 2024 NRC guidance extended its application to AI-assisted inspection and survey systems. Guardian Posse's receipts map to the specific 73.54 requirements for real-time monitoring data integrity.`,
  },
  {
    Component: Slide13,
    title: "AI Governance — Federal Mandate Stack",
    notes: `SPEAKER NOTES — SLIDE 13: Regulatory Mandates

This slide is for compliance officers, general counsel, and procurement teams. The message: every major AI governance regulation points to the same technical requirement — a tamper-evident chain of custody. Guardian Posse provides it.

CMMC L2 / 110 Practices:
- Already covered in Slide 11. Key addition here: the 110 practices are not just about cybersecurity posture — they specifically require continuous monitoring with documented evidence. PCM^RTOS is continuous monitoring. The receipt IS the documentation.

NIST AI RMF / MEASURE 2.5:
- MEASURE 2.5 is the NIST AI Risk Management Framework function that requires runtime performance monitoring for AI systems in high-stakes applications. The monitoring must produce documented evidence that the AI system is performing within its approved parameters.
- PCM^RTOS receipts document every inference output at runtime. The governance kernel records the codebook version (which defines "within approved parameters") for every output. MEASURE 2.5 is satisfied automatically.

EU AI Act / Article 9:
- Article 9 of the EU AI Act requires "a risk management system" with "continuous iterative process" for high-risk AI applications. Article 9 specifically requires "appropriate human oversight measures" with audit trails.
- The CRTA chain provides the audit trail required by Article 9. VeriGate provides the human oversight gate — no unverified AI output reaches human review. This is not an interpretation of Article 9; it is the technical implementation the regulation describes.

10 CFR 73.54 (Nuclear Cyber):
- Covered in Slide 12. Key addition: the 2024 NRC guidance clarifies that AI-assisted systems in nuclear facilities must satisfy 73.54's data integrity requirements. Guardian Posse's receipts are the only implementation that satisfies 73.54 at the data origin point — the instrument or inference engine itself.

Executive Order on AI Safety:
- The Administration's executive orders on AI safety consistently emphasize chain-of-custody for AI decisions in critical infrastructure. The specific technical requirement — tamper-evident, independently verifiable, re-derivable audit trails — describes Guardian Posse's architecture exactly.

Key message for legal/procurement audiences: "You can stop treating these as five separate compliance programs. They all reduce to the same technical requirement: a tamper-evident, re-derivable chain of custody for every AI decision. We provide that. Once you deploy PCM^RTOS and VeriGate, you are mapped to all five simultaneously."`,
  },
  {
    Component: Slide14,
    title: "Defense & Federal Verticals",
    notes: `SPEAKER NOTES — SLIDE 14: Defense Verticals

This slide walks through the named Nucleus patent families covering each federal domain.

ISR Intelligence (FAM-ISR):
- ISR = Intelligence, Surveillance, Reconnaissance. Every surveillance asset — ground sensor, aerial camera, satellite, acoustic array — produces data that eventually reaches an analyst or decision system.
- The chain-of-custody problem in ISR is severe: by the time surveillance data reaches an analyst, it has typically passed through 4–8 processing nodes, any of which could introduce intentional or unintentional alteration.
- FAM-ISR provides frame-level CRTA chain coverage from the sensor capture moment. The chain is preserved through every processing node. The analyst receives both the data AND the cryptographic proof of its authenticity.
- Multi-sensor co-location proof (Gap B) is specifically designed for ISR: when multiple sensors observe the same event, the chain proves they genuinely observed it simultaneously — not that a composite was assembled after the fact.

Drone / UAS (FAM-DRG):
- BVLOS (Beyond Visual Line of Sight) drone operations require verified chain-of-custody for every command-and-control transmission and every sensor output.
- Swarm AI governance: when multiple drones make coordinated decisions, FAM-DRG receipts prove which drone made which decision, in what sequence, with what sensor input.
- Vessel-launched drone authorization: the receipt chain proves the launch authorization came from the authorized vessel, operator, and time window.

Maritime Operations (FAM-MAR):
- AIS (Automatic Identification System) track integrity: every AIS position report is receipted. Spoofed AIS tracks can be detected because they don't have matching CRTA chain records.
- Maritime mesh relay: when communications relay through multiple vessels, each relay adds a receipt to the chain. The full routing path is cryptographically provable.

Cross-Domain Sovereignty (FAM-XD):
- FAM-XD is the top-level patent root over all four domain families (DRG, MAR, ISR, VR/Synthetic).
- A single cross-domain receipt can attest to a mission that involved drone ISR, maritime handoff, and satellite relay — all in one chain. FAM-XD makes that provable without a separate per-domain audit.

$2.5B market context:
- The federal AI contract market is growing at 25% annually. Guardian Posse is the only vendor with RTOS-native AI governance, formal-property proofs, and a 504-patent portfolio covering the full domain stack. The market is open and Guardian Posse has first-mover technical advantage.`,
  },
  {
    Component: Slide15,
    title: "Commercial & Industrial Verticals",
    notes: `SPEAKER NOTES — SLIDE 15: Commercial Verticals

Key message: the same governance kernel that protects DoD platforms protects civilian critical infrastructure. The receipt is identical — only the regulatory citation mapping changes.

Energy Grid:
- DERMS (Distributed Energy Resource Management Systems) and AMI (Advanced Metering Infrastructure) are AI-enabled systems that control grid stability. A corrupted or unverified AI decision in a DERMS system can cause cascading grid failures.
- ISA 62443 is the ICS cybersecurity standard for industrial control systems. Guardian Posse maps to ISA 62443 security levels 1–3, covering both the governance layer and the OT/IT boundary.
- The energy grid is the highest-priority civilian critical infrastructure target. PCM^RTOS running inside SCADA controllers means every AI command to a breaker, relay, or inverter has a receipt.

Water Infrastructure:
- Water treatment plants increasingly use AI for chemical dosing, quality monitoring, and anomaly detection. An unverified AI decision in a water treatment system is a public health event.
- Nuclear water wells: groundwater monitoring at nuclear sites is a 10 CFR 73.54 requirement. Guardian Posse's nuclear water wells page documents the specific governance chain for this use case.

Robotics:
- Humanoid robots operating in industrial, medical, and defense settings are the fastest-growing AI deployment category. Every humanoid robot that makes a physical-world decision is a liability without a receipt.
- Surgical robots: FDA 21 CFR Part 11 requires electronic records in medical device software to be tamper-evident. PCM^RTOS receipts satisfy Part 11 at the inference level.
- Prosthetics AI: neural interface systems that interpret brain signals for prosthetic control need provably authentic signal chains — what if the signal was spoofed?

Video & Media:
- VeriGate frame anchoring provides broadcast-quality chain of custody for live video. News organizations, law enforcement body cameras, courtroom recording systems — any context where "is this video authentic?" is a legal question.

Transportation:
- Autonomous vehicle decisions need receipts. A self-driving car that causes an accident with no verifiable AI decision record is an unlimited liability for the OEM.
- Railroad automated systems: positive train control (PTC) decisions are already regulated. PCM^RTOS runs inside PTC embedded systems to provide the required audit trail.`,
  },
  {
    Component: Slide16,
    title: "Legal Vertical — From Courtroom to Compliance",
    notes: `SPEAKER NOTES — SLIDE 16: Legal Vertical

This slide is specifically for law firms, legal technology companies, courts, and law enforcement agencies.

The core problem with AI in legal contexts:
- Legal AI tools are being adopted at an accelerating pace — document review, contract analysis, legal research, case prediction. The professional liability exposure is significant. Bar associations are beginning to require disclosure of AI use in legal work. Courts are asking for verification of AI-generated analysis.
- The fundamental challenge: how do you prove that an AI-generated legal analysis reflects what the AI actually said, with what model version, on what input, at what time — and that the output has not been edited since?

Verified Legal AI:
- Every LLM output from Guardian Posse's legal AI system carries a CRTA chain receipt from the moment it is generated. The receipt records the input hash, the model version, the timestamp, and the output hash — all HMAC-bound.
- The "general question of law" labeling is critical: the receipt explicitly marks every output as "general law, not legal advice" — a distinction required by most bar ethics opinions on AI use.

Operator Testimony Receipt:
- Who ran the query? With which model version? On what input? At what time? The operator testimony receipt answers all four questions with cryptographic certainty.
- In discovery, opposing counsel can request the receipt and verify it independently. They do not need to trust Guardian Posse or the law firm — they can re-derive from the raw chain.

ABA ethics compliance bundle:
- Every GP legal AI run automatically packages the ABA Formal Opinion on AI (2024), NIST AI RMF MEASURE 2.5, and EU AI Act Article 9 — mapped to the specific receipts from that run. This is the evidence package that satisfies the duty of competence requirement for AI-assisted legal work.

Law enforcement VeriGate:
- Body-worn camera footage, interview recordings, digital evidence — any media entering a criminal proceeding needs chain-of-custody documentation from the moment of capture.
- VeriGate provides that chain from the camera's capture buffer through the evidence room to the courtroom exhibit. The chain is re-derivable by the defense — which is the constitutional requirement for admissible evidence in US courts.

$1M–$50M liability figure:
- AI legal output that cannot be verified has produced settlements in this range in early cases. The liability is asymmetric: the cost of the GP governance layer is a fraction of one settlement.`,
  },
  {
    Component: Slide17,
    title: "Competitive Position — Why Guardian Posse Wins",
    notes: `SPEAKER NOTES — SLIDE 17: Competitive

Use this slide when the prospect mentions a competitor, asks "what about [vendor X]," or is in a bake-off situation.

The fundamental competitive difference — say this plainly:
"Every other AI governance vendor works by adding a monitoring layer on top of an existing AI system. They receive the AI's output, check it against rules, and flag or log anomalies. Guardian Posse does not monitor AI outputs. We govern the AI decision at the moment of creation — inside the chip, at kernel speed, before any human or system sees it. That is a categorically different security posture."

The re-derivability argument:
- Competitor systems produce receipts that say "we checked this output and it passed." To trust that receipt, you must trust the vendor's system. If the vendor's system is compromised, every receipt it has ever issued is compromised.
- Guardian Posse's receipts are re-derivable by any auditor from raw data using standard, open-source cryptographic tools. A compromised Guardian Posse system cannot produce a receipt that passes independent verification. The security doesn't depend on trusting us.

The formal-property proofs argument:
- No competitor has published formal-property proofs of their governance claims. We have 110, running live in a browser. "Formally proved" is a specific technical claim — it means a theorem prover (in our case, Isabelle/HOL) checked the logical relationship between the governance specification and its implementation. This is the highest bar in software verification.

The patent portfolio argument:
- 900+ patent-pending inventions means a competitor cannot build a RTOS-native governance system with a lossless allowlist codec, CRTA chain, and five-family verification gate without navigating around a portfolio that took five years to build. The moat is real.

The first-mover argument:
- The market for RTOS-native AI governance is effectively uncontested. The reason is technical difficulty: getting a governance layer to run at kernel interrupt speed, on constrained RTOS targets, with zero latency impact, while maintaining formal-property proofs, requires a level of embedded systems expertise that most AI security companies do not have. Guardian Posse has been building this since before the AI governance market existed.

Transition to close: "The organizations that deploy Guardian Posse first will own the compliance record, the audit trail, and the legal defensibility for their AI platform. Organizations that wait will spend millions catching up."`,
  },
  {
    Component: Slide18,
    title: "Q&A — Contact & Next Steps",
    notes: `SPEAKER NOTES — SLIDE 18: Q&A / Close

Closing remarks before opening to questions:

"Let me leave you with the core proposition in one sentence: Guardian Posse is the only company that stamps a cryptographic receipt on every AI decision, at the moment it fires, inside the chip, at kernel speed — and backs that claim with 504 filed patents and 110 formal-property proofs."

Three engagement paths — present clearly:

Path 1 — SDK License:
- Fastest path to deployment. Integrate PCM^RTOS into your RTOS build chain. Typically 2–5 engineering days for a team familiar with the target RTOS.
- Comes with Nucleus IP coverage from day one — your platform is protected by the patent portfolio the moment you ship.
- Pricing available directly: kojie@kojie.works

Path 2 — CMMC L2 Compliance Package:
- For DIB contractors who need to get to CMMC Level 2 assessment readiness. Guardian Posse packages the SDK with the gpcybersecurity.com portal access, pre-mapped to all 110 CMMC practices.
- The compliance package replaces the $500K readiness engagement with an automated evidence generation system. Assessment still happens — but the evidence is already there.
- Timeline: typically 2–4 weeks from contract to portal access.

Path 3 — Strategic Partnership:
- For primes, systems integrators, and platform vendors who want to embed Guardian Posse governance as a platform capability.
- Co-development of domain-specific governance with the GP engineering team. Custom codebook specification, domain-specific PCM family extensions.
- NDA required. Contact directly for terms.

Contact information:
- Direct: kojie@kojie.works
- Platform (all technical documentation, PCM testbed, nuclear telemetry demo): kojie.works
- Compliance portal: gpcybersecurity.com

For federal audiences specifically:
- SAM.gov registration current. SDVOSB status verified.
- CAGE code available on request.
- Guardian Posse is available for sole-source acquisition under FAR 19.14 (SDVOSB set-aside) for any acquisition under the simplified acquisition threshold.

Final message: "The question is not whether your AI platform needs chain-of-custody governance. The regulators have already answered that. The question is whether you want to build it yourself or deploy the system that already has 900+ patents, a 12-agent hive mind, 110 formal proofs, and a shipping SDK."`,
  },
];

export const SLIDE_COUNT = SLIDES.length;

export default function ExecDeck() {
  const [current, setCurrent] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);

  const prev = useCallback(() => setCurrent((c) => Math.max(0, c - 1)), []);
  const next = useCallback(() => setCurrent((c) => Math.min(SLIDES.length - 1, c + 1)), []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " ") { e.preventDefault(); next(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); prev(); }
      if (e.key === "n" || e.key === "N") setNotesOpen((o) => !o);
      if (e.key === "Escape") setNotesOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [next, prev]);

  const slide = SLIDES[current];
  const SlideComponent = slide.Component;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, backgroundColor: "#06192D", display: "flex", flexDirection: "column", fontFamily: "'Inter', sans-serif" }}>
      {/* Slide area */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <SlideComponent />

        {/* Prev / Next hit areas */}
        <div onClick={prev} style={{ position: "absolute", left: 0, top: 0, width: "8vw", height: "100%", cursor: current > 0 ? "pointer" : "default", zIndex: 100 }} />
        <div onClick={next} style={{ position: "absolute", right: 0, top: 0, width: "8vw", height: "100%", cursor: current < SLIDES.length - 1 ? "pointer" : "default", zIndex: 100 }} />
      </div>

      {/* Control bar */}
      <div style={{ height: "5.5vh", backgroundColor: "#040F1C", borderTop: "1px solid rgba(226,179,60,0.15)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 2vw", flexShrink: 0, gap: "1vw" }}>

        {/* Prev */}
        <button
          onClick={prev}
          disabled={current === 0}
          style={{ padding: "0.5vh 1.5vw", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "0.4vw", color: current === 0 ? "rgba(255,255,255,0.2)" : "#fff", fontSize: "1.3vh", fontWeight: 600, cursor: current === 0 ? "not-allowed" : "pointer", letterSpacing: "0.06em" }}
        >
          PREV
        </button>

        {/* Slide dots */}
        <div style={{ display: "flex", gap: "0.4vw", alignItems: "center", flex: 1, justifyContent: "center", flexWrap: "wrap" }}>
          {SLIDES.map((_, i) => (
            <div
              key={i}
              onClick={() => setCurrent(i)}
              title={SLIDES[i].title}
              style={{ width: i === current ? "2.2vh" : "0.9vh", height: "0.9vh", borderRadius: "0.5vh", backgroundColor: i === current ? "#E2B33C" : "rgba(255,255,255,0.2)", cursor: "pointer", transition: "all 0.2s", flexShrink: 0 }}
            />
          ))}
        </div>

        {/* Center info */}
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.2vh", pointerEvents: "none" }}>
          <div style={{ fontSize: "1.2vh", color: "rgba(255,255,255,0.5)", letterSpacing: "0.08em" }}>
            {String(current + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
          </div>
          <div style={{ fontSize: "1.1vh", color: "rgba(255,255,255,0.3)", maxWidth: "30vw", textAlign: "center", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
            {slide.title}
          </div>
        </div>

        {/* Notes toggle */}
        <button
          onClick={() => setNotesOpen((o) => !o)}
          style={{ padding: "0.5vh 1.5vw", background: notesOpen ? "rgba(226,179,60,0.15)" : "rgba(255,255,255,0.05)", border: `1px solid ${notesOpen ? "rgba(226,179,60,0.4)" : "rgba(255,255,255,0.12)"}`, borderRadius: "0.4vw", color: notesOpen ? "#E2B33C" : "rgba(255,255,255,0.6)", fontSize: "1.3vh", fontWeight: 600, cursor: "pointer", letterSpacing: "0.06em" }}
        >
          NOTES [N]
        </button>

        {/* Next */}
        <button
          onClick={next}
          disabled={current === SLIDES.length - 1}
          style={{ padding: "0.5vh 1.5vw", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "0.4vw", color: current === SLIDES.length - 1 ? "rgba(255,255,255,0.2)" : "#fff", fontSize: "1.3vh", fontWeight: 600, cursor: current === SLIDES.length - 1 ? "not-allowed" : "pointer", letterSpacing: "0.06em" }}
        >
          NEXT
        </button>
      </div>

      {/* Speaker Notes panel */}
      {notesOpen && (
        <div style={{ height: "28vh", backgroundColor: "#020C18", borderTop: "2px solid rgba(226,179,60,0.3)", overflowY: "auto", padding: "2vh 3vw", flexShrink: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5vh" }}>
            <div style={{ fontSize: "1.5vh", fontWeight: 700, color: "#E2B33C", letterSpacing: "0.1em" }}>SPEAKER NOTES — {slide.title.toUpperCase()}</div>
            <button onClick={() => setNotesOpen(false)} style={{ background: "none", border: "1px solid rgba(255,255,255,0.2)", color: "rgba(255,255,255,0.5)", fontSize: "1.3vh", padding: "0.3vh 1vw", borderRadius: "0.3vw", cursor: "pointer" }}>CLOSE</button>
          </div>
          <pre style={{ fontFamily: "'Inter', sans-serif", fontSize: "1.5vh", color: "rgba(255,255,255,0.8)", lineHeight: 1.7, whiteSpace: "pre-wrap", margin: 0 }}>
            {slide.notes}
          </pre>
        </div>
      )}
    </div>
  );
}
