---
name: Mac Hub NOT_READY supervisor loop
description: Why a truthful failed installation receipt can destabilize every listener under a KeepAlive LaunchAgent.
---

An offline Hub that starts child API/web processes and then exits 20 for a
valid NOT_READY receipt triggers its EXIT cleanup and kills those children.
Under a `KeepAlive` LaunchAgent, the job immediately repeats; point-in-time
HTTP probes may alternate between a bootstrap 503 and no listener at all.

**Why:** A physical Mac showed built and launched sibling web apps that appeared
unreachable because the supervisor cycled after the readiness gate. The
ephemeral port failures were a consequence of the exit policy, not proof of
missing web builds.

**How to apply:** Keep manual/installer acceptance semantics fail-closed with
exit 20. Give the long-lived LaunchAgent an explicit mode that retains the
NOT_READY receipt and keeps launched children available for diagnosis; do not
promote readiness or start update work on that path. After repairing the
underlying checks, rerun the bounded readiness gate to issue a fresh receipt.

A failed or idle dedicated launchd registration is not proof that its component
is absent. A component can run under the Hub's child tree or outside that tree.

**Why:** Native metadata showed an inactive dedicated local-model job while a
separate local-model process was already listening. Reviving the named job
without checking actual ownership could introduce a duplicate service.

**How to apply:** Observe current process ancestry and listener ownership before
proposing startup changes. Verify component identity and health separately;
listeners alone do not establish readiness. Do not restart legacy registrations
merely because their last exit status is nonzero.