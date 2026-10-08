import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EMBED_MARKER = "### EMBEDDED_PI_FLEET_AGENT_BEGIN";
const INSTALL_AGENT_STAGE = /^  # PI_FLEET_AGENT_STAGE_BEGIN\n[\s\S]*?^  # PI_FLEET_AGENT_STAGE_END$/gm;

export interface EnrollmentKitAssetPaths {
  agent: string;
  installer: string;
}

/** Resolve only the deterministic assets shipped alongside the built dist entry/chunks. */
export function enrollmentKitAssetPaths(moduleUrl: string): EnrollmentKitAssetPaths {
  const moduleDir = path.dirname(fileURLToPath(moduleUrl));
  const assetDir = path.join(moduleDir, "pi-telemetry-kit");
  return {
    agent: path.join(assetDir, "pi-fleet-agent.mjs"),
    installer: path.join(assetDir, "install-pi-fleet-agent.sh"),
  };
}

function developmentSourceAssetPaths(moduleUrl: string): EnrollmentKitAssetPaths | undefined {
  const modulePath = path.resolve(fileURLToPath(moduleUrl));
  if (!/(?:^|[\\/])src[\\/]routes[\\/]pi-telemetry\.(?:ts|js)$/.test(modulePath)) {
    return undefined;
  }

  const sourceDir = path.resolve(path.dirname(modulePath), "../../../../scripts/pi-telemetry");
  return {
    agent: path.join(sourceDir, "pi-fleet-agent.mjs"),
    installer: path.join(sourceDir, "install-pi-fleet-agent.sh"),
  };
}

/**
 * Build the self-contained installer, refusing source drift instead of serving
 * a script whose agent-install step was not replaced.
 */
export function createEnrollmentKit(agent: string, installer: string): Buffer {
  const matches = installer.match(INSTALL_AGENT_STAGE) ?? [];
  if (matches.length !== 1) {
    throw new Error(`Pi installer agent replacement point must occur exactly once (found ${matches.length})`);
  }
  if (!installer.startsWith("#!/usr/bin/env bash\n")) {
    throw new Error("Pi installer source has an unexpected or missing bash shebang");
  }
  if (!agent.trim() || !agent.includes("pi-fleet-agent")) {
    throw new Error("Pi fleet agent source is empty or unexpected");
  }
  if (agent.split(/\r?\n/).includes(EMBED_MARKER)) {
    throw new Error("Pi fleet agent contains the reserved embedding delimiter");
  }
  if (!matches[0].includes('local agent_source="$(dirname "${BASH_SOURCE[0]}")/pi-fleet-agent.mjs"') ||
      !matches[0].includes('"$agent_source" "$staged_agent"')) {
    throw new Error("Pi installer staging contract drifted");
  }

  const embedded = installer.replace(
    INSTALL_AGENT_STAGE,
    `  if ! cat > "$staged_agent" <<'${EMBED_MARKER}'\n${agent.replace(/\n$/, "")}\n${EMBED_MARKER}\n  then\n    rm -f "$staged_config" "$staged_agent"\n    echo "Embedded Pi fleet payload staging failed" >&2\n    return 1\n  fi\n  if ! chmod 755 "$staged_agent"; then\n    rm -f "$staged_config" "$staged_agent"\n    return 1\n  fi`,
  );
  return Buffer.from(embedded, "utf8");
}

/** Production reads dist only; source lookup is explicitly scoped to tsx development. */
export function readEnrollmentKit(moduleUrl: string): Buffer {
  // tsx development runs directly from src/routes before dist exists. Restrict
  // this source path to the development env and the telemetry route's source
  // URL; built/production modules always require their colocated dist assets.
  const assets = process.env.NODE_ENV === "development"
    ? developmentSourceAssetPaths(moduleUrl) ?? enrollmentKitAssetPaths(moduleUrl)
    : enrollmentKitAssetPaths(moduleUrl);
  const agent = fs.readFileSync(assets.agent, "utf8");
  const installer = fs.readFileSync(assets.installer, "utf8");
  return createEnrollmentKit(agent, installer);
}