---
name: Hub and Pi 1 hardware acceptance scope
description: Operator-selected topology for hardware verification, distinct from broader fleet and commercial release scope.
---

The operator selected the architecture graphic as the hardware-verification target: Guardian Posse Hub Computer with Nucleus and integrated SpiderClaw, connected to Sovereign Pi 1 with GP_RTOS.

**Why:** On 2026-10-05 the operator explicitly said, “This is our target and scope, let's make our software ready and verified on hardware.” The request is to demonstrate operation on actual equipment, not suppress readiness warnings.

**How to apply:** Keep this acceptance effort focused on the Hub and Pi 1; do not expand it to Pi 2 or a separate SpiderClaw collector without approval. Distinguish qualification of the existing Linux POSIX proof package from a native GP_RTOS appliance. Source verification, remote publication, and an architecture graphic do not establish hardware acceptance. Preserve existing identities, keys, records, and recoverability while obtaining real target evidence.
