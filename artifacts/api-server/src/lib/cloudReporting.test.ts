import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { preferredCloudReportingBase, PRIMARY_REPORTING_ORIGIN } from "./cloudReporting.js";
import { isAllowedCorsOrigin } from "./corsOrigin.js";

describe("primary cloud reporting identity (not an admission or redirect)", () => {
  it("agrees with browser and standalone Pi staging defaults", () => {
    const browser = fs.readFileSync(new URL("../../../../lib/brand-tokens/src/cloudReporting.ts", import.meta.url), "utf8");
    const staging = fs.readFileSync(new URL("../../../../scripts/pi-telemetry/stage-pi2-owner.py", import.meta.url), "utf8");
    expect(browser).toContain(`PRIMARY_REPORTING_ORIGIN = "${PRIMARY_REPORTING_ORIGIN}"`);
    expect(staging).toContain(`API = "${PRIMARY_REPORTING_ORIGIN}"`);
  });
  it("prefers our cloud origin without moving private, preview, customer or explicit-path upstreams", () => {
    for (const origin of ["https://guardianposse.com", "https://kojieai.com", "https://kojie.works"]) {
      expect(preferredCloudReportingBase(origin)).toBe(PRIMARY_REPORTING_ORIGIN);
      expect(isAllowedCorsOrigin(origin)).toBe(true);
    }
    for (const base of ["http://192.168.1.20:18080", "http://localhost:8080",
      "https://customer.example", "https://preview.replit.dev", "https://kojie.works/api-server",
      "https://kojie.works:8443", "http://kojie.works"]) {
      expect(preferredCloudReportingBase(base)).toBe(base);
    }
    expect(isAllowedCorsOrigin("https://guardianposse.com.untrusted.example")).toBe(false);
  });
});
