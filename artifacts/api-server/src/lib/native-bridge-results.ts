import { readOwnedNativeResults } from "../../../../scripts/offline/gp-rtos-bridge-projection.mjs";
import { localActorTransaction, type LocalGovernorDatabase } from "./local-governor.js";

export async function nativeBridgeResults(
  database: LocalGovernorDatabase, ownerId: string,
  read = readOwnedNativeResults,
) {
  return localActorTransaction(database, ownerId, async client => {
    // Current local-domain ownership only. No Clerk/email/ID namespace joins.
    const owned = await client.query(
      "SELECT id FROM guardian_local_projects WHERE owner_user_id=$1 ORDER BY id LIMIT 1001 FOR SHARE",
      [ownerId],
    );
    if (owned.rows.length > 1000) throw new Error("native_project_scope_limit");
    return read(ownerId, owned.rows.map(row => Number(row.id)));
  });
}
