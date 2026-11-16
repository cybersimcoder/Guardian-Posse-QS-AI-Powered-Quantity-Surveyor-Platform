#!/usr/bin/env node
import path from "node:path";
import { verifyCloudRelease } from "./cloud-release.mjs";

const [release, registry, keyId] = process.argv.slice(2);
try {
  if (process.argv.length !== 5 || !release || !registry || !keyId || !path.isAbsolute(registry)) {
    throw new Error("Usage: node scripts/cloud/verify-cloud-release.mjs CANDIDATE ABSOLUTE_EXTERNAL_TRUST_REGISTRY EXPECTED_KEY_ID");
  }
  console.log(JSON.stringify(await verifyCloudRelease(path.resolve(release), registry, keyId), null, 2));
} catch (error) {
  console.error(`CLOUD_RELEASE_REJECTED: ${error.message}`);
  process.exitCode = 1;
}
