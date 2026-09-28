---
name: Pi1 standalone evidence handoff
description: Format, trust, and provenance boundaries for the standalone Sovereign Pi 1 installation and fleet view.
---

The standalone Pi1 archive is an extracted tree with a per-file manifest, not the legacy installer archive with its companion digest and release manifest. Treat these as explicit modes; never silently use one mode to satisfy the other's receipt or signature gates.

**Why:** A standalone launcher previously reached an installer that unconditionally expected absent legacy sidecars. Its local manifest proves only self-consistency, not external publisher authenticity or the SHA-256 of the original archive.

**How to apply:** Recheck copied executable/runtime/static bytes before executing them, record missing archive provenance honestly, and keep Pi2's separate role path isolated. Rebuild web outputs and invalidate bundle caches when frontend inputs change; a working API dist alone does not prove the dashboard was bundled.

A device-signed `sovereign` role remains device-reported. It cannot identify a physical Pi1 without an operator-bound enrollment record matching the active key.

**Why:** Signature verification proves who holds the enrolled key and which payload the key signed, not who an operator assigned to Pi1 or whether a decision was made.

**How to apply:** Label the fleet view as sovereign-role telemetry until operator binding exists, and show unavailable policy, decision, human approval, and outcome stages rather than inferring them from an accepted receipt.