/**
 * Read-only source inventory and lexical wiring checks.
 * Not a signature verifier, installer, functional test or target attestation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

export const PAGES = ["HubGovernance", "KojieHub", "GpRtosAiSovereignty",
  "VeriGateSovereignBridge", "SpiderclawAgentHub", "Pcm4SovereigntyStack",
  "LsoaDashboard", "NucleusKissSuite"];
export const FILES = [
  "scripts/offline/check-gp-rtos-bridge-handoff.mjs",
  "scripts/offline/test-gp-rtos-bridge-handoff.mjs",
  "native/gp-rtos-harness/service/gp_rtos_service.c",
  ...["contract", "process", "projection"].map(n => `scripts/offline/gp-rtos-bridge-${n}.mjs`),
  "scripts/offline/gp-rtos-mac-hub-bridge.mjs",
  "scripts/offline/gp-rtos-mac-timing-producer.mjs",
  "scripts/offline/gp-rtos-timing-contract.mjs",
  "scripts/offline/test-gp-rtos-mac-hub-bridge.mjs",
  "artifacts/api-server/src/lib/native-bridge-results.ts",
  "artifacts/api-server/src/lib/local-governor.ts",
  "artifacts/api-server/src/routes/local-governor.ts",
  "artifacts/api-server/src/routes/index.ts",
  "artifacts/guardian-qs/src/hooks/use-native-bridge-results.ts",
  "artifacts/guardian-qs/src/components/NativeBridgeResults.tsx",
  "artifacts/guardian-qs/src/lib/localHubSession.ts",
  "artifacts/guardian-qs/src/pages/GovernanceChains.tsx",
  "artifacts/guardian-qs/src/pages/VeriGateAdmission.tsx",
  "artifacts/guardian-qs/src/data/verigate-admission.ts",
  "artifacts/guardian-qs/src/data/governance-chain-catalogue.json",
  "artifacts/guardian-qs/src/components/layout/GlobalNav.tsx",
  "artifacts/guardian-qs/src/App.tsx",
  "scripts/offline/generate-governance-chain-catalogue.mjs",
  ...PAGES.map(n => `artifacts/guardian-qs/src/pages/${n}.tsx`),
  "lib/api-spec/openapi.yaml",
  "docs/offline-edition/GP_RTOS_MAC_HUB_BRIDGE_PROTOCOL.md",
  "docs/offline-edition/GP_RTOS_BRIDGE_HANDOFF_CHECKLIST.md",
  "docs/offline-edition/VERIGATE_CRTA_GOVERNANCE_ADMISSION_CHECKLIST.md",
];
export function inspectSource(root) {
  const contents = new Map(), gaps = [], files = [];
  for (const name of FILES) {
    try {
      const filename = path.join(root, name), stat = fs.lstatSync(filename);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4 * 1024 * 1024)
        throw Error("not_a_bounded_regular_source_file");
      const bytes = fs.readFileSync(filename);
      contents.set(name, bytes.toString("utf8"));
      files.push({ path: name, bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex") });
    } catch { gaps.push({ path: name, code: "source_missing_or_unreadable" }); }
  }
  const check = (name, ok, code) => { if (!ok) gaps.push({ path: name, code }); };
  for (const page of PAGES) {
    const name = `artifacts/guardian-qs/src/pages/${page}.tsx`, text = contents.get(name) ?? "";
    check(name, /from\s+["']@\/components\/NativeBridgeResults["']/.test(text) &&
      /<NativeBridgeResults\b/.test(text), "shared_panel_not_linked");
  }
  const route = "artifacts/api-server/src/routes/local-governor.ts";
  check(route, (contents.get(route) ?? "").includes('const prefix = "/platform/hub-governor"') &&
    (contents.get(route) ?? "").includes("`${prefix}/native-results`, authenticate, principal") &&
    (contents.get(route) ?? "").includes("nativeBridgeResults(database, req.platformUserId)"),
  "authenticated_projection_route_missing");
  const index = "artifacts/api-server/src/routes/index.ts", routes = contents.get(index) ?? "";
  const local = routes.indexOf("router.use(localGovernorRouter)");
  const protectedAt = routes.indexOf("router.use(protectedRouter)");
  check(index, local >= 0 && protectedAt > local, "local_router_mount_order_invalid");
  const hook = "artifacts/guardian-qs/src/hooks/use-native-bridge-results.ts";
  check(hook, (contents.get(hook) ?? "").includes("/api/platform/hub-governor/native-results"),
    "panel_endpoint_missing");
  const spec = "lib/api-spec/openapi.yaml";
  check(spec, (contents.get(spec) ?? "").includes("  /platform/hub-governor/native-results:"),
    "api_contract_missing");
  return { schema: "gp.rtos.bridge.source-handoff.v1", evidenceScope: "source-inventory-and-lexical-links-only",
    status: gaps.length ? "SOURCE_GAPS" : "SOURCE_LINKS_CHECKED",
    productionReady: false, targetVerified: false, publisherSignatureVerified: false,
    approvalIssuerQualified: false, ledgerAdmissionVerified: false, files, gaps };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    console.error("Usage: node scripts/offline/check-gp-rtos-bridge-handoff.mjs (read-only; no arguments)");
    process.exitCode = 2;
  } else {
    const report = inspectSource(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.gaps.length ? 1 : 0;
  }
}
