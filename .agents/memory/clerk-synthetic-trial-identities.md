---
name: Synthetic Clerk trial identities
description: Safe identity selection and approval boundaries for development customer rehearsals.
---

Use unique synthetic addresses on reserved `example.com` for programmatic Clerk rehearsals. The managed development instance rejected the `.invalid` TLD with HTTP 422 email-format validation.

**Why:** This provider input restriction blocked an otherwise approved synthetic trial before application sign-in. It was not a reason to change Clerk keys, packages or authentication.

**How to apply:** Generate the unique identity through the tester, provision only the explicitly approved development entitlement, and preserve the original trial clock if correcting its synthetic address. Never substitute the operator's real administrator identity. Direct fixture setup must avoid notification-producing signup or lead-capture routes.
