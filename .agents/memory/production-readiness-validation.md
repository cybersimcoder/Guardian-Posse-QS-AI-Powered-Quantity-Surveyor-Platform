---
name: Production readiness validation
description: Runtime pitfalls in Pi bundle validation and scheduled mail parsing.
---

## Pi bundle freshness must wait for the application, not merely its socket

The listen-first API bootstrap intentionally returns a successful health response while the
Express application graph is still loading. The Pi-bundle readiness check must reject the
bootstrap `starting` response and wait for the application health handler before requesting
the bundle.

**Why:** A generic HTTP-200 health probe can race the app handoff and receive a transient
503 JSON response from the bootstrap handler instead of the gzip bundle.

**How to apply:** When changing boot health behavior or the bundle guard, verify the guard
recognizes both bootstrap and fully-loaded health response shapes before exercising product
routes.

## Mailparser must stay on the security-fixed LinkifyIt 5.x line

Mailparser 3.x expects the callable CommonJS export supplied by LinkifyIt 5.x. LinkifyIt 6
changes to named/class exports and causes the scheduler's dynamic parser import to fail.

**Why:** A broad security override to LinkifyIt 6 produced recurring
`require(...) is not a function` mail-poll failures without an actionable provider error.

**How to apply:** Keep the workspace override at LinkifyIt 5.0.2 (the compatible,
security-fixed release) and retain a lightweight parser import-and-parse smoke test whenever
mail dependencies are updated.