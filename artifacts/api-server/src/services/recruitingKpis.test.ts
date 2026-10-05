import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
const execute = vi.hoisted(() => vi.fn());
vi.mock("@workspace/db", () => ({ db: { execute } }));
import { readRecruitingKpis } from "./recruitingKpis.js";

const result = (rows: object[]) => ({ rows });
function seed() {
  execute.mockResolvedValueOnce(result([{ total: "10", additions: "3" }]))
    .mockResolvedValueOnce(result([{ total: "2" }]))
    .mockResolvedValueOnce(result([{ total: "1" }]))
    .mockResolvedValueOnce(result([{ wins: "2", losses: "6" }]))
    .mockResolvedValueOnce(result([{ source: "Test board", people: "4", wins: "1", closed: "2", sourceCount: "1" }]));
}
beforeEach(() => execute.mockReset());
describe("recruiting KPI evidence", () => {
  it("aggregates full owner scope and defines terminal-card win and source rates", async () => {
    seed();
    const data = await readRecruitingKpis("owner-test", 30);
    expect(data).toMatchObject({
      personnelTotal: 10, personnelAdditions: 3, positionsIdentified: 2,
      positionsPosted: 1, wins: 2, losses: 6, winPercent: 25, sourcesTruncated: false,
      sources: [{ source: "Test board", people: 4, wins: 1, closed: 2, score: 50 }],
    });
    const queries = execute.mock.calls.map(([query]) => new PgDialect().sqlToQuery(query));
    expect(queries).toHaveLength(5);
    for (const query of queries) {
      expect(query.params).toContain("owner-test");
      expect(query.sql).not.toContain("owner-test"); // Always parameterized.
    }
    expect(queries[3].sql).toContain('p.owner_email =');
    expect(queries[3].sql).toContain('c.owner_email =');
    expect(queries[4].params.filter(p => p === "owner-test")).toHaveLength(2);
    expect(queries[0].sql).not.toContain("LIMIT");
  });
  it("reports failed independent reads as null, not invented zeros", async () => {
    execute.mockRejectedValueOnce(new Error("people missing"))
      .mockResolvedValueOnce(result([{ total: "0" }]))
      .mockRejectedValueOnce(new Error("postings missing"))
      .mockResolvedValueOnce(result([{ wins: "0", losses: "0" }]))
      .mockRejectedValueOnce(new Error("source missing"));
    expect(await readRecruitingKpis("owner-test", 7)).toMatchObject({
      personnelTotal: null, personnelAdditions: null, positionsIdentified: 0,
      positionsPosted: null, wins: 0, losses: 0, winPercent: null,
      sourceState: "unavailable", sources: [],
    });
  });
  it("keeps scores unmeasured without closed outcomes and declares truncation", async () => {
    execute.mockResolvedValueOnce(result([{ total: "1", additions: "0" }]))
      .mockResolvedValueOnce(result([{ total: "0" }]))
      .mockResolvedValueOnce(result([{ total: "0" }]))
      .mockResolvedValueOnce(result([{ wins: "0", losses: "0" }]))
      .mockResolvedValueOnce(result([{ source: "Unknown", people: "1", wins: "0", closed: "0", sourceCount: "51" }]));
    const data = await readRecruitingKpis("owner-test", 90);
    expect(data.winPercent).toBeNull();
    expect(data.sources[0].score).toBeNull();
    expect(data.sourcesTruncated).toBe(true);
    expect(Date.parse(data.capturedAt) - Date.parse(data.since)).toBe(90 * 86_400_000);
  });
  it("rejects malformed aggregates instead of converting null to zero", async () => {
    seed();
    execute.mockReset();
    for (let i = 0; i < 5; i++) execute.mockResolvedValueOnce(result([{ total: null }]));
    await expect(readRecruitingKpis("owner-test", 7)).rejects.toThrow("invalid_kpi_count");
  });
});
