---
name: Release build profile evidence
description: How to interpret compiler success after a build-profile change without overclaiming cause or native readiness.
---

Record the build profile when comparing failed and successful release candidates.
Do not infer a unique timeout cause from a later successful build whose environment
changed. Preserve the earlier failure evidence.

**Why:** Controlled production frontend builds completed after earlier attempts
timed out. This established a working production profile, not proof that one
environment setting was the sole cause of the earlier failures.

**How to apply:** Keep development service behavior separate from release builds.
A passing hosted build does not establish an owner-enabled offline profile, and
neither profile establishes Mac Keychain, account custody, signing or target
workflow acceptance. Report each measured boundary separately.
