---
name: Mac Hub UI build freshness
description: Why an installed Mac Hub must invalidate cached web bundles when their source changes.
---

The installed Hub's cached web bundle must be invalidated by the content of its build inputs, not just its base path or API port. When build-time generators can rewrite inputs, record the post-build fingerprint.

**Why:** An installer update can carry new Pi Fleet controls while an existing compiled bundle still looks valid under an unchanged path-and-port marker. Recording only the pre-build input state also causes redundant rebuilds when generators modify those inputs.

**How to apply:** When changing the installed Hub's frontend build flow, preserve a content-aware marker and recalculate it after any generators run. Verify that replacing a source file rebuilds the local bundle without forcing every unchanged reboot to rebuild it.

Generate/build shared libraries before the final API production build. Then
regenerate the delivered-file inventory after the API and browser bundles.

**Why:** The API input fingerprint includes shared-library outputs. Running a
library-emitting typecheck after the API build can invalidate that fingerprint,
even when the subsequent application typechecks pass.

**How to apply:** Keep shared-library generation before final API qualification;
do not waive a stale-input check merely because the source tests passed.