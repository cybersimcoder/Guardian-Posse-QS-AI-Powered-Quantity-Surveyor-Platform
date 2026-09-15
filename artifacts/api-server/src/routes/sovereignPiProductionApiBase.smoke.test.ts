import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./kojie-hub.ts", import.meta.url), "utf8");

describe("FPE and PenTest SovereignPi production API routing", () => {
  it("uses the artifact prefix only for Replit development domains", () => {
    const fpeStart = source.indexOf('target === "fpe-harvest-pi"');
    const ptexStart = source.indexOf('target === "pentest-pi-elite"');
    const nextTarget = source.indexOf('target === "pcm-signal-pi"', ptexStart);
    const fpe = source.slice(fpeStart, ptexStart);
    const ptex = source.slice(ptexStart, nextTarget);

    for (const installer of [fpe, ptex]) {
      expect(installer).toContain("replit\\\\.dev");
      expect(installer).toContain('/api-server');
      expect(installer).toContain('GP_BASE.replace(/\\\\/+$/, "")');
      expect(installer).toContain("fetch(\\`\\${API_BASE}\\${path}\\`");
      expect(installer).toContain('\\${GP_API_BASE}/api/pi-telemetry/heartbeat');
      expect(installer).toContain("telemetry:\\${accepted ? \"accepted\" : \"failed\"}");
      expect(installer).toContain("production telemetry was not accepted");
      expect(installer).toContain("journalctl -u gp-");
    }
  });
});