/**
 * FAM-SVE smoke test
 * GP-#1964–#1973 · GP-NP-144 (preparing)
 */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";

// Engine unit tests
import {
  computeCPS,
  allocateTileMode,
  encodeTile,
  decodeTile,
  computeMotion,
  adaptiveGopLength,
  sveEncode,
  cpsToColor,
  cpsToBadge,
} from "@/lib/sovereignVideoEngine";

describe("SVEB — Compression Posture Scorer", () => {
  it("constant tile → CPS near 100", () => {
    const tile = new Uint8Array(64).fill(0);
    expect(computeCPS(tile)).toBeGreaterThan(70);
  });

  it("random-looking tile → CPS near 0", () => {
    const tile = new Uint8Array(64);
    for (let i = 0; i < 64; i++) tile[i] = (i * 137 + 31) % 256;
    expect(computeCPS(tile)).toBeLessThan(50);
  });

  it("returns 0–100", () => {
    const tile = new Uint8Array(64);
    for (let i = 0; i < 64; i++) tile[i] = Math.floor(Math.random() * 256);
    const cps = computeCPS(tile);
    expect(cps).toBeGreaterThanOrEqual(0);
    expect(cps).toBeLessThanOrEqual(100);
  });
});

describe("SVEC — Sovereign Bit Allocator", () => {
  it("lossless mode always returns lossless (except skip at 99+)", () => {
    expect(allocateTileMode(50, "lossless", 10)).toBe("lossless");
    expect(allocateTileMode(30, "lossless", 10)).toBe("lossless");
  });

  it("speed mode maps high CPS to skip", () => {
    expect(allocateTileMode(90, "speed", 5)).toBe("skip");
  });

  it("balanced mode maps mid CPS to quantize", () => {
    const m = allocateTileMode(55, "balanced", 5);
    expect(["quantize2", "quantize4"]).toContain(m);
  });
});

describe("SVEE — Tile encode/decode", () => {
  it("skip round-trip preserves length", () => {
    const tile = new Uint8Array(64).fill(42);
    const enc = encodeTile(tile, "skip");
    expect(enc.length).toBeLessThan(tile.length);
    const dec = decodeTile(enc, tile.length);
    expect(dec.length).toBe(tile.length);
  });

  it("lossless: encoded form is decodable", () => {
    const tile = new Uint8Array([1, 2, 2, 2, 3, 3, 4, 5]);
    const enc = encodeTile(tile, "lossless");
    const dec = decodeTile(enc, tile.length);
    expect(dec.length).toBe(tile.length);
  });

  it("quantize2 output is smaller than input for repetitive data", () => {
    const tile = new Uint8Array(64).fill(100);
    const enc = encodeTile(tile, "quantize2");
    expect(enc.length).toBeLessThan(tile.length);
  });
});

describe("SVED — Adaptive GOP Governor", () => {
  it("high motion → short GOP", () => {
    expect(adaptiveGopLength(0.8, "balanced")).toBe(4);
  });

  it("low motion → long GOP", () => {
    expect(adaptiveGopLength(0.05, "balanced")).toBe(16);
  });

  it("computeMotion: identical frames = 0", () => {
    const a = new Uint8Array([1, 2, 3]);
    expect(computeMotion(a, a)).toBe(0);
  });

  it("computeMotion: totally different = 1", () => {
    const a = new Uint8Array([0, 0, 0]);
    const b = new Uint8Array([1, 1, 1]);
    expect(computeMotion(a, b)).toBe(1);
  });
});

describe("SVEA — sveEncode (async integration)", () => {
  it("produces savings on repetitive data", async () => {
    const data = new Uint8Array(1024).fill(0xAB);
    const result = await sveEncode(data, { mode: "speed", key: "test" });
    expect(result.savings).toBeGreaterThan(0);
    expect(result.compressedBytes).toBeLessThan(result.originalBytes);
  });

  it("convergence receipt is present and valid", async () => {
    const data = new Uint8Array(256).fill(0xFF);
    const result = await sveEncode(data, { mode: "balanced", key: "test" });
    expect(result.convergenceReceipt.version).toBe("SVE-1.0");
    expect(result.convergenceReceipt.chainHead).not.toBe("");
    expect(result.convergenceReceipt.totalTiles).toBeGreaterThan(0);
  });

  it("lossless mode produces lossless tiles", async () => {
    const data = new Uint8Array(256).fill(0x55);
    const result = await sveEncode(data, { mode: "lossless", key: "test" });
    // In lossless mode, no lossy tiles should appear
    expect(result.lossTileCount).toBe(0);
  });

  it("power budget at 1W shifts towards skip/quantize2", async () => {
    const data = new Uint8Array(512).fill(0xCC);
    const r1 = await sveEncode(data, { mode: "balanced", powerBudgetWatts: 1 });
    const r2 = await sveEncode(data, { mode: "balanced", powerBudgetWatts: 10 });
    // Power changes tile size, so compare the normalized skip ratio rather
    // than raw counts from different total tile populations.
    const lowPowerSkipRatio = r1.skipTileCount / r1.convergenceReceipt.totalTiles;
    const highPowerSkipRatio = r2.skipTileCount / r2.convergenceReceipt.totalTiles;
    expect(lowPowerSkipRatio).toBeGreaterThanOrEqual(highPowerSkipRatio);
  });
});

describe("Utility functions", () => {
  it("cpsToColor returns rgb string", () => {
    expect(cpsToColor(50)).toMatch(/^rgb\(/);
  });
  it("cpsToBadge maps correctly", () => {
    expect(cpsToBadge(90)).toBe("SKIP");
    expect(cpsToBadge(60)).toBe("Q2");
    expect(cpsToBadge(35)).toBe("Q4");
    expect(cpsToBadge(10)).toBe("LOSSLESS");
  });
});

// UI smoke test
describe("SovereignVideoEngine page", () => {
  it("renders without crashing", async () => {
    const { default: SovereignVideoEngine } = await import("@/pages/SovereignVideoEngine");
    render(<SovereignVideoEngine />);
    expect(screen.getByText(/Sovereign Video Engine/i)).toBeTruthy();
  });
});
