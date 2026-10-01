---
name: Recruiter source authority serialization
description: Protect current-source approval and materialized evidence from insertion races and delayed reads.
---

Source mutations and source-authority decisions must share a serialization protocol acquired before reconstructing the input snapshot. A read that persists evidence hashes is an authority write too.

**Why:** Locks on existing rows do not protect newly inserted resumes, discoveries, or initially absent pipeline records. A delayed board read can also overwrite a newer materialized hash or approval if its persistence occurs outside the same protocol.

**How to apply:** Reconstruct current source, check human intent, allocate or invalidate the proposal, and persist its result within one protected transaction. Cover every source writer, including insertion and ownership transfer. When source writers acquire their mutex in row triggers, avoid reader row locks that invert the mutex/row-lock order; ordinary MVCC reads under the shared authority protocol avoid that inversion.