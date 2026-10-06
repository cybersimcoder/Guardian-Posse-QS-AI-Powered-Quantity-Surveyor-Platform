---
name: Secure API generator upgrades
description: Supply-chain and compatibility rules for upgrading the Orval client generator.
---

When Orval has a security advisory, use the newest patched release that satisfies the workspace minimum-release-age gate. Do not exclude a newly published release from that gate merely to obtain the latest version.

**Why:** The first patched latest release was correctly blocked as too new. A slightly older mature release fixed the same advisories without weakening supply-chain controls.

**How to apply:** Confirm the advisory's patched range, pin a mature version within it, and preserve the workspace's established Zod major explicitly because newer Orval releases may default to Zod 4 when package inference is incomplete. Regeneration must normalize trailing whitespace and compile with DOM iterable declarations.

Inline operation request bodies can generate the same exported `*Body` name
in both the Zod output and generated type output. Prefer a named component
schema reference when that collision occurs.

**Why:** A confirmation-only inline request produced duplicate barrel exports;
using a named request component resolved the collision without weakening the
validation or changing generator dependencies.

**How to apply:** Run the shared-library declaration build after new generated
types are added before leaf application checks. Otherwise an exported source
type can still appear missing through stale project-reference declarations.