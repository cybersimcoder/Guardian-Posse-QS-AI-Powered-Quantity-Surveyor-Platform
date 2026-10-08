import { expect, it } from "vitest";
import { isLocalGovernorAuthPath } from "./local-governor-path.js";
it("bypasses Clerk only for the exact locally authenticated handler paths", () => {
  for (const url of ["/api/platform/hub-governor/projects", "/api/platform/hub-governor/evidence?projectId=2",
    "/api-server/api/platform/hub-governor/projects/",
    "/api/platform/hub-network/status", "/api/platform/hub-network/observe",
    "/api-server/api/platform/hub-network/draft?ignored=1"])
    expect(isLocalGovernorAuthPath(url)).toBe(true);
  for (const url of ["/api/guardian-governor/evidence", "/api/platform/hub-governor/projects/2",
    "/api/platform/hub-governor/evidence/execute", "/api/platform/hub-governor/projects-extra",
    "/api/platform/hub-governor", "/api/platform/me",
    "/api/platform/hub-network", "/api/platform/hub-network/status/execute",
    "/api/platform/hub-network/approve", "/api/platform/hub-network/execute",
    "/api/platform/hub-network/draft-extra"])
    expect(isLocalGovernorAuthPath(url)).toBe(false);
});