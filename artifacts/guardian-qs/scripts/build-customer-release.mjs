// Only the explicitly opted-in customer launcher may invoke this build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { promoteCustomerStaging } from "../../../scripts/vercel/customer-publication.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
assert.equal(process.env.GP_QS_CUSTOMER_RELEASE_BUILD, "1", "customer build is default-off");
assert.equal(process.env.VITE_GP_CUSTOMER_WORKSPACE, "1");
assert.equal(process.env.NODE_ENV, "production");
assert.equal(fs.existsSync(path.join(root, "dist/customer-release")), false, "fresh customer output required");
for (const dir of [root, path.join(root, "customer-release")]) {
  assert.ok(!fs.readdirSync(dir).some(name => name === ".env" || name.startsWith(".env.")), "dotenv inputs refused");
}
const { build } = await import("vite");
await build({ root, configFile: path.join(root, "vite.customer.config.ts") });
// Vite/Rollup cannot emit ../ paths. Separate the private manifest before the
// staging directory becomes the assembler's intermediate browser input.
promoteCustomerStaging(path.resolve(root, "../.."));
