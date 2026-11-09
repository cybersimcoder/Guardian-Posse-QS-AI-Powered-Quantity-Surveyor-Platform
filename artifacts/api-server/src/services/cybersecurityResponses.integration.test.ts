import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { CybersecurityResponses, attachPublicResponses } from "./cybersecurityResponses.js";
import { PublicTelemetryStore } from "./landingTelemetryStore.js";
import { landingTelemetrySnapshot } from "./landingTelemetry.js";
import { GetLandingTelemetryResponse } from "@workspace/api-zod";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("response custody on disposable PostgreSQL", () => {
  const owner = "response-owner@example.test", reviewer = "response-reviewer@example.test";
  const store = new PublicTelemetryStore(pool, "platform");
  const service = new CybersecurityResponses(pool, "platform");
  beforeAll(async () => {
    const { rows } = await pool.query("SHOW data_directory");
    if (!String(rows[0].data_directory).includes("pg_ephemeral_")) throw new Error("Refusing non-fixture database");
    await store.initialize();
  });
  async function fixture() {
    const event = { id: randomUUID(), kind: "cybersecurity" as const, occurredAt: new Date().toISOString(),
      label: "Boundary rejected a request", policy: "Boundary policy", decision: "HTTP 403",
      receipt: "Observation only", assurance: "Not closure" };
    await store.write(event);
    const r = await service.create(owner, { observationId: event.id, reviewerEmail: reviewer,
      action: "access_revoked", publishApprovedMetadata: true });
    return { event, r };
  }
  it("persists across instances, hides pending proposals, and isolates owner, reviewer and environment", async () => {
    const { event, r } = await fixture();
    expect((await attachPublicResponses(pool, "platform", [event], new Date()))[0].response).toBeUndefined();
    expect((await new CybersecurityResponses(pool, "platform").list(owner)).some(v => v.id === r.id)).toBe(true);
    expect((await service.list(reviewer)).some(v => v.id === r.id)).toBe(true);
    expect(await service.list("stranger@example.test")).toEqual([]);
    expect(await new CybersecurityResponses(pool, "sandbox").list(owner)).toEqual([]);
    await expect(service.transition("stranger@example.test", r.id, { action: "revoke" })).rejects.toMatchObject({ status: 404 });
    await expect(service.transition(owner, r.id, { action: "approve_action", attestation: true })).rejects.toMatchObject({ status: 403 });
    await expect(service.create(owner, { observationId: event.id, reviewerEmail: reviewer,
      action: "access_revoked", publishApprovedMetadata: true })).rejects.toMatchObject({ status: 409 });
    await expect(service.create(owner, { observationId: randomUUID(), reviewerEmail: reviewer,
      action: "access_revoked", publishApprovedMetadata: true })).rejects.toMatchObject({ status: 404 });
    await expect(service.create(owner, { observationId: event.id, reviewerEmail: owner.toUpperCase(),
      action: "access_revoked", publishApprovedMetadata: true })).rejects.toMatchObject({ status: 400 });
  });
  it("publishes verified action and mitigation times without private identities or digest, then immediately withdraws verification", async () => {
    const { event, r } = await fixture();
    await service.transition(reviewer, r.id, { action: "approve_action", attestation: true });
    const actionAt = new Date().toISOString();
    const evidenceId = randomUUID();
    const validUntil = new Date(Date.now() + 60_000).toISOString();
    await service.transition(owner, r.id, { action: "record_evidence", actionAt,
      evidenceId, evidenceSha256: "b".repeat(64), validUntil });
    const mitigationAt = new Date().toISOString();
    await service.transition(reviewer, r.id, { action: "verify_mitigated", attestation: true, mitigationAt });
    const linked = await attachPublicResponses(pool, "platform", [event], new Date());
    expect(linked[0].response).toMatchObject({ state: "verified_mitigated", actionAt, mitigationAt, evidenceId });
    expect(JSON.stringify(linked)).not.toMatch(/response-owner|response-reviewer|evidenceSha256/);
    const snapshot = landingTelemetrySnapshot(new Date(), linked);
    expect(GetLandingTelemetryResponse.parse(snapshot).events[0].response?.state).toBe("verified_mitigated");
    expect((await attachPublicResponses(pool, "platform", [event], new Date(Date.now() + 65_000)))[0].response)
      .toMatchObject({ state: "stale" });
    await service.transition(owner, r.id, { action: "revoke" });
    const revoked = (await attachPublicResponses(pool, "platform", [event], new Date()))[0].response;
    expect(revoked?.state).toBe("revoked");
    expect(revoked?.mitigationAt).toBeUndefined();
    expect((await attachPublicResponses(pool, "sandbox", [event], new Date()))[0].response).toBeUndefined();
  });
  it("serializes competing reviewer decisions so exactly one can commit", async () => {
    const { r } = await fixture();
    const results = await Promise.allSettled([
      service.transition(reviewer, r.id, { action: "approve_action", attestation: true }),
      service.transition(reviewer, r.id, { action: "reject", attestation: true }),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
  });
  it("rolls back private state when the matching public projection cannot commit", async () => {
    const { r } = await fixture();
    await pool.query(`CREATE FUNCTION reject_fixture_response_projection() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.metadata->>'id'='${r.id}' THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER reject_fixture_response_projection BEFORE INSERT OR UPDATE ON public_cybersecurity_responses
      FOR EACH ROW EXECUTE FUNCTION reject_fixture_response_projection()`);
    try {
      await expect(service.transition(reviewer, r.id, { action: "approve_action", attestation: true })).rejects.toThrow();
      expect((await service.list(owner)).find(v => v.id === r.id)?.state).toBe("unverified");
    } finally {
      await pool.query("DROP TRIGGER reject_fixture_response_projection ON public_cybersecurity_responses");
      await pool.query("DROP FUNCTION reject_fixture_response_projection()");
    }
  });
});
