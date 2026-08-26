import { beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn() },
}));

describe("calculator guard database initialization", () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
    vi.mocked(pool.query).mockResolvedValue({ rows: [], rowCount: 0 } as never);
  });

  it("does not issue database queries while the middleware module is imported", async () => {
    const module = await import("./calcPromptGuard.js");

    expect(pool.query).not.toHaveBeenCalled();

    await module.initializeCalcGuardAuditTable();
    expect(pool.query).toHaveBeenCalledTimes(3);
  });
});