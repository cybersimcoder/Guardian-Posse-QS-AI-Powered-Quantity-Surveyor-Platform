// ─── createIndexes strict-mode integration test (real Postgres) ──────────────
//
// createIndexes.test.ts proves the strict-mode contract with a MOCKED pool: a
// chosen client.query() call is forced to reject, and the test asserts strict
// mode re-throws while the default mode swallows. That mock is fast and
// deterministic, but it can never catch a genuinely malformed DDL — a real
// CREATE TABLE that ONLY Postgres would reject. If the mock's idea of "a
// failure" drifted from what Postgres actually rejects, the bootstrap could
// pass CI while shipping a schema Postgres refuses.
//
// This suite closes that gap end-to-end: it runs the ACTUAL
// createIndexes({ strict: true }) against the disposable Postgres booted by
// scripts/test-with-ephemeral-db.sh and asserts:
//   1. it resolves when the schema is valid (the real bootstrap path), and
//   2. it rejects when a deliberately broken DDL — one Postgres itself parses
//      and refuses — is layered in via the extraDdl option.
//
// Gated on DATABASE_URL like the other *.integration.test.ts files, so it
// skips in the plain `vitest run` suite and only runs inside the ephemeral-DB
// harness (test:ci).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createIndexes } from "./createIndexes";

const HAS_DB = Boolean(process.env.DATABASE_URL);

// A CREATE TABLE that is syntactically valid SQL text but that Postgres itself
// rejects: NONSUCH_TYPE is not a real column type. A mocked pool would happily
// "succeed" on this — only a live Postgres parser catches it.
const BROKEN_DDL = `CREATE TABLE createindexes_strict_probe (
  id  SERIAL PRIMARY KEY,
  bad NONSUCH_TYPE NOT NULL
)`;

describe.skipIf(!HAS_DB)("createIndexes strict mode (real Postgres)", () => {
  beforeEach(() => {
    // The function intentionally console.log/warns per statement; keep the
    // suite output readable.
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves when the schema is valid (idempotent re-run of the bootstrap)", async () => {
    // The ephemeral-DB harness already drizzle-pushed the schema and ran
    // bootstrap-test-db (createIndexes strict). Re-running is fully idempotent,
    // so a valid schema must resolve with no aggregated failure.
    await expect(createIndexes({ strict: true })).resolves.toBeUndefined();
  });

  it("rejects when a genuinely Postgres-rejected DDL is present", async () => {
    await expect(
      createIndexes({
        strict: true,
        extraDdl: [{ name: "strict_probe_broken", ddl: BROKEN_DDL }],
      }),
    ).rejects.toThrow(/DDL statement\(s\) failed/);
  });

  it("default (non-strict) mode swallows the SAME broken DDL", async () => {
    await expect(
      createIndexes({
        extraDdl: [{ name: "strict_probe_broken", ddl: BROKEN_DDL }],
      }),
    ).resolves.toBeUndefined();
  });
});
