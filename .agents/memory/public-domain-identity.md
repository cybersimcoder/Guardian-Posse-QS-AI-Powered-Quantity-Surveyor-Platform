---
name: Guardian Posse public-domain identity
description: Preserve guardianposse.com in the browser without an unrelated primary-domain or authentication migration.
---

Visitors entering guardianposse.com should keep that hostname in their browser,
rather than being forcibly redirected to kojie.works.

**Why:** The operator explicitly requested Guardian Posse's own domain remain
visible, provided existing functionality is preserved.

**How to apply:** Do not add guardianposse.com back to blanket Kojie alias
redirects. Keep this distinct from the search-engine canonical, other domains'
redirect policies, authentication settings, API endpoints and integrations.
Any wider domain or canonical migration requires its own scope and verification.

The operator separately confirmed **guardianposse.com** as the intended live
Clerk domain during the external-credential cutover.

**Why:** The supplied external production instance used a different domain;
the operator explicitly chose guardianposse.com for authentication.

**How to apply:** Align the existing Clerk instance and its verified DNS/key
configuration with this domain after disclosing cutover effects. Do not create
a replacement identity store, merge owners by email, or change unrelated domains.
