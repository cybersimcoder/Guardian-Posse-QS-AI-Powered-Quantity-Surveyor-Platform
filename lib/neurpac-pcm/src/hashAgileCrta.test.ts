import { describe, it, expect } from "vitest";
import { hacrTag, verifyHacrTag, isCnsa2Strength } from "./hashAgileCrta.js";
import { hmacSha256hex } from "@workspace/verigate-contract";

const KEY = "74f0c8f588b69fc8a54bbf9c23b6eff6b3c8cc14b6f4ebc1dc883a9c2d131b84";
const MSG = "codeword=42;sequence=7";

describe("HACR — Hash-Agile CRTA (Invention #60, PCM-XL)", () => {
  it("HACR.1: a bare/legacy tag verifies iff it equals the legacy HMAC-SHA256 digest", async () => {
    const legacy = hmacSha256hex(KEY, MSG);
    await expect(verifyHacrTag(KEY, MSG, legacy)).resolves.toBe(true);
    await expect(verifyHacrTag(KEY, MSG, legacy.slice(0, -1) + (legacy.at(-1) === "0" ? "1" : "0"))).resolves.toBe(false);
  });

  it("HACR.1: hacrTag(algId=0) matches the legacy HMAC-SHA256 digest exactly (just prefixed)", async () => {
    const legacy = hmacSha256hex(KEY, MSG);
    const tagged = await hacrTag(KEY, MSG, 0);
    expect(tagged).toBe(`0:${legacy}`);
    await expect(verifyHacrTag(KEY, MSG, tagged)).resolves.toBe(true);
  });

  it("HACR.2: a SHA-512 tag does not verify when checked as SHA-384 or SHA-256, and vice versa", async () => {
    const tag256 = await hacrTag(KEY, MSG, 0);
    const tag384 = await hacrTag(KEY, MSG, 1);
    const tag512 = await hacrTag(KEY, MSG, 2);
    expect(new Set([tag256, tag384, tag512]).size).toBe(3);

    // Relabel each payload under a different algId prefix — must fail.
    const [, hex256] = tag256.split(":");
    const [, hex512] = tag512.split(":");
    await expect(verifyHacrTag(KEY, MSG, `1:${hex256}`)).resolves.toBe(false);
    await expect(verifyHacrTag(KEY, MSG, `0:${hex512}`)).resolves.toBe(false);

    // Each tag verifies correctly under its own algId.
    await expect(verifyHacrTag(KEY, MSG, tag256)).resolves.toBe(true);
    await expect(verifyHacrTag(KEY, MSG, tag384)).resolves.toBe(true);
    await expect(verifyHacrTag(KEY, MSG, tag512)).resolves.toBe(true);
  });

  it("HACR.3: tamper detection holds identically at every algorithm strength", async () => {
    for (const algId of [0, 1, 2] as const) {
      const tag = await hacrTag(KEY, MSG, algId);
      await expect(verifyHacrTag(KEY, MSG + "!", tag)).resolves.toBe(false);
      await expect(verifyHacrTag(KEY.slice(0, -2) + "00", MSG, tag)).resolves.toBe(false);
    }
  });

  it("isCnsa2Strength distinguishes legacy SHA-256 tags from CNSA 2.0-recommended ones", async () => {
    const legacy = hmacSha256hex(KEY, MSG);
    const tag256 = await hacrTag(KEY, MSG, 0);
    const tag384 = await hacrTag(KEY, MSG, 1);
    const tag512 = await hacrTag(KEY, MSG, 2);
    expect(isCnsa2Strength(legacy)).toBe(false);
    expect(isCnsa2Strength(tag256)).toBe(false);
    expect(isCnsa2Strength(tag384)).toBe(true);
    expect(isCnsa2Strength(tag512)).toBe(true);
  });
});
