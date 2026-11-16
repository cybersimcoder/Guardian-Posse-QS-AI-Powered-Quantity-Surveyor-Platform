---
name: Production runtime boundaries
description: Topic pointers for deployment bootstrap, dependencies, native runtime, schema and shared-API failures.
---

Consult the applicable runtime topic before diagnosing production readiness.

**Why:** Image build, open listener, database availability and complete application
startup are separate evidence stages; treating them as equivalent misdiagnoses failures.

**How to apply:** Follow the relevant topic below; retain its specific constraints.

- [Bootstrap and binding](deploy-bootstrap-port-bind.md) — listen-first loading and IPv4 binding.
- [Production dependency pruning](deploy-postbuild-prune-breaks-prod-deps.md) — runtime symlink integrity and stale source checkpoints.
- [Import-time native loads](deploy-import-time-native-load.md) — distinguish thrown imports from port failures; preserve allowed origins.
- [Runtime Node path](deploy-runtime-node-path.md) — autoscale PATH may differ from build PATH.
- [Pre-launch failure](autoscale-prelaunch-failure.md) — service creation can fail before the application starts.
- [Shared API cold-start isolation](shared-api-database-cold-start-isolation.md) — optional route bootstrap failure must not terminate unrelated products.
- [Publish schema introspection](publish-schema-constraint-introspection.md) — inspect generated migration SQL rather than assuming schema parity.
- [Publishing footprint evidence](publishing-footprint-evidence.md) — prove final-image exclusions; preserve workspace release authority separately.
