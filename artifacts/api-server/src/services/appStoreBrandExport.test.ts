import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { appStoreDetailsReasons, exportAppStoreBrand, appStoreBrandLimitations } from "./appStoreBrandExport.js";
import { appStoreRecord, configurationDigest, parseAppStoreDetails, type DeploymentWorkspace } from "./customerDeployment.js";

const { validateBrand } = createRequire(import.meta.url)("../../../../scripts/offline/macos-app/mas-client/brand.cjs");
const base: DeploymentWorkspace = { slug: "harbor-ops", name: "Harbor Ops", tagline: "", primaryColor: "#11AA33",
  secondaryColor: "#ffffff", backgroundColor: "#000000", status: "active", licensedModules: [] };
const input = { appId: "com.harbor.jacob-client", hostedUrl: "https://harbor.example/guardianposse-grid/" };
const withDetails = (w: DeploymentWorkspace, details: Record<string, string> = input) =>
  ({ ...w, appStoreRecord: appStoreRecord(parseAppStoreDetails(details)!) });
const approved = (w: DeploymentWorkspace = withDetails(base)) => ({ ...w, approvalDigest: configurationDigest(w) });

describe("App Store brand export from an approved workspace", () => {
  it("produces a brand file from saved, approved details that passes the client's own validator", () => {
    const result = exportAppStoreBrand(approved(), {});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.brand).toEqual({ id: "harbor-ops", productName: "Harbor Ops Jacob", companyName: "Harbor Ops",
      assistantName: "Jacob", appId: input.appId, hostedUrl: input.hostedUrl, accentColor: "#11aa33", signInOrigins: [] });
    expect(validateBrand(result.brand).ok).toBe(true);
    expect(result.fileName).toBe("harbor-ops.json");
    expect(result.brandSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(exportAppStoreBrand(approved(), null).ok).toBe(true);
    expect(appStoreBrandLimitations.join(" ")).toMatch(/not Apple TestFlight or App Review acceptance/);
  });

  it("refuses export-time values instead of the saved details", () => {
    for (const body of [input, { appId: "com.other.client" }, [], "x"]) {
      expect(exportAppStoreBrand(approved(), body)).toMatchObject({ ok: false, status: 400, error: "export_takes_saved_details_only" });
    }
  });

  it("blocks a workspace that has never been approved", () => {
    for (const w of [{ ...withDetails(base), status: "onboarding" }, { ...withDetails(base), approvalDigest: undefined }]) {
      const result = exportAppStoreBrand(w, {});
      expect(result).toMatchObject({ ok: false, status: 409, error: "workspace_not_approved" });
      if (!result.ok) expect(result.reasons[0]).toMatch(/has not been approved/);
    }
  });

  it("blocks an approved workspace with no saved App Store details", () => {
    const result = exportAppStoreBrand(approved(base), {});
    expect(result).toMatchObject({ ok: false, status: 409, error: "app_store_details_not_saved" });
  });

  it("puts the App Store details in the approval digest, so changing them needs a new approval", () => {
    expect(configurationDigest(withDetails(base))).not.toBe(configurationDigest(base));
    const w = approved();
    for (const changed of [{ ...input, appId: "com.harbor.other-client" }, { ...input, hostedUrl: "https://harbor.example/" },
      { ...input, assistantName: "Navigator" }]) {
      const drifted = { ...w, appStoreRecord: appStoreRecord(parseAppStoreDetails(changed)!) };
      expect(configurationDigest(drifted)).not.toBe(w.approvalDigest);
      expect(exportAppStoreBrand(drifted, {})).toMatchObject({ ok: false, status: 409, error: "configuration_changed_since_approval" });
    }
    const result = exportAppStoreBrand({ ...w, primaryColor: "#222222" }, {});
    expect(result).toMatchObject({ ok: false, status: 409, error: "configuration_changed_since_approval" });
    if (!result.ok) expect(result.reasons[0]).toMatch(/changed after the last launch approval/);
  });

  it("checks details with the validator's plain-English reasons before they are saved", () => {
    const bad = parseAppStoreDetails({ appId: "works.kojie.guardian-posse-offline", hostedUrl: "http://x.example/a?b=1" })!;
    const reasons = appStoreDetailsReasons(base, bad);
    expect(reasons).toContain("appId must differ from the direct-download Hub app.");
    expect(reasons).toContain("hostedUrl must use https://.");
    expect(appStoreDetailsReasons(base, parseAppStoreDetails(input)!)).toEqual([]);
    // Name problems belong to branding, not to the saved App Store details.
    expect(appStoreDetailsReasons({ ...base, name: "A Very Long Harbor Operations Group Name" }, parseAppStoreDetails(input)!)).toEqual([]);
    expect(parseAppStoreDetails({ ...input, extra: 1 })).toBeNull();
    expect(parseAppStoreDetails({ ...input, appId: 5 })).toBeNull();
    expect(parseAppStoreDetails(null)).toBeNull();
    expect(parseAppStoreDetails({ ...input, assistantName: "  " })?.assistantName).toBe("Jacob");
  });

  it("falls back to the workspace name when the combined name exceeds Apple's 30 characters", () => {
    const w = approved(withDetails({ ...base, name: "Harbor Operations Group" }, { ...input, assistantName: "Navigator" }));
    const result = exportAppStoreBrand(w, {});
    expect(result.ok && result.brand.productName).toBe("Harbor Operations Group");
    const tooLong = exportAppStoreBrand(approved(withDetails({ ...base, name: "A Very Long Harbor Operations Group Name" })), {});
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.reasons).toContain("productName must be 30 characters or fewer.");
  });
});
