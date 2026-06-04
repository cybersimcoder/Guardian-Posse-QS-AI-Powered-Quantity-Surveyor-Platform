import { describe, it, expect } from "vitest";
import { hmacSha256hex, hexToBytes, codewordTag } from "@workspace/verigate-contract";
import { verifyPayload } from "./verifier.js";
import { checkCodewordRoundtrip } from "./checks.js";
import { DEFAULT_CONFIG, DEMO_CODEWORD_KEY, DEMO_CODEWORD_KEY_ID } from "./registry.js";
import { makeTrack } from "./synthetic.js";

describe("HMAC-SHA256 — known answer (RFC 4231 case 1)", () => {
  it("matches the published test vector", () => {
    const key = "0b".repeat(20);
    const tag = hmacSha256hex(key, "Hi There");
    expect(tag).toBe(
      "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
    );
  });

  it("matches the published test vector (RFC 4231 case 2)", () => {
    // key = "Jefe" (0x4a656665), data = "what do ya want for nothing?"
    const tag = hmacSha256hex("4a656665", "what do ya want for nothing?");
    expect(tag).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
  });

  it("is keyed — changing the key changes the tag", () => {
    const a = hmacSha256hex("00".repeat(32), "same message");
    const b = hmacSha256hex("ff".repeat(32), "same message");
    expect(a).not.toBe(b);
  });
});

describe("hexToBytes — strict parsing", () => {
  it("rejects non-hex characters instead of silently coercing them", () => {
    expect(() => hexToBytes("0g")).toThrow();
    expect(() => hexToBytes("zz")).toThrow();
  });

  it("rejects odd-length hex strings", () => {
    expect(() => hexToBytes("abc")).toThrow();
  });

  it("parses valid hex (both cases)", () => {
    expect(Array.from(hexToBytes("00ffAb"))).toEqual([0, 255, 171]);
  });
});

describe("CRTA edge check — codeword.roundtrip", () => {
  it("verifies a clean track's keyed codeword tag (verdict verified)", () => {
    const r = verifyPayload(makeTrack("clean")).receipt;
    const cw = r.checksRun.find((c) => c.checkId === "codeword.roundtrip");
    expect(cw?.passed).toBe(true);
    expect(r.verdict).toBe("verified");
  });

  it("rejects a forged codeword (tag keyed against a substituted codebook)", () => {
    const r = verifyPayload(makeTrack("forged")).receipt;
    const cw = r.checksRun.find((c) => c.checkId === "codeword.roundtrip");
    expect(cw?.passed).toBe(false);
    expect(cw?.severity).toBe("hard");
    expect(r.verdict).toBe("rejected");
  });

  it("is caught ONLY by CRTA — forged has exactly one failed check", () => {
    const r = verifyPayload(makeTrack("forged")).receipt;
    const failed = r.checksRun.filter((c) => !c.passed);
    expect(failed).toHaveLength(1);
    expect(failed[0]?.checkId).toBe("codeword.roundtrip");
  });

  it("hard-fails when the encoder tag is tampered", () => {
    const env = makeTrack("clean");
    const tampered = {
      ...env,
      codeword: { ...env.codeword!, tag: "deadbeef".repeat(8) },
    };
    const cw = checkCodewordRoundtrip(tampered, DEFAULT_CONFIG);
    expect(cw.checkId).toBe("codeword.roundtrip");
    expect(cw.passed).toBe(false);
    expect(cw.severity).toBe("hard");
  });

  it("hard-fails when the codeword bits the decoder consumed differ", () => {
    const env = makeTrack("clean");
    const swapped = {
      ...env,
      codeword: { ...env.codeword!, bits: "00".repeat(20) },
    };
    const cw = checkCodewordRoundtrip(swapped, DEFAULT_CONFIG);
    expect(cw.passed).toBe(false);
    expect(cw.severity).toBe("hard");
  });

  it("is informational (not a failure) when no attestation is present", () => {
    const env = makeTrack("clean");
    const { codeword: _drop, ...noAtt } = env;
    const cw = checkCodewordRoundtrip(noAtt, DEFAULT_CONFIG);
    expect(cw.checkId).toBe("codeword.noattestation");
    expect(cw.passed).toBe(true);
    expect(cw.severity).toBe("info");
  });

  it("soft-caveats when an attestation is present but no key is provisioned", () => {
    const env = makeTrack("clean");
    const cfgNoKey = { ...DEFAULT_CONFIG, codewordKeys: {} };
    const cw = checkCodewordRoundtrip(env, cfgNoKey);
    expect(cw.checkId).toBe("codeword.nokey");
    expect(cw.passed).toBe(false);
    expect(cw.severity).toBe("soft");
  });

  it("the demo key + codewordTag reproduce the encoder's stamped tag", () => {
    const env = makeTrack("clean");
    const recomputed = codewordTag(DEMO_CODEWORD_KEY, {
      codebookId: env.codebook.id,
      codebookVersion: env.codebook.version,
      bits: env.codeword!.bits,
      sequence: env.codeword!.sequence,
    });
    expect(env.codeword!.keyId).toBe(DEMO_CODEWORD_KEY_ID);
    expect(recomputed).toBe(env.codeword!.tag);
  });
});
