import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { describe, expect, it } from "vitest";
import { ensurePiTelemetryTables } from "../routes/pi-telemetry.js";
import { createCampaign, ensurePentestCampaignTables, stopCampaign } from "./pentestCampaignGovernance.js";
import {
  bindPi2ActiveCampaign, ensurePi2ActiveCampaignBindings, listPi2ActiveCampaignBindings,
} from "./pi2ActiveCampaignBinding.js";

describe("Pi 2 active campaign binding against PostgreSQL", () => {
  it("atomically records only an eligible signed owner key and blocks a stopped campaign", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "");
    const campaignId = `bind-test-${suffix}`;
    const nodeId = `bind-node-${suffix}`;
    const keyId = `bind-key-${suffix}`;
    const ownerId = `clerk:bind-${suffix}`;
    const publicNodeId = `public-${nodeId}`;
    const publicKeyId = `public-${keyId}`;
    const publicKey = crypto.generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" }).toString();
    await Promise.all([ensurePiTelemetryTables(), ensurePentestCampaignTables(), ensurePi2ActiveCampaignBindings()]);
    try {
      await createCampaign({
        campaignId, campaignName: "Binding contract test", mode: "active",
        allowedHostnames: ["gpcybersecurity.com"], authorizationConfirmed: true,
        authorizationActor: "test-operator", operatorApproved: true,
        exclusions: ["no third-party targets"], stopConditions: ["operator stop"],
        approvedTechniques: ["l4scan"],
        windowStart: new Date(Date.now() - 30_000).toISOString(),
        windowEnd: new Date(Date.now() + 120_000).toISOString(),
      });
      await pool.query(
        `INSERT INTO pi_telemetry_node_keys
         (key_id,node_id,public_node_id,public_key_id,public_key_pem,owner_id,algorithm,status)
         VALUES ($1,$2,$3,$4,$5,$6,'Ed25519','active')`,
        [keyId, nodeId, publicNodeId, publicKeyId, publicKey, ownerId],
      );
      await pool.query(
        `INSERT INTO pi_telemetry_packets
         (node_id,key_id,owner_id,epoch_seq,payload,verified,accepted,crypto_status,issued_at,verified_at)
         VALUES ($1,$2,$3,1,$4::jsonb,TRUE,TRUE,'verified',NOW(),NOW())`,
        [nodeId, keyId, ownerId, JSON.stringify({ role: "pentest" })],
      );
      const input = { campaignId, ownerId, nodeId: publicNodeId, keyId: publicKeyId, boundBy: "integration-test" };
      expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: true, state: "recorded" });
      expect(await listPi2ActiveCampaignBindings(ownerId)).toMatchObject([
        { campaignId, nodeId: publicNodeId, keyId: publicKeyId, state: "bound", actionAllowed: false },
      ]);
      expect(await listPi2ActiveCampaignBindings(`${ownerId}-other`)).toEqual([]);
      await stopCampaign(campaignId, "contract test stop");
      expect(await listPi2ActiveCampaignBindings(ownerId)).toMatchObject([
        { campaignId, state: "blocked", actionAllowed: false },
      ]);
    } finally {
      await pool.query("DELETE FROM pi2_active_campaign_key_bindings WHERE campaign_id=$1", [campaignId]);
      await pool.query("DELETE FROM pi_telemetry_packets WHERE node_id=$1 AND key_id=$2", [nodeId, keyId]);
      await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=$1", [keyId]);
      await pool.query("DELETE FROM pentest_campaign_authorizations WHERE campaign_id=$1", [campaignId]);
    }
  });
});