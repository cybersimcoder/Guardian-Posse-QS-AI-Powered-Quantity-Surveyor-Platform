"use strict";
const { MARKER, digest, refuse } = require("./contract.cjs");
const SOURCE_COMMIT = "9a13ca0787b002ae3d96d820ef9bf08b664fbd06";
const INPUTS = Object.freeze({
  "artifacts/api-server/src/index.ts": "97e825a19c8e7ca1146ff8ce0231802cbde846d9cbd5a933cbb5cd76fafd28a7",
  "lib/db/src/index.ts": "7225cb882b04cdaadc16f9774c2a1d57b38b508e7da204813161d6bb1439ac29",
  "artifacts/ai-governance-evidence/vite.config.ts": "04355a2878bea5ef823194ac1458dd77c03f09af96af429a8508a6ab937547f8",
  "artifacts/autospec/vite.config.ts": "ca46ac7cff8ec7ef283cacb1131a56e27416a7f6c065d9d080b8c330be21ae18",
  "artifacts/bfs-recruiter-guide-reference/vite.config.ts": "4b434f8c5c63b9034852c7d0bbb908f24b7a5cc0fd2615d40d563f619e0af97d",
  "artifacts/forward-plan-engine/vite.config.ts": "4f7c94d802c4f2d5f5c92e051ac99f5701d62d518a8cb412b9ae094879e0a4f7",
  "artifacts/guardian-crm/vite.config.ts": "51bf274ad0697b292f45c630ebd1061f62013882bd386bf0a65daffe7afb4d13",
  "artifacts/guardian-qs/vite.config.ts": "c64a61b2848e1a87e818683015ffc754f41e22436ef6ca2b689b273f8aa753fb",
  "artifacts/guardianposse-grid/vite.config.ts": "080b79a3cf613e69ab18c75409d8ecc9155e20a3fc9feb527b3b2f858c2e5f07",
  "artifacts/kojie-talent-scout/vite.config.ts": "c151c0d7e1b5eb5f701ee8e15e925f0ac6986d1f6c84e2ff546739fbb70f8c24",
  "artifacts/kojie-tools/vite.config.ts": "881bb5305e411684af06483c30dd701a675b8f1df07cb6bd5eae2f8fc22a8059",
  "artifacts/lsoa-desktop-agent/vite.config.ts": "4f7c94d802c4f2d5f5c92e051ac99f5701d62d518a8cb412b9ae094879e0a4f7",
  "artifacts/sovereign-wl-composer/vite.config.ts": "071029824b03021440bc52f164dda2bdfefa782dd4bcc8c05c9a6032a4cad232",
  "artifacts/verified-legal-ai/vite.config.ts": "bbd6ccf086294ba4d24a73b65ab710121deaf95e5bcaef3c4a70fb4513b6e3a7",
});
const GUARD = `// Reserved acceptance marker is a request, never native execution authority.
// This preparation candidate has no qualified native adapter: refuse before imports.
export {};
if (Object.prototype.hasOwnProperty.call(process.env, "${MARKER}")) {
  throw Object.assign(new Error("NATIVE_ACCEPTANCE_EXECUTION_NOT_QUALIFIED"),
    { code: "NATIVE_ACCEPTANCE_EXECUTION_NOT_QUALIFIED" });
}
`;
// Pure overlay compiler. Does not apply patches or write into any checkout.
function prepareSourceOverlay(inputs) {
  if (!inputs || Object.keys(inputs).sort().join("\0") !== Object.keys(INPUTS).sort().join("\0"))
    refuse("ACCEPTANCE_OVERLAY_INPUT_SET_MISMATCH");
  const outputs = {};
  for (const [name, hash] of Object.entries(INPUTS)) {
    const bytes = inputs[name];
    if (!Buffer.isBuffer(bytes) || digest(bytes) !== hash) refuse("ACCEPTANCE_OVERLAY_SOURCE_HASH_MISMATCH");
    const isVite = name.endsWith("vite.config.ts");
    const guardPath = name.replace(/[^/]+$/, "acceptance-startup-refusal.ts");
    outputs[name] = Buffer.from(`import "./acceptance-startup-refusal${isVite ? "" : ".js"}";\n` + bytes.toString("utf8"));
    outputs[guardPath] = Buffer.from(GUARD);
  }
  return { schema: "gp.mac.acceptance-source-overlay.v1", parentSourceCommit: SOURCE_COMMIT,
    status: "PREPARED_NOT_APPLIED_OR_QUALIFIED", files: outputs,
    fileInventory: Object.entries(outputs).map(([name, bytes]) => ({ path: name, bytes: bytes.length, sha256: digest(bytes) })),
    normalProfileBytesPreservedAfterGuardImport: true,
    runtimeIntegration: "REFUSAL_ONLY_NATIVE_ADAPTER_UNAVAILABLE", nativeLaunchAuthorized: false,
    newSourceCommit: null, productionReady: false };
}
module.exports = { SOURCE_COMMIT, INPUTS, GUARD, prepareSourceOverlay };
