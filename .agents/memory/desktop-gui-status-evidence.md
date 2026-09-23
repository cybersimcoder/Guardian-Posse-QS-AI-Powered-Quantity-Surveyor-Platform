---
name: Desktop GUI status evidence
description: Defines the evidence boundary between authenticated agent reporting and claims that a local desktop GUI is running.
---

A desktop application status contract must distinguish enrollment, authenticated agent reporting, receipt freshness, and GUI process state. A current integrity-verified agent receipt may support a live/verified reporting state, but GUI-running remains unasserted unless a separate legitimate local session/process probe exists.

An unauthenticated session-registration response, even when refreshed regularly by a native agent, proves only Hub endpoint reachability from that process. It must not be shown as device enrollment or attributed to a particular physical Mac.

**Why:** Last-seen timestamps, installed files, bootstrap completion, and authenticated telemetry are evidence of different facts. Collapsing them into a single READY state would turn historical or preparation evidence into an unsupported runtime claim.

**How to apply:** Expose explicit live/verified, stale, offline, unavailable, not-enrolled, and not-ready states. Scope reads through the customer workspace authorization boundary, derive assignments from server-owned records, and state what each timestamp proves. Require authenticated enrollment before promoting reachable to verified identity.