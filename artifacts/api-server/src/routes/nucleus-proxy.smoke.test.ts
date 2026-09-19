// ── Module-integrity smoke: nucleus-proxy route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("nucleus-proxy route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./nucleus-proxy.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });

  it("exposes governed Codebook lifecycle routes and never labels Codebooks as encryption keys", async () => {
    const source = await import("node:fs/promises");
    const routeSource = await source.readFile(new URL("./nucleus-proxy.ts", import.meta.url), "utf8");
    const registrySource = await source.readFile(new URL("../services/pcm4CodebookRegistry.ts", import.meta.url), "utf8");

    expect(routeSource).toContain('"/nucleus/codebooks/status"');
    expect(routeSource).toContain('"/nucleus/codebooks/candidates"');
    expect(routeSource).toContain("requireAuth, requireSuperAdmin");
    expect(routeSource).toContain("codebook_identity_mismatch");
    expect(routeSource).toContain('"/nucleus/codebooks/:digest/acceptance-runs"');
    expect(routeSource).toContain('"/nucleus/codebooks/acceptance-runs/:acceptanceDigest/attest"');
    expect(routeSource).toContain('"/nucleus/codebooks/acceptance-runs/:acceptanceDigest/export"');
    expect(routeSource).toContain('"/nucleus/codebooks/:digest/promote"');
    expect(registrySource).toContain("codebooksAreEncryptionKeys: false");
    expect(registrySource).toContain("productionPromotionAllowed: isProduction");
    expect(registrySource).toContain("codebookModeIsProductionCertified: isProduction");
  });
});
