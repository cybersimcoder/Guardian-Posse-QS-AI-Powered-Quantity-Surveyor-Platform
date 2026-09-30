// ── Module-integrity smoke: spiderclaw-field route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("spiderclaw-field route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./spiderclaw-field.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });

  it.each([
    [false, false, 1, "prerequisites-missing"],
    [true, false, 2, "keys-not-detected"],
    [false, true, 3, "model-not-detected"],
    [true, true, 4, "prerequisites-detected"],
  ])("reports detected prerequisites without implying action (%s, %s)", async (model, keys, phase, label) => {
    const { derivePhase } = await import("./spiderclaw-field.js");
    const result = derivePhase(model, keys);
    expect(result.phase).toBe(phase);
    expect(result.label).toBe(label);
    expect(result.description).not.toMatch(/online|ready|launched|pulling|generating/i);
    if (phase === 4) expect(result.description).toMatch(/activation and enforcement not verified/);
  });
});
