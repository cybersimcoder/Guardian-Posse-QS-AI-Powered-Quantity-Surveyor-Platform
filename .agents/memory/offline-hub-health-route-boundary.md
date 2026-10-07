---
name: Offline Hub health-route boundary
description: Distinguishing route availability from component health in a local Hub without browser-auth configuration.
---

An offline Hub's metadata-only health read must pass every upstream browser-auth middleware layer before its public handler can report component availability. Exempt only exact safe reads; never exempt parent prefixes, writes, or detailed governance routes.

**Why:** A fresh local READY self-assessment and responsive direct field endpoints coexisted with a failing aggregate health read. The failure was attributable to missing browser-auth configuration before the public handler, not evidence that the codec failed. A broad initial error classifier was insufficient to distinguish the two.

**How to apply:** Diagnose a failing aggregate route with status and fixed-category signals, not raw response bodies or logs. Inspect middleware ordering before concluding that field services are unhealthy. After a narrowly scoped change, verify both middleware passes, the anonymous response's disclosure boundary, and the exact-path exclusions. Treat receipt readiness and operational enforcement as separate claims.

Missing-Clerk errors on a native Hub are not an instruction to provision or
copy cloud Clerk credentials. Check whether the requested workflow is intended
to authenticate with the existing local account instead. Operator writes need
verified local identity at both middleware layers, not the public-read exemption.

**Why:** The physical Mac's functional NC2 probe failed before encoding despite
healthy local field services. Adding a cloud key would introduce an unnecessary
internet identity dependency rather than repair local-account routing.

**How to apply:** Preserve the offline identity boundary; test authenticated
success and anonymous/invalid-session denial separately. An anonymous diagnostic
becoming 401 is correct enforcement, not evidence of codec restoration.

The approved Mac Hub authentication policy is local operations with optional
cloud sign-in: “preserve access but don't require clerk for offline.”

**Why:** The operator explicitly selected hybrid access after a recurring native
missing-Clerk-secret error. A prior browser sign-in repair did not establish that
local backend governance requests were independent of cloud authentication.

**How to apply:** Preserve existing local accounts and the working browser repair.
Never introduce mandatory Clerk credentials or cloud availability for offline
operations. Keep optional cloud identity separate, validate both upstream auth
passes, and retain local role checks, cookie isolation and codebook-signing gates.

An unclassified diagnostic is a coverage limit, not evidence against an
authentication/configuration failure. Do not repeatedly expand speculative
patterns or infer that failing governance endpoints mean components are absent.

**Why:** Vendor error wording can differ from assumed prefixes and spacing, and
an upstream middleware failure can affect several otherwise unrelated routes.

**How to apply:** Check literal error formats in the installed dependency source.
If the result remains unknown, inspect one failing response privately on the
target and request only operator-reviewed generic wording, with credentials,
identifiers, paths and stack traces omitted. Do not add cloud auth keys to repair
a native local-account workflow.

Keep read-only native governance inspection independent of command enablement.

**Why:** An operator must be able to inspect status before authorizing execution.
Turning on a command-runtime flag just to diagnose authentication would silently
expand operational authority.

**How to apply:** Newly scoped inspection can require a verified local
super-admin, the supported native host, both loopback addresses, and cookie
isolation without changing execution flags. Preserve the stronger existing
activation/evidence gates elsewhere; do not generalize inspection authority to
lifecycle writes or hosted email-based authority.