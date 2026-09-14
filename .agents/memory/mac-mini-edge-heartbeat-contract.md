---
name: Mac Mini Edge heartbeat contract
description: Trust and routing boundary for showing a Mac Mini Edge AI Server as connected in Hub telemetry.
---

An Edge AI Server may be shown online only after the Hub accepts a fresh authenticated heartbeat from the installed Mac mini agent. A physical Ethernet link or successful API self-test is not node-presence evidence.

**Why:** The original installer emitted an `x-api-key` heartbeat to a route that did not exist, while the pre-route machine-auth gate recognized only Bearer tokens. The UI therefore could not show a real Edge node even with a working cable.

**How to apply:** Keep installer URL, header, middleware bypass, route-level authentication, node role, heartbeat cadence, stale threshold, and dashboard refresh behavior as one end-to-end contract. Label a fresh beacon as “heartbeat received”; do not infer codec or relay health unless those checks are separately reported.

Generated JavaScript embedded inside the TypeScript installer template must double-escape newline sequences, preserve everything after the first `=` in environment values, and pass `node --check` before its LaunchAgent is loaded. The installer must also reject placeholder Hub URLs and verify the local relay health endpoint before printing READY.