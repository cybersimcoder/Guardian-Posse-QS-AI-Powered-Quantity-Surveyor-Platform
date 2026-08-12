// ── Smoke guard: piNodes route module ────────────────────────────────────────
// piNodes.ts uses a live DB connection, so we only verify the module loads
// and exports a valid router without crashing at import time.

import { describe, it, expect } from "vitest";
import type { Router } from "express";

describe("piNodes route — module integrity", () => {
  it("exports a default express Router", async () => {
    const { default: piNodesRouter } = await import("./piNodes.js");
    expect(piNodesRouter).toBeDefined();
    expect(typeof piNodesRouter).toBe("function");
  });
});
