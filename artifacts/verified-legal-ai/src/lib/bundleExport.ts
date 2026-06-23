// ─── Verifiable Compliance Bundle — offline export (Invention #11) ────────────
//
// Serializes a run's VerifiableBundle into a self-describing JSON file that an
// auditor can re-verify entirely outside this app, with no server calls. The
// envelope carries the full commitment scheme (leaf/node/chain prefixes and the
// genesis sentinel) so the standalone verifier never has to hardcode anything —
// everything it needs to recompute the leaf/node/chain hashes travels in the
// file itself.

import { CHAIN_PREFIX, CHAIN_GENESIS } from "./bundleVerify";
import type { VerifiableBundle } from "./api";

export const BUNDLE_EXPORT_FORMAT = "verified-legal-ai/compliance-bundle";
export const BUNDLE_EXPORT_VERSION = "1";

export interface BundleExport {
  format: typeof BUNDLE_EXPORT_FORMAT;
  formatVersion: string;
  exportedAt: string;
  /** Optional run identifier, when the bundle came from a persisted run. */
  runId?: string;
  /**
   * The full commitment scheme. leafPrefix/nodePrefix also live on the bundle;
   * chainPrefix/genesis are added here so chain verification is data-driven too.
   */
  scheme: {
    leafPrefix: string;
    nodePrefix: string;
    chainPrefix: string;
    genesis: string;
  };
  /** How to re-verify this file independently. */
  howToVerify: string;
  bundle: VerifiableBundle;
}

export function buildBundleExport(bundle: VerifiableBundle, runId?: string): BundleExport {
  return {
    format: BUNDLE_EXPORT_FORMAT,
    formatVersion: BUNDLE_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    ...(runId ? { runId } : {}),
    scheme: {
      leafPrefix: bundle.leafPrefix,
      nodePrefix: bundle.nodePrefix,
      chainPrefix: CHAIN_PREFIX,
      genesis: CHAIN_GENESIS,
    },
    howToVerify:
      "Open verify-bundle.html in any browser (offline) and load this file, " +
      "or run: node scripts/verify-bundle.mjs <this-file>. Both recompute all " +
      "leaf/node/chain hashes locally and confirm inclusion against the root " +
      "with no server calls.",
    bundle,
  };
}

/** Trigger a browser download of the bundle as a pretty-printed JSON file. */
export function downloadBundle(bundle: VerifiableBundle, runId?: string): void {
  const payload = buildBundleExport(bundle, runId);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = payload.exportedAt.replace(/[:.]/g, "-");
  a.href = url;
  a.download = `compliance-bundle-${runId ?? bundle.root.slice(0, 12)}-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
