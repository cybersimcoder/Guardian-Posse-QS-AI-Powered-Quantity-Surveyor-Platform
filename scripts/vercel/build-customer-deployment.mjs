import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { runCustomerReleaseBuild } from "./build-customer-release.mjs";
import { CUSTOMER_POLICY, noLinkedCustomerAncestors } from "./customer-publication.mjs";
import { bundleCustomerFunction, createCustomerDeploymentPlan } from "./customer-function-package.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
function readOrdinary(filename, maximum) {
  noLinkedCustomerAncestors(filename);
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const before = fs.fstatSync(fd);
    assert.ok(before.isFile() && before.nlink === 1 && before.size <= maximum, "ordinary bounded artifact required");
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
      assert.ok(count > 0, "artifact shortened");
      offset += count;
    }
    assert.equal(fs.readSync(fd, Buffer.alloc(1), 0, 1, null), 0);
    const after = fs.fstatSync(fd);
    assert.ok(after.size === before.size && after.mtimeMs === before.mtimeMs, "artifact changed");
    return bytes;
  } finally { fs.closeSync(fd); }
}
function staticRecords(root) {
  const directory = path.join(root, CUSTOMER_POLICY.outputContainer);
  const receipt = JSON.parse(readOrdinary(path.join(directory, CUSTOMER_POLICY.privateInventory), 4194304));
  assert.equal(receipt.status, "COMPLETE_LOCAL_ARTIFACT_NOT_DEPLOYMENT_ACCEPTANCE");
  assert.equal(receipt.productionReady, false);
  assert.ok(Array.isArray(receipt.files) && receipt.files.length > 0 &&
    receipt.files.length <= CUSTOMER_POLICY.fileCountLimit, "bounded artifact index required");
  const seen = new Set();
  let total = 0;
  const records = receipt.files.map(row => {
    assert.ok(row.path === "index.html" ||
      (/^assets\/[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(row.path) &&
        CUSTOMER_POLICY.assetExtensions.includes(path.posix.extname(row.path))),
      "unapproved customer static path");
    assert.ok(!seen.has(row.path) && Number.isSafeInteger(row.bytes) && row.bytes >= 0 &&
      total + row.bytes <= CUSTOMER_POLICY.artifactByteLimit, "invalid artifact index");
    seen.add(row.path); total += row.bytes;
    const bytes = readOrdinary(path.join(directory, "public", row.path), row.bytes);
    assert.ok(bytes.length === row.bytes && hash(bytes) === row.sha256, "artifact identity mismatch");
    return { path: `static/${row.path}`, bytes };
  });
  assert.ok(seen.has("index.html"), "customer document missing");
  return records;
}

/** Explicit invocation only: generates a private Build Output API candidate,
 * not .vercel/output, a deployment or activation. No environment is serialized.
 * Tests inject both builders; production dependencies are never loaded by tests.
 */
export async function buildCustomerDeployment(environment, {
  root, frontend = runCustomerReleaseBuild, bundle = bundleCustomerFunction,
} = {}) {
  assert.equal(process.versions.node.split(".")[0], "22");
  assert.ok(typeof root === "string" && path.isAbsolute(root), "explicit absolute checkout required");
  const snapshot = Object.freeze({ ...environment });
  const plan = createCustomerDeploymentPlan(snapshot);
  const output = path.join(root, plan.output);
  noLinkedCustomerAncestors(output);
  assert.ok(!fs.existsSync(output), "fresh customer deployment output required");
  // Retain an incomplete marker if anything fails. Never repair or reuse it.
  fs.mkdirSync(output, { recursive: true });
  const receipt = path.join(output, "qualification.json");
  fs.writeFileSync(receipt, '{"status":"INCOMPLETE","productionReady":false}\n', { flag: "wx", mode: 0o600 });
  await frontend(snapshot, { root });
  const records = staticRecords(root);
  const code = await bundle(root);
  assert.ok(Buffer.isBuffer(code) && code.length > 0 && code.length <= 20 * 1024 * 1024,
    "bounded function package required");
  records.push(
    { path: "functions/api/customer.func/index.cjs", bytes: code },
    { path: "functions/api/customer.func/.vc-config.json", bytes: Buffer.from(JSON.stringify(plan.functionConfig)) },
    { path: "config.json", bytes: Buffer.from(JSON.stringify(plan.config)) },
  );
  // output/ alone is the deployable shape; qualification stays outside it.
  for (const record of records) {
    const target = path.join(output, "output", record.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, record.bytes, { flag: "wx", mode: 0o600 });
  }
  const result = { status: "PRIVATE_PACKAGE_NOT_DEPLOYMENT_ACCEPTANCE", productionReady: false,
    files: records.map(row => ({ path: row.path, bytes: row.bytes.length, sha256: hash(row.bytes) })) };
  fs.writeFileSync(receipt, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
  return result;
}
