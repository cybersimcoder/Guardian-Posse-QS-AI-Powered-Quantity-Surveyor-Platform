---
name: Bounded log forwarding
description: Rules for safe Edge and Pi log collection when sources rotate or remote delivery fails.
---

Bounded forwarding must preserve unsent source positions when its retry queue is full; persist cursor identity as well as offset so replacement logs are not mistaken for the old file.

**Why:** A line-only cursor silently skips records if a rotated file grows beyond the previous offset before the next poll. Advancing a cursor when the delivery queue cannot accept the event loses evidence.

**How to apply:** Batch and cap source reads and retries, track file identity, advance only after accepted delivery or durable bounded staging, and test rotation plus backlog overflow. Large batches should be streamed from files rather than passed as process arguments on macOS.