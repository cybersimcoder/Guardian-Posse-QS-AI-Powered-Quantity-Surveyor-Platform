---
name: Checkpoint lock diagnosis
description: Distinguish abandoned Git reference locks from index corruption when automatic checkpoints fail.
---

Treat the platform's INDEX_LOCKED label as a symptom, not proof that the Git index is corrupt. Inspect branch-reference locks as well as index locks before proposing recovery.

**Why:** Checkpoint creation failed while Git status could read the index normally. An empty branch-reference lock, unchanged since the last successful checkpoint and without an observable Git owner, was the concrete obstruction; connectivity checking also reported that lock as invalid reference content.

**How to apply:** Check lock age, active processes/open handles, index readability, object connectivity, and free disk space. Preserve project files, history, and the index. Obtain explicit approval before quarantining a confirmed abandoned lock when earlier assurances prohibited lock removal. Do not claim checkpoint recovery until a new checkpoint actually succeeds.

Approved quarantine of an abandoned reference lock can be performed without rebuilding the index. Verify reference-lock acquisition with a transaction that is prepared and then aborted; use a temporary index and a separate backup reference for interim source custody.

**Why:** This recovery path passed Git integrity, commit creation, and reference-lock checks while leaving the original index and main branch unchanged. Earlier assertions that all agent-side Git metadata operations were blocked were too broad.

**How to apply:** Distinguish a verified Git source backup from a platform-created Replit checkpoint and from a database backup. Do not describe the first as proof that either of the latter exists.

A shell-tool Git safety refusal is not itself a diagnosis of an abandoned lock or repository corruption.

**Why:** Read-only diff/status inspections were refused by the tool's metadata-write guard even with optional Git locks disabled. The refusal text named an index lock but did not establish its existence or ownership.

**How to apply:** Separate tool authorization from Git integrity evidence. Never delete or quarantine a lock solely because a tool guard mentions it; preserve the inspection-versus-mutation distinction when choosing an explicitly allowed read-only check.