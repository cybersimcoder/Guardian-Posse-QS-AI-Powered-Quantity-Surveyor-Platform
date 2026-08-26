/**
 * Auth regression guard for log-agg.ts route protection.
 *
 * Verifies at source-parse level that:
 *  1. A global router.use(requireAuth, requireAdmin) is present in the
 *     protected router — and appears before any non-ingest route registration.
 *  2. The ingest route and metadata-only install-readiness route are registered
 *     on publicLogAggRouter, not on router.
 *  3. No protected or mutable maintenance route accidentally ends up on
 *     publicLogAggRouter.
 *  4. publicLogAggRouter is exported (so index.ts can mount it separately).
 *
 * Source-analysis tests don't require a running server or database, and they
 * catch middleware-ordering bugs that unit mocks can't detect.
 */
import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.resolve(__dirname, "../log-agg.ts");
const source = fs.readFileSync(SOURCE, "utf8");
const lines = source.split("\n");

// ── Helpers ───────────────────────────────────────────────────────────────────

function lineOf(pattern: RegExp | string): number {
  for (let i = 0; i < lines.length; i++) {
    const matches = typeof pattern === "string"
      ? lines[i].includes(pattern)
      : pattern.test(lines[i]);
    if (matches) return i + 1; // 1-based
  }
  return -1;
}

function allLinesOf(pattern: RegExp | string): number[] {
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const matches = typeof pattern === "string"
      ? lines[i].includes(pattern)
      : pattern.test(lines[i]);
    if (matches) out.push(i + 1);
  }
  return out;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("log-agg.ts auth structure", () => {
  it("exports publicLogAggRouter so index.ts can mount it unauthenticated", () => {
    expect(source).toMatch(/export\s+(?:const|let|var)\s+publicLogAggRouter/);
  });

  it("applies router.use(requireAuth, requireAdmin) on the protected router", () => {
    // router.use() may span multiple lines; search the full source for the
    // two-arg pattern using a multiline-aware regex ([\s\S] matches newlines).
    // Pattern: router.use( ... requireAuth ... requireAdmin ... )
    expect(source).toMatch(/router\.use\s*\(\s*[\s\S]*?requireAuth[\s\S]*?requireAdmin[\s\S]*?\)/);
  });

  it("ingest route is registered on publicLogAggRouter, not on router", () => {
    // Routes use short paths (prefix /api/log-agg is added at mount time in index.ts)
    const ingestLine = lineOf(/publicLogAggRouter\.post\s*\(\s*["']\/ingest/);
    expect(ingestLine).toBeGreaterThan(0);

    // Must NOT appear on the protected router
    const badIngestLine = lineOf(/(?<!\w)router\.post\s*\(\s*["']\/ingest/);
    expect(badIngestLine).toBe(-1);
  });

  it("global auth gate appears before any protected route on the protected router", () => {
    // router.use( ... requireAuth ... ) may be multiline — find the line that
    // starts the call (router.use(...) opening) using a per-line check.
    const authGateLine = lineOf(/(?<!\w)router\.use\s*\(/);
    expect(authGateLine).toBeGreaterThan(0);

    // Find the first protected route registration on `router` (not publicLogAggRouter)
    const protectedRouteLines = allLinesOf(/(?<!\w)router\.(get|post|put|delete|patch)\s*\(/);
    const firstProtectedRoute = protectedRouteLines[0] ?? Infinity;

    expect(authGateLine).toBeLessThan(firstProtectedRoute);
  });

  it("maintenance mutation routes are NOT on publicLogAggRouter", () => {
    // The one permitted public mutation is Pi ingest. Installation readiness is
    // intentionally a metadata-only GET so offline installers can verify it.
    const publicRoutes = lines
      .map((l, i) => ({ line: l, num: i + 1 }))
      .filter(({ line }) => /publicLogAggRouter\.(post|put|delete|patch)/.test(line));

    for (const { line } of publicRoutes) {
      expect(line).toMatch(/ingest/);
    }
  });

  it("fleet-inline endpoint is on the protected router", () => {
    // Routes use short paths (prefix /api/log-agg is added at mount time in index.ts)
    const fleetInlineLine = lineOf(/router\.(get|post)\s*\(\s*["']\/fleet-inline/);
    expect(fleetInlineLine).toBeGreaterThan(0);

    // Must NOT be on publicLogAggRouter
    const publicFleet = lineOf(/publicLogAggRouter\.(get|post)\s*\(\s*["']\/fleet-inline/);
    expect(publicFleet).toBe(-1);
  });

  it("publicLogAggRouter exposes only ingest and metadata-only install readiness", () => {
    const publicRoutes = lines
      .map(line => line.match(/publicLogAggRouter\.(get|post|put|delete|patch)\s*\(\s*["']([^"']+)/))
      .filter((match): match is RegExpMatchArray => match !== null)
      .map(match => `${match[1]}:${match[2]}`);

    expect(publicRoutes).toHaveLength(2);
    expect(publicRoutes).toEqual(expect.arrayContaining([
      "post:/ingest",
      "get:/install-readiness",
    ]));
  });
});
