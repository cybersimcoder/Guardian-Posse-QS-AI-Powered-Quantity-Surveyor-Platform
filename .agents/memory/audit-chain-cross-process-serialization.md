---
name: Audit chain cross-process serialization
description: Durable requirement for preserving a single HMAC predecessor chain across multiple API instances.
---

Every append to a shared audit stream must read its predecessor and insert its signed successor while holding a transaction-scoped PostgreSQL advisory lock derived from the stream name. An in-process promise lock alone is insufficient.

**Why:** Separate API processes can otherwise read the same head concurrently, sign two successors against it, and permanently fork the chain. Any feature that fails closed on chain verification would then deny future operations.

**How to apply:** Keep the existing per-stream local lock for ordering within one process, but also acquire the database transaction lock before reading the head. Add new audit append paths through the shared appender rather than bypassing it.