/**
 * Non-mutating launcher visibility report. No HTTP reads, credentials, ledger
 * writes, model imports, training, or host actions.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const DESTINATIONS = [
  ["Governance receipt directory", "governance-chains"],
  ["Hub PCM/native receipt readback", "hub-governance"],
  ["PCM and Nucleus evidence", "pcm4-stack"],
  ["VeriGate receipt bridge", "verigate-sovereign-bridge"],
  ["VeriGate admission preparation", "verigate-admission"],
];
export function receiptGuiLinks({ guiPort, guiBasePath = "/", composerStarted = false, unified = false }) {
  const port = Number(guiPort);
  if (!/^\d+$/.test(String(guiPort)) || !Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid Guardian GUI port.");
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(guiBasePath)) throw new Error("Invalid Guardian GUI base path.");
  return {
    schema: "gp.offline.receipt-navigation.v1", scope: "launcher-discovery-only",
    receiverAccepted: false, productionReady: false, modelPassed: false,
    links: DESTINATIONS.map(([title, suffix]) => ({
      title, url: `http://127.0.0.1:${port}${guiBasePath}${suffix}`,
    })),
    whiteLabel: unified ? `http://127.0.0.1:${port}/sovereign-wl-composer/setup` : composerStarted
      ? "http://127.0.0.1:5182/sovereign-wl-composer/setup"
      : null,
  };
}
export function renderReceiptGuiLinks(info) {
  return [
    "PCM / VeriGate receipt visibility (local account required):",
    ...info.links.map(link => `  ${link.title}: ${link.url}`),
    info.whiteLabel ? `  White-label handoff: ${info.whiteLabel}`
      : "  White-label Composer: not started by this launcher; unavailable, not an empty ledger.",
    "  Discovery only; links do not prove GUI rendering, source freshness, receiver acceptance or ledger admission.",
    "  No model passed or trained by this report. Configured AI models require exact-digest, task-specific post-training evaluation and operator approval.",
    "  A running model or prompt is not training; receipt verification never delegates trust to a model.",
  ].join("\n");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length < 3 || process.argv.length > 5) throw new Error("Usage: receipt-gui-links.mjs GUI_PORT [GUI_BASE_PATH] [composer-started|composer-unavailable]");
    const mode = process.argv[4] ?? "composer-unavailable";
    if (!["composer-started", "composer-unavailable", "composer-unified"].includes(mode)) throw new Error("Invalid Composer launch mode.");
    console.log(renderReceiptGuiLinks(receiptGuiLinks({
      guiPort: process.argv[2], guiBasePath: process.argv[3] ?? "/", composerStarted: mode === "composer-started",
      unified: mode === "composer-unified",
    })));
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
