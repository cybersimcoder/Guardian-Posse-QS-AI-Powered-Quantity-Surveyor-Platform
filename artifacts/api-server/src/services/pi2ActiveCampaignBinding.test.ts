import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  campaign: vi.fn(),
  keyRows: [] as Array<Record<string, unknown>>,
  bindingRows: [] as Array<Record<string, unknown>>,
  campaignValue: null as Record<string, unknown> | null,
  revoked: false,
  issuedAt: "",
}));
vi.mock("@workspace/db", () => ({ pool: { query: mocks.query } }));
vi.mock("./pentestCampaignGovernance.js", () => ({
  ensurePentestCampaignTables: vi.fn(),
  getCampaign: mocks.campaign,
}));

import { bindPi2ActiveCampaign, listPi2ActiveCampaignBindings } from "./pi2ActiveCampaignBinding.js";

const input = { campaignId: "active-one", ownerId: "clerk:owner-a", nodeId: "pi2-a", keyId: "public-key-a", boundBy: "admin" };
const policyHash = "a".repeat(64);
const pem = "test-public-key";

beforeEach(() => {
  mocks.revoked = false;
  mocks.issuedAt = new Date().toISOString();
  mocks.keyRows = [{ key_id: "internal-key-a", node_id: "internal-node-a", public_key_pem: pem, role: "pentest", issued_at: mocks.issuedAt }];
  mocks.bindingRows = [];
  mocks.campaignValue = {
    campaign_id: input.campaignId, mode: "active", status: "approved",
    operator_approved: true, authorization_confirmed: true, authorization_actor: "operator",
    authorization_hash: policyHash, allowed_hostnames: ["gpcybersecurity.com"],
    exclusions: ["out of scope"], stop_conditions: ["on incident"], approved_techniques: ["l4scan"],
    window_start: new Date(Date.now() - 1000).toISOString(),
    window_end: new Date(Date.now() + 60_000).toISOString(),
  };
  mocks.campaign.mockImplementation(async () => mocks.campaignValue);
  mocks.query.mockReset().mockImplementation(async (sql: string, args: unknown[] = []) => {
    if (sql.includes("CREATE TABLE IF NOT EXISTS")) return { rows: [] };
    if (sql.includes("FROM pi_telemetry_node_keys k") && !sql.includes("FROM pi2_active_campaign_key_bindings")) {
      return { rows: args[0] === input.ownerId ? mocks.keyRows : [] };
    }
    if (sql.includes("INSERT INTO pi2_active_campaign_key_bindings")) {
      const row = {
        campaign_id: args[0], owner_id: args[1], node_id: args[2], key_id: args[3],
        public_node_id: args[8], public_key_id: args[9],
        public_key_sha256: args[4], authorization_hash: args[5], bound_by: args[6],
      };
      if (mocks.bindingRows.some(b => b.campaign_id === args[0] || b.key_id === args[3])) return { rows: [] };
      mocks.bindingRows.push(row);
      return { rows: [row] };
    }
    if (sql.includes("FROM pi2_active_campaign_key_bindings WHERE")) return { rows: mocks.bindingRows };
    if (sql.includes("FROM pi2_active_campaign_key_bindings b")) {
      return { rows: mocks.bindingRows.filter(b => b.owner_id === args[0]).map(b => ({
        ...b, current_pem: pem, key_status: mocks.revoked ? "revoked" : "active",
        key_algorithm: "Ed25519", current_public_node_id: input.nodeId,
        current_public_key_id: input.keyId, current_owner: input.ownerId,
        latest_role: "pentest", last_issued_at: mocks.issuedAt,
      })) };
    }
    throw new Error(`Unexpected SQL: ${sql}`);
  });
});

describe("exact active Pi 2 campaign key binding", () => {
  it("binds a fresh owner key to a live approved policy, but never grants dispatch", async () => {
    expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: true, state: "recorded", campaignId: input.campaignId });
    const bindings = await listPi2ActiveCampaignBindings(input.ownerId);
    expect(bindings).toMatchObject([{ campaignId: input.campaignId, state: "bound", actionAllowed: false }]);
    expect(await listPi2ActiveCampaignBindings("clerk:owner-b")).toEqual([]);
    expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: true });
    expect(await bindPi2ActiveCampaign({ ...input, campaignId: "active-other" })).toMatchObject({ ok: false });
  });

  it("refuses missing/stale/non-Pi2 identities and incomplete campaign policies", async () => {
    mocks.keyRows = [];
    expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: false, reason: "fresh_owner_bound_pi2_key_required" });
    mocks.keyRows = [{ ...mocks.keyRows[0], key_id: "internal-key-a", node_id: "internal-node-a", public_key_pem: pem, role: "sovereign", issued_at: mocks.issuedAt }];
    expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: false, reason: "fresh_owner_bound_pi2_key_required" });
    mocks.keyRows[0].role = "pentest";
    mocks.keyRows[0].issued_at = new Date(Date.now() - 300_000).toISOString();
    expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: false, reason: "fresh_owner_bound_pi2_key_required" });
    mocks.campaignValue!.status = "stopped";
    expect(await bindPi2ActiveCampaign(input)).toMatchObject({ ok: false, reason: "active_campaign_policy_not_current" });
  });

  it("blocks a stopped campaign or revoked key, and labels a stale receipt separately", async () => {
    await bindPi2ActiveCampaign(input);
    mocks.issuedAt = new Date(Date.now() - 300_000).toISOString();
    expect(await listPi2ActiveCampaignBindings(input.ownerId)).toMatchObject([{ state: "stale", actionAllowed: false }]);
    mocks.revoked = true;
    expect(await listPi2ActiveCampaignBindings(input.ownerId)).toMatchObject([{ state: "blocked", actionAllowed: false }]);
    mocks.revoked = false;
    mocks.campaignValue!.status = "stopped";
    expect(await listPi2ActiveCampaignBindings(input.ownerId)).toMatchObject([{ state: "blocked", actionAllowed: false }]);
  });
});