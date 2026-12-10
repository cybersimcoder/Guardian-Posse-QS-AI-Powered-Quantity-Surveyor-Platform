---
name: Nucleus session recovery and compact approval UX
description: User priorities for recoverable Nucleus operation, concise human approval and Hub/calculator consistency.
---

Prioritize Nucleus session recovery over cosmetic work. Stopping a codec operation
must stay separate from account authentication; make recovery from retained
evidence understandable without silently restoring expired authority.

**Why:** On 2026-11-13 the user identified session management as the primary concern
and requested an easy way to persist context or restart from retained evidence.

**How to apply:** Diagnose identity, API transport, run state and native-host
eligibility separately. Preserve owner custody and sealed history; a restarted
operation needs current authority.

The user wants compact, session-aware human approval/attention dialogs rather
than repetitive long forms.

**Why:** The user considers the long form inefficient and wants an explicit
human decision at the point an AI action needs approval.

**How to apply:** Prefill verified context and expose concise allow/deny controls,
with details available. Do not equate being signed in with permission, remove
mandatory attestations or independent review, or weaken scoped receipt-backed
execution. Simplify presentation, not the authority boundary.

Qualify the first compact approval against the existing fixed public NC2 probe,
not native Mac collection or external codebook activation.

**Why:** The existing Governor adapters perform bounded API-host deterministic
work. A compact dialog must not be used to imply native device authority or
replace the different evidence and authorization required by installed services.

**How to apply:** Preserve the separate local-capture confirmation and native
codebook workflow. Distinguish an approval receipt from an execution receipt,
and retain an explicit unknown-outcome state after a lost acknowledgement.

Use Kojie-Tools as the visual navigation reference when aligning Guardian QS
branding and menus; maintain consistent patterns across Hub and tool pages.

**Why:** The user explicitly requested consistency going forward and prefers the
calculator-menu presentation over the current Hub presentation.

**How to apply:** Share navigation presentation and definitions where practical,
while preserving artifact-aware routes, role-specific access and customer brands.
Do not drop Hub functionality merely to duplicate a calculator menu.

Expiry reminders are advisory attention, never an authority-recovery mechanism.
Keep reminder opt-in local to the current verified session and explicit project
context; unavailable or stale authorization must suppress attention rather than
reuse an earlier permission decision.

**Why:** Reminder convenience must not imply that a historical role, an expired
lease, or a previous account still authorizes a decision. No reminder may renew
authority, dispatch an action, or become an external message.

**How to apply:** Reuse the Governor's server-owned eligibility and lifecycle.
Keep reminder content metadata-only and require a separate, current human review
for any actual decision.

Routine hosted-token renewal is a temporary verification pause, not a revoked
session. Preserve reminder opt-in while verification is loading; stop and reset
it on failed verification, sign-out, or an actual account/session change.

**Why:** The hosted provider re-enters loading when renewing its short-lived
cached API token. Treating every loading transition as sign-out silently disables
attention well before a longer proposal lease reaches its reminder window.

**How to apply:** Separate the opt-in preference lifetime from current verified
read eligibility. During renewal, retain previously visible reminder keys while
hiding them; otherwise the deduplication ledger prevents their return after
verification. Exercise renewal both before and inside the reminder window,
including dismissal and expiry while paused.
