import { createHash, randomUUID } from "node:crypto";
import type { pool } from "@workspace/db";
import { canonicalJson } from "../lib/sovereignPackage.js";

/** A checksum-bound local workflow record, not a signature or compliance receipt. */
export async function appendLearningLedger(
  client: Pick<Awaited<ReturnType<typeof pool.connect>>, "query">,
  ownerScope: string,
  action: "candidate_review" | "posture_pack_staged" | "posture_pack_compression_trial",
  facts: Record<string, unknown>,
) {
  const record = {
    schema: "gp.hub.learning-event.v1", eventId: randomUUID(), ownerScope,
    action, observedAt: new Date().toISOString(), facts,
    receiptKind: "checksum-bound-workflow-record",
  };
  const hash = createHash("sha256").update(canonicalJson(record)).digest("hex");
  const metadata = { receiptId: `gl-event:${hash}`, bodyDigest: hash, workflowRecord: record };
  await client.query(
    `INSERT INTO qs_audit_logs(event_type,user_email,method,path,status_code,metadata,created_at)
     VALUES($1,$2,'POST','/governed-learning',200,$3::jsonb,$4::timestamptz AT TIME ZONE 'UTC')`,
    [`governed_learning_${action}`, ownerScope, JSON.stringify(metadata), record.observedAt],
  );
}
