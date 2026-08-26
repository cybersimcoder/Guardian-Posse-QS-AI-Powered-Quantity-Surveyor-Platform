import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [] }),
    transaction: vi.fn(),
  },
}));

vi.mock("../../middleware/security.js", () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("../sovereign-threat-analytics.js", () => ({
  staTableReady: Promise.resolve(),
  router: {},
}));

vi.mock("../sovereign-config-management.js", () => ({
  scmTableReady: Promise.resolve(),
  router: {},
}));

let replayOfflineQueueBatch: typeof import("../govrnd-chain-relay.js").replayOfflineQueueBatch;

beforeAll(async () => {
  ({ replayOfflineQueueBatch } = await import("../govrnd-chain-relay.js"));
});

describe("Gov^rnd offline replay concurrency", () => {
  it("delivers and transitions one queued decision exactly once under simultaneous replay", async () => {
    let rowLocked = false;
    let terminal = false;
    let signals = 0;
    let transitions = 0;
    let audits = 0;

    const row = {
      id: 7,
      decision_id: 41,
      target: "local",
      agent_id: "GGAC",
      verdict: "approve",
      layers_affected: ["sta"],
      ai_confidence: 0.99,
      rationale: "approved",
    };

    const store = {
      async transaction<T>(callback: (tx: { execute: () => Promise<{ rows: unknown[] }> }) => Promise<T>) {
        let ownsLock = false;
        let call = 0;
        const tx = {
          execute: async () => {
            call += 1;
            if (call === 1) {
              if (rowLocked || terminal) return { rows: [] };
              rowLocked = true;
              ownsLock = true;
              await new Promise(resolve => setTimeout(resolve, 10));
              return { rows: [row] };
            }
            if (call === 2) {
              signals += 1;
              return { rows: [{ id: 901 }] };
            }
            if (call === 3) {
              transitions += 1;
              terminal = true;
              return { rows: [{ id: row.id }] };
            }
            if (call === 4) return { rows: [] };
            if (call === 5) {
              audits += 1;
              return { rows: [] };
            }
            throw new Error(`unexpected execute call ${call}`);
          },
        };
        try {
          return await callback(tx);
        } finally {
          if (ownsLock) rowLocked = false;
        }
      },
    };

    const results = await Promise.all([
      replayOfflineQueueBatch(1, store),
      replayOfflineQueueBatch(1, store),
    ]);

    expect(results.reduce((sum, result) => sum + result.claimed, 0)).toBe(1);
    expect(results.reduce((sum, result) => sum + result.replayed, 0)).toBe(1);
    expect(signals).toBe(1);
    expect(transitions).toBe(1);
    expect(audits).toBe(1);
  });
});