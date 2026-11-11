import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as codec from "./embeddedCodec";
import { canonical, safeAdapter, validateAdapterInput } from "./guardian-governor";
import { isNucleusProbePayload, runNucleusGovernedProbe } from "./nucleus-governed-probe";
import { GOVERNED_NC2_CODEC_FINGERPRINT } from "./governedNucleusRuntime";
import { runNucleusProbeWithProfile } from "./nucleus-probe-core";
vi.mock("@workspace/db", async () => ({
  ...await vi.importActual<typeof import("@workspace/db/schema")>("@workspace/db/schema"),
  db: new Proxy({}, { get: () => { throw Error("SQL forbidden in probe fixtures"); } }),
  pool: { query: () => { throw Error("SQL forbidden in probe fixtures"); } },
}));

const payload = { sampleId: "gp-nc2-public-probe-v1" };
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
afterEach(() => vi.restoreAllMocks());
describe("bounded real NC2 governed probe", () => {
  it("preserves the exact offline profile and legacy fingerprint", () => {
    expect(runNucleusGovernedProbe(payload).profile).toEqual({
      codec: "nucleus-embedded-nc2", version: "2", fingerprint: GOVERNED_NC2_CODEC_FINGERPRINT,
      externalFullModeCodebook: false,
    });
  });
  it("pure calculation accepts an explicit profile without a checkout lookup", () => {
    const profile = {
      codec: "nucleus-embedded-nc2" as const, version: "2" as const,
      fingerprint: hash("synthetic profile"), externalFullModeCodebook: false as const,
    };
    const result = runNucleusProbeWithProfile(payload, profile);
    expect(result.profileDigest).toBe(hash(canonical(profile)));
    expect(result.exactBytesRestored).toBe(true);
  });
  it("a forged hosted binding never falls back to the offline wrapper", async () => {
    await expect(safeAdapter("nucleus.nc2.roundtrip", "verify", payload, {} as any)).rejects.toThrow(/UNVERIFIED/);
    await expect(safeAdapter("nucleus.nc2.roundtrip", "verify", payload, null as any)).rejects.toThrow(/UNVERIFIED/);
  });
  it("is available only through its exact Governor tool, action and bounded payload contract", async () => {
    expect(() => validateAdapterInput("nucleus.nc2.roundtrip", "verify", payload)).not.toThrow();
    expect(() => validateAdapterInput("nucleus.nc2.roundtrip", "record", payload)).toThrow();
    expect(() => validateAdapterInput("nucleus.nc2.roundtrip", "verify", { ...payload, data: "CUI" })).toThrow();
    expect(await safeAdapter("nucleus.nc2.roundtrip", "verify", payload)).toMatchObject({
      adapter: "nucleus.nc2.roundtrip", exactBytesRestored: true, evidenceScope: "api-host-public-probe",
    });
  });
  it("runs the actual encoder and strict decoder on the identical artifact", () => {
    const encode = vi.spyOn(codec, "nc2Encode");
    const decode = vi.spyOn(codec, "nc2DecodeStrict");
    const result = runNucleusGovernedProbe(payload);
    expect(encode).toHaveBeenCalledTimes(1);
    expect(decode).toHaveBeenCalledWith(encode.mock.results[0].value.compressed, { maxOutputBytes: result.originalBytes });
    expect(result.inputSha256).toBe(result.decodedSha256);
    expect(result.encodedWireSha256).toBe(hash(encode.mock.results[0].value.compressed));
    expect(result.exactBytesRestored).toBe(true);
    expect(result.compressedBytes).toBeLessThan(result.originalBytes);
    expect(result.profile.externalFullModeCodebook).toBe(false);
    expect(result.evidenceScope).toBe("api-host-public-probe");
  });
  it("retains restart-verifiable, sorted-key digest preimages", () => {
    const result = runNucleusGovernedProbe(payload);
    const { adapter, deterministicValidation, evidenceScope, roundtripDigest, limitations, ...binding } = result;
    const reordered = JSON.parse(JSON.stringify(binding));
    expect(roundtripDigest).toBe(hash(canonical(reordered)));
    expect(result.profileDigest).toBe(hash(canonical(result.profile)));
    expect(result).toEqual(runNucleusGovernedProbe(payload));
  });
  it("rejects caller data, CUI, destinations, unknown samples and codebooks", () => {
    for (const invalid of [null, "CUI", {}, { sampleId: "other" },
      { ...payload, data: "customer text" }, { ...payload, endpoint: "https://example.test" },
      { ...payload, codebookDigest: "a".repeat(64) }]) {
      expect(isNucleusProbePayload(invalid)).toBe(false);
      expect(() => runNucleusGovernedProbe(invalid)).toThrow();
    }
  });
  it("fails closed on a restored-byte mismatch rather than issuing a successful binding", () => {
    vi.spyOn(codec, "nc2DecodeStrict").mockReturnValue({ data: "changed", outputBytes: 7 });
    expect(() => runNucleusGovernedProbe(payload)).toThrow(/exact-byte validation failed/);
  });
});
