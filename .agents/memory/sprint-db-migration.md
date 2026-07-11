---
name: Sprint DB migration pattern
description: How to create new DB tables for each sprint without hitting drizzle-kit's interactive rename-detection prompts.
---

## The Rule
Never use `pnpm --filter @workspace/db run push` or `push-force` to create sprint tables — drizzle-kit always pauses for interactive rename detection regardless of the `--force` flag.

**Why:** The production DB contains tables from other apps (mps_users, mps_employees, etc.) that don't appear in the current schema. Drizzle-kit sees these "unknown" tables and asks whether new tables are renames of them — this prompt is not pipeable.

## How to Apply
Write a temporary migration script with `CREATE TABLE IF NOT EXISTS` statements for the new tables, run it via the api-server tsx binary, then delete the temp file:

```bash
# Write to lib/db/src/migrate-sprintN.ts (temp file)
artifacts/api-server/node_modules/.bin/tsx /home/runner/workspace/lib/db/src/migrate-sprintN.ts
rm lib/db/src/migrate-sprintN.ts
```

The script imports `Pool` from `pg`, uses `process.env.DATABASE_URL`, and logs `✓ table_name` per created table.

Each Sprint's tables use `pg_advisory_xact_lock` with a unique BigInt constant (4-byte ASCII encoding of the receipt acronym, e.g. `PQCB=0x50514342n`).
