---
name: Secure-comms enrollment authority
description: Confirmed admin scope and the separate White Label workspace-to-enclave admission gate.
---

Prepare both platform admins and White Label workspace admins, keeping access separate by workspace.

**Why:** The user explicitly selected both groups with workspace separation. A verified workspace role, platform-admin role and recipient mTLS/encryption enrollment are different authorities.

**How to apply:** Enrollment preparation must not create membership, credentials, recipient activation or CUI permission. Never infer an approved enclave tenant binding from a workspace slug or link. Require independently approved workspace-to-enclave admission before opening workspace CUI operations; preserve the existing independently authenticated principal-custody workflow.

Non-CUI communications do not make a connected platform mailbox shared customer
authority. A mailbox must be tied to its independently verified owner, and
uncertain external-send outcomes must not be automatically retried.

**Why:** The customer delivery model explicitly separates tenant membership,
recipient/content authorization and provider authority. An email provider may
accept a message even when its response is lost; replay would duplicate an
externally visible action.

**How to apply:** Keep provider configuration and qualification separate from
workspace launch. Preserve unresolved-send evidence for operator reconciliation,
and never describe provider acceptance, codec receipts or video signaling as
recipient delivery.

Provider deadlines must cancel pre-dispatch work, not merely stop awaiting it.

**Why:** A timed-out identity lookup can finish after authority locks have been
released and revocation has completed. Starting a new send then is different
from an already-submitted message that cannot be recalled. The connector SDK's
convenience proxy does not carry an abort signal; its fetch adapter does.

**How to apply:** Preserve cancellation through identity/credential lookup,
immediate pre-send checks and actual HTTP dispatch, including authentication
retries. Test delayed identity completion after revocation, not only lost replies.
