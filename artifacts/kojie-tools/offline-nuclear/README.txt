KOJIE NUCLEAR CALCULATOR SUITE — OFFLINE EDITION

Requirements
- Node.js 20 or later installed on the local workstation.
- A modern browser.

Start
1. Extract the archive.
2. In the extracted directory, run:
     node server.mjs
3. Open:
     http://127.0.0.1:4173/nuclear-suite

Bounded capability
- Calculator execution occurs in the local browser.
- MARSSIM capability includes the multi-radionuclide unity-rule WRS workflow,
  Sign Test, editable DCGL inputs, survey planning tools, elevated-measurement
  evaluation, and calculation/audit reporting.
- The WRS workflow preserves zero and negative analytical results, computes one
  location-level T value, ranks adjusted-reference and survey values together,
  and reports the observed rank sum, critical boundary, method, and consistency
  checks.
- MARSAME capability includes a fully offline workspace for equipment and material 
  surveys, tracking measurements, fixed and removable net calculations, non-conformance 
  reports, and deterministic evaluation against user-controlled project criteria.
  A passing calculation is not authorization to release equipment or material.
  AI advice requires the governed platform service and is not included.
- Print / Save PDF uses the browser print workflow.
- Supplied screening values are calculation inputs, not independently verified
  site DCGLs or release limits. Users remain responsible for approved criteria.
- The package does not provide cloud saves, synchronization, online billing
  checks, server receipts, or regulatory approval.
- Calculation output requires qualified professional review before operational
  or regulatory use.

Integrity
- SHA256SUMS records the packaged file hashes.
- Verify with:
     sha256sum -c SHA256SUMS
- A checksum detects file changes; it is not a digital signature.