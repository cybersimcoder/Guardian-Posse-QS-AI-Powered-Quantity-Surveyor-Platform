# VeriGate² — BFS Launch Announcement Email
*Product launch · July 2026 · Audience: Brown Federal Services team*

---

**SUBJECT:** Re: Platform vision — and what VeriGate² means for your federal deployments

---

Team,

When we talked through the platform last time, you asked a question I keep coming back to.

You understood the vision — AI that produces an audit trail instead of requiring institutional faith — and you agreed it was the right frame for DOE and NRC work. But then you asked the harder version:

*"You can seal the output. What about the data that fed the decision in the first place?"*

That question has a complete answer now.

---

## What is VeriGate²?

VeriGate (V1) seals evidence at the point of capture — video frames, documents, engineering photos — so an auditor can re-derive the proof without trusting anyone's word about what the record contained. It operates on completed artifacts.

VeriGate² operates upstream, on live data streams, before any AI system, compliance dashboard, or engineer ever sees the record.

Every data payload — a sensor reading, a telemetry packet, a JSON feed, a CSV row — passes through two independent mathematical gates before it enters your pipeline:

**Gate A — Structural Integrity (7 layers)**
Schema conformance. Hash integrity. CRTA chain continuity. Codebook and version lock. Monotonic sequence check. Merkle window root. Shannon entropy floor. These are deterministic checks. They pass or they do not.

**Gate B — Semantic Coherence (6 layers)**
Z-score drift detection. Temporal coherence. Cross-field correlation stability. Range plausibility against a rolling P5–P95 envelope. Spike and sudden-zero detection. Field consistency. These are statistical checks that build context across the stream.

Both gates run independently. Neither sees the other's result while running.

The binding step is what makes VeriGate² different from running two validators in sequence: a SHA-256 handshake — `SHA-256(A_verdict : B_verdict : payload_hash : epoch : record_index)` — cryptographically ties both gate results to the specific payload, the timestamp, and the sequence position. You cannot substitute a clean record after the fact. The handshake proves the gates ran on exactly this data at exactly this moment.

The result is one of five verdicts, attached to an audit receipt:

| Verdict | Meaning |
|---|---|
| **VERIFIED²** | Both gates pass. Full cryptographic binding. |
| **VERIFIED/A** | Gate A clean. Gate B building statistical context — not enough history to issue a semantic verdict yet. |
| **CAVEATED** | Flags present. Record is usable with documented notation. |
| **CONTESTED** | Significant anomaly in one or both gates. Requires review before action. |
| **REJECTED** | Critical failure. Do not act on this data. |

No black box. No trust required. The math is the receipt.

---

## Why this matters to BFS specifically

The DOE Readiness Assessment work you're delivering today uses VeriGate to seal the output — the reports, the compliance artifacts, the evidence packages. That is the right place to seal.

VeriGate² is the upstream layer BFS has been missing.

Here is what that means in practice for the environments you're deploying into:

---

### 10 CFR 73.54 — Cyber Protection for Nuclear Facilities

The regulation requires integrity and confidentiality protection for digital I&C systems used in nuclear safety and security functions. The current industry posture interprets this as: protect the system boundary.

VeriGate² changes what BFS can say in a regulatory conversation. You can now demonstrate — with a cryptographic receipt per data record — that every input to an AI-assisted nuclear safety decision was structurally verified and semantically coherent before the decision was made. Not as an architecture claim. As a per-record artifact the NRC inspector can examine.

10 CFR 73.54 does not require that level of intake evidence. No inspector will argue with it.

---

### CMMC Level 2 — Practice SC.L2-3.13.10

CMMC L2 requires verification of CUI data integrity in transit. VeriGate² provides a cryptographic attestation at intake — handshake hash per record — that addresses this control at the data stream level, not just the transport layer.

BFS's DOE Readiness Assessment Package can include VG2 stream intake receipts as continuous monitoring evidence for SC controls. That changes the package from "we use TLS" to "here is a cryptographic record of every data record that entered the system, with a dual-gate verdict and a binding hash."

---

### FedRAMP Moderate — SI-7, Information Integrity

SI-7 requires detecting unauthorized changes to software, firmware, and information. VeriGate² receipts, generated at intake, establish a cryptographic baseline for every data record before it enters any system — making the change-detection comparison possible at the individual record level, not just the system configuration level.

For a BFS deployment serving a federal program office under FedRAMP Moderate, this closes a gap in SI-7 evidence that every other contractor is currently hand-waving.

---

### The operational case

In every DOE and NRC environment BFS deploys into, there are live data streams — sensor feeds, digital I&C telemetry, monitoring outputs — that inform engineering decisions. Today, those streams are trusted inputs. An engineer looks at a reading and acts on it. A compliance system ingests data and produces a report.

VeriGate² means that before any of that happens, you have a mathematical verdict on whether the data is structurally sound and semantically coherent — with a cryptographic receipt proving which gate results produced which verdict, on which record, at which moment in the stream.

When a regulator asks *"can you prove the data that informed that decision was clean?"* — BFS answers with a receipt, not an architecture diagram.

---

## What is different from what you already have

VeriGate V1 and VeriGate² are complementary. The distinction is where in the timeline they operate:

- **VeriGate V1** → seals what was produced (reports, images, documents, evidence packages)
- **VeriGate²** → governs what came in (sensor streams, JSON feeds, CSV telemetry, any tabular data)

BFS deployments that currently use VG1 to seal DOE Readiness deliverables gain VG2 as the intake verification layer. The chain is now complete:

> Raw field data → **VG2 dual-gate intake receipt** → governed AI analysis → **VG1 sealed output** → regulator

Every link in that chain is now cryptographically documented. The handshake hashes from VG2 can be cited in VG1-sealed reports. A reviewer can trace from the sealed deliverable back to the intake receipt for any specific record.

---

## Next step

VeriGate² is live now at [gpcybersecurity.com/verigate-squared](https://gpcybersecurity.com/verigate-squared).

The Evaluate tier is free — 500 records per day, all five verdicts, no commitment. You can pull any JSON or CSV feed you are working with right now and get a dual-gate receipt in under a minute.

If it is useful, I can set up a BFS-specific walk-through — we pull a representative sensor feed or telemetry format from a current program context, run it through both gates, and review the audit package together. That takes about 30 minutes and produces a real receipt your team can inspect and bring into a regulatory conversation.

→ **Evaluate live:** gpcybersecurity.com/verigate-squared
→ **Standard API access** (unlimited records, full receipts): $299/month
→ **To schedule a walk-through:** reply to this email

Guardian Posse provides the technology stack. Brown Federal Services provides the federal contracting vehicle and program delivery. VeriGate² is the layer that lets both sides make a stronger, provable claim about what happened to the data between the field and the decision.

— Kojie Collins
Guardian Posse™
gpcybersecurity.com

---

*GP-#1272–#1279 · FAM-VG2 · USPTO Pending*
