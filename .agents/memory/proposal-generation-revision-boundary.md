---
name: Proposal generation and edit revision
description: Keep immutable proposal ordering separate from optimistic editing and review concurrency.
---

An immutable generated proposal and its mutable edit revision need separate counters.

**Why:** Using one counter for both generation uniqueness and approval/edit updates can make old proposals collide with newer ones. Sorting by edit revision can also hide the newest generated proposal behind an older, frequently edited one.

**How to apply:** Allocate generation ordering atomically, use per-proposal revisions for compare-and-swap edits, and select the newest proposal by generation. Bind unsaved drafts to the revision at which editing began; a refetch must not silently grant those drafts the newest revision.