---
name: Hub stop and uninstall boundary
description: Explicit lifecycle controls preserve customer custody and distinguish shutdown from program/data erasure.
---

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
