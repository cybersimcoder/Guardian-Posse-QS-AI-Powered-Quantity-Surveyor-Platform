import { describe, expect, it, vi } from "vitest";
import { ensurePlatformMfaSchema, PLATFORM_MFA_SCHEMA_SQL } from "./platformMfaSchema.js";

describe("ensurePlatformMfaSchema", () => {
  it("skips DDL and advisory locks when all 7 MFA columns already exist and memoizes per pool", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ users_table: true, mfa_columns_ready: true }] });
    const connect = vi.fn();
    const fakePool = { query, connect };

    await ensurePlatformMfaSchema(fakePool);
    await ensurePlatformMfaSchema(fakePool);

    expect(query).toHaveBeenCalledTimes(1);
    expect(connect).not.toHaveBeenCalled();
  });

  it("acquires advisory lock and adds missing MFA columns on legacy Hub databases", async () => {
    const clientQueries: string[] = [];
    const client = {
      query: vi.fn(async (sqlText: string) => {
        clientQueries.push(sqlText);
        if (sqlText.includes("mfa_columns_ready")) {
          return { rows: [{ users_table: true, mfa_columns_ready: false }] };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const fakePool = {
      query: vi.fn().mockResolvedValue({ rows: [{ users_table: true, mfa_columns_ready: false }] }),
      connect: vi.fn().mockResolvedValue(client),
    };

    await ensurePlatformMfaSchema(fakePool);

    expect(fakePool.connect).toHaveBeenCalledTimes(1);
    expect(clientQueries.some(q => q.includes("pg_advisory_xact_lock(170239, 1)"))).toBe(true);
    expect(clientQueries).toContain(PLATFORM_MFA_SCHEMA_SQL);
    expect(clientQueries).toContain("COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("safely no-ops when given a mocked pool without query/connect", async () => {
    await expect(ensurePlatformMfaSchema({})).resolves.toBeUndefined();
  });
});
