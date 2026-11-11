// ─── Drift guard: the web telemetry fixture matches its canonical harness run ─
//
// /guardianposse-grid/testbed/pcm-telemetry.jsonl is a DOWNLOADABLE evidence
// artifact (linked from the VeriGate page). It must stay byte-identical to the
// frozen canonical harness run it was copied from. The harness output is NOT
// reproducible (wall-clock timestamps + timestamped run_id), so we pin one run
// and mirror it via:
//   pnpm --filter @workspace/api-server run gen:telemetry-fixture
//
// If anyone re-runs the harness, hand-edits either file, or forgets to re-sync,
// this test fails loudly rather than silently serving stale "evidence".
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "../../../..");
const CANONICAL = resolve(
  ROOT,
  "testbed/nucleus-harness/out/telemetry-run-20260601-180945.jsonl",
);
const PUBLIC_COPY = resolve(
  ROOT,
  "artifacts/guardianposse-grid/public/testbed/pcm-telemetry.jsonl",
);
const REGEN =
  "Run `pnpm --filter @workspace/api-server run gen:telemetry-fixture` to re-sync the web copy.";

describe("web telemetry fixture stays locked to its canonical harness run", () => {
  it("public copy is byte-identical to the canonical harness out", () => {
    const canonical = readFileSync(CANONICAL, "utf8");
    const served = readFileSync(PUBLIC_COPY, "utf8");
    expect(served, REGEN).toBe(canonical);
  });

  it("every served line is a structurally valid, hash-chained telemetry record", () => {
    const served = readFileSync(PUBLIC_COPY, "utf8");
    const lines = served.split("\n").filter((l) => l.trim().length > 0);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const rec = JSON.parse(line) as Record<string, unknown>;
      expect(typeof rec.entry_hash).toBe("string");
      expect((rec.entry_hash as string)).toMatch(/^[0-9a-f]{64}$/);
      expect(typeof rec.prev_hash).toBe("string");
      expect(typeof rec.seq).toBe("number");
    }
  });
});
