import crypto from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type manifestShape from "../data/sovereign-package-manifest.json";
import { runCriticalInstallDemo } from "../../../../lib/gp-meza-critical-demo/index.mjs";

type SovereignManifestShape = typeof manifestShape;
type SovereignDeliveryArtifact = {
  kind: string;
  path: string;
  sha256: string;
  platform?: string;
  architecture?: string;
  signature: {
    status: string;
    keyId?: string;
    algorithm?: string;
    detachedSignaturePath?: string;
  };
};
type SovereignManifestComponent = Omit<
  SovereignManifestShape["components"][number],
  "deliveryIntegrity"
> & {
  deliveryIntegrity: {
    integrityScope: string;
    artifacts: SovereignDeliveryArtifact[];
  };
};
export type SovereignManifest = Omit<SovereignManifestShape, "components"> & {
  components: SovereignManifestComponent[];
};
type TrustedArtifactKey = { publicKey: crypto.KeyObject; fingerprint: string };
function topLevelJsonObjectKeys(raw: string): string[] {
  const keys: string[] = []; let depth = 0, inString = false, escaped = false, start = -1;
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') {
        inString = false;
        if (depth === 1 && start >= 0) {
          let next = i + 1; while (/\s/.test(raw[next] ?? "")) next++;
          if (raw[next] === ":") keys.push(JSON.parse(raw.slice(start, i + 1)));
        }
        start = -1;
      }
    } else if (char === '"') { inString = true; start = i; }
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") depth--;
  }
  return keys;
}
export function loadSovereignArtifactTrustedKeys(raw = process.env.SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON): Map<string, TrustedArtifactKey> {
  if (!raw) return new Map();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("registry must be an object");
    const seenNames = topLevelJsonObjectKeys(raw);
    if (new Set(seenNames).size !== seenNames.length) throw new Error("duplicate key id");
    const result = new Map<string, TrustedArtifactKey>();
    for (const [keyId, configured] of Object.entries(parsed)) {
      if (!/^[A-Za-z0-9._:-]{1,120}$/.test(keyId)) throw new Error("invalid key id");
      let pem: string, pinnedFingerprint: string | undefined;
      if (typeof configured === "string") pem = configured;
      else if (configured && typeof configured === "object" && !Array.isArray(configured)) {
        const entry = configured as any;
        if (typeof entry.publicKeyPem === "string") pem = entry.publicKeyPem;
        else if (typeof entry.publicKeyPath === "string" && entry.publicKeyPath.startsWith("/")) pem = readFileSync(entry.publicKeyPath, "utf8");
        else throw new Error("trusted key needs publicKeyPem or absolute publicKeyPath");
        pinnedFingerprint = entry.sha256Fingerprint;
      } else throw new Error("invalid trusted key entry");
      const publicKey = crypto.createPublicKey(pem);
      if (publicKey.asymmetricKeyType !== "ed25519") throw new Error("trusted key is not Ed25519");
      const fingerprint = crypto.createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
      if (pinnedFingerprint !== undefined && (typeof pinnedFingerprint !== "string" || pinnedFingerprint.toLowerCase() !== fingerprint)) throw new Error("trusted key fingerprint mismatch");
      result.set(keyId, { publicKey, fingerprint });
    }
    return result;
  } catch (error: any) {
    throw new Error(`Invalid SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON: ${error.message}`);
  }
}
export function verifyExternallyTrustedEd25519(
  bytes: Buffer, material: { algorithm: unknown; keyId: unknown; signature: unknown },
  registry = loadSovereignArtifactTrustedKeys(),
): boolean {
  if (material.algorithm !== "Ed25519" || typeof material.keyId !== "string" || !material.keyId || typeof material.signature !== "string") return false;
  try {
    const key = registry.get(material.keyId);
    if (!key) return false;
    const signature = Buffer.from(material.signature, "base64");
    if (!signature.length || signature.toString("base64").replace(/=+$/, "") !== material.signature.replace(/=+$/, "")) return false;
    return crypto.verify(null, bytes, key.publicKey, signature);
  } catch { return false; }
}
/** Backward-compatible name; publicKey in material is deliberately ignored. */
export const verifyDetachedEd25519Artifact = verifyExternallyTrustedEd25519;
const manifestPath = [
  resolve(process.cwd(), "src/data/sovereign-package-manifest.json"),
  resolve(process.cwd(), "artifacts/api-server/src/data/sovereign-package-manifest.json"),
  resolve(process.cwd(), "../../artifacts/api-server/src/data/sovereign-package-manifest.json"),
  fileURLToPath(new URL("./data/sovereign-package-manifest.json", import.meta.url)),
].find(existsSync);
if (!manifestPath) throw new Error("Sovereign Package manifest is unavailable");
function approvedCanonicalWorkspaceRoot(): string {
  const configured = process.env.SOVEREIGN_CANONICAL_WORKSPACE_ROOT;
  if (!configured || !isAbsolute(configured)) throw new Error("SOVEREIGN_CANONICAL_WORKSPACE_ROOT must be an explicit absolute approved root");
  return realpathSync(configured);
}
export function resolveContainedCanonicalFile(root: string, declaredPath: string): string {
  if (typeof declaredPath !== "string" || !declaredPath || isAbsolute(declaredPath) ||
    declaredPath.split(/[\\/]/).includes("..")) throw new Error("Canonical delivery path must be a contained relative path");
  const approvedRoot = realpathSync(root);
  const target = realpathSync(resolve(approvedRoot, declaredPath));
  const fromRoot = relative(approvedRoot, target);
  if (!fromRoot || fromRoot.startsWith("..") || isAbsolute(fromRoot)) throw new Error("Canonical delivery path escapes approved workspace root");
  return target;
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as SovereignManifest;
const sharedIntegrityPath = [
  resolve(process.cwd(), manifest.sharedRuntimeDeliveryIntegrityPath),
  resolve(process.cwd(), "..", manifest.sharedRuntimeDeliveryIntegrityPath),
  resolve(process.cwd(), "../..", manifest.sharedRuntimeDeliveryIntegrityPath),
  fileURLToPath(new URL("./data/sovereign-package-shared-runtime-integrity.json", import.meta.url)),
].find(existsSync);
if (sharedIntegrityPath) {
  const sharedBytes = readFileSync(sharedIntegrityPath);
  const sharedHash = crypto.createHash("sha256").update(sharedBytes).digest("hex");
  if (sharedHash === manifest.sharedRuntimeDeliveryIntegritySha256) {
    const shared = JSON.parse(sharedBytes.toString("utf8")) as {
      integrityScope: "delivered-artifact";
      componentIds: string[];
      artifacts: SovereignManifest["components"][number]["deliveryIntegrity"]["artifacts"];
    };
    const sharedArtifactKinds = new Set(shared.artifacts.map(artifact => artifact.kind));
    for (const component of manifest.components) {
      if (!shared.componentIds.includes(component.id)) continue;
      const componentOnly = component.deliveryIntegrity.artifacts.filter(
        artifact => !sharedArtifactKinds.has(artifact.kind),
      );
      component.deliveryIntegrity = {
        integrityScope: shared.integrityScope,
        artifacts: [...shared.artifacts, ...componentOnly],
      };
    }
  }
}
export type PlanMode = "online" | "offline";
export type NetworkingMode = "none" | "discovery" | "configure";
export type NetworkingRequest = {
  mode?: NetworkingMode;
  /** A named, operator-selected device/site; never an implicit network sweep. */
  target?: string;
  operatorAcknowledged?: boolean;
  rollbackAcknowledged?: boolean;
};
export interface PlanRequest {
  mode: PlanMode;
  selectedComponentIds: string[];
  target: { platform: string; architecture: string };
  provider?: string;
  regulationPacks?: string[];
  networking?: NetworkingRequest;
  /** Compatibility spelling for API clients; the canonical plan field is networking.mode. */
  networkingMode?: NetworkingMode;
}

export type ComponentSupportMode = "shared-runtime" | "native-service" | "native-package" | "separate-desktop" | "staged" | "unsupported";

export function componentSupportStatus(
  component: SovereignManifest["components"][number],
  target: { platform: string; architecture: string },
): { supported: boolean; mode: ComponentSupportMode; detail: string } {
  const matrix = sovereignPackageManifest.supportMatrix[
    `${target.platform}/${target.architecture}` as keyof typeof sovereignPackageManifest.supportMatrix
  ] as {
    sharedRuntimeComponentIds?: readonly string[];
    nativeServiceComponentIds?: readonly string[];
    nativePackageComponentIds?: readonly string[];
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
  if (matrix?.nativeServiceComponentIds?.includes(component.id)) {
    return {
      supported: true,
      mode: "native-service",
      detail: "Delivered as a verified native service and requires live service readiness evidence.",
    };
  }
  if (matrix?.nativePackageComponentIds?.includes(component.id)) {
    return {
      supported: true,
      mode: "native-package",
      detail: "Delivered as a verified native package and activated only after its package-specific proof checks pass.",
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
        : component.deliveryMode === "native-package"
          ? "native-package"
        : component.deliveryMode === "native-service"
          ? "native-service"
        : "shared-runtime";
    return { supported: true, mode, detail: "Supported by the component delivery contract for this target." };
  }
  return {
    supported: false,
    mode: "unsupported",
    detail: `${component.name} is not supported on ${target.platform}/${target.architecture}.`,
  };
}

/** Normalizes and enforces the explicit network-device mutation boundary. */
export function resolveNetworkingContract(request: Pick<PlanRequest, "networking" | "networkingMode">) {
  const supplied = request.networking;
  if (supplied !== undefined && (!supplied || typeof supplied !== "object" || Array.isArray(supplied))) {
    throw new Error("networking must be an object");
  }
  const mode = supplied?.mode ?? request.networkingMode ?? "none";
  if (mode !== "none" && mode !== "discovery" && mode !== "configure") {
    throw new Error("networking mode must be none, discovery, or configure");
  }
  const target = supplied?.target;
  if (target !== undefined && (typeof target !== "string" || !target.trim() || target.length > 240)) {
    throw new Error("networking target must be a non-empty, bounded operator label");
  }
  if (mode === "configure") {
    if (!target?.trim()) throw new Error("networking configure mode requires an explicit target");
    if (supplied?.operatorAcknowledged !== true) throw new Error("networking configure mode requires operator acknowledgement");
    if (supplied?.rollbackAcknowledged !== true) throw new Error("networking configure mode requires rollback acknowledgement");
  } else if (target !== undefined || supplied?.operatorAcknowledged === true || supplied?.rollbackAcknowledged === true) {
    throw new Error(`networking ${mode} mode must not include device configuration acknowledgements or a target`);
  }
  return {
    mode,
    target: mode === "configure" ? target!.trim() : null,
    operatorAcknowledged: mode === "configure",
    rollbackAcknowledged: mode === "configure",
    deviceMutationAllowed: mode === "configure",
    noDeviceMutationAsserted: mode !== "configure",
  } as const;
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
  const networking = resolveNetworkingContract(request);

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
  const windowsSpiderRuntime = selectedComponents.some(component => component.id === "spiderclaw")
    ? manifest.components.find(component => component.id === "spiderclaw")?.deliveryIntegrity.artifacts.find(
      // The anchored shared delivery inventory is the sole authority for the
      // cross-platform Node bootstrap. Do not duplicate its path/hash in the
      // component manifest merely to construct the Windows installer command.
      artifact => artifact.kind === "api-bootstrap",
    )?.path.replaceAll("/", "\\")
    : undefined;
  const commandBase = request.mode === "offline"
    ? targetPlatform.id === "windows"
      ? `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\\offline\\install-sovereign-package.ps1 -Mode offline -Component ${selectedComponents.map(component => component.id).join(",")}${regulationPacks.length ? ` -RegulationPack ${regulationPacks.join(",")}` : ""}${secretReferences.length ? ` -SecretReference "${secretReferences.map(secret => `${secret}=\${${secret}_REF}`).join(",")}"` : ""}${windowsSpiderRuntime ? ` -SpiderClawExecutable "${windowsSpiderRuntime}"` : ""} -NetworkingMode ${networking.mode}${networking.target ? ` -NetworkTarget ${JSON.stringify(networking.target)}` : ""}${networking.mode === "configure" ? " -OperatorApproval -RollbackAcknowledgment" : ""} -NonInteractive`
      : `bash scripts/offline/install-sovereign-package.sh --mode offline ${selectedComponents.map(component => `--component ${component.id}`).join(" ")}${regulationPacks.map(pack => ` --regulation-pack ${pack}`).join("")}${secretReferences.map(secret => ` --secret-ref ${secret}=\${${secret}_REF}`).join("")} --networking-mode ${networking.mode}${networking.target ? ` --network-target ${JSON.stringify(networking.target)}` : ""}${networking.mode === "configure" ? " --operator-approval --rollback-acknowledgment" : ""} --non-interactive`
    : null;
  const installCommand = commandBase;
  const prepareOnlyCommand = commandBase
    ? `${commandBase}${targetPlatform.id === "windows" ? " -SkipStart" : " --skip-start"}`
    : null;
  const planContent = {
    manifestVersion: manifest.manifestVersion,
    mode: request.mode,
    networking,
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
    criticalDemonstration: runCriticalInstallDemo(),
    installCommand,
    prepareOnlyCommand,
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

/**
 * Resolve release evidence from the immutable package source, rather than from
 * values posted by a client.  Every declared delivery file is read and checked
 * against the manifest before its digest becomes a release binding.
 */
export function resolveSovereignReleaseBinding(packageId: string, componentId: string, version: string) {
  if (!packageId || !componentId || !version) throw new Error("packageId, componentId, and version are required");
  const component = sovereignPackageManifest.components.find(item => item.id === componentId);
  if (!component || component.version !== version) throw new Error("Requested package component/version is not in the canonical Sovereign manifest");
  // Components are the package boundary in the Sovereign manifest.  Accept the
  // historical package aliases only when they identify that actual component.
  if (packageId !== component.id && packageId !== "sovereign-package") {
    throw new Error("packageId does not identify the canonical component package");
  }
  const artifacts = component.deliveryIntegrity.artifacts;
  if (!artifacts.length) throw new Error("Canonical component has no immutable delivery artifacts");
  const canonicalManifestPath = manifestPath!;
  const trustedKeys = loadSovereignArtifactTrustedKeys();
  const approvedRoot = approvedCanonicalWorkspaceRoot();
  if (realpathSync(canonicalManifestPath) !== resolveContainedCanonicalFile(approvedRoot, "artifacts/api-server/src/data/sovereign-package-manifest.json")) {
    throw new Error("Loaded Sovereign manifest is not beneath the approved canonical workspace root");
  }
  const sourceArtifacts = artifacts.map(artifact => {
    let path: string;
    try { path = resolveContainedCanonicalFile(approvedRoot, artifact.path); }
    catch { throw new Error(`Manifest-declared artifact path is missing, unsafe, or escapes the canonical root: ${artifact.path}`); }
    const bytes = readFileSync(path);
    const digest = crypto.createHash("sha256").update(bytes).digest("hex");
    if (digest !== artifact.sha256) throw new Error(`Manifest-declared artifact digest mismatch: ${artifact.path}`);
    const signatureContract = artifact.signature as any;
    let signatureVerified = false;
    if (signatureContract?.status === "signed") {
      if ("publicKey" in signatureContract || "publicKeyPath" in signatureContract) throw new Error(`Manifest artifact must not provide trust authority: ${artifact.path}`);
      if (signatureContract.detachedSignaturePath !== undefined &&
        (typeof signatureContract.detachedSignaturePath !== "string" || signatureContract.detachedSignaturePath.startsWith("/") || signatureContract.detachedSignaturePath.split(/[\\/]/).includes(".."))) {
        throw new Error(`Manifest artifact signature path is unsafe: ${artifact.path}`);
      }
      const detachedSignature = typeof signatureContract.detachedSignature === "string" ? signatureContract.detachedSignature :
        typeof signatureContract.detachedSignaturePath === "string" ? readFileSync(resolveContainedCanonicalFile(approvedRoot, signatureContract.detachedSignaturePath)).toString("utf8").trim() : null;
      signatureVerified = verifyExternallyTrustedEd25519(bytes, {
        algorithm: signatureContract.algorithm, keyId: signatureContract.keyId,
        signature: detachedSignature,
      }, trustedKeys);
      if (!signatureVerified) throw new Error(`Manifest artifact signature verification failed: ${artifact.path}`);
    }
    return { kind: artifact.kind, path: artifact.path, sha256: digest, signatureStatus: artifact.signature?.status ?? "missing", signatureKeyId: artifact.signature?.keyId ?? null, signatureVerified };
  });
  const manifestBytes = readFileSync(canonicalManifestPath);
  const manifestSignature = process.env.SOVEREIGN_MANIFEST_SIGNATURE ??
    (process.env.SOVEREIGN_MANIFEST_SIGNATURE_PATH ? readFileSync(process.env.SOVEREIGN_MANIFEST_SIGNATURE_PATH, "utf8").trim() : null);
  const manifestSignatureVerified = verifyExternallyTrustedEd25519(manifestBytes, {
    algorithm: "Ed25519", keyId: process.env.SOVEREIGN_MANIFEST_SIGNING_KEY_ID,
    signature: manifestSignature,
  }, trustedKeys);
  return {
    packageId: component.id,
    componentId: component.id,
    version: component.version,
    manifestDigest: crypto.createHash("sha256").update(manifestBytes).digest("hex"),
    manifestSignatureVerified,
    artifactDigest: crypto.createHash("sha256").update(canonicalJson(sourceArtifacts)).digest("hex"),
    sourceDescriptor: { manifestPath: "src/data/sovereign-package-manifest.json", componentId: component.id, version: component.version, artifacts: sourceArtifacts },
  };
}