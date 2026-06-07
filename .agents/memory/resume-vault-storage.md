---
name: Resume Vault storage model
description: How Talent Scout stores resumes and what the Vault search can/can't do
---

# Resume Vault — what's searchable and why

Talent Scout persists resumes as **extracted text + parsed JSON**, never the raw
binary. Three owner-scoped tables hold them: per-scout candidate uploads, the
operator's primary resume, and candidate job-board applications (the last stores
NO extracted text — only candidate name/email/filename/job fields).

The `/recruiting/vault/search` + `/recruiting/vault/resume/:source/:id` endpoints
search the text/JSON we already store (owner-scoped ILIKE across the three
tables), so the Vault works over all existing data with **no migration and no
object storage**.

**Why:** object storage exists in the repo but is unused (no bucket provisioned).
Offering real original-file download would require provisioning a bucket + a
schema column + upload-flow changes + backfill — out of scope for search/view.

**How to apply:** "pull up the resume" = show parsed fields + full extracted
text. If a user later wants the actual PDF/DOCX download, that's the larger
object-storage task, not an extension of the search endpoints. Keep the UI honest
that job-board application rows don't retain resume text.
