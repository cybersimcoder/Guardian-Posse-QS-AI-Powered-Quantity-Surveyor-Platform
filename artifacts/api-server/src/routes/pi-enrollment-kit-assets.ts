import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const INSTALL_AGENT_COMMAND =
  'install -o root -g root -m 755 "$(dirname "$0")/pi-fleet-agent.mjs" /usr/local/sbin/pi-fleet-agent';
const EMBED_MARKER = "### EMBEDDED_PI_FLEET_AGENT_BEGIN";
const INSTALL_AGENT_LINE = new RegExp(`^${INSTALL_AGENT_COMMAND.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "gm");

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
  const matches = installer.match(INSTALL_AGENT_LINE) ?? [];
  if (matches.length !== 1) {
    throw new Error(`Pi installer agent replacement point must occur exactly once (found ${matches.length})`);
  }
  if (!installer.startsWith("#!/usr/bin/env bash\n")) {
    throw new Error("Pi installer source has an unexpected or missing bash shebang");
  }
  if (!agent.trim() || !agent.includes("pi-fleet-agent")) {
    throw new Error("Pi fleet agent source is empty or unexpected");
  }

  const embedded = installer.replace(
    INSTALL_AGENT_LINE,
    `  cat > /usr/local/sbin/pi-fleet-agent <<'${EMBED_MARKER}'\n${agent.replace(/\n$/, "")}\n${EMBED_MARKER}\n  chmod 755 /usr/local/sbin/pi-fleet-agent`,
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