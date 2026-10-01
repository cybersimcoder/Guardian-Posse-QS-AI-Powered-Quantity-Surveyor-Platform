---
name: Offline Hub health-route boundary
description: Distinguishing route availability from component health in a local Hub without browser-auth configuration.
---

An offline Hub's metadata-only health read must pass every upstream browser-auth middleware layer before its public handler can report component availability. Exempt only exact safe reads; never exempt parent prefixes, writes, or detailed governance routes.

**Why:** A fresh local READY self-assessment and responsive direct field endpoints coexisted with a failing aggregate health read. The failure was attributable to missing browser-auth configuration before the public handler, not evidence that the codec failed. A broad initial error classifier was insufficient to distinguish the two.

**How to apply:** Diagnose a failing aggregate route with status and fixed-category signals, not raw response bodies or logs. Inspect middleware ordering before concluding that field services are unhealthy. After a narrowly scoped change, verify both middleware passes, the anonymous response's disclosure boundary, and the exact-path exclusions. Treat receipt readiness and operational enforcement as separate claims.