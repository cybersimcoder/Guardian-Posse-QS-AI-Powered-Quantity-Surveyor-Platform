---
name: Trigger dependency publication
description: Publish-time schema drift can leave installed triggers pointing at absent history tables.
---

Before publishing managed-database features, verify that every table referenced
by installed database triggers exists in the development schema used for the
publication diff. Declarative schema exports and passing disposable-database
tests alone do not establish that the actual development database contains them.

**Why:** Production candidate inserts failed after parsing because a retained
history-capture trigger referenced tables absent from both managed databases.
Tests that pushed the full schema into disposable PostgreSQL could not expose
that live development-schema gap.

**How to apply:** Inspect trigger dependencies with read-only production metadata;
apply missing declared structures through the development-side schema flow, then
use Publish for managed production changes. Never bypass history capture, silently
discard events or add production self-healing DDL. Stop affected intake before
expensive parsing when required history storage is unavailable.
