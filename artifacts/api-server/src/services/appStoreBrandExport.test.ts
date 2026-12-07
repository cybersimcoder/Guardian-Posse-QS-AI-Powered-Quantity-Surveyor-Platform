import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { exportAppStoreBrand, appStoreBrandLimitations } from "./appStoreBrandExport.js";
import { configurationDigest, type DeploymentWorkspace } from "./customerDeployment.js";

const { validateBrand } = createRequire(import.meta.url)("../../../../scripts/offline/macos-app/mas-client/brand.cjs");
const base: DeploymentWorkspace = { slug: "harbor-ops", name: "Harbor Ops", tagline: "", primaryColor: "#11AA33",
  secondaryColor: "#ffffff", backgroundColor: "#000000", status: "active", licensedModules: [] };
const approved = (w: DeploymentWorkspace = base) => ({ ...w, approvalDigest: configurationDigest(w) });
const input = { appId: "com.harbor.jacob-client", hostedUrl: "https://harbor.example/guardianposse-grid/" };

describe("App Store brand export from an approved workspace", () => {
  it("produces a brand file that passes the App Store client's own validator", () => {
    const result = exportAppStoreBrand(approved(), input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.brand).toEqual({ id: "harbor-ops", productName: "Harbor Ops Jacob", companyName: "Harbor Ops",
      assistantName: "Jacob", appId: input.appId, hostedUrl: input.hostedUrl, accentColor: "#11aa33" });
    expect(validateBrand(result.brand).ok).toBe(true);
    expect(result.fileName).toBe("harbor-ops.json");
    expect(result.brandSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(appStoreBrandLimitations.join(" ")).toMatch(/not Apple TestFlight or App Review acceptance/);
  });

  it("blocks a workspace that has never been approved", () => {
    for (const w of [{ ...base, status: "onboarding" }, { ...base, approvalDigest: undefined }]) {
      const result = exportAppStoreBrand(w, input);
      expect(result).toMatchObject({ ok: false, status: 409, error: "workspace_not_approved" });
      if (!result.ok) expect(result.reasons[0]).toMatch(/has not been approved/);
    }
  });

  it("blocks a configuration that drifted after approval", () => {
    const result = exportAppStoreBrand({ ...approved(), primaryColor: "#222222" }, input);
    expect(result).toMatchObject({ ok: false, status: 409, error: "configuration_changed_since_approval" });
    if (!result.ok) expect(result.reasons[0]).toMatch(/changed after the last launch approval/);
  });

  it("returns the validator's plain-English reasons for invalid details", () => {
    const result = exportAppStoreBrand(approved(), { appId: "works.kojie.guardian-posse-offline", hostedUrl: "http://x.example/a?b=1" });
    expect(result).toMatchObject({ ok: false, status: 422 });
    if (!result.ok) {
      expect(result.reasons).toContain("appId must differ from the direct-download Hub app.");
      expect(result.reasons).toContain("hostedUrl must use https://.");
    }
    expect(exportAppStoreBrand(approved(), { ...input, extra: 1 })).toMatchObject({ ok: false, status: 400 });
    expect(exportAppStoreBrand(approved(), null)).toMatchObject({ ok: false, status: 400 });
  });

  it("falls back to the workspace name when the combined name exceeds Apple's 30 characters", () => {
    const w = approved({ ...base, name: "Harbor Operations Group" });
    const result = exportAppStoreBrand(w, { ...input, assistantName: "Navigator" });
    expect(result.ok && result.brand.productName).toBe("Harbor Operations Group");
    const tooLong = exportAppStoreBrand(approved({ ...base, name: "A Very Long Harbor Operations Group Name" }), input);
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.reasons).toContain("productName must be 30 characters or fewer.");
  });
});
