import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FILES, PAGES, inspectSource } from "./check-gp-rtos-bridge-handoff.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-source-handoff-"));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const put = (name, text) => { const p = path.join(root, name);
    fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
  for (const file of FILES) put(file, "fixture source only");
  for (const page of PAGES) put(`artifacts/guardian-qs/src/pages/${page}.tsx`,
    'import { NativeBridgeResults } from "@/components/NativeBridgeResults";\n<NativeBridgeResults />');
  put("artifacts/api-server/src/routes/local-governor.ts",
    'const prefix = "/platform/hub-governor";\n`${prefix}/native-results`, authenticate, principal\nnativeBridgeResults(database, req.platformUserId)');
  put("artifacts/api-server/src/routes/index.ts", "router.use(localGovernorRouter);\nrouter.use(protectedRouter);");
  put("artifacts/guardian-qs/src/hooks/use-native-bridge-results.ts", "/api/platform/hub-governor/native-results");
  put("lib/api-spec/openapi.yaml", "  /platform/hub-governor/native-results:");
  return { root, put };
}
test("source links and hashes never promote target, signing or ledger readiness", t => {
  const { root } = fixture(t), report = inspectSource(root);
  assert.equal(report.status, "SOURCE_LINKS_CHECKED");
  assert.equal(report.files.length, FILES.length);
  for (const field of ["productionReady", "targetVerified", "publisherSignatureVerified",
    "approvalIssuerQualified", "ledgerAdmissionVerified"]) assert.equal(report[field], false);
  assert.deepEqual(inspectSource(root), report, "readback does not mutate inventory");
});
test("one missing screen and wrong mount order are explicit source gaps", t => {
  const f = fixture(t);
  f.put(`artifacts/guardian-qs/src/pages/${PAGES[0]}.tsx`, "no bridge");
  f.put("artifacts/api-server/src/routes/index.ts", "router.use(protectedRouter);\nrouter.use(localGovernorRouter);");
  assert.deepEqual(inspectSource(f.root).gaps.map(g => g.code),
    ["shared_panel_not_linked", "local_router_mount_order_invalid"]);
});
test("file changes alter the inventory hash; symlinks are refused", t => {
  const f = fixture(t), before = inspectSource(f.root).files[0].sha256;
  f.put(FILES[0], "changed source");
  assert.notEqual(inspectSource(f.root).files[0].sha256, before);
  fs.unlinkSync(path.join(f.root, FILES[0]));
  fs.symlinkSync(path.join(f.root, FILES[1]), path.join(f.root, FILES[0]));
  assert.equal(inspectSource(f.root).status, "SOURCE_GAPS");
});
