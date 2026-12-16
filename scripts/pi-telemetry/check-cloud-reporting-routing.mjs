#!/usr/bin/env node
import { pathToFileURL } from "node:url";

export const CLOUD_ORIGINS = [
  "https://guardianposse.com", "https://gpjacob.com", "https://kojie.works", "https://kojieai.com",
];
const CHECKS = [
  ["/api/healthz", 200],
  ["/api/telemetry/node-identities/mine", 401],
  ["/api/pi/v1/commands/pull", 401],
];

/** Public GET checks only. No device credentials, enrollment or fleet writes. */
export async function inspectCloudReportingRouting(request = fetch) {
  const origins = await Promise.all(CLOUD_ORIGINS.map(async origin => ({
    origin,
    checks: await Promise.all(CHECKS.map(async ([pathname, expectedStatus]) => {
      try {
        const response = await request(origin + pathname, {
          method: "GET", redirect: "manual", credentials: "omit",
          signal: AbortSignal.timeout(15_000),
        });
        // Do not print response bodies, auth challenges, cookies or peer errors.
        await response.body?.cancel();
        return { pathname, expectedStatus, status: response.status,
          passed: response.status === expectedStatus && !response.redirected };
      } catch {
        return { pathname, expectedStatus, status: null, passed: false };
      }
    })),
  })));
  return {
    capturedAt: new Date().toISOString(),
    publicRoutingPassed: origins.every(origin => origin.checks.every(check => check.passed)),
    migrationStatus: "NOT_READY",
    authenticatedDeviceAdmission: "NOT_VERIFIED",
    ownerScopedReadback: "NOT_VERIFIED",
    installedDevicesChanged: 0,
    deploymentPrimaryChanged: false,
    note: "Expected public routing and denial responses are not device admission, serving-revision proof or cutover acceptance.",
    origins,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3 || process.argv[2] !== "--check-public-routing") {
    process.stderr.write("Read-only network check requires --check-public-routing; no requests made.\n");
    process.exitCode = 2;
  } else {
    const result = await inspectCloudReportingRouting();
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    // Passing routing does not mean the migration is complete; see migrationStatus.
    process.exitCode = result.publicRoutingPassed ? 0 : 1;
  }
}
