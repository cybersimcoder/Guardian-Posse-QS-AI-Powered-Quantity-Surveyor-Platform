---
name: Publish schema constraint introspection
description: Replit publish-time schema diff can misrender an inline PostgreSQL boolean check.
---

An inline `CHECK (singleton)` on a boolean primary-key monitor table was introspected as `CHECK (singleton)` and emitted by publish-time diff as invalid `CHECK (CHECK (singleton))`. The check was unnecessary because only the literal true row is inserted and read; removing it from source and the development table yielded a valid generated CREATE TABLE without structural data loss.

**Why:** Editing runtime DDL alone does not alter a development table that already exists; publishing compares the live development schema, not just source text.

**How to apply:** Inspect the development constraint and read-only production schema, correct the development table as appropriate, then check the generated schema diff for syntax and destructive changes before asking the user to publish. Never apply the generated DDL directly to production.