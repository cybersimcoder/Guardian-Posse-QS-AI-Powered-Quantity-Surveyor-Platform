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