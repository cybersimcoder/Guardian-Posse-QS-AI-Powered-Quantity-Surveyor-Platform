import { createHash } from "node:crypto";
// The Mac App Store client's own validator: an exported file must pass exactly
// the check `mas-build.mjs --brand <id>` applies before packaging.
import masBrand from "../../../../scripts/offline/macos-app/mas-client/brand.cjs";
import { configurationDigest, type DeploymentWorkspace } from "./customerDeployment.js";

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

const inputKeys = ["appId", "hostedUrl", "assistantName"];

export const appStoreBrandLimitations = [
  "Launch approval is an administrative Guardian Posse record. It is not Apple TestFlight or App Review acceptance.",
  "Submit each white-label client from the customer's own Apple developer account (App Review Guideline 4.2.6).",
  "The workspace name and primary color come from the approved configuration; the bundle ID, hosted address and assistant name are entered at export and recorded in the export audit entry.",
];

/**
 * Build a Mac App Store brand file from an approved workspace. Blocks unless the
 * latest launch approval matches the current saved configuration, and returns
 * the client validator's own plain-English reasons when the result is invalid.
 */
export function exportAppStoreBrand(workspace: DeploymentWorkspace, body: unknown): AppStoreBrandExport {
  if (workspace.status !== "active" || !workspace.approvalDigest) {
    return { ok: false, status: 409, error: "workspace_not_approved", reasons: [
      "This workspace has not been approved for launch yet. A superuser must approve the saved configuration before an App Store brand file can be exported.",
    ] };
  }
  const current = configurationDigest(workspace);
  if (workspace.approvalDigest !== current) {
    return { ok: false, status: 409, error: "configuration_changed_since_approval", reasons: [
      "The saved branding or deployment profile changed after the last launch approval. Approve the current configuration again before exporting.",
    ] };
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  const unknown = input ? Object.keys(input).filter(key => !inputKeys.includes(key)) : [];
  if (!input || unknown.length || inputKeys.some(key => key in input && (typeof input[key] !== "string" || (input[key] as string).length > 200))) {
    return { ok: false, status: 400, error: "invalid_app_store_details", reasons: [
      unknown.length ? `Unexpected field: ${unknown.join(", ")}.` : "Provide the bundle ID, hosted address and assistant name as text.",
    ] };
  }
  const companyName = workspace.name.trim();
  const assistantName = typeof input.assistantName === "string" && input.assistantName.trim() ? input.assistantName.trim() : "Jacob";
  const combined = `${companyName} ${assistantName}`;
  const candidate = {
    id: workspace.slug,
    // Apple shows at most 30 characters; fall back to the workspace name alone.
    productName: combined.length <= 30 ? combined : companyName,
    companyName,
    assistantName,
    appId: typeof input.appId === "string" ? input.appId.trim() : "",
    hostedUrl: typeof input.hostedUrl === "string" ? input.hostedUrl.trim() : "",
    accentColor: workspace.primaryColor.toLowerCase(),
  };
  const result = validateBrand(candidate);
  if (!result.ok) return { ok: false, status: 422, error: "app_store_brand_not_valid", reasons: result.reasons };
  const brand = Object.fromEntries(BRAND_FIELDS.map(key => [key, result.brand[key]])) as AppStoreBrand;
  const fileText = `${JSON.stringify(brand, null, 2)}\n`;
  return { ok: true, brand, fileName: `${brand.id}.json`, approvalDigest: current,
    brandSha256: createHash("sha256").update(fileText).digest("hex") };
}
