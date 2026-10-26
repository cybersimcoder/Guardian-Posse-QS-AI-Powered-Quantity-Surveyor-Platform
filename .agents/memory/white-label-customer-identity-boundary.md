---
name: White-label customer identity boundary
description: Why customer membership and provisioning must not trust local platform-token email claims.
---

Cloud white-label customer provisioning and invitation activation require a Clerk account with a server-verified primary email. A signed local platform token alone must not confer customer membership or administrator authority. The initial customer superuser remains pending until that exact verified email signs in.

**Why:** The local platform account setup and invite flows establish account credentials but do not independently prove mailbox ownership. Treating their email claims as verified would let someone claim a pending customer invitation, including its initial superuser role.

**How to apply:** Any future offline/local customer login must add an explicit, independently verified email-ownership process before enabling the same membership activation contract. Keep customer connection keys narrowly scoped; a key is not a substitute for user identity or product licensing.

## Availability is separate from identity and membership

Do not treat a failed provider lookup or database connection as proof that a signed-in user's credentials are invalid. Do not resolve an availability incident by granting platform administrators customer-workspace membership.

**Why:** A production customer-access screenshot on 2026-10-24 showed an internal server error after successful sign-in, alongside database connection timeouts. The same report described credentials as unrecognized; changing passwords or role grants would address neither failure.

**How to apply:** Keep temporary service errors distinct from authentication and authorization denials. Recovery may repeat idempotent initialization with bounded concurrency and cooldowns; it must not automatically replay customer mutations or broaden workspace authority. Verify signed-in production behavior separately from logged-out preview screenshots.