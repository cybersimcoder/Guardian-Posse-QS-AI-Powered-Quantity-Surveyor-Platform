import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { patchLocalGateway, patchLocalRouter, patchLocalSchema, LOCAL_PAYLOAD, sealLocalReview } from "./prepare-mac-hub-local-governor-review.mjs";
const { verify } = createRequire(import.meta.url)("./verify-mac-hub-local-governor-review.cjs");
const sha = data => crypto.createHash("sha256").update(data).digest("hex");
test("gateway changes only the two exact guards and one helper import", () => {
  const guard = 'if (PLATFORM_AUTH_RE.test(req.originalUrl.split("?")[0])) {';
  const input = `const preserved = true;\n${guard}\nnext();\n}\n${guard}\nnext();\n}\n`;
  const output = patchLocalGateway(input);
  assert.equal(output.split("|| isLocalGovernorAuthPath").length - 1, 2);
  assert.ok(output.endsWith(input.split(guard).join('if (PLATFORM_AUTH_RE.test(req.originalUrl.split("?")[0]) || isLocalGovernorAuthPath(req.originalUrl)) {')));
  assert.throws(() => patchLocalGateway(output), /already exists/);
  assert.throws(() => patchLocalGateway(guard), /exactly two/);
});
test("router retains the local account mount and puts new handlers before the wall", () => {
  const input = 'import platformAuthRouter from "./platform-auth";\nrouter.use(platformAuthRouter);\nrouter.use(protectedRouter);\n';
  const output = patchLocalRouter(input);
  assert.ok(output.indexOf("router.use(localGovernorRouter)") < output.indexOf("router.use(protectedRouter)"));
  assert.equal(output.split("\n").length, input.split("\n").length + 2);
  assert.throws(() => patchLocalRouter(output), /already exists/);
  assert.throws(() => patchLocalRouter(input + input), /ambiguous/);
  assert.throws(() => patchLocalRouter(input.replace("router.use(platformAuthRouter);", "router.use(protectedRouter);\nrouter.use(platformAuthRouter);")), /behind/);
});
test("schema change is one additive export; new payload excludes credentials and installers", () => {
  const input = 'export * from "./platform-users";\n';
  assert.equal(patchLocalSchema(input), input + 'export * from "./local-governor";\n');
  assert.throws(() => patchLocalSchema(patchLocalSchema(input)), /already exists/);
  assert.equal(LOCAL_PAYLOAD.length, 11);
  assert.ok(LOCAL_PAYLOAD.every(p => !/(?:\.env|package\.json|start\.sh|install-|authContext)/.test(p)));
});
function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-local-review-"));
  try {
    fs.writeFileSync(path.join(root, "source.ts"), "fixture source\n");
    const manifest = { schema: "gp.mac-hub.local-governor-source-review.v1",
      productionReady: false, signature: "NOT_PROVIDED", patches: [{}, {}, {}, {}],
      files: [{ path: "source.ts", sha256: sha("fixture source\n"), bytes: 15 }],
      payload: [{ path: "new.ts" }], baselineDependencies: [] };
    fs.writeFileSync(path.join(root, "manifest.json"), JSON.stringify(manifest));
    run(root, manifest);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test("checker verifies every byte but never asserts native or signature acceptance", () => fixture(root => {
  const result = verify(root);
  assert.equal(result.productionReady, false); assert.equal(result.nativeAcceptance, "NOT_VERIFIED");
  assert.equal(result.signature, "NOT_PROVIDED"); assert.equal(result.installation, "NOT_RUN");
  fs.writeFileSync(path.join(root, "source.ts"), "modified\n");
  assert.throws(() => verify(root), /checksum mismatch/);
}));
test("checker rejects unlisted files, symlinks and unsafe inventory paths", () => fixture((root, manifest) => {
  fs.writeFileSync(path.join(root, "unexpected"), "extra");
  assert.throws(() => verify(root), /Uninventoried/); fs.unlinkSync(path.join(root, "unexpected"));
  fs.symlinkSync("source.ts", path.join(root, "link")); assert.throws(() => verify(root), /symlink/);
  fs.unlinkSync(path.join(root, "link")); manifest.files[0].path = "../source.ts";
  fs.writeFileSync(path.join(root, "manifest.json"), JSON.stringify(manifest));
  assert.throws(() => verify(root), /Unsafe path/);
}));
test("optional target preflight stops on existing new paths and changed source", () => fixture((root, manifest) => {
  const target = path.join(root, "target"); fs.mkdirSync(target);
  // Put the target outside the review inventory by using a separate temp fixture.
  const external = fs.mkdtempSync(path.join(os.tmpdir(), "gp-target-fixture-"));
  fs.rmdirSync(target);
  try {
    fs.writeFileSync(path.join(external, "existing.ts"), "original\n");
    manifest.baselineDependencies = [{ path: "existing.ts", sha256: sha("original\n") }];
    fs.writeFileSync(path.join(root, "manifest.json"), JSON.stringify(manifest));
    assert.equal(verify(root, external).targetPreimages, "CHECKED_SOURCE_ONLY");
    fs.writeFileSync(path.join(external, "new.ts"), "occupied\n");
    assert.throws(() => verify(root, external), /already exists/); fs.unlinkSync(path.join(external, "new.ts"));
    fs.writeFileSync(path.join(external, "existing.ts"), "local fix\n");
    assert.throws(() => verify(root, external), /preimage differs/);
  } finally { fs.rmSync(external, { recursive: true, force: true }); }
}));
test("archive sealing cannot replace an existing archive", () => fixture(root => {
  const archive = root + ".tar.gz"; fs.writeFileSync(archive, "retained archive");
  try { assert.throws(() => sealLocalReview(root), /already exists/); assert.equal(fs.readFileSync(archive, "utf8"), "retained archive"); }
  finally { fs.unlinkSync(archive); }
}));