#!/usr/bin/env node
import { rmSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * Image-size cleanup only. Production dependency staging must succeed first.
 * Node retries transient directory races; only a still-active .cache writer
 * may leave optional cache entries behind. All other cleanup errors are fatal.
 */
export function cleanupDeploymentArtifacts(targets, { remove = rmSync, warn = console.warn } = {}) {
  for (const target of targets) {
    try {
      remove(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      if (target !== ".cache" || error?.code !== "ENOTEMPTY") throw error;
      warn("[deploy] WARN: active .cache writer prevented complete cleanup after bounded retries; continuing without deleting runtime dependencies.");
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cleanupDeploymentArtifacts(process.argv.slice(2));
}
