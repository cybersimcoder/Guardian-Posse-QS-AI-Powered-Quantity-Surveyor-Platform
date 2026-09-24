---
name: Recruiter admin email identity
description: How Talent Scout determines an administrator when a Clerk account has several email addresses.
---

Clerk admin identity may come from any **verified** email address on the account that matches the shared admin allowlist, not just the primary address. When an admin alias is selected, use it consistently for the API session and access checks; an unverified alias cannot confer authority.

**Why:** A legitimate administrator can sign in through a Clerk account whose primary address is not their approved admin address. Checking only the primary misclassifies them; accepting an unverified secondary would allow unproven ownership to grant privileges.

**How to apply:** Keep the server-side session exchange and product-access gate in agreement. Do not infer admin status from a browser-stored flag, claimed header, or an email that Clerk has not verified.