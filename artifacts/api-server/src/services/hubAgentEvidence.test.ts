import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { platform } from "node:os";
import { pool } from "@workspace/db";
import {
  assessHubAgents, collectHubAgentEvidence, hubAgentRows, probeNucleus,
  readHubAgentEvents, verifyHubAgentEvent,
} from "./hubAgentEvidence.js";

vi.mock("@workspace/db", () => ({ pool: { connect: vi.fn(), query: vi.fn() } }));
vi.mock("node:os", () => ({ platform: vi.fn(() => "darwin"), arch: () => "arm64" }));
const healthy = [
  { role: "encoder" as const, healthy: true, reason: "role_health_observed" },
  { role: "decoder" as const, healthy: true, reason: "role_health_observed" },
];

describe("native Hub bounded evidence collection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(platform).mockReturnValue("darwin");
    vi.stubEnv("SESSION_SECRET", "test-only-hub-evidence-key");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("executes five narrowly described checks, not a fabricated twelve-agent qualification", () => {
    const checks = assessHubAgents("platform:test-operator", healthy);
    expect(checks).toHaveLength(12);
    expect(checks.filter(check => check.status === "passed").map(check => check.agentId))
      .toEqual(["GPGV-01", "GPGV-02", "GPGV-08", "GPGV-11", "GPGV-12"]);
    expect(checks.every(check => check.scope === "local-read-only-diagnostic")).toBe(true);
    expect(checks[5].detail).toMatch(/do not prove peer vetting/);
    expect(checks[9].status).toBe("blocked");
  });

  it("does not qualify intake, weighting, watchdog or declarations from unhealthy endpoints", () => {
    const checks = assessHubAgents("platform:test-operator", healthy.map(item => ({ ...item, healthy: false })));
    expect(checks.filter(check => check.status === "passed").map(check => check.agentId)).toEqual(["GPGV-11"]);
  });

  it("rejects a hosted Linux run before requests or database writes", async () => {
    vi.mocked(platform).mockReturnValue("linux");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(collectHubAgentEvidence("platform:test-operator")).rejects.toThrow("native_mac_hub_required");
    expect(fetcher).not.toHaveBeenCalled();
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("requires the existing receipt key, never a development fallback", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    await expect(collectHubAgentEvidence("platform:test-operator")).rejects.toThrow("hub_receipt_key_unavailable");
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it.each([
    [{ role: "decoder", status: "ok" }, "role_or_health_mismatch"],
    [{ role: "encoder", status: "failed" }, "role_or_health_mismatch"],
  ])("validates actual service roles and health", async (body, reason) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body))));
    expect(await probeNucleus("encoder")).toMatchObject({ healthy: false, reason });
  });

  it("uses only fixed loopback URLs, a deadline and no redirects", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ role: "encoder", status: "ok" })));
    vi.stubGlobal("fetch", fetcher);
    expect((await probeNucleus("encoder")).healthy).toBe(true);
    expect(fetcher).toHaveBeenCalledWith("http://127.0.0.1:7340/health",
      expect.objectContaining({ redirect: "error", signal: expect.any(AbortSignal) }));
  });

  it("rejects oversized responses without qualifying liveness", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("x".repeat(8193))));
    expect((await probeNucleus("encoder")).healthy).toBe(false);
  });

  function storage(corrupt = false) {
    const rows: any[] = [];
    const query = vi.fn(async (sql: string, values?: any[]) => {
      if (sql.startsWith("INSERT")) {
        const metadata = JSON.parse(values![1]);
        const row = { id: rows.length + 1, user_email: values![0], metadata, created_at: values![2] };
        rows.push(row);
        return { rows: [{ id: row.id }] };
      }
      if (sql.includes("id=ANY")) {
        if (corrupt) rows[0].metadata.hubAgentCheck.status = "blocked";
        return { rows };
      }
      return { rows: [] };
    });
    const release = vi.fn();
    vi.mocked(pool.connect).mockResolvedValue({ query, release } as any);
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      new Response(JSON.stringify({ role: url.includes("7340") ? "encoder" : "decoder", status: "ok" }))));
    return { rows, query, release };
  }

  it("atomically writes, reads back and verifies all receipts with UTC storage semantics", async () => {
    const { rows, query, release } = storage();
    await collectHubAgentEvidence("platform:test-operator");
    expect(rows).toHaveLength(12);
    expect(rows.every(row => !!verifyHubAgentEvent(row))).toBe(true);
    expect(query.mock.calls.some(([sql]) => sql.includes("AT TIME ZONE 'UTC'"))).toBe(true);
    expect(query).toHaveBeenLastCalledWith("COMMIT");
    expect(release).toHaveBeenCalledOnce();
    const changedOwner = { ...rows[0], user_email: "platform:other-operator" };
    expect(verifyHubAgentEvent(changedOwner)).toBeNull();
    const changedAgent = structuredClone(rows[0]);
    changedAgent.metadata.agentId = "GPGV-12";
    expect(verifyHubAgentEvent(changedAgent)).toBeNull();
    const changedTime = { ...rows[0], created_at: "2020-01-01T00:00:00Z" };
    expect(verifyHubAgentEvent(changedTime)).toBeNull();
  });

  it("rolls back if any receipt does not verify; no success on partial persistence", async () => {
    const { query, release } = storage(true);
    await expect(collectHubAgentEvidence("platform:test-operator")).rejects.toThrow("hub_receipt_readback_failed");
    expect(query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(query).not.toHaveBeenCalledWith("COMMIT");
    expect(release).toHaveBeenCalledOnce();
  });

  it("does not substitute an older green check for a tampered or stale latest record", async () => {
    const { rows } = storage();
    await collectHubAgentEvidence("platform:test-operator");
    const newer = structuredClone(rows[0]);
    newer.id = 999;
    newer.metadata.hubAgentCheck.detail = "tampered";
    expect(hubAgentRows([newer, rows[0]])).toEqual([expect.objectContaining({ status: "unverifiable" })]);
    vi.stubEnv("SESSION_SECRET", "different-test-only-key");
    expect(verifyHubAgentEvent(rows[0])).toBeNull();
  });

  it("loads dedicated owner-scoped history so ordinary API traffic cannot hide check receipts", async () => {
    vi.mocked(pool.query).mockResolvedValue({ rows: [] } as any);
    await readHubAgentEvents("platform:test-operator");
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("event_type='hivemind_bounded_check'"),
      ["platform:test-operator"]);
  });
});
