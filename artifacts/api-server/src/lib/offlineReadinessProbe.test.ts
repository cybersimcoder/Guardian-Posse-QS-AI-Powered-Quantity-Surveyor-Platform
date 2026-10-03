import { describe, expect, it } from "vitest";
import { isOfflineReadinessProbe } from "./offlineReadinessProbe.js";

describe("offline readiness Clerk bypass", () => {
  it.each([
    "/api/spiderclaw/field/status",
    "/api/log-agg/install-readiness",
    "/api/nucleus/status",
    "/api/hub/health",
    "/api/hub/health/",
    "/api/hub/health?probe=1",
    "/api-server/api/spiderclaw/field/status",
    "/api-server/api/log-agg/install-readiness?probe=1",
    "/api-server/api/nucleus/status?probe=1",
    "/api-server/api/hub/health",
    "/api-server/api/hub/health/?probe=1",
  ])("permits exact metadata GET %s", path => {
    expect(isOfflineReadinessProbe("GET", path)).toBe(true);
  });

  it.each([
    ["POST", "/api/spiderclaw/field/status"],
    ["DELETE", "/api/log-agg/install-readiness"],
    ["POST", "/api/nucleus/status"],
    ["POST", "/api/hub/health"],
    ["HEAD", "/api/hub/health"],
    ["DELETE", "/api-server/api/hub/health"],
    ["GET", "/api/hub/health/private"],
    ["GET", "/api/hub/health/export"],
    ["GET", "/api/hub"],
    ["GET", "/api/hub/health-extra"],
    ["GET", "/api/hub/%68ealth"],
    ["GET", "/api/hub/health//"],
    ["GET", "/api/log-agg/install-readiness/export"],
    ["GET", "/api/nucleus/codebooks/status"],
    ["GET", "/api-server/api/nucleus/status/private"],
    ["GET", "/api/spiderclaw/field/status/private"],
    ["GET", "/api/spiderclaw/agent/command/execute"],
    ["GET", "/api-server/api/log-agg/search"],
  ])("does not bypass %s %s", (method, path) => {
    expect(isOfflineReadinessProbe(method, path)).toBe(false);
  });
});