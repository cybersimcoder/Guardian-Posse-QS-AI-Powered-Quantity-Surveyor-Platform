import { afterEach, expect, it, vi } from "vitest";
import { assertHubIntelligenceEgress, hubIntelligenceMode } from "./hubIntelligencePolicy.js";
afterEach(() => vi.unstubAllEnvs());
function offline() {
  vi.stubEnv("NODE_ROLE", "hub"); vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
  vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "offline");
}
it("offline all-in-one blocks existing GP and OT intelligence pipelines but retains local inference", () => {
  offline();
  expect(() => assertHubIntelligenceEgress("https://gpcybersecurity.com/api/relay/manifest")).toThrow("offline");
  expect(() => assertHubIntelligenceEgress("https://otcomply.com/api/spiderclaw/heartbeat")).toThrow("offline");
  expect(() => assertHubIntelligenceEgress("http://localhost:11434/api/generate")).not.toThrow();
});
it("misspelled modes fail closed for intelligence without globally disabling unrelated products", () => {
  offline(); vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "ofline");
  expect(hubIntelligenceMode()).toBe("blocked");
  expect(() => assertHubIntelligenceEgress("https://gpcybersecurity.com/api/relay/manifest")).toThrow("unavailable");
  vi.stubEnv("NODE_ROLE", "cloud");
  expect(() => assertHubIntelligenceEgress("https://gpcybersecurity.com/api/relay/manifest")).not.toThrow();
});
it("opportunistic mode allows existing transport without upgrading receiver or execution authority", () => {
  offline(); vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "opportunistic");
  expect(() => assertHubIntelligenceEgress("https://gpcybersecurity.com/api/relay/manifest")).not.toThrow();
});