---
name: SovereignPi fleet presence boundary
description: Trust and authorization rules for displaying SovereignPi fleet telemetry across FPE and White Label.
---

Treat an accepted shared-bearer FPEH/PTEX heartbeat as recent operational presence only. Label its node identifier as reported, not cryptographically verified, and use one server-controlled freshness policy across fleet views. A globally observed node must never become commandable merely because telemetry exists.

**Why:** The physical FPE-HARVEST and PenTest Elite installers use shared transport credentials rather than node-specific Ed25519 signatures. Their receipts can support live/offline display, but not independent hardware identity. White Label HCC commands have a separate workspace enrollment boundary.

**How to apply:** Keep legacy receipts `verified=false`, omit private addresses from general fleet responses, derive status from durable receipt arrival time, and require explicit workspace membership for every command target. Upgrade to enrolled node-specific signatures before claiming verified identity.