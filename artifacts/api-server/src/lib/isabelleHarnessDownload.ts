import fs from "node:fs";
import path from "node:path";

const RUNNER = "scripts/spiderclaw-pi/isabelle-harness.mjs";

/**
 * Resolve fixed trusted repository assets from source or bundled API locations.
 * No request paths or authentication changes. Never fall back from an explicit
 * deployment root to an unrelated checkout.
 */
export function isabelleHarnessDownload(startDirectory: string, configuredRoot?: string): string {
  const roots: string[] = [];
  if (configuredRoot) {
    roots.push(path.resolve(configuredRoot));
  } else {
    let current = path.resolve(startDirectory);
    for (let i = 0; i < 8; i++) {
      roots.push(current);
      if (path.dirname(current) === current) break;
      current = path.dirname(current);
    }
  }
  const root = roots.find((candidate) =>
    fs.existsSync(path.join(candidate, "formal/ROOT")) &&
    fs.existsSync(path.join(candidate, RUNNER)),
  );
  if (!root) throw new Error("Packaged Isabelle harness assets unavailable");
  const runner = fs.readFileSync(path.join(root, RUNNER), "utf8");
  // Standalone download: embed the local runner, not a remote executable fetch.
  return `#!/usr/bin/env bash
set -euo pipefail
command -v node >/dev/null 2>&1 || { echo "Node.js 20+ is required." >&2; exit 1; }
node --input-type=module - "$@" <<'GP_ISABELLE_EVALUATION_RUNNER'
${runner}
GP_ISABELLE_EVALUATION_RUNNER
`;
}
