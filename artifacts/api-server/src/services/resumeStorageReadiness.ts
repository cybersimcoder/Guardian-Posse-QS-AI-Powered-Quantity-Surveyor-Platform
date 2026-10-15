import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

/** Read-only, uncached guard: never install/drop triggers or silently lose history. */
export async function resumeStorageReady(connection: Pick<typeof db, "execute"> = db): Promise<boolean> {
  const result = await connection.execute(sql`
    SELECT (
      NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid=to_regclass('public.recruiting_contacts')
          AND tgname='gp_candidate_capture' AND tgenabled <> 'D'
      ) OR (
        to_regclass('public.crm_candidate_bridges') IS NOT NULL
        AND to_regclass('public.crm_candidate_events') IS NOT NULL
      )
    ) AS ready`);
  return result.rows[0]?.ready === true;
}
