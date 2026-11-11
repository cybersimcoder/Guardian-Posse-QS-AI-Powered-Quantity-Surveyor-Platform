import { describe, expect, it, vi } from "vitest";
import { resumeStorageReady } from "./resumeStorageReadiness.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { CANDIDATE_CAPTURE_DDL } from "./recruitingCrmCapture.js";

describe("resume storage dependency guard", () => {
  it("accepts only an explicit true database observation", async () => {
    for (const ready of [true, false, null, undefined, "true"]) {
      const execute = vi.fn().mockResolvedValue({ rows: [{ ready }] });
      expect(await resumeStorageReady({ execute } as any)).toBe(ready === true);
      expect(execute).toHaveBeenCalledTimes(1);
    }
  });
  it("does not cache a previously healthy observation", async () => {
    const execute = vi.fn().mockResolvedValueOnce({ rows: [{ ready: true }] })
      .mockResolvedValueOnce({ rows: [{ ready: false }] });
    expect(await resumeStorageReady({ execute } as any)).toBe(true);
    expect(await resumeStorageReady({ execute } as any)).toBe(false);
  });
  it("does not convert database failures or missing rows into readiness", async () => {
    await expect(resumeStorageReady({ execute: vi.fn().mockRejectedValue(new Error("unavailable")) } as any)).rejects.toThrow();
    expect(await resumeStorageReady({ execute: vi.fn().mockResolvedValue({ rows: [] }) } as any)).toBe(false);
  });
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("real trigger dependency regression", () => {
  it("reproduces missing-history-table insert failure and verifies recovery without disabling capture", async () => {
    const rollback = new Error("ROLLBACK_SYNTHETIC_TRIGGER_TEST");
    try {
      await db.transaction(async tx => {
        // Disposable PostgreSQL only. All table/function/trigger changes roll back.
        await tx.execute(sql.raw(CANDIDATE_CAPTURE_DDL));
        await tx.execute(sql.raw("DROP TRIGGER IF EXISTS gp_candidate_capture ON recruiting_contacts"));
        await tx.execute(sql.raw(`CREATE TRIGGER gp_candidate_capture AFTER INSERT OR UPDATE OR DELETE
          ON recruiting_contacts FOR EACH ROW EXECUTE FUNCTION gp_candidate_source_trigger()`));
        expect(await resumeStorageReady(tx)).toBe(true);
        await tx.execute(sql.raw("ALTER TABLE crm_candidate_bridges RENAME TO fixture_hidden_bridges"));
        await tx.execute(sql.raw("ALTER TABLE crm_candidate_events RENAME TO fixture_hidden_events"));
        expect(await resumeStorageReady(tx)).toBe(false);
        await tx.execute(sql.raw("SAVEPOINT missing_dependencies"));
        let code: string | undefined;
        try {
          await tx.execute(sql`INSERT INTO recruiting_contacts(full_name,source,owner_email)
            VALUES ('Synthetic dependency regression','resume_upload','guest:isolated-trigger-fixture')`);
        } catch (e: any) { code = e.cause?.code ?? e.code; }
        expect(code).toBe("42P01");
        await tx.execute(sql.raw("ROLLBACK TO SAVEPOINT missing_dependencies"));
        await tx.execute(sql.raw("ALTER TABLE fixture_hidden_bridges RENAME TO crm_candidate_bridges"));
        await tx.execute(sql.raw("ALTER TABLE fixture_hidden_events RENAME TO crm_candidate_events"));
        expect(await resumeStorageReady(tx)).toBe(true);
        await tx.execute(sql`INSERT INTO recruiting_contacts(full_name,source,owner_email)
          VALUES ('Synthetic dependency regression','resume_upload','guest:isolated-trigger-fixture')`);
        throw rollback;
      });
    } catch (e) { if (e !== rollback) throw e; }
  });
});
