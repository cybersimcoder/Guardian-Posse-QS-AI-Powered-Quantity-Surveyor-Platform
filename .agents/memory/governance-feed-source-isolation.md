---
name: Governance feed source isolation
description: Reliability boundary for governance dashboards that aggregate core evidence with optional subsystems.
---

Governance feeds must treat optional subsystem queries independently. A missing or unavailable optional source may produce an empty subsection, but it must not suppress core audit-ledger evidence.

**Why:** Disposable deployments and partial installations may legitimately omit ZeroClaw or training tables. An all-or-nothing aggregate made valid Quadradisic receipts disappear behind a generic 500 error.

The user identifies live telemetry and governance visibility as the most critical
part of the online platform. Treat collector admission failures and stale feeds
as operational blockers, not cosmetic empty states.

**Why:** Empty views make the operator unable to distinguish lost visibility from
tools that have stopped executing.

Retain previously authorized snapshots as explicitly historical when transport
fails, polling pauses or freshness expires. Never present them as current
governance evidence. Browser identity denial and actor changes must hide them.

**Why:** Operators need to distinguish an empty receiver registry from a failed
refresh; repeatedly blanking the display erases that distinction.

**How to apply:** Separate receiver authentication/transport errors from browser
authorization loss. Preserve per-actor query isolation and report registry
health independently from feed freshness and overall boot.

**How to apply:** Catch failures at each optional query and return an empty typed collection for that source. Keep failure of the core audit query fail-closed and visible.