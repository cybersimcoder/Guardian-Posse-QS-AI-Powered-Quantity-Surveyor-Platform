import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: state.query } }));
import { readAgentActivity, readableInference, readableRequest } from "./agentReadableActivity.js";

const scope = {
  actor: "clerk:user_synthetic", apiActor: { kind: "authenticated-account" as const,
    source: "verified-account" as const, subject: "user_synthetic", humanIdentityEstablished: false as const },
  hours: 24, limit: 10, now: new Date("2026-12-04T12:00:00Z"),
};
beforeEach(() => { state.query.mockReset(); });
it("binds both sources to the verified principal, independently of matching contact emails", async () => {
  state.query.mockResolvedValue({ rows: [] });
  const result = await readAgentActivity(scope);
  expect(state.query.mock.calls[0][1]).toEqual(["authenticated-account", "verified-account", "user_synthetic",
    "2026-12-03T12:00:00.000Z", "2026-12-04T12:00:00.000Z", 11]);
  expect(state.query.mock.calls[1][1][0]).toBe("clerk:user_synthetic");
  expect(state.query.mock.calls[0][0]).toContain("metadata->'audit'->'actor'->>'subject'=$3");
  expect(result.sources.every(source => source.state === "available")).toBe(true);
  expect(result.entries).toEqual([]);
  expect(result.limitations.join(" ")).toContain("not proof that every AI action was captured");
});
it("preserves request evidence when the inference source is unavailable", async () => {
  state.query.mockResolvedValueOnce({ rows: [{ id: 1, created_at: scope.now, path: "/spiderclaw/agent/command/execute",
    status_code: 403, metadata: { audit: { completion: "completed", startedAt: "2026-12-04T11:59:58Z" } } }] })
    .mockRejectedValueOnce(new Error("sensitive database failure"));
  const result = await readAgentActivity(scope);
  expect(result.entries[0]).toMatchObject({ agent: "SpiderClaw", outcome: "denied", verification: "not-checked" });
  expect(result.sources[1].state).toBe("unavailable");
  expect(JSON.stringify(result)).not.toContain("sensitive database failure");
});
it("does not represent both unavailable sources as an available empty history", async () => {
  state.query.mockRejectedValue(new Error("down"));
  const result = await readAgentActivity(scope);
  expect(result.sources.map(source => source.state)).toEqual(["unavailable", "unavailable"]);
  expect(result.sources[0].detail).toContain("Do not interpret this as no activity");
});
it("orders sources together, bounds results and discloses more retained records", async () => {
  state.query.mockResolvedValueOnce({ rows: [{ id: 1, created_at: "2026-12-04T10:00:00Z", path: "/lsoa/chat" }] })
    .mockResolvedValueOnce({ rows: [{ id: 2, created_at: "2026-12-04T11:00:00Z",
      route: "sc-jill/network-guide", source_kind: "deterministic", outcome: "succeeded", duration_ms: 0 }] });
  const result = await readAgentActivity({ ...scope, limit: 1 });
  expect(result.entries[0]).toMatchObject({ agent: "Jill", source: "inference", durationMs: 0 });
  expect(result.hasMore).toBe(true);
});
it("rejects invalid scope and bounds before querying", async () => {
  for (const input of [{ ...scope, actor: "" }, { ...scope, hours: 2000 }, { ...scope, limit: NaN }])
    await expect(readAgentActivity(input)).rejects.toThrow("INVALID_ACTIVITY_SCOPE");
  expect(state.query).not.toHaveBeenCalled();
});
it("does not upgrade successful HTTP responses, interruption or legacy data into tool outcomes", () => {
  const row = { id: 3, path: "/lsoa/action/complete?secret=private", status_code: 200, latency_ms: 0,
    metadata: { audit: { completion: "completed", startedAt: "2026-12-04T11:00:00Z" } } };
  expect(readableRequest(row)).toMatchObject({ agent: "Jacob", outcome: "response-recorded", durationMs: 0 });
  expect(readableRequest(row).summary).toBe("The API completed its response (HTTP 200).");
  expect(readableRequest({ ...row, metadata: { audit: { completion: "interrupted" } } }).outcome).toBe("unknown");
  expect(readableRequest({ ...row, metadata: {} }).occurredAt).toBeNull();
  expect(JSON.stringify(readableRequest(row))).not.toContain("secret");
});
it("keeps model, reference, failed and unclassified observations distinct without exposing raw content", () => {
  const row = { id: 1, route: "sc-rag", created_at: scope.now, source_kind: "model", outcome: "succeeded",
    prompt: "raw private prompt", response: "private output", model: "untrusted secret=anything",
    governance_row_id: 5 };
  expect(readableInference(row)).toMatchObject({ outcome: "output-recorded", governanceLinked: true, verification: "not-checked" });
  expect(readableInference({ ...row, source_kind: "deterministic" }).summary).toBe("Reference guidance was generated and recorded.");
  expect(readableInference({ ...row, source_kind: "legacy-unclassified" }).outcome).toBe("unknown");
  expect(readableInference({ ...row, outcome: "failed" }).outcome).toBe("failed");
  expect(JSON.stringify(readableInference(row))).not.toMatch(/private|secret=/);
});
