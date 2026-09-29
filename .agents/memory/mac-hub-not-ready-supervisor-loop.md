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