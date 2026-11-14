import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { installEgressGuard, uninstallEgressGuard } from "./egressGuard.js";
import {
  checkEgressPosture,
  checkCryptoPosture,
  checkPqcPosture,
  checkSbomFreshness,
  applyPosturePolicy,
  activePostureMode,
} from "./monitor.js";

describe("enclave continuous monitor", () => {
  beforeEach(() => {
    installEgressGuard({ allowlist: ["127.0.0.1", "db"] });
  });
  afterEach(() => {
    uninstallEgressGuard();
  });

  it("passes egress posture when default-deny is intact", () => {
    const r = checkEgressPosture();
    expect(r.status).toBe("pass");
  });

  it("crypto posture passes when FIPS is not required", () => {
    const prev = process.env.ENCLAVE_REQUIRE_FIPS;
    delete process.env.ENCLAVE_REQUIRE_FIPS;
    expect(checkCryptoPosture().status).toBe("pass");
    if (prev !== undefined) process.env.ENCLAVE_REQUIRE_FIPS = prev;
  });

  it("crypto posture FAILS when FIPS required but runtime is not FIPS", () => {
    const prev = process.env.ENCLAVE_REQUIRE_FIPS;
    process.env.ENCLAVE_REQUIRE_FIPS = "1";
    // In this (non-FIPS) test runtime, requiring FIPS must surface as a failure.
    const r = checkCryptoPosture();
    expect(r.status).toBe("fail");
    if (prev === undefined) delete process.env.ENCLAVE_REQUIRE_FIPS;
    else process.env.ENCLAVE_REQUIRE_FIPS = prev;
  });

  it("skips (does not pass) SBOM check when the SBOM is absent", () => {
    const r = checkSbomFreshness(30, "/nonexistent/path/sbom.spdx.json");
    expect(r.status).toBe("skip");
    expect(r.detail).toContain("skipped");
  });

  it("fails missing critical evidence under production posture policy", () => {
    const [result] = applyPosturePolicy(
      [{ name: "sbom-freshness", status: "skip", detail: "missing" }],
      "production",
    );
    expect(result.status).toBe("fail");
    expect(result.detail).toContain("production policy requires");
  });

  it("preserves explicit skips in development posture mode", () => {
    const [result] = applyPosturePolicy(
      [{ name: "audit-anchor", status: "skip", detail: "no anchor" }],
      "development",
    );
    expect(result.status).toBe("skip");
  });

  it("does not promote a fresh source inventory into production image evidence", () => {
    const source = { name: "sbom-freshness", status: "pass" as const,
      detail: "SOURCE/direct dependency SBOM (not an image SBOM) generation age 0.0d" };
    expect(applyPosturePolicy([source], "development")[0].status).toBe("pass");
    const [production] = applyPosturePolicy([source], "production");
    expect(production.status).toBe("fail");
    expect(production.detail).toMatch(/Production image SBOM subject and provenance/);
    expect(applyPosturePolicy([{
      name: "sbom-freshness", status: "pass", detail: "SPDX SBOM generation age 0.0d",
    }], "production")[0].status).toBe("fail");
  });

  it("fails PQC posture when production has no verified signing key pair", () => {
    const keys = ["AUDIT_PQC_SECRET_KEY", "AUDIT_PQC_PUBLIC_KEY", "AUDIT_REQUIRE_PQC"] as const;
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    for (const key of keys) delete process.env[key];
    expect(checkPqcPosture("production").status).toBe("fail");
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });

  it("does not allow ENCLAVE_POSTURE_MODE to downgrade NODE_ENV=production", () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousMode = process.env.ENCLAVE_POSTURE_MODE;
    process.env.NODE_ENV = "production";
    process.env.ENCLAVE_POSTURE_MODE = "development";
    expect(activePostureMode()).toBe("production");
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousMode === undefined) delete process.env.ENCLAVE_POSTURE_MODE;
    else process.env.ENCLAVE_POSTURE_MODE = previousMode;
  });
});
