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

export type ComponentSupportMode = "shared-runtime" | "separate-desktop" | "staged" | "unsupported";

export function componentSupportStatus(
  component: SovereignManifest["components"][number],
  target: { platform: string; architecture: string },
): { supported: boolean; mode: ComponentSupportMode; detail: string } {
  const matrix = sovereignPackageManifest.supportMatrix[
    `${target.platform}/${target.architecture}` as keyof typeof sovereignPackageManifest.supportMatrix
  ] as {
    sharedRuntimeComponentIds?: readonly string[];
    separateDesktopComponentIds?: readonly string[];
    stagedComponentIds?: readonly string[];
    unsupportedComponentIds?: readonly string[];
    detail?: string;
  } | undefined;
  if (matrix?.unsupportedComponentIds?.includes(component.id)) {
    return {
      supported: false,
      mode: "unsupported",
      detail: `${component.name} has no verified ${target.platform}/${target.architecture} delivery and readiness path.`,
    };
  }
  if (matrix?.sharedRuntimeComponentIds?.includes(component.id)) {
    return {
      supported: true,
      mode: "shared-runtime",
      detail: "Activates through the identity-bound shared runtime supervisor.",
    };
  }
  if (matrix?.separateDesktopComponentIds?.includes(component.id)) {
    return {
      supported: true,
      mode: "separate-desktop",
      detail: "Delivered and verified as a separate desktop package; it does not replace the shared runtime.",
    };
  }
  if (matrix?.stagedComponentIds?.includes(component.id)) {
    return {
      supported: true,
      mode: "staged",
      detail: "The verified package can be staged, but host-level activation remains a separate operator action.",
    };
  }
  const declared = component.platforms.includes(target.platform) && component.architecture.includes(target.architecture);
  if (declared) {
    const mode: ComponentSupportMode = component.deliveryMode === "desktop-archive"
      ? "separate-desktop"
      : component.deliveryMode === "package-archive"
        ? "staged"
        : "shared-runtime";
    return { supported: true, mode, detail: "Supported by the component delivery contract for this target." };
  }
  return {
    supported: false,
    mode: "unsupported",
    detail: `${component.name} is not supported on ${target.platform}/${target.architecture}.`,
  };
}

export function componentSupportsTarget(
  component: SovereignManifest["components"][number],
  target: { platform: string; architecture: string },
): boolean {
  return componentSupportStatus(component, target).supported;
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
    targetPlatform.id === "windows" ? "powershell:5.1+" : "bash",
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
    ? targetPlatform.id === "windows"
      ? `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\\offline\\install-sovereign-package.ps1 -Mode offline -Component ${selectedComponents.map(component => component.id).join(",")}${regulationPacks.length ? ` -RegulationPack ${regulationPacks.join(",")}` : ""}${secretReferences.length ? ` -SecretReference "${secretReferences.map(secret => `${secret}=\${${secret}_REF}`).join(",")}"` : ""} -NonInteractive -SkipStart`
      : `bash scripts/offline/install-sovereign-package.sh --mode offline ${selectedComponents.map(component => `--component ${component.id}`).join(" ")}${regulationPacks.map(pack => ` --regulation-pack ${pack}`).join("")}${secretReferences.map(secret => ` --secret-ref ${secret}=\${${secret}_REF}`).join("")} --non-interactive --skip-start`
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