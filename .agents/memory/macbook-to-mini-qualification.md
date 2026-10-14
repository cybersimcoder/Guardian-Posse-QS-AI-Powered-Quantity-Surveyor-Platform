---
name: MacBook to Mac mini qualification
description: MacBook-first preparation with separate Mac mini ownership and final acceptance.
---

Use the MacBook Pro for initial isolated candidate preparation and native testing,
then transfer the exact verified release candidate to the Mac mini. Confirm the
MacBook supports the Apple Silicon target before prescribing native build steps.

**Why:** The operator requested MacBook Pro preparation first, followed by transfer
to the Mac mini. This avoids using the working mini as the first build/test host,
but laptop success cannot establish the mini's owner or installed behavior.
The operator confirmed that separately staged source preparation and subsequent
isolated compilation succeeded with explicit Node 22 while leaving the global
Node 26/pnpm 11 selection unchanged. Keep that scoped approach; the confirmation
does not establish Keychain, owner enrollment or installed runtime acceptance.

**How to apply:** Transfer reviewed release bytes and non-secret verification
material, not the MacBook's owner Keychain credential, owner pin, sessions or live
database. Preserve the mini's existing identities and state. Any needed enrollment,
data migration or service cutover is separate and reviewed; repeat target-specific
acceptance on the mini before declaring it ready.
