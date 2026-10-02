import { describe, expect, it } from "vitest";
import { isOfflineFleetBrowserReadPath } from "./offlineFleetBrowserAccess.js";
describe("offline fleet browser reads are protected, exact and GET-only", () => {
  it.each([
    "/api/telemetry/nodes", "/api/telemetry/packets?limit=30",
    "/api/telemetry/hub-local/signed-fleet/mine",
    "/api-server/api/telemetry/hub-local/signed-fleet/mine/",
    "/api/hcc/fleet/stream?wlId=owned", "/api/hcc/alerts",
  ])("recognizes %s without making it public", path => {
    expect(isOfflineFleetBrowserReadPath("GET", path)).toBe(true);
    for (const method of ["POST", "PUT", "DELETE", "HEAD"]) {
      expect(isOfflineFleetBrowserReadPath(method, path)).toBe(false);
    }
  });
  it.each([
    "/hcc/fleet/stream", "/api/telemetry/nodes/extra", "/api/telemetry/enroll",
    "/api/hcc/command", "/api/hcc/commands", "/api/platform/setup",
    "/api/telemetry/hub-local/signed-fleet/mine/other",
  ])("does not capture %s", path => expect(isOfflineFleetBrowserReadPath("GET", path)).toBe(false));
});