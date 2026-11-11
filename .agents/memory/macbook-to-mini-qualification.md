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

A parent-only production merge does not require a second native compilation when
its canonical Git tree equals the retained build's original source tree and the
retained-output check has passed. Preserve the original source commit in receipts.

**Why:** The reviewed merge changed ancestry while retaining the exact source tree.
Rebuilding solely to make the commit labels match wastes native build time and
risks disturbing a byte-checked candidate without adding acceptance evidence.

**How to apply:** Resolve both canonical trees through commit metadata and retain
a separate source-equivalence observation. Never relabel build receipts or
substitute tree equality for release signatures, live workflow tests or recovery.
