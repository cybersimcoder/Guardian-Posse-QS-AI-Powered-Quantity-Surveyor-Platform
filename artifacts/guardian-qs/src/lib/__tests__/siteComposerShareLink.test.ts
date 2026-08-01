/**
 * Unit tests for siteComposerShareLink helpers.
 *
 * Guards three behaviours:
 *  1. Typical payloads (name + colour, no logo) stay well under 8 KB.
 *  2. A maximal name (60 chars) with no logo still stays under 8 KB.
 *  3. A logo just under the 10 240-byte strip threshold inflates the
 *     URL past 8 KB and is flagged as overLimit=true.
 *  4. A logo at or above 10 240 bytes is stripped, and the resulting
 *     URL stays under 8 KB (overLimit=false).
 *
 * These tests do NOT depend on React or jsdom — they exercise pure
 * TypeScript helpers and run in the default vitest Node pool.
 */

import { describe, it, expect } from "vitest";
import {
  encodeParams,
  decodeParams,
  buildShareUrl,
  SHARE_URL_LIMIT_BYTES,
  type BrandParams,
} from "../siteComposerShareLink";

const BASE = "https://example.com/site-composer-preview";

// ── encodeParams / decodeParams round-trip ────────────────────────────────────

describe("encodeParams / decodeParams round-trip", () => {
  it("round-trips name and colour without a logo", () => {
    const p: BrandParams = { name: "Acme Corp", color: "#3B82F6", logoDataUrl: "" };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.name).toBe("Acme Corp");
    expect(decoded.color).toBe("#3B82F6");
    expect(decoded.logoDataUrl).toBe("");
  });

  it("round-trips a small logo (< 10 240 bytes)", () => {
    const logo = "data:image/png;base64," + "A".repeat(100);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.logoDataUrl).toBe(logo);
  });

  it("strips a logo that is >= 10 240 bytes", () => {
    const logo = "data:image/png;base64," + "A".repeat(10240);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const decoded = decodeParams(encodeParams(p));
    // stripped at encode time — should come back empty
    expect(decoded.logoDataUrl).toBe("");
  });

  it("returns safe defaults for corrupt input", () => {
    const decoded = decodeParams("not-valid-base64!!!");
    expect(decoded.name).toBeUndefined();
  });
});

// ── buildShareUrl — byte-length guard ────────────────────────────────────────

describe("buildShareUrl — URL length guard", () => {
  it("typical payload (short name, no logo) is under the 8 KB limit", () => {
    const brand: BrandParams = { name: "Acme Corp", color: "#6366F1", logoDataUrl: "" };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("maximal name (60 chars) with no logo stays under the 8 KB limit", () => {
    const brand: BrandParams = {
      name: "A".repeat(60),
      color: "#F43F5E",
      logoDataUrl: "",
    };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("logo just under the 10 240-byte strip threshold inflates the URL past 8 KB (overLimit=true)", () => {
    // 10 239 chars slip past the '<10240' gate and produce a URL well above 8 KB
    const logo =
      "data:image/png;base64," + "A".repeat(10239 - "data:image/png;base64,".length);
    const brand: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    // The URL should be over the safe limit
    expect(overLimit).toBe(true);
    expect(byteLength).toBeGreaterThan(SHARE_URL_LIMIT_BYTES);
  });

  it("logo at the 10 240-byte strip threshold is dropped — URL returns under 8 KB (overLimit=false)", () => {
    const logo = "data:image/png;base64," + "A".repeat(10240);
    const brand: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("the returned url string contains the encoded param", () => {
    const brand: BrandParams = { name: "Test", color: "#10B981", logoDataUrl: "" };
    const { url } = buildShareUrl(brand, BASE);
    expect(url).toContain("?b=");
    expect(url.startsWith(BASE)).toBe(true);
  });

  it("SHARE_URL_LIMIT_BYTES is 8192", () => {
    expect(SHARE_URL_LIMIT_BYTES).toBe(8192);
  });
});
