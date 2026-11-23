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

Offline installations must now use local identity exclusively; optional Clerk
sign-in remains on cloud deployments only. Do not remove cloud authentication.

**Why:** The user explicitly selected removing Clerk from all offline
installations, rather than migrating cloud apps, after recurring LSOA errors and
suspected Pi connection reporting failures.

**How to apply:** Disable hosted middleware/proxy initialization in explicit
offline mode, including when old Clerk settings are present. Retain local
sessions, device credentials, roles, tenant isolation and native host restrictions.
Do not claim this proves physical Pi connectivity or joins local and cloud owners.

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

Enabled machine-key API reads must reach their own credential gate without a
browser identity provider becoming an additional availability dependency.
Exempting browser decoration is not permission to make those reads public.

**Why:** Operator-run Pi-to-Hub checks reached account-route denials but hit a
cloud-auth error on a pentest-key read. An unavailable browser provider can
prevent the actual route guard from producing its intended denial.

**How to apply:** Keep any exception exact-path, method-limited, consistent
across both decoration passes, and conditional on the router being enabled.
Verify missing/invalid credentials are denied before storage access and preserve
the independent command, campaign and native-installation acceptance gates.

Local platform account tokens and legacy email-based SpiderClaw V2 tokens
are not interchangeable. A new local evidence view may reuse the paired
recipient exchange without inheriting the legacy owner-route middleware.

**Why:** A fixture built with a legacy token can pass while a real Mac Hub
operator's platform token is rejected before workspace resolution.

**How to apply:** Test with the actual local token format and two distinct
account subjects sharing the same email. Put the exact owner-scoped handlers
ahead of legacy catch-alls, and keep recipient-key exchange separate from
operator sign-in. Do not expand the exception to the whole bridge.