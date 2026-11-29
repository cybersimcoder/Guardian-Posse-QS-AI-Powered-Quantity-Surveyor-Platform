---
name: Release dependency link custody
description: Offline dependency deployment must prove relocation, not just command success.
---

A successful package-manager deploy does not establish that an offline
dependency graph is self-contained. Check the actual delivered symlink targets.

**Why:** Legacy pnpm deployment retained an API self-alias pointing back to the
build checkout. It worked on the builder but escaped the delivered package.
Treating all dependency links as safe would conceal this failure.

**How to apply:** Permit confined relative links only when their delivered
target bytes are independently inspected. Rebase a known self-link only after
verifying its original target; never grant a general external-link exemption.
