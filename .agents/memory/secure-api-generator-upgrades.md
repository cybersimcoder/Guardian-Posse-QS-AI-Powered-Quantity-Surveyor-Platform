---
name: Secure API generator upgrades
description: Supply-chain and compatibility rules for upgrading the Orval client generator.
---

When Orval has a security advisory, use the newest patched release that satisfies the workspace minimum-release-age gate. Do not exclude a newly published release from that gate merely to obtain the latest version.

**Why:** The first patched latest release was correctly blocked as too new. A slightly older mature release fixed the same advisories without weakening supply-chain controls.

**How to apply:** Confirm the advisory's patched range, pin a mature version within it, and preserve the workspace's established Zod major explicitly because newer Orval releases may default to Zod 4 when package inference is incomplete. Regeneration must normalize trailing whitespace and compile with DOM iterable declarations.