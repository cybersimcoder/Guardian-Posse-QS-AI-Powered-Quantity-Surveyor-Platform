import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { collectPreparation, inspectPem, safeRepository, REPOSITORY, TOOLS } from "./collect-macbook-baseline-preparation.mjs";

const inventory = () => ({ targetHardwareMatch: "matches", hardware: { platform: "darwin", processArchitecture: "arm64" } });
test("non-Mac host cannot inspect source, keys or local services", async () => {
  const forbidden = () => { throw new Error("Must not run"); };
  const result = await collectPreparation({ platform: "linux", arch: "arm64", inventory, source: forbidden, preflight: forbidden });
  assert.equal(result.baselineAccepted, false);
  assert.equal(result.source, null); assert.equal(result.localPreflight, null);
});
test("matching fixture still yields observations only, never baseline acceptance", async () => {
  let requests = 0;
  const r = await collectPreparation({ platform: "darwin", arch: "arm64", inventory,
    source: () => ({ githubParity: "UNVERIFIED" }), preflight: async options => {
      requests++; assert.equal(options.port, 8080); return { observed: true };
    } });
  assert.equal(requests, 1); assert.equal(r.status, "NOT_READY"); assert.equal(r.keychain, "NOT_READ");
  assert.equal(r.baselineAccepted, false); assert.equal(r.portMatchesRuntimeConfiguration, "UNVERIFIED");
});
test("literal ports and bounded explicit selections are required", async () => {
  await assert.rejects(collectPreparation({ port: "8080; touch file" }), /port/);
  await assert.rejects(collectPreparation({ pemFiles: ["relative.pem"] }), /absolute/);
  await assert.rejects(collectPreparation({ pemFiles: Array(17).fill("/key.pem") }), /16/);
});
test("Git credentials are stripped and unrelated origins never become the expected repository", () => {
  assert.equal(safeRepository(REPOSITORY.replace("https://", "https://private-user:secret@")), REPOSITORY);
  assert.equal(safeRepository(REPOSITORY + "?token=secret"), null);
  assert.equal(safeRepository("https://github.com.evil/repo"), null);
  assert.equal(safeRepository("https://github.com/other/repo.git"), null);
});
test("private PEM header inspection neither imports nor returns the private key body", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-key-metadata-"));
  try {
    const file = path.join(root, "private.pem"), secret = "THIS_IS_NOT_A_VALID_PRIVATE_KEY_AND_MUST_NOT_BE_PARSED";
    fs.writeFileSync(file, ["-----BEGIN ", `PRIVATE KEY-----\n${secret}\n-----END PRIVATE KEY-----`].join(""), { mode: 0o600 });
    const report = inspectPem(file);
    assert.equal(report.kind, "PRIVATE_PEM_HEADER_ONLY");
    assert.equal(report.privateKeyBodyRead, false);
    assert.equal(report.publicFingerprint, null);
    assert.ok(!JSON.stringify(report).includes(secret));
    assert.equal(report.keyPairMatch, "NOT_TESTED");
  } finally { fs.rmSync(root, { recursive: true }); }
});
test("public PEM fingerprint is exact DER SPKI but not an enrollment or authority claim", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-public-key-"));
  try {
    const { publicKey } = crypto.generateKeyPairSync("ed25519");
    const file = path.join(root, "public.pem");
    fs.writeFileSync(file, publicKey.export({ format: "pem", type: "spki" }));
    const r = inspectPem(file);
    assert.equal(r.algorithm, "ed25519"); assert.equal(r.purpose, "UNASSIGNED"); assert.equal(r.trust, "NOT_VERIFIED");
    assert.equal(r.publicFingerprint, "sha256:" + crypto.createHash("sha256").update(publicKey.export({ format: "der", type: "spki" })).digest("hex"));
  } finally { fs.rmSync(root, { recursive: true }); }
});
test("PEM symlinks and oversized files are refused", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pem-deny-"));
  try {
    const file = path.join(root, "key.pem"); fs.writeFileSync(file, "x".repeat(65537));
    assert.throws(() => inspectPem(file), /bounded/);
    fs.symlinkSync(file, path.join(root, "link.pem"));
    assert.throws(() => inspectPem(path.join(root, "link.pem")));
  } finally { fs.rmSync(root, { recursive: true }); }
});
test("tool inventory distinguishes native LSOA from its website and preserves legacy GP directory names", () => {
  assert.ok(TOOLS.some(([id, title]) => id === "lsoa-desktop-agent" && title.includes("not native")));
  assert.ok(TOOLS.some(([id, title]) => id === "guardianposse-grid" && title.includes("Nucleus")));
  assert.ok(TOOLS.some(([id, , route]) => id === "guardian-qs" && route === "/"));
});
test("existing source is inspected without loading env values or treating a dangling destination as unused", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-preparation-source-"));
  try {
    const root = path.join(home, "GuardianPosseHub");
    fs.mkdirSync(path.join(root, "artifacts", "guardian-qs"), { recursive: true });
    fs.writeFileSync(path.join(root, "artifacts", "guardian-qs", "package.json"), JSON.stringify({ name: "@workspace/guardian-qs", scripts: { build: "never executed" } }));
    fs.writeFileSync(path.join(root, ".env.offline"), "NEVER_READ_THIS_PRIVATE_SETTING=secret-value");
    fs.symlinkSync(path.join(home, "absent"), path.join(home, "GuardianPosseHub-fresh"));
    const r = await collectPreparation({ root, platform: "darwin", arch: "arm64", inventory, preflight: async () => ({ observed: true }) });
    assert.equal(r.source.exactCheckoutRoot, false);
    assert.equal(r.source.currentCommit, null);
    assert.equal(r.source.freshDestinationOccupied, true);
    assert.equal(r.source.tools.find(t => t.directory === "guardian-qs").sourcePresent, true);
    assert.equal(r.source.tools.find(t => t.directory === "guardian-qs").nativeStartup, "UNVERIFIED");
    assert.ok(!JSON.stringify(r).includes("secret-value"));
    assert.deepEqual(r.pemInventory, []);
  } finally { fs.rmSync(home, { recursive: true }); }
});
