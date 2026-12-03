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

## Browser meeting authority

Keep link-access, non-CUI video separate from tenant-owned communications. A
signed-in frontend does not establish the identity or workspace membership of
the remote WebRTC participant. Browser event observations are not signed
governance evidence.

Private meeting authority must stay cloud-workspace scoped; local installation
operators and matching mailbox strings are not cloud members. Losing an
ephemeral private room on restart must deny access, never recreate a guest room.

**Why:** The requested private-room mode explicitly prohibits local/cloud
ownership joins and unauthenticated fallback. Availability recovery must not
silently replace the original participant authorization.

**How to apply:** Keep guest and private admission distinct. Qualify shared
atomic admission and cross-worker revocation before treating multiple signaling
processes as one private-room authority. Browser peer-to-peer shutdown is not
remote erasure or a server-controlled media-relay guarantee.

**Why:** The requested professional calling flow preserves existing permission
boundaries; silently upgrading a guest-link protocol to trusted enterprise or
CUI communications would change those boundaries without qualification.

**How to apply:** Require separate qualification for owner-bound admission,
revocable invitations and cross-network media. Keep unsupported automation
visible with a reason, rather than generating simulated transcripts, recording
seals or delivery receipts to make the flow appear complete.

Provider deadlines must cancel pre-dispatch work, not merely stop awaiting it.

**Why:** A timed-out identity lookup can finish after authority locks have been
released and revocation has completed. Starting a new send then is different
from an already-submitted message that cannot be recalled. The connector SDK's
convenience proxy does not carry an abort signal; its fetch adapter does.

**How to apply:** Preserve cancellation through identity/credential lookup,
immediate pre-send checks and actual HTTP dispatch, including authentication
retries. Test delayed identity completion after revocation, not only lost replies.
