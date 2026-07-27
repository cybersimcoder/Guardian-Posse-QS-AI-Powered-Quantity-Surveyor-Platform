---
name: FAM-CIED Cardiac Implantable Electronic Device Security Chain
description: GP-#1288–#1297 — 10-invention pacemaker/ICD telemetry chain-of-custody framework; FDA 524B + IEC 81001-5-1 aligned.
---

## Inventions

| GP#  | Code       | Title                                  |
|------|------------|----------------------------------------|
| 1288 | CIEDTA-CR  | Cardiac Telemetry Attestation Receipt  |
| 1289 | CIEDTB-CR  | Temporal Binding Chain (RR entropy)    |
| 1290 | CIEDRA-CR  | Replay Attack Guard                    |
| 1291 | CIEDHM-CR  | Home Monitor Relay Attestation         |
| 1292 | CIEDFU-CR  | Firmware Update Attestation            |
| 1293 | CIEDER-CR  | Emergency Override Receipt             |
| 1294 | CIEDPB-CR  | Power-Budget Hash Protocol             |
| 1295 | CIEDCR-CR  | Clinical Report Chain Receipt          |
| 1296 | CIEDFD-CR  | FDA Cybersecurity Submission Bridge    |
| 1297 | CIEDSD-CR  | CIED Sovereignty Declaration           |

## Key novel inventions

**CIEDTB (GP-#1289):** Uses the patient's own RR-interval sequence (beat-to-beat cardiac timing,
~600–1200 ms, highly individual) as entropy input to the session nonce derivation. An adversary
must replicate both the RF signal AND the precise cardiac timing unique to this patient at this moment.
No external clock sync required — the patient's heart IS the time reference.

**CIEDER (GP-#1293):** Emergency override (magnet mode) is unlogged in all current devices — the
most dangerous gap in any security architecture. CIEDER generates a receipt asynchronously
(zero latency to therapy delivery) and store-and-forwards it when connectivity resumes.

**CIEDPB (GP-#1294):** Three-tier hash selection by use case:
  - SipHash-2-4/64-bit (~0.05 μJ) for high-frequency telemetry frames
  - HMAC-SHA-224/96-bit (~0.1 μJ) for session receipts
  - Full SHA-256 (~80 μJ) for firmware update only
  Receipt includes hash_tier field — downstream verifiers know the assurance level.
  Honest gap: SipHash-2-4 does NOT provide collision resistance vs adversarial forgery — documented in receipt.

## Power budget context

SHA-256: ~50–100 μJ per operation on low-power MCU. At 1440 telemetry events/day on a 7-15 year
non-replaceable battery, this is catastrophic. CIEDPB defines the honest tiering protocol.

## Page

/cied-chain in guardian-qs. Sidebar: "Medical Device Security" (rose) section.
5 tabs: 10 Inventions (accordion, tagged core/novel/compliance) · Attack Surface (8 vectors with severity) ·
Live Demo (interactive CIEDTA/RA chain sim — inject replay/tampered frames) · Standards (10 entries) ·
Receipts (CIEDTA/CIEDER/CIEDSD previews).

## Market context

~4M pacemakers implanted globally per year. Zero existing cryptographic chain-of-custody standards
for CIED telemetry. Section 524B FD&C Act (Dec 2022) requires cybersecurity evidence with every
510(k)/PMA submission.

## Standards aligned

Section 524B FD&C Act · FDA Cybersecurity Guidance 2023 · IEC 81001-5-1 · ISO 14971 ·
IEC 62443-4-2 · UL 2900-2-1 · HIPAA §164.312 · 21 CFR Part 11 ·
NIST SP 800-213 · IEEE 802.15.6 WBAN

## Next free GP-#

1298
