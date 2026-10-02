import { describe, it, expect, vi, beforeEach } from "vitest";

// ─────────────────────────────────────────────────────────────────────────────
// Locks in the strict-mode contract of createIndexes() added in Task #26: the
// disposable-DB CI bootstrap (scripts/bootstrap-test-db.ts) calls
// createIndexes({ strict: true }) so a broken CREATE TABLE / CREATE INDEX fails
// the build loudly, while production boot keeps the tolerant warn-and-continue
// default so one bad DDL never aborts startup.
//
// Without this test a future refactor of createIndexes() could silently
// re-swallow failures in strict mode and CI would go back to passing on a
// genuinely broken schema. We mock the @workspace/db pool so a chosen DDL
// statement fails deterministically — no real Postgres needed, so it runs in
// the normal `vitest run` suite (and therefore test:ci) unconditionally.
// ─────────────────────────────────────────────────────────────────────────────

const { queryMock, releaseMock, connectMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
  releaseMock: vi.fn(),
  connectMock: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  pool: { connect: connectMock },
}));

import { createIndexes } from "./createIndexes";
import {
  isOTComplyProjectBindingSchemaReady,
  setOTComplyProjectBindingSchemaReady,
} from "./otcomplyProjectBindingSchema";

// Make the Nth client.query() call reject; all others resolve. Mirrors a single
// broken DDL statement somewhere in the TABLES/INDEXES list.
function failOnCalls(failIndices: number[], errMsg = "syntax error at or near") {
  const failSet = new Set(failIndices);
  let call = 0;
  queryMock.mockImplementation(async () => {
    const current = call++;
    if (failSet.has(current)) {
      throw new Error(errMsg);
    }
    return { rows: [] };
  });
}

describe("createIndexes strict mode", () => {
  beforeEach(() => {
    queryMock.mockReset();
    releaseMock.mockReset();
    connectMock.mockReset();
    connectMock.mockResolvedValue({ query: queryMock, release: releaseMock });
    setOTComplyProjectBindingSchemaReady(false);
    // Keep the suite output clean — the function intentionally console.warns on
    // every swallowed failure.
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("rejects when a DDL statement fails", async () => {
    failOnCalls([0], "relation does not exist");
    await expect(createIndexes({ strict: true })).rejects.toThrow(
      /DDL statement\(s\) failed/,
    );
  });

  it("default mode resolves (warn-and-continue) on the SAME failure", async () => {
    failOnCalls([0], "relation does not exist");
    await expect(createIndexes()).resolves.toBeUndefined();
  });

  it("aggregates every failure and still releases the client", async () => {
    failOnCalls([0, 1], "boom");
    await expect(createIndexes({ strict: true })).rejects.toThrow(
      /2 DDL statement\(s\) failed/,
    );
    // The connection must be released even on the throwing path (finally block).
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it("resolves in strict mode when all DDL succeeds", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    await expect(createIndexes({ strict: true })).resolves.toBeUndefined();
    expect(isOTComplyProjectBindingSchemaReady()).toBe(true);
    const tablePosition = queryMock.mock.calls.findIndex(([ddl]) =>
      String(ddl).includes("CREATE TABLE IF NOT EXISTS otcomply_project_bindings"),
    );
    const evidenceTablePosition = queryMock.mock.calls.findIndex(([ddl]) =>
      String(ddl).includes("CREATE TABLE IF NOT EXISTS cmmc_evidence_artifacts"),
    );
    const indexPosition = queryMock.mock.calls.findIndex(([ddl]) =>
      String(ddl).includes("CREATE UNIQUE INDEX IF NOT EXISTS otcomply_project_bindings_project_unique"),
    );
    expect(tablePosition).toBeGreaterThanOrEqual(0);
    expect(tablePosition).toBeGreaterThan(evidenceTablePosition);
    expect(indexPosition).toBeGreaterThan(tablePosition);
  });

  it("migrates OTComply and collector idempotency to tenant-scoped source keys", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    await createIndexes({ strict: true });
    const ddls = queryMock.mock.calls.map(([ddl]) => String(ddl));
    expect(ddls).toContain("DROP INDEX IF EXISTS cmmc_ea_otcomply_source_unique");
    expect(ddls).toContain("DROP INDEX IF EXISTS cmmc_ea_collector_source_unique");
    expect(ddls.filter(ddl =>
      ddl.includes("ON cmmc_evidence_artifacts (owner_email, source_type, source_record_id)")
    ).length).toBe(3);
    expect(ddls.some(ddl => ddl.includes("cmmc_ea_otcomply_tenant_source_unique"))).toBe(true);
    expect(ddls.some(ddl => ddl.includes("cmmc_ea_collector_tenant_source_unique"))).toBe(true);
  });

  it("keeps project-binding reads disabled if the runtime table bootstrap fails", async () => {
    queryMock.mockImplementation(async (ddl: string) => {
      if (ddl.includes("CREATE TABLE IF NOT EXISTS otcomply_project_bindings")) {
        throw new Error("relation qs_projects does not exist");
      }
      return { rows: [] };
    });
    await expect(createIndexes({ strict: true })).rejects.toThrow(/DDL statement/);
    expect(isOTComplyProjectBindingSchemaReady()).toBe(false);
  });

});
