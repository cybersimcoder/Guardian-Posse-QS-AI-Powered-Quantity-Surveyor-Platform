import { pool } from "@workspace/db";
import { relayState, isRelayTransportConnected } from "../lib/guardianPosseRelay.js";
import { pcm4CodebookRegistry } from "./pcm4CodebookRegistry.js";
import { pcm4CodebookAcceptanceRegistry } from "./pcm4CodebookAcceptance.js";
import { withPcm4Authority } from "./pcm4CodebookAuthority.js";

export async function catalogRuntimeReadiness(ownerEmail: string, ownerSource: "clerk" | "platform", platformSubject?: string) {
  const sourceGaps: string[] = [];
  const snapshot = {
    schema: "gp.catalog-runtime-readiness.v1" as const,
    ownerEmail, ownerSource, observedAt: "", expiresAt: "",
    authorityAvailable: false,
    codebookMode: "unavailable",
    acceptanceState: "unavailable" as "eligible" | "missing" | "revoked" | "unavailable",
    installedRuntimeState: "unavailable" as "historical_receipt" | "stale" | "not_reported" | "unavailable",
    installedObservedAt: null as string | null,
    transportConnected: false,
    lastSuccessfulCheckin: relayState.lastCheckin?.toISOString() ?? null,
    receiptBoundAcknowledgements: null as number | null,
    verigateEvidenceState: "unavailable" as "historical_acknowledgements" | "missing" | "unavailable",
    sourceGaps, productionAccepted: false as const,
  };
  await Promise.all([
    (async () => {
      try {
        await withPcm4Authority("catalog-status-revalidation", async () => {
          const status = await pcm4CodebookRegistry.status();
          const artifact = status.activeCodebook?.artifactDigest ?? status.codebooks.at(-1)?.artifactDigest;
          const acceptance = await pcm4CodebookAcceptanceRegistry.status(artifact);
          snapshot.authorityAvailable = true;
          snapshot.codebookMode = status.readiness.codebookMode;
          snapshot.acceptanceState = status.readiness.codebookMode === "revoked" ? "revoked"
            : artifact && acceptance.promotionEligible ? "eligible"
            : acceptance.records.some(r => r.revokedAt) ? "revoked" : "missing";
        });
      } catch {
        snapshot.authorityAvailable = false;
        snapshot.codebookMode = "unavailable";
        snapshot.acceptanceState = "unavailable";
        sourceGaps.push("Shared Codebook authority unavailable; no lifecycle claim is established.");
      }
    })(),
    (async () => {
      try {
        // Native local subjects cannot join a cloud owner's history by email.
        const owner = ownerSource === "platform" ? `platform:${platformSubject}` : ownerEmail;
        const result = await pool.query({
          text: `SELECT updated_at, state, receipt_json FROM sovereign_package_runs
            WHERE owner_scope=$1 AND mode <> 'simulation'
              AND included_component_ids ?| ARRAY['nucleus-codebooks','verigate']
            ORDER BY updated_at DESC, run_id DESC LIMIT 1`,
          values: [owner], query_timeout: 5000,
        });
        const row = result.rows[0];
        if (!row?.receipt_json) { snapshot.installedRuntimeState = "not_reported"; return; }
        const observed = new Date(row.updated_at).getTime();
        if (!Number.isFinite(observed) || observed > Date.now() ||
            row.receipt_json.schema !== "gp.sovereign-package-execution.receipt.v1") {
          throw new Error("Invalid installation observation");
        }
        snapshot.installedObservedAt = new Date(observed).toISOString();
        snapshot.installedRuntimeState = Date.now() - Date.parse(snapshot.installedObservedAt) > 300_000
          ? "stale" : "historical_receipt";
        sourceGaps.push(`Recorded installation outcome: ${row.state}. This past run does not prove current target operation or Codebook workload acceptance.`);
      } catch { sourceGaps.push("Owner-scoped installation evidence unavailable."); }
    })(),
    (async () => {
      try {
        const result = await pool.query({
          text: `SELECT COUNT(*)::integer AS count FROM verigate_receipts
            WHERE relay_status='relayed' AND jsonb_typeof(gp_ack)='object'
            AND gp_ack->>'status' IN ('accepted','already_accepted')
            AND length(trim(COALESCE(gp_ack->>'ack_id',''))) BETWEEN 1 AND 256
            AND gp_ack->>'receipt_id'=receipt_id AND gp_ack->>'digest'=digest`,
          query_timeout: 5000,
        });
        snapshot.receiptBoundAcknowledgements = result.rows[0]?.count ?? 0;
        snapshot.verigateEvidenceState = snapshot.receiptBoundAcknowledgements
          ? "historical_acknowledgements" : "missing";
      } catch { sourceGaps.push("Installation-level VeriGate acknowledgement counts unavailable."); }
    })(),
  ]);
  const now = Date.now();
  snapshot.transportConnected = isRelayTransportConnected() && Boolean(relayState.lastCheckin) &&
    now - relayState.lastCheckin!.getTime() >= 0 && now - relayState.lastCheckin!.getTime() <= 90_000;
  snapshot.observedAt = new Date(now).toISOString();
  snapshot.expiresAt = new Date(now + 60_000).toISOString();
  sourceGaps.push("NC2 baseline, Codebook acceptance, standalone synthetic kit, relay transport and receiver custody are separate scopes.");
  return snapshot;
}
