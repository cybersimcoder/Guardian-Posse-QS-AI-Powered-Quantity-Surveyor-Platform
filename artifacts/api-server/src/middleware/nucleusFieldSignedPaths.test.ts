import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isNucleusFieldSignedPost } from "./nucleusFieldSignedPaths.js";

describe("exact signed Nucleus event routing", () => {
  const paths = ["/api", "/api-server/api"].flatMap(prefix =>
    ["nucleus", "neurpac"].flatMap(namespace =>
      ["heartbeat", "receipt"].map(event => `${prefix}/${namespace}/field/${event}`)));
  it.each(paths)("allows only the machine POST to reach native verification: %s", path => {
    expect(isNucleusFieldSignedPost("POST", path)).toBe(true);
    expect(isNucleusFieldSignedPost("POST", `${path}?diagnostic=1`)).toBe(true);
    for (const method of ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "DELETE"]) {
      expect(isNucleusFieldSignedPost(method, path)).toBe(false);
    }
  });
  it.each([
    "/api/neurpac/field/enroll", "/api/neurpac/field/enroll-mine",
    "/api/neurpac/field/register-node", "/api/neurpac/field/rotate",
    "/api/neurpac/field/revoke", "/api/neurpac/field/nodes",
    "/api/neurpac/field/telemetry-mine", "/api/neurpac/field/receipts",
    "/api/nucleus/field/enroll", "/api/nucleus/field/enroll-mine",
    "/api/nucleus/field/rotate", "/api/nucleus/field/revoke",
    "/api/nucleus/field/nodes", "/api/nucleus/field/telemetry-mine",
    "/api/nucleus/field/receipt/private", "/api/neurpac/field/heartbeat/",
    "/api/neurpac/field//heartbeat", "/api/neurpac/field/%68eartbeat",
    "/api/neurpac/field/Heartbeat", "/api/neurpac/field/heartbeat/../nodes",
    "/api/neurpac/field/heartbeat.json", "/api/nucleus/field-server/start",
    "/api-server/api/neurpac/field/enroll", "/neurpac/field/heartbeat",
  ])("keeps non-event paths outside the exemption: %s", path => {
    expect(isNucleusFieldSignedPost("POST", path)).toBe(false);
  });
  it("wires the exact predicate ahead of both Clerk decoration passes", () => {
    const source = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(source.match(/if \(isNucleusFieldSignedPost\(req.method, req.originalUrl\)\) return next\(\);/g)).toHaveLength(2);
    const router = readFileSync(new URL("../routes/nucleus-field.ts", import.meta.url), "utf8");
    expect(router).toContain('router.post("/neurpac/field/heartbeat", heartbeat)');
    expect(router).toContain('router.post("/neurpac/field/receipt", receipt)');
    expect(router).not.toMatch(/router\.(?:get|use|all)\("\/neurpac/);
  });
});
