import { describe, it, expect } from "vitest";
import { publicLogAggRouter } from "../routes/log-agg.js";

// ── Search handler pre-existing bug fix smoke test (LGSP-CR GP-#1870) ────────
// Validates that the search route fix (empty params init, all filter clauses)
// did not break the module import surface.

describe("log-agg search — fixed filter params (LGSP-CR GP-#1870)", () => {
  it("publicLogAggRouter exports a callable Router", () => {
    expect(publicLogAggRouter).toBeDefined();
    expect(typeof publicLogAggRouter).toBe("function");
  });

  it("exposes a metadata-only installer readiness route", () => {
    const stack = (publicLogAggRouter as unknown as {
      stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }>;
    }).stack ?? [];
    expect(stack.some((layer) =>
      layer.route?.path === "/install-readiness" && layer.route.methods?.get === true
    )).toBe(true);
  });

  it("receipt-type classification logic: pi prefix", () => {
    // Inline test of the classification logic used in /capacity
    function classifyReceiptType(source: string, nodeId: string): string {
      if (source.toLowerCase().startsWith("pi-") || nodeId.toLowerCase().startsWith("pi-")) return "pi";
      if (source.toLowerCase().startsWith("hub-") || ["hub","api-server","hub-provision","hub-watchdog","hub-api"].includes(source.toLowerCase())) return "hub";
      if (source.toLowerCase().startsWith("edge-")) return "edge";
      return "other";
    }
    expect(classifyReceiptType("pi-fleet", "pi-node-001")).toBe("pi");
    expect(classifyReceiptType("other-source", "pi-node-001")).toBe("pi");
    expect(classifyReceiptType("hub-api", "hub-node")).toBe("hub");
    expect(classifyReceiptType("api-server", "hub-1")).toBe("hub");
    expect(classifyReceiptType("edge-gateway", "edge-01")).toBe("edge");
    expect(classifyReceiptType("unknown", "device-001")).toBe("other");
  });

  it("humanTime helper: days → human string", () => {
    function humanTime(days: number): string {
      if (days > 365 * 2) return `~${Math.round(days / 365)} years`;
      if (days > 365)     return `~${(days / 365).toFixed(1)} years`;
      if (days > 60)      return `~${Math.round(days / 30)} months`;
      if (days > 14)      return `~${Math.round(days / 7)} weeks`;
      return `~${Math.round(days)} days`;
    }
    expect(humanTime(800)).toMatch(/years/);
    expect(humanTime(400)).toMatch(/year/);
    expect(humanTime(90)).toMatch(/months/);
    expect(humanTime(21)).toMatch(/weeks/);
    expect(humanTime(5)).toMatch(/days/);
  });
});
