import { describe, expect, it } from "vitest";
import { cmmcL2PostureAuthorityFailure, isCmmcL2PostureAuthoritative,
  CMMC_L2_REV2_FRAMEWORK_KEY, CMMC_L2_REV2_VERSION, CMMC_L2_REV2_PUBLISHER, CMMC_L2_REV2_ROOT_URI } from "./compliance-foundation.js";
import { CMMC_L2_REV2_SOURCES, CMMC_L2_REV2_CANONICAL_IDENTIFIERS } from "../services/cmmcL2SourceCustody.js";
const now = Date.now();
const version = {
  frameworkKey: CMMC_L2_REV2_FRAMEWORK_KEY, version: CMMC_L2_REV2_VERSION,
  publisher: CMMC_L2_REV2_PUBLISHER, sourceUri: CMMC_L2_REV2_ROOT_URI, availability: "AVAILABLE",
  authoritativeLocalSource: true, approvedAt: new Date(now - 1000), lastReverifiedAt: new Date(now - 1000),
  sourceSha256: "a".repeat(64),
};
const sources = CMMC_L2_REV2_SOURCES.map(s => ({ sourceKey: s.key, sourceUri: s.uri, sha256: "a".repeat(64), objectGeneration: "123" }));
const requirements = [...CMMC_L2_REV2_CANONICAL_IDENTIFIERS].map(controlKey => ({ controlKey, catalogDepth: "AVAILABLE" }));
describe("CMMC source authority diagnosis without weakening the gate", () => {
  it("accepts only a complete, approved and current source-bound baseline", () => {
    expect(isCmmcL2PostureAuthoritative(version, sources, requirements, now)).toBe(true);
    expect(cmmcL2PostureAuthorityFailure(version, sources, requirements, now)).toBeNull();
  });
  it("identifies expired verification without claiming the 110 requirements are missing", () => {
    const expired = { ...version, lastReverifiedAt: new Date(now - 31 * 86400000) };
    expect(isCmmcL2PostureAuthoritative(expired, sources, requirements, now)).toBe(false);
    const reason = cmmcL2PostureAuthorityFailure(expired, sources, requirements, now);
    expect(reason).toContain("expired");
    expect(reason).toContain("catalog and source records are present");
  });
  it("keeps missing controls, changed source identities and unapproved catalogs blocked", () => {
    expect(isCmmcL2PostureAuthoritative(version, sources, requirements.slice(1), now)).toBe(false);
    expect(isCmmcL2PostureAuthoritative(version, sources.slice(1), requirements, now)).toBe(false);
    expect(isCmmcL2PostureAuthoritative({ ...version, approvedAt: null }, sources, requirements, now)).toBe(false);
    expect(isCmmcL2PostureAuthoritative({ ...version, sourceSha256: "b".repeat(64) }, sources, requirements, now)).toBe(false);
  });
  it("handles future and invalid verification times without crashing or granting authority", () => {
    for (const date of [new Date(now + 86400000), new Date(NaN)]) {
      expect(isCmmcL2PostureAuthoritative({ ...version, lastReverifiedAt: date }, sources, requirements, now)).toBe(false);
      expect(cmmcL2PostureAuthorityFailure({ ...version, lastReverifiedAt: date }, sources, requirements, now)).toContain("expired or unavailable");
    }
  });
});
