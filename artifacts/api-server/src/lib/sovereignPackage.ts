import crypto from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type manifestShape from "../data/sovereign-package-manifest.json";

export type SovereignManifest = typeof manifestShape;
const manifestPath = [
  resolve(process.cwd(), "src/data/sovereign-package-manifest.json"),
  resolve(process.cwd(), "artifacts/api-server/src/data/sovereign-package-manifest.json"),
  resolve(process.cwd(), "../../artifacts/api-server/src/data/sovereign-package-manifest.json"),
].find(existsSync);
if (!manifestPath) throw new Error("Sovereign Package manifest is unavailable");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as SovereignManifest;
export type PlanMode = "online" | "offline";
export interface PlanRequest {
  mode: PlanMode;
  selectedComponentIds: string[];
  target: { platform: string; architecture: string };
  provider?: string;
  regulationPacks?: string[];
}

export function componentSupportsTarget(
  component: SovereignManifest["components"][number],
  target: { platform: string; architecture: string },
): boolean {
  const declared = component.platforms.includes(target.platform) && component.architecture.includes(target.architecture);
  if (declared) return true;
  const matrix = sovereignPackageManifest.supportMatrix[
    `${target.platform}/${target.architecture}` as keyof typeof sovereignPackageManifest.supportMatrix
  ];
  const sharedIds = matrix?.sharedRuntimeComponentIds as readonly string[] | undefined;
  return Boolean(sharedIds?.includes(component.id));
}

/** Canonical JSON makes an install receipt reproducible independent of input key order. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function assertIds(ids: string[], allowed: Set<string>, name: string): string[] {
  const unique = [...new Set(ids)].sort();
  const invalid = unique.filter(id => !allowed.has(id));
  if (invalid.length) throw new Error(`Unknown ${name}: ${invalid.join(", ")}`);
  return unique;
}

export function buildInstallPlan(request: PlanRequest) {
  if (request.mode !== "online" && request.mode !== "offline") throw new Error("mode must be online or offline");
  if (!Array.isArray(request.selectedComponentIds) || !request.selectedComponentIds.length) {
    throw new Error("selectedComponentIds must contain at least one component");
  }
  const targetPlatform = manifest.platforms.find(platform => platform.id === request.target?.platform);
  if (!targetPlatform || !targetPlatform.architectures.includes(request.target?.architecture)) {
    throw new Error("Unsupported target platform or architecture");
  }
  // The offline launcher is Bash. Windows remains a valid target for managed
  // LSOA installation, but cannot produce an executable offline command.
  if (request.mode === "offline" && targetPlatform.id === "windows") {
    throw new Error("Offline installation is not supported on Windows because the launcher requires Bash");
  }
  const componentById = new Map(manifest.components.map(component => [component.id, component]));
  const requested = assertIds(request.selectedComponentIds, new Set(componentById.keys()), "component");
  if (request.provider !== undefined) assertIds([request.provider], new Set(manifest.providers.map(provider => provider.id)), "provider");
  const regulationPacks = assertIds(request.regulationPacks ?? [], new Set(manifest.regulationPacks.map(pack => pack.id)), "regulation pack");

  const included = new Set<string>();
  const visit = (id: string) => {
    if (included.has(id)) return;
    const component = componentById.get(id);
    if (!component) throw new Error(`Manifest dependency is missing: ${id}`);
    component.dependencies.forEach(visit);
    included.add(id);
  };
  requested.forEach(visit);
  const selectedComponents = manifest.components.filter(component => included.has(component.id));
  const unsupported = selectedComponents.find(component => !componentSupportsTarget(component, request.target));
  if (unsupported) throw new Error(`${unsupported.id} is not supported on ${targetPlatform.id}/${request.target.architecture}`);

  const requiredSettings = [...new Set(selectedComponents.flatMap(component => component.settings))].sort();
  const secretReferences = [...new Set(selectedComponents.flatMap(component => component.secretReferences))].sort();
  const prerequisites = [...new Set([
    ...manifest.requiredTools,
    `disk:${manifest.minimumDiskGb}GB`,
    `${targetPlatform.name}/${request.target.architecture}`,
  ])];
  const postInstallActions = request.mode === "offline"
    ? ["Run the returned local installer command after verifying the local bundle.", "Start services only after local readiness probes pass."]
    : ["Submit this plan to the managed installation service; no target readiness is claimed until evidence is collected."];
  const trainingPosture = selectedComponents.map(component => ({
    componentId: component.id, ...component.trainingCapability,
  }));
  const installCommand = request.mode === "offline"
    ? `bash scripts/offline/install-sovereign-package.sh --mode offline ${selectedComponents.map(component => `--component ${component.id}`).join(" ")}${regulationPacks.map(pack => ` --regulation-pack ${pack}`).join("")}${secretReferences.map(secret => ` --secret-ref ${secret}=\${${secret}_REF}`).join("")} --non-interactive --skip-start`
    : null;
  const planContent = {
    manifestVersion: manifest.manifestVersion,
    mode: request.mode,
    target: { platform: targetPlatform.id, architecture: request.target.architecture },
    selectedComponents,
    prerequisites,
    requiredSettings,
    secretReferences,
    postInstallActions,
    trainingPosture,
    readinessStatus: "planned",
    readiness: {
      status: "NOT_READY",
      detail: "This is a planned installation. No live target readiness evidence has been collected.",
    },
    installCommand,
    nextAction: request.mode === "online"
      ? "Configure and successfully test the selected customer-owned provider, then submit this plan through the approved managed deployment process."
      : "Set each NAME_REF environment variable to an operator-resolved secret reference before running the local command, then collect live readiness receipts.",
    provider: request.provider,
    regulationPacks,
  };
  return {
    planDigest: crypto.createHash("sha256").update(canonicalJson(planContent)).digest("hex"),
    ...planContent,
  };
}

export const sovereignPackageManifest = manifest;