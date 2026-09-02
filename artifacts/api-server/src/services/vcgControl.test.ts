import { beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";

vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(),
  },
}));

import { getVcgReadiness } from "./vcgControl";

const originalEnv = { ...process.env };
let mode: "demo" | "paper" | "live" = "demo";

describe("VCG operational readiness", () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    mode = "demo";
    vi.clearAllMocks();
    vi.mocked(pool.query).mockImplementation(async (query: any) => {
      const text = typeof query === "string" ? query : String(query);
      if (text.includes("SELECT mode")) {
        return {
          rows: [{
            mode,
            kill_switch: false,
            kill_reason: null,
            updated_by: null,
            updated_at: new Date("2026-09-02T00:00:00.000Z"),
          }],
          rowCount: 1,
          command: "SELECT",
          oid: 0,
          fields: [],
        } as any;
      }
      return { rows: [], rowCount: 0, command: "CREATE", oid: 0, fields: [] } as any;
    });
  });

  it("permits demo admission without claiming live readiness", async () => {
    const readiness = await getVcgReadiness();
    expect(readiness.mode).toBe("demo");
    expect(readiness.acceptingSignals).toBe(true);
    expect(readiness.checks.receiptKey).toBe(false);
  });

  it("fails closed when live mode lacks mandatory policy bounds", async () => {
    mode = "live";
    delete process.env.VCG_RECEIPT_KEY;
    delete process.env.VCG_ALLOWED_SYMBOLS;
    delete process.env.VCG_ALLOWED_STRATEGIES;
    delete process.env.VCG_MAX_QTY;
    delete process.env.VCG_MAX_NOTIONAL;
    delete process.env.VCG_MIN_CONFIDENCE;
    delete process.env.VCG_MAX_SIGNAL_AGE_MS;

    const readiness = await getVcgReadiness();
    expect(readiness.acceptingSignals).toBe(false);
    expect(readiness.blockers).toContain("VCG_RECEIPT_KEY is not configured");
    expect(readiness.blockers).toContain("VCG_MAX_NOTIONAL is not configured");
  });

  it("admits live signals only after every required control is configured", async () => {
    mode = "live";
    process.env.VCG_RECEIPT_KEY = "r".repeat(32);
    process.env.VCG_ALLOWED_SYMBOLS = "AAPL,TSLA";
    process.env.VCG_ALLOWED_STRATEGIES = "momentum-v2";
    process.env.VCG_MAX_QTY = "100";
    process.env.VCG_MAX_NOTIONAL = "50000";
    process.env.VCG_MIN_CONFIDENCE = "0.7";
    process.env.VCG_MAX_SIGNAL_AGE_MS = "2000";

    const readiness = await getVcgReadiness();
    expect(readiness.acceptingSignals).toBe(true);
    expect(readiness.blockers).toEqual([]);
    expect(Object.values(readiness.checks).every(Boolean)).toBe(true);
  });
});