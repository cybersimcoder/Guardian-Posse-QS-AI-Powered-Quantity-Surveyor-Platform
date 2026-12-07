import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { SaveCustomerDeploymentProfileBody } from "@workspace/api-zod";
import { z } from "zod";

export type DeploymentConfig = z.infer<typeof SaveCustomerDeploymentProfileBody>;
export type DeploymentWorkspace = {
  slug: string; name: string; tagline: string;
  primaryColor: string; secondaryColor: string; backgroundColor: string;
  status: string; licensedModules: string[]; role?: string;
  deploymentRecord?: unknown; appStoreRecord?: unknown; approvalDigest?: string;
};
/** Saved Mac App Store details. Part of the approved configuration once saved. */
export type AppStoreDetails = { appId: string; hostedUrl: string; assistantName: string };


const productNames: Record<string, string> = {
  nucleus: "Nucleus compression", communications: "Secure communications", storage: "Secure storage",
  projects: "Nuclear projects", calculators: "Nuclear calculators",
  evidence: "Evidence", governance: "Governance", "home-monitoring": "Home device monitoring",
};
const targetNames: Record<string, string> = {
  cloud: "Cloud workspace", "data-center": "Data-center host", computer: "Local computer",
  "pi-1": "Sovereign Pi 1", "collector-pi": "Dedicated SpiderClaw collector",
};
const presets = [
  { id: "nucleus", name: "Nucleus Only", description: "Compression operations for data-center teams.", products: ["nucleus"], targets: ["data-center"], optionalProducts: [], optionalTargets: [] },
  { id: "secure", name: "Secure Comms + Storage", description: "Private project communications and authorized storage.", products: ["communications", "storage"], targets: ["cloud"], optionalProducts: [], optionalTargets: [] },
  { id: "nuclear", name: "Nuclear Engineering", description: "Projects, calculations, evidence and governance in one workspace.", products: ["projects", "calculators", "evidence", "governance"], targets: ["computer"], optionalProducts: ["nucleus", "communications", "storage"], optionalTargets: ["cloud", "pi-1", "collector-pi"] },
  { id: "home", name: "Home · Computer + Pi", description: "Local device visibility with just one computer and one Pi.", products: ["home-monitoring"], targets: ["computer", "pi-1"], optionalProducts: [], optionalTargets: [] },
] as const;

export function parseDeployment(value: unknown): DeploymentConfig | null {
  const input = SaveCustomerDeploymentProfileBody.strict().safeParse(value);
  if (!input.success) return null;
  const { profileId, products, targets } = input.data;
  const preset = presets.find(p => p.id === profileId)!;
  const canonical = (values: string[], required: readonly string[], optional: readonly string[]) =>
    new Set(values).size === values.length && required.every(id => values.includes(id)) &&
    values.every(id => required.includes(id) || optional.includes(id));
  if (!canonical(products, preset.products, preset.optionalProducts) ||
      !canonical(targets, preset.targets, preset.optionalTargets)) return null;
  return { profileId, products: [...products].sort(), targets: [...targets].sort() };
}

export function deploymentFromRecord(value: unknown): DeploymentConfig | null {
  if (value == null) return null;
  const record = value as { version?: unknown; configuration?: unknown };
  const config = record.version === 1 ? parseDeployment(record.configuration) : null;
  if (!config) throw new Error("Invalid persisted deployment profile");
  return config;
}

