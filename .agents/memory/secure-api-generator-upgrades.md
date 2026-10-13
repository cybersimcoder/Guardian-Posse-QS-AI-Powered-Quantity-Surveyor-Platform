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

Refresh shared-library declarations after regeneration before checking leaf
applications. A source export is not evidence that project references already
expose the same export.

**Why:** Runtime transpilation can resolve regenerated source while TypeScript
still resolves older compiled declarations. A successful runtime import plus
a missing-export compiler error can therefore indicate declaration lag, not
a broken generated barrel or a reason to bypass package imports.

**How to apply:** Run the shared-library declaration build before leaf
application checks. Preserve the generated naming normalization and normal
workspace package imports rather than adding relative-source workarounds.