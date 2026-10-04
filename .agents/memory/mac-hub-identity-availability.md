---
name: Mac Hub identity availability
description: Native identity provisioning, cloud permission separation and customer access acceptance
---

The user requires automated customer identity setup and dependable authorized
application access, rather than manual Clerk configuration blocking installations.
Native local identity must be chosen explicitly, independent of optional hosted
Clerk credentials. Preserve existing signing keys and accounts during updates.

**Why:** The operator explicitly rejected installations that leave applications
inaccessible because authentication was not provisioned. Optional hosted keys
must not unexpectedly change a native Hub's identity authority.

**How to apply:** Qualify local identity separately from each application's data
ownership and permission model. A local login never proves access to Clerk-owned
records; no email matching, anonymous fallback or universal admin bypass is
allowed. Native delivery needs real first-boot/existing-account login, reload,
expiry/revocation, internet-loss and authenticated recovery acceptance. Source
checks and successful key provisioning do not establish those results.