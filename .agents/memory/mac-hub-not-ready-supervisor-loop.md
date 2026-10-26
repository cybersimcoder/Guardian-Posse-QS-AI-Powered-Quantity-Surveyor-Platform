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

Missing default codec listeners or newer per-codec log files do not establish
that the codec children exited. The installed supervisor may use another log
layout or may not have launched those children at all.

**Why:** A physical Mac had a live shared Hub, gateway, API and sibling listeners
but none of the newer expected codec-log files. Looking up assumed directories
could not distinguish missing launch instructions from an actual child failure.

**How to apply:** Inspect the owned installed launchd configuration, its declared
stdout/stderr and wrapper log paths, and the selected installed startup script.
Return bounded, sanitized metadata only. Treat source text as a launch hint and
shared-log errors as unattributed history until execution evidence links them.
Never revive a stale dedicated job or restart the whole Hub to resolve this
diagnostic uncertainty.

Keep exception boundaries when classifying startup logs. A tail-wide list of
frames or error codes is not one causal stack, and `ECONNREFUSED` does not
identify the database without endpoint correlation.

**Why:** Bounded native log summaries contained caught background-service frames,
a unique-constraint code, and a refused connection together. Combining them
would incorrectly turn diagnostic clues into a fatal-startup root cause.

**How to apply:** Locate the fatal marker and its first error code, distinguish
system-catalog constraints from application-record conflicts, and keep readiness
symptoms separate. Never delete records, reset credentials, or disable guards
based on a tail-wide category match. A catalog conflict followed by recovered
health after one approved restart does not prove a permanent startup-DDL repair
or implicate an unrelated authentication patch.

Restart diagnostics must distinguish baseline health from post-restart samples
and report PID changes separately from process-group observations.

**Why:** A recovery guard stopped before collecting post-restart health, leaving
baseline failures in its result. Its combined PID/group error could not
distinguish a process exit race from a different process group or a recycled job.

**How to apply:** Label observation stages explicitly. Read current PID, actual
PGID, listener ancestry and fresh health without another restart. Do not infer
either recovery or repeated failure from a guard exit or stale baseline values.