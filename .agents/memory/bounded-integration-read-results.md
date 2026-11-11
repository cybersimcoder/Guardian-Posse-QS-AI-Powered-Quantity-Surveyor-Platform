---
name: Bounded integration read results
description: Preserve completeness while keeping external-read results within the durable execution boundary
---

Keep integration results compact before returning them across an impure execution
boundary. A successful network read can still fail when its serialized result
exceeds the per-entry ledger limit; that is not an authentication failure.

**Why:** A complete recursive repository tree plus source blobs exceeded the
roughly 1 MiB result-entry limit after the GET requests succeeded. Returning only
the relevant tree scope and pinned blobs avoided unnecessary credential recovery.

**How to apply:** Check the provider's completeness/truncation indicator before
filtering. Retain the filter scope with the exported inventory; a scoped tree
proves absence only within that scope. For larger required data, persist it inside
the impure operation and return a small file/result descriptor instead.

Do not rely on a previously declared impure helper remaining callable across
execution blocks. Persist progress as plain data and use a fresh impure call.

**Why:** Reinvoking a helper declared in an earlier block twice failed with
`executeJs is not defined`, while a fresh console call and freshly defined
impure operations worked. Previously completed remote writes remained valid.

**How to apply:** Re-read saved progress and verify remote side effects rather
than restarting a transfer. Keep each resumed impure operation self-contained;
do not mistake this helper-lifetime failure for a provider authorization error.

Use one bounded source-transfer batch per execution block, and persist confirmed
blob hashes before starting another. The cumulative operation budget applies in
addition to the individual result/argument limits.

**Why:** Multiple individually bounded batches exhausted the aggregate budget
after some remote blob writes and progress files had already succeeded. Bindings
from the failed block were unavailable even though its persisted side effects
remained.

**How to apply:** Re-read progress after an interrupted block; verify existing
objects rather than retransferring everything. Keep branch creation last, after
all hashes and the complete proposed tree readback match the planned inventory.