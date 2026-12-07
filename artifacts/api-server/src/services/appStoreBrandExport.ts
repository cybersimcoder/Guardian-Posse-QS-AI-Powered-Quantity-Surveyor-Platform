import { createHash } from "node:crypto";
// The Mac App Store client's own validator: an exported file must pass exactly
// the check `mas-build.mjs --brand <id>` applies before packaging.
import masBrand from "../../../../scripts/offline/macos-app/mas-client/brand.cjs";
import { appStoreFromRecord, configurationDigest, type AppStoreDetails, type DeploymentWorkspace } from "./customerDeployment.js";

type BrandValidation = { ok: true; brand: Record<string, string> } | { ok: false; reasons: string[] };
const { BRAND_FIELDS, validateBrand } = masBrand as {
  BRAND_FIELDS: readonly string[];
  validateBrand(input: unknown): BrandValidation;
};

export type AppStoreBrand = {
  id: string; productName: string; companyName: string; assistantName: string;
  appId: string; hostedUrl: string; accentColor: string;
};
export type AppStoreBrandExport =
  | { ok: true; brand: AppStoreBrand; fileName: string; brandSha256: string; approvalDigest: string }
  | { ok: false; status: 400 | 409 | 422; error: string; reasons: string[] };

export const appStoreBrandLimitations = [
  "Launch approval is an administrative Guardian Posse record. It is not Apple TestFlight or App Review acceptance.",
  "Submit each white-label client from the customer's own Apple developer account (App Review Guideline 4.2.6).",
  "Every value in the brand file (workspace name, primary color, bundle ID, hosted address and assistant name) comes from the saved configuration covered by the launch approval digest.",
];

function brandCandidate(workspace: DeploymentWorkspace, details: AppStoreDetails) {
  const companyName = workspace.name.trim();
  const combined = `${companyName} ${details.assistantName}`;
  return {
    id: workspace.slug,
    // Apple shows at most 30 characters; fall back to the workspace name alone.
    productName: combined.length <= 30 ? combined : companyName,
    companyName,
    assistantName: details.assistantName,
    appId: details.appId,
    hostedUrl: details.hostedUrl,
    accentColor: workspace.primaryColor.toLowerCase(),
  };
}

/**
 * Check App Store details before they are saved on the workspace. Returns the
 * client validator's plain-English reasons for the saved fields only; name
 * and color problems are reported at export, where they can be fixed through branding.
 */
export function appStoreDetailsReasons(workspace: DeploymentWorkspace, details: AppStoreDetails): string[] {
  const result = validateBrand(brandCandidate(workspace, details));
  return result.ok ? [] : result.reasons.filter(reason => /^(appId|hostedUrl|assistantName)\b/.test(reason));
}

/**
 * Build a Mac App Store brand file from an approved workspace. Blocks unless the
 * latest launch approval matches the current saved configuration (which
 * includes the saved App Store details), and returns the client validator's
 * own plain-English reasons when the result is invalid. Export accepts no
 * caller-supplied values.
 */
export function exportAppStoreBrand(workspace: DeploymentWorkspace, body: unknown): AppStoreBrandExport {
  const input = body == null ? {} : body;
  if (typeof input !== "object" || Array.isArray(input) || Object.keys(input).length) {
    return { ok: false, status: 400, error: "export_takes_saved_details_only", reasons: [
      "Export uses only the saved, approved App Store details. Save the bundle ID, hosted address and assistant name on the workspace, approve the configuration, then export.",
    ] };
  }
  if (workspace.status !== "active" || !workspace.approvalDigest) {
    return { ok: false, status: 409, error: "workspace_not_approved", reasons: [
      "This workspace has not been approved for launch yet. A superuser must approve the saved configuration before an App Store brand file can be exported.",
    ] };
  }
  const current = configurationDigest(workspace);
  if (workspace.approvalDigest !== current) {
    return { ok: false, status: 409, error: "configuration_changed_since_approval", reasons: [
      "The saved branding, deployment profile or App Store details changed after the last launch approval. Approve the current configuration again before exporting.",
    ] };
  }
  const details = appStoreFromRecord(workspace.appStoreRecord);
  if (!details) {
    return { ok: false, status: 409, error: "app_store_details_not_saved", reasons: [
      "No App Store details are saved on this workspace. Save the bundle ID, hosted address and assistant name, then approve the configuration again.",
    ] };
  }
  const result = validateBrand(brandCandidate(workspace, details));
  if (!result.ok) return { ok: false, status: 422, error: "app_store_brand_not_valid", reasons: result.reasons };
  const brand = Object.fromEntries(BRAND_FIELDS.map(key => [key, result.brand[key]])) as AppStoreBrand;
  const fileText = `${JSON.stringify(brand, null, 2)}\n`;
  return { ok: true, brand, fileName: `${brand.id}.json`, approvalDigest: current,
    brandSha256: createHash("sha256").update(fileText).digest("hex") };
}
