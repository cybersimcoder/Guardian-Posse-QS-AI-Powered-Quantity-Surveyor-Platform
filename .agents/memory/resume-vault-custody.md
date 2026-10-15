---
name: Resume Vault custody
description: Vault aliases, private notes and deletions must not rewrite historical recruiting submissions or widen CRM access.
---

Vault rename is a display alias. Notes are owner-private annotations, not an automatic export into the shared CRM. Removing a Vault document preserves candidate/application history and independently retained copies.

**Why:** The user requested Vault document management while the previously approved lifelong Talent Scout–CRM relationship must remain intact. Editing a presentational name is not permission to rewrite prior submissions or share private notes.

**How to apply:** Keep stable source identities, actor-scoped reads and mutations, and explicit delete confirmation. Preserve historical submission names and keep original-file cleanup failures visible and durably retryable rather than reporting unverified byte deletion.

Duplicate prevention is owner-scoped and exact-file based across recruiter
intake and personal uploads. Preserve changed resume versions and existing
candidate/application history rather than silently merging or cleaning them up.

**Why:** The user requested a duplicate-upload fail-safe alongside the PDF/OCR
fix, while the approved product model retains one person with separate versions.

**How to apply:** Reject identical bytes even under renamed files and serialize
the authoritative save check. Do not use filenames, email similarity or capped
extracted text as evidence that two versions are interchangeable.