const appStoreKeys = ["appId", "hostedUrl", "assistantName"] as const;
/** Strict shape check for App Store details; the client validator checks content. */
export function parseAppStoreDetails(value: unknown): AppStoreDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !(appStoreKeys as readonly string[]).includes(key))) return null;
  if (appStoreKeys.some(key => key in input && (typeof input[key] !== "string" || (input[key] as string).length > 200))) return null;
  const text = (key: string) => typeof input[key] === "string" ? (input[key] as string).trim() : "";
  return { appId: text("appId"), hostedUrl: text("hostedUrl"), assistantName: text("assistantName") || "Jacob" };
}
export function appStoreRecord(details: AppStoreDetails) { return { version: 1, appStore: details }; }
export function appStoreFromRecord(value: unknown): AppStoreDetails | null {
  if (value == null) return null;
  const record = value as { version?: unknown; appStore?: unknown };
  const details = record.version === 1 ? parseAppStoreDetails(record.appStore) : null;
  if (!details) throw new Error("Invalid persisted App Store details");
  return details;
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(row[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function deploymentRecord(configuration: DeploymentConfig) { return { version: 1, configuration }; }
export function configurationSnapshot(w: DeploymentWorkspace) {
  const deployment = deploymentFromRecord(w.deploymentRecord);
  const appStore = appStoreFromRecord(w.appStoreRecord);
  return { slug: w.slug, name: w.name, tagline: w.tagline, primaryColor: w.primaryColor,
    secondaryColor: w.secondaryColor, backgroundColor: w.backgroundColor, licensedModules: w.licensedModules,
    ...(deployment ? { deployment: deploymentRecord(deployment) } : {}),
    // Only present once saved, so digests of workspaces without App Store details are unchanged.
    ...(appStore ? { appStore: appStoreRecord(appStore) } : {}) };
}
export const configurationDigest = (w: DeploymentWorkspace) =>
  createHash("sha256").update(canonicalJson(configurationSnapshot(w))).digest("hex");

export const deploymentWorkspaceFields = `slug,name,tagline,primary_color AS "primaryColor",
  secondary_color AS "secondaryColor",bg_color AS "backgroundColor",status,licensed_modules AS "licensedModules"`;
export const deploymentApprovalFields = `
  (SELECT details FROM white_label_customer_audit WHERE partner_slug=$1 AND action='workspace_deployment_saved'
   ORDER BY id DESC LIMIT 1) AS "deploymentRecord",
  (SELECT details FROM white_label_customer_audit WHERE partner_slug=$1 AND action='workspace_app_store_saved'
   ORDER BY id DESC LIMIT 1) AS "appStoreRecord",
  (SELECT details->>'configurationDigest' FROM white_label_customer_audit
   WHERE partner_slug=$1 AND action='workspace_launch_approved' ORDER BY id DESC LIMIT 1) AS "approvalDigest"`;
export const readDeploymentWorkspace = async (slug: string, db: Pick<typeof pool, "query"> = pool) =>
  (await db.query<DeploymentWorkspace>(
    `SELECT ${deploymentWorkspaceFields},${deploymentApprovalFields}
     FROM white_label_partners WHERE slug=$1 AND status IN ('active','onboarding')`, [slug],
  )).rows[0];

const adapters: Record<string, string> = {
  nucleus: "Governed data and video compression console; execution target reported in the console",
  communications: "Workspace project communications",
  evidence: "Workspace evidence and source observations",
  governance: "Workspace governance records",
  "home-monitoring": "Assigned-device observations",
  projects: "Guardian QS project console; destination permissions apply",
  calculators: "Kojie Tools nuclear suite; destination permissions apply",
};
const unavailable: Record<string, string> = {
  storage: "No tenant-bound secure storage adapter is connected to this workspace. Communications retention is not a file vault.",
};

export function productAuthorized(w: DeploymentWorkspace, product: string, allowLegacy = false) {
  const config = deploymentFromRecord(w.deploymentRecord);
  if (!config) return allowLegacy;
  return w.status === "active" && w.approvalDigest === configurationDigest(w) &&
    config.products.includes(product) && Array.isArray(w.licensedModules) && w.licensedModules.includes(product) &&
    Object.hasOwn(adapters, product);
}

export function deploymentView(w: DeploymentWorkspace) {
  const configuration = deploymentFromRecord(w.deploymentRecord);
  const approved = w.status === "active" && w.approvalDigest === configurationDigest(w);
  return { version: 1 as const, workspaceSlug: w.slug, configuration, presets, productNames, targetNames, approved,
    products: (configuration?.products ?? []).map(id => {
      const entitled = Array.isArray(w.licensedModules) && w.licensedModules.includes(id);
      const roleDenied = id === "nucleus" && w.role === "viewer";
      const canOpen = !roleDenied && productAuthorized(w, id);
      return { id, name: productNames[id]!, entitled, canOpen,
        reason: unavailable[id] ?? (!entitled ? "No product entitlement is attached to this workspace."
          : !approved ? "A superuser must approve the current configuration."
            : roleDenied ? "An operator role is required to run compression." : adapters[id]!),
        installation: "No product installation asserted",
        runtime: canOpen ? "Operations surface available; runtime not attested" : "Not opened",
        readiness: "Not verified",
      };
    }),
  };
}
