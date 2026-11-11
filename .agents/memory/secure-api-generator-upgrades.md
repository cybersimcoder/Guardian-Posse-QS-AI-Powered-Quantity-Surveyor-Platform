---
name: Secure API generator upgrades
description: Supply-chain and compatibility rules for upgrading the Orval client generator.
---

When Orval has a security advisory, use the newest patched release that satisfies the workspace minimum-release-age gate. Do not exclude a newly published release from that gate merely to obtain the latest version.

**Why:** The first patched latest release was correctly blocked as too new. A slightly older mature release fixed the same advisories without weakening supply-chain controls.

**How to apply:** Confirm the advisory's patched range, pin a mature version within it, and configure the workspace's selected Zod major explicitly rather than relying on Orval package inference. Regeneration must normalize trailing whitespace and compile with DOM iterable declarations.

The operator approved migration to Zod 4 and MSAL 7 to resolve high-severity
advisories when the listed fixes crossed the previously installed majors.
Do not restore the former Zod 3 generator setting merely to preserve old output.

**Why:** Keeping the old major or switching consumers to a legacy compatibility
entrypoint would defeat the approved security migration instead of resolving
its validation and dependency contracts.

**How to apply:** Upgrade the runtime, generated validators and callers together;
retain validation and authentication regression checks. Synthetic SDK token
flows do not establish successful live Microsoft tenant authentication.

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