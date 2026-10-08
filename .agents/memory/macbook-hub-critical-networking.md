---
name: MacBook Hub critical networking
description: User-stated operational scope for adjoining the web app and live MacBook Pro Hub with governed networking.
---

Treat the home network and Layer 3 MINT network as critical services. The user reports that the MacBook Pro Hub is live with running tools and wants the full Hub, SpiderClaw, Nucleus and LSOA connected to the web app with regulation-bound networking change capability.

**Why:** The user explicitly identified both networking domains as critical services. Replacing a working installation or treating ordinary service telemetry as enforcement authority would conflict with that operational scope.

The operator identifies the MacBook Pro as Apple Silicon running macOS Tahoe and specifies admins as the networking access scope. Do not infer a regulatory framework from the word “admins.”

The operator reports 48 GB RAM and a 2 TB drive, with the current Hub under
`~/GuardianPosseHub`. Total drive size is not free-space evidence.

**Why:** Fresh clone preparation must fit the existing live Mac and preserve its
operational custody rather than treat it as a blank machine.

**How to apply:** Measure available disk space and actual hardware on-device;
stage fresh source separately and do not replace, reset or copy credentials out
of the working Hub as an installation prerequisite.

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

On 2026-10-06 the operator returned an on-Mac inventory reporting Darwin
ARM64, model Mac17,6, macOS 26.5.1 and 48 GiB memory. This is a reported
on-device observation, not independently authenticated device enrollment.

**Why:** Native compatibility needs the actual host architecture and OS
version, rather than an assumed Apple Silicon profile.

**How to apply:** Test against that macOS/ARM64 target and recheck the version
at release acceptance. Do not infer Hub connection or GP_RTOS installation
from the hardware inventory.

The operator requires a single-Mac data-center demonstration with a device stream
and API. For the first demonstration, the Mac Hub itself is the telemetry source
and both locally served and hosted Guardian Posse dashboards are required.
Full-duplex action remains a later requirement; no first outbound effect has
been specified.

**Why:** The first demonstrable step is live, attributed telemetry, not a
fictional external device action. "Full duplex" is not blanket authority to
act on equipment.

**How to apply:** Verify the actual dashboard destination and Mac-to-dashboard
route. Keep the native Mac Hub and its working listeners intact. For later
outbound actions, require exact scope, human approval for system changes,
durable accept-before-effect, and signed terminal outcomes before production
claims.

Dual-receiver telemetry must not alternate one sequence journal between local
and hosted targets. Preserve the working publisher and require recipient-bound,
independent replay/acknowledgement state for any additional destination.

**Why:** Independently enrolled receivers can have different accepted sequence
heads and availability. Sharing an acknowledgement across them can lose events
or falsely make the disconnected receiver appear current.

**How to apply:** Qualify destination-bound queues and actual receiver readback
without rotating existing Mac identities or joining local and hosted owners by
email. Show hosted source-event freshness separately from dashboard read time.
