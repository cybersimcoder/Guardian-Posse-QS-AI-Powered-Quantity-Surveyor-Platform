import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn(), release: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { connect: state.connect } }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  state.query.mockReset().mockResolvedValue({ rows: [] });
  state.connect.mockResolvedValue({ query: state.query, release: state.release });
});

describe("SpiderClaw PostgreSQL schema initialization", () => {
  it("coalesces concurrent callers and locks DDL on the same transaction connection", async () => {
    const { ensureSpiderclawSchema } = await import("./spiderclawSchema.js");
    await Promise.all(Array.from({ length: 20 }, () => ensureSpiderclawSchema("briefing", "CREATE TABLE example(id int)")));
    expect(state.connect).toHaveBeenCalledTimes(1);
    expect(state.query.mock.calls).toEqual([
      ["BEGIN"],
      ["SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", ["gp:spiderclaw:schema:briefing"]],
      ["CREATE TABLE example(id int)"],
      ["COMMIT"],
    ]);
    expect(state.release).toHaveBeenCalledTimes(1);
  });

  it("rolls back and releases on DDL failure, and permits a clean retry", async () => {
    const { ensureSpiderclawSchema } = await import("./spiderclawSchema.js");
    state.query.mockImplementation(async (sql: string) => {
      if (sql === "BAD DDL") throw Error("catalog conflict");
      return { rows: [] };
    });
    await expect(ensureSpiderclawSchema("retry", "BAD DDL")).rejects.toThrow("catalog conflict");
    await ensureSpiderclawSchema("retry", "GOOD DDL");
    expect(state.connect).toHaveBeenCalledTimes(2);
    expect(state.query.mock.calls.some(([sql]) => sql === "ROLLBACK")).toBe(true);
    expect(state.query.mock.calls.filter(([sql]) => sql === "COMMIT")).toHaveLength(1);
    expect(state.release).toHaveBeenCalledTimes(2);
  });

  it("does not poison initialization when acquiring a connection fails", async () => {
    const { ensureSpiderclawSchema } = await import("./spiderclawSchema.js");
    state.connect.mockRejectedValueOnce(Error("offline"));
    await expect(ensureSpiderclawSchema("reconnect", "DDL")).rejects.toThrow("offline");
    await expect(ensureSpiderclawSchema("reconnect", "DDL")).resolves.toBeUndefined();
    expect(state.connect).toHaveBeenCalledTimes(2);
  });
});
