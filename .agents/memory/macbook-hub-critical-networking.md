---
name: MacBook Hub critical networking
description: User-stated operational scope for adjoining the web app and live MacBook Pro Hub with governed networking.
---

Treat the home network and Layer 3 MINT network as critical services. The user reports that the MacBook Pro Hub is live with running tools and wants the full Hub, SpiderClaw, Nucleus and LSOA connected to the web app with regulation-bound networking change capability.

**Why:** The user explicitly identified both networking domains as critical services. Replacing a working installation or treating ordinary service telemetry as enforcement authority would conflict with that operational scope.

The operator identifies the MacBook Pro as Apple Silicon running macOS Tahoe and specifies admins as the networking access scope. Do not infer a regulatory framework from the word “admins.”

**Why:** These are the operator's supplied platform and access requirements; they are not independently collected hardware evidence or a reviewed regulatory applicability determination.

**How to apply:** Target native Darwin/ARM64/Tahoe compatibility and current active admin authorization. Keep regulatory applicability separate, explicit and reviewable.

**How to apply:** Preserve the live installation and separate management connectivity from static MINT links. Distinguish the reported running tools from independently verified native acceptance. A request for an implementation prompt is not authorization to change physical networks; actual changes need exact target scope, reviewed authority, connectivity protection and verified rollback.

For GP_RTOS the operator selected a native service on the existing MacBook Pro,
reported as M5 Max Apple Silicon with 48 GB memory, rather than execution on a
separate Linux node. This hardware description is operator-reported, not
on-device evidence.

**Why:** The requested result is a working Mac-hosted installation connected
to the Hub, not a migration of the Hub or substitution of a Pi proof package.

**How to apply:** Preserve macOS and the live Hub. Require on-device build,
trusted release, service and connection acceptance before calling the native
GP_RTOS installation production-ready.
