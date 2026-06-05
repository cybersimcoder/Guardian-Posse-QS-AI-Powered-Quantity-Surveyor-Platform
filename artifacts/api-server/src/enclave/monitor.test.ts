import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { installEgressGuard, uninstallEgressGuard } from "./egressGuard.js";
import {
  checkEgressPosture,
  checkCryptoPosture,
  checkSbomFreshness,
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
});
