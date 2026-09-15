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
- Print / Save PDF uses the browser print workflow.
- The package does not provide cloud saves, synchronization, online billing
  checks, server receipts, or regulatory approval.
- Calculation output requires qualified professional review before operational
  or regulatory use.

Integrity
- SHA256SUMS records the packaged file hashes.
- Verify with:
     sha256sum -c SHA256SUMS
- A checksum detects file changes; it is not a digital signature.