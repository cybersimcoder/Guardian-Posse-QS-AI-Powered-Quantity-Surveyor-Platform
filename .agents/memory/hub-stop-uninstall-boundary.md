---
name: Hub stop and uninstall boundary
description: Explicit lifecycle controls preserve customer custody and distinguish shutdown from program/data erasure.
---

Managed Windows sessions use the prebuilt frontend; Vite remains a development
tool rather than a managed-service runtime.

**Why:** The operator approved this choice after cold pnpm/Vite cleanup stayed
pending even with zero active connections. Forcing that process closed would
not establish a safe service lifecycle.
**How to apply:** Require content-bound source/output freshness and the
local-auth, login-free-disabled build profile before opening the frontend.
Rebuild missing or stale output through the maintained builder, never stamp
old bytes as approved. Preserve separate full-API and Windows-native acceptance.

Installed customer Hubs need maintained stop and uninstall controls alongside
startup. Stop must prevent supervised respawn without granting authority over
unknown listeners, shared services, independent Pis or networking. Default
uninstall removes owned startup integration and preserves program/data custody;
it is not full removal or secure erasure.

**Why:** The user explicitly requested both controls after the daily operator SOP.
The established Hub shares a host with retained models, keys, databases, gateways
and independently governed fleet roles; a broad process kill or recursive removal
could destroy working customer state.

**How to apply:** Preview first, require explicit downtime/quiescence confirmation,
bind services and process birth identities to the actual installed root, and check
termination rather than treating a signal request as success. Retained source can
still be manually started after deactivation. Full retirement needs separately
approved retention, recovery, revocation and deletion decisions. Physical native
acceptance remains separate from fixture/source tests.

A one-bootstrap restart approval is not a guarantee of one process execution
when the retained launchd job uses automatic recovery. Do not describe controller
SIGTERM behavior as proof of launchd's complete child-shutdown semantics.

**Why:** launchd participates in unloading jobs and can retry startup under its
existing policy. Controller-only source inspection cannot establish those OS
effects, successful native shutdown, or bounded downtime.

**How to apply:** Review the actual GUI-domain startup/disabled/timeout policy
before stopping; disclose normal startup writes, Keychain use and hosted-mirror
effects. Require a complete stop witness before one bootstrap request, retain
uncertain attempts, and never silently retry, force-kill or restore old state.

Restart qualification must distinguish the API's startup probe from application
availability: a bootstrap can intentionally answer HTTP 200 while still loading.

**Why:** Promotion/open-port health and operator recovery answer different
questions. A green startup probe cannot establish that the Hub application has
loaded, much less that signing, pending telemetry or receiver custody recovered.

**How to apply:** Inspect an established application's health response rather
than accepting its HTTP code alone, and require fresh owned process births after
a complete stop. Keep local availability, queue survival and signed receiver
readback as independent outcomes.

The workspace's Linux `lsof` has been observed aborting with allocator corruption
during passive listener inspection, even when invoked directly from its Nix
package. This is distinct from a lifecycle assertion failure on a native Mac.

**Why:** Broad lifecycle tests could not reach their assertions, while the
operator's Mac completed the same ownership-preflight class successfully.
Calling the blocked checks passing, or suppressing failed probes, would hide the
verification gap.

**How to apply:** Preserve fail-closed ownership probes. Report environment-blocked
checks separately from fixture results and actual target evidence. Do not repair
the live Mac or alter its listener parsing based solely on a workspace-tool crash.

An operator's interactive Terminal may select a different Node major from the
retained Hub service, even when the read-only baseline succeeds.

**Why:** The operator's Mac reported native arm64, non-root Node 26.10.0 for both
Terminal and the retained Hub executable. A newly added exact-22 restart gate
caused false refusals: the maintained installer actually requires Node 22+.

**How to apply:** Select and verify the existing runtime named by the pinned
startup configuration rather than installing tools or changing global PATH.
Match the maintained minimum; do not invent an exact-major requirement from an
older preparation summary. Source fixtures do not prove native restart acceptance.
A pre-stop refusal with no
attempt record is distinct from a consumed or uncertain stop/start attempt.

Executable file size is not a read-buffer bound when selection inspects metadata
only. The retained Mac service executable was reported as 146,898,016 bytes with
matching pinned plist and otherwise valid owner, mode, link count and type.

**Why:** An arbitrary 128 MiB metadata cap caused a false pre-stop refusal before
the executable's version could even be checked. File size alone did not establish
an unsafe installation or a qualified Node version.

**How to apply:** Keep executable metadata limits distinct from actual file-read
limits. Test realistic native binary sizes without allocating their contents,
and preserve ownership, source-drift, Node-version and one-attempt controls.
