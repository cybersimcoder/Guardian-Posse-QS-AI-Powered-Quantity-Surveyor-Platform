---
name: Offline governance proof recovery
description: Durable rules for crash-safe receipt finalization and replay of local governance proofs.
---

Persist a proof receipt in a neutral recording state before its audit append. If
the process stops between audit append and receipt finalization, recover only by
finding the owner/run/receipt audit event and matching both its output hash and
predecessor hash. Fill the audit linkage from that signed fact; never rewrite an
existing linked hash to manufacture a failure receipt.

**Why:** Rewriting one receipt after a crash contradicts the authenticated audit
event and invalidates every successor's predecessor link. Marking the enclosing
run failed is honest; mutating the historical chain is not.

**How to apply:** Keep run completion separate from immutable step facts. Use
owner-scoped leased replay claims, deterministic dispatch/replay identifiers,
transactional local state changes, and existing-audit discovery before retrying
an append. Expired claims must be recoverable and every failure must release or
record the lease state.