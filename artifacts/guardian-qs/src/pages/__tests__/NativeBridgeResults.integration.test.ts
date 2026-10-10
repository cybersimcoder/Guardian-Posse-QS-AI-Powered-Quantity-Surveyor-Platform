// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("shared native result coverage across operator screens", () => {
  for (const page of ["HubGovernance", "KojieHub", "GpRtosAiSovereignty",
    "VeriGateSovereignBridge", "SpiderclawAgentHub", "Pcm4SovereigntyStack",
    "LsoaDashboard", "NucleusKissSuite"]) {
    it(`${page} uses the same verified native feed panel`, () => {
      const source = readFileSync(path.resolve(process.cwd(), "src/pages", `${page}.tsx`), "utf8");
      expect(source.includes('from "@/components/NativeBridgeResults"')).toBe(true);
      expect(source).toMatch(/<NativeBridgeResults\b/);
    });
  }
});
