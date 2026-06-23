---
name: Talent Scout vertical-section grouping (Scouts + Inbox)
description: Scouts list and Inbox both group by vertical→scout via a shared helper; Inbox must JOIN scouts for vertical and bucket unresolved rows as Uncategorized (not Nuclear).
---

# Talent Scout category grouping

Both the Scouts list and the email Inbox present cards as **vertical sections** with **per-scout sub-groups**, sharing one category grammar so a recruiter reads both surfaces with one mental model.

**Single source of truth:** `src/lib/verticals.ts` exports `verticalLabel`, `compareVerticalGroups`, and `UNCATEGORIZED_VERTICAL`. Use these on any new surface that groups by vertical — do not re-inline a label/sort function (they drift).

**Why the Inbox needs a scouts join:** `ScoutMessage` (api.ts) carries `sequenceId` + `scoutName` but **NOT** the vertical. The Inbox runs its own `listScouts` query (cache key `["scouts"]`, shared/warm with the Scouts page) and builds a `scoutId → {vertical, name}` lookup to learn each message's discipline. The Scouts page has no such problem — it groups real scout rows that always carry `vertical`.

**Honesty rule (STRICT-HONESTY):** when a message's scout row can't be resolved (scouts query still loading/failed, or scout archived mid-session), bucket it as `UNCATEGORIZED_VERTICAL` → label "Uncategorized", **never** default to a real discipline like "nuclear". `compareVerticalGroups` sinks the Uncategorized bucket to the bottom regardless of count so a stale-metadata bucket never jumps the queue.

**How to apply:** adding grouping to a third surface → import from `verticals.ts`, join scouts if your row lacks `vertical`, and keep the Uncategorized fallback. The Scouts deep-link `/app/inbox?scoutId=N` still filters before grouping, so scoped views collapse to one section naturally.
