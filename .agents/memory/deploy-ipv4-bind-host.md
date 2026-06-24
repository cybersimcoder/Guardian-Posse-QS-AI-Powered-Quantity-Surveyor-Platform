---
name: Deploy IPv4 bind-host (port-never-opened despite listening)
description: Autoscale promote fails detected=0 even though the server is listening — Node's default host binds IPv6 (::), but the detector reads IPv4 /proc/net/tcp.
---

# Symptom
Production autoscale deploy fails at PROMOTE with "a port configuration was specified
but the required port was never opened" (expected=[8080], **detected=0 via seccomp +
/proc/net/tcp**), and ZERO app stdout in the deployment logs. Build succeeds, the image
contains the fix, the process starts and **stays alive the full ~60s startup window**
(so the event loop is alive — something IS listening), yet the gate detects no port.

# Root cause
`server.listen(port, cb)` with NO host: Node binds to the **IPv6 unspecified address
`::`** whenever IPv6 is available. That socket appears only in `/proc/net/tcp6`. The
Replit autoscale promote detector inspects the **IPv4 `/proc/net/tcp`** (the error
string names it literally). So an IPv6-only bind is invisible to the detector →
detected=0 → timeout → SIGTERM, even though the app is genuinely serving.

This is ORTHOGONAL to the eager-import trap (see deploy-bootstrap-port-bind.md) and to
probe-path matching (see deploy-listen-first.md). All of those can be fixed and the
deploy still fails on this. git history clue: `server.listen` had never specified a host.

# Fix
Bind explicitly to IPv4 wildcard: `server.listen(port, "0.0.0.0", cb)`. The canonical
Cloud Run / autoscale bind. The listener then shows in `/proc/net/tcp` as
`00000000:<port-hex>` where the detector reads it.

**Why:** the gate is IPv4-only; the default Node bind is IPv6-first. Match the gate.

# How to verify (and the dev-container caveat)
Run the prod bundle and check the IPv4 table:
`PORT=8097 NODE_ENV=production node dist/index.mjs` then
`grep ':1FA1 ' /proc/net/tcp` (8097=0x1FA1) → must show `00000000:1FA1`, and
`curl /api/healthz` → 200.

Caveat: the Replit DEV container may have IPv6 disabled (`/proc/net/tcp6` absent), so
Node binds IPv4 there by default and the bug CANNOT be reproduced in dev — it only bites
the IPv6-enabled prod autoscale container. Don't conclude "works locally" means the bind
host is irrelevant; set 0.0.0.0 explicitly regardless.
