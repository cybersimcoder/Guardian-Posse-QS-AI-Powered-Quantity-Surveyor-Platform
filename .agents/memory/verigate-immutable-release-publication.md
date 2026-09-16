---
name: VeriGate immutable release publication
description: Trust and publication rules for signed VeriGate evaluation kits, installers, and runbooks.
---

VeriGate release builds must not write into a publicly served download directory. Sign and verify the kit, installer, and runbook as one release set, then atomically expose the complete set under an immutable version directory. Never overwrite that directory.

Downloaded executable scripts must be verified with a detached publisher signature and an independently pinned key before execution. A checksum from the same download location detects transfer errors but does not authenticate the publisher.

**Why:** Publishing build output before signing can pair new bytes with stale signatures. Verifying only the archive is insufficient when an unverified installer executes first and controls archive verification.

**How to apply:** Keep unsigned build output outside public assets, require an explicitly supplied signing key, verify every staged signature, publish only the complete set, and test the documented flow from a clean download directory.