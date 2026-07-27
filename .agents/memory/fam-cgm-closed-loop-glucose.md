---
name: FAM-CGM Closed-Loop Glucose/Insulin Chain
description: GP-#1298–#1307 — 10-invention closed-loop insulin chain; CGMCA-CR is first closed-loop command derivation receipt in any medical standard.
---

## Inventions

| GP#  | Code       | Title                                    |
|------|------------|------------------------------------------|
| 1298 | CGMTA-CR   | Glucose Telemetry Attestation Receipt    |
| 1299 | CGMCA-CR   | Closed-Loop Command Attestation Receipt  |
| 1300 | CGMLB-CR   | Loop Break Receipt                       |
| 1301 | CGMPG-CR   | Pairing Governance Receipt               |
| 1302 | CGMGL-CR   | Glycemic Event Log Receipt               |
| 1303 | CGMAL-CR   | Algorithm Version Attestation            |
| 1304 | CGMCAL-CR  | Calibration Attestation Receipt          |
| 1305 | CGMTB-CR   | Temporal Binding Chain (Glucose Rhythm)  |
| 1306 | CGMFD-CR   | FDA Class III PMA Submission Bridge      |
| 1307 | CGMSD-CR   | CGM Sovereignty Declaration              |

## Core novel invention: CGMCA-CR (GP-#1299)

First closed-loop chain-of-derivation receipt: seals the proof that an autonomous insulin dose
command was derived from a specific attested sensor reading. Key fields:
  - attested_reading_hash: must match latest CGMTA-CR
  - algorithm_version_hash: must match registered CGMAL-CR
  - dose_calculation_inputs_hash + dose_output_hash
  - Break in derivation chain → command is rejected, not degraded

**Why critical:** Unlike a pacemaker (spoofed reading changes what the clinic sees), a spoofed CGM
reading changes what the pump autonomously does — a spoofed low can trigger DKA, spoofed high
triggers lethal bolus. CGMCA-CR closes this at the command level.

## FDA class

Class III (PMA required, not 510(k)) — artificial pancreas systems are the highest FDA risk category.

## Page

/cgm-chain in guardian-qs. Sidebar: "Medical Device Security" (rose) section.
3 tabs: 10 Inventions · Live Demo (CGMTA→CGMCA derivation chain sim, inject spoofed/broken) · Receipts.

## Next free GP-#

1308 (consumed by FAM-BCI)
