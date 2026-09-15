import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "../sovereign-wl-composer/src/pages/pi-fleet.tsx"),
  "utf8",
);
const hccSource = readFileSync(resolve(process.cwd(), "src/routes/hcc.ts"), "utf8");

describe("White Label observed SovereignPi status", () => {
  it("loads the shared persisted SovereignPi heartbeat feed", () => {
    expect(source).toContain("/pi-telemetry/sovereignpi-fleet");
    expect(source).toContain("Observed SovereignPi telemetry");
  });

  it("keeps observed presence separate from workspace command authority", () => {
    expect(source).toContain("Command access remains isolated");
    expect(source).toContain("explicitly enrolled into workspace");
    expect(hccSource).toContain('if (!wlId) return res.status(400)');
    expect(hccSource).toContain("node_not_found_in_workspace");
  });
});